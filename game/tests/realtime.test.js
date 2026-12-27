import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from '../ci/database.js';
import { Realtime } from '../server/Realtime.js';
import { HostedRooms } from '../server/HostedRooms.js';
import { PROTOCOL,command } from '../src/network/protocol.js';
import { NET } from '../src/config/coop.js';
import { Channel } from '../src/network/Channel.js';

const quick={version:PROTOCOL,action:'quick'};
const poll=({code,token},seq)=>({version:PROTOCOL,action:'poll',code,token,input:command(seq,{dx:1}),since:0});
const sql={skip:Number(process.versions.node.split('.')[0])<22};
test('socket simulation stays in memory, then hands the same arena to a late player',sql,async()=>{
  const db=await database();
  try{
    let count=0;
    const service=new HostedRooms({prepare:s=>{count++;return db.prepare(s)}},{});
    const rt=new Realtime(),now=Date.now();
    const a=await service.handle(quick,now);
    const first=await rt.handle(service,poll(a,1),now+1);
    assert(first.memory);
    const reads=count;
    for(let i=2;i<=5;i++)assert((await rt.handle(service,poll(a,i),now+i*17)).memory);
    assert.equal(count,reads);
    const before=rt.active.get(a.code);
    const x=before.room.game.p.x;
    assert(x>first.packet.players[0].x);
    const join=service.handle(quick,now+99);
    await new Promise(resolve=>setTimeout(resolve,10));
    await rt.flush(service,before);
    const b=await join;
    assert.equal(a.code,b.code);assert.equal(b.packet.players.length,2);
    assert(b.packet.players[0].x>=x);
    assert(!rt.active.size);
    assert(!await rt.persist(service,before,true));
    const reply=await service.handle(poll(a,6),Date.now()+140);
    assert.equal(reply.packet.players.length,2);
  }finally{db.close()}
});

test('two colocated players share one clock, stale/replaced inputs cannot write',sql,async()=>{
  const db=await database();
  try{
    const service=new HostedRooms(db,{}),rt=new Realtime(),now=Date.now();
    const a=await service.handle(quick,now);
    const b=await service.handle(quick,now+1);
    rt.contacts.set(b.token,now);
    assert((await rt.handle(service,poll(a,1),now+2)).memory);
    const second=await rt.handle(service,poll(b,1),now+55);
    assert(second.memory);
    assert.equal(second.packet.players.length,2);
    assert(second.packet.players[0].x>a.packet.players[0].x);
    await assert.rejects(rt.handle(service,poll(a,1),now+60),/команда/);
    await rt.disconnect(service,b);
    assert(!rt.active.size);
    const restored=await service.read(a.code,now+90);
    assert.equal(restored.room.peers.get(a.token).seq,1);
    assert.equal(restored.room.peers.get(b.token).seq,1);
    const other=new Realtime();
    assert(!(await other.handle(service,poll(a,2),now+100)).memory);
    await assert.rejects(other.handle(service,poll({...a,token:'0'.repeat(NET.tokenBytes*2)},3),now+101));
  }finally{db.close()}
});

test('socket failure settles pending commands for HTTP fallback',async()=>{
  const original=globalThis.WebSocket;
  try{
    globalThis.WebSocket=class{send(){}close(){}};
    const c=new Channel({endpoint:'https://example.test/api'});
    c.socket.onopen();
    const pending=c.send(command(1),0);
    c.socket.onclose();
    await assert.rejects(pending,e=>e.fallback);
    assert(!c.ready&&!c.pending.size);
  }finally{globalThis.WebSocket=original}
});

test('two worker replicas replay only new commands and converge after rotation of the checkpoint',sql,async()=>{
  const db=await database();
  try{
    const tasks=[],ctx={waitUntil:job=>tasks.push(job)};
    const shared=new HostedRooms(db),now=Date.now();
    const a=await shared.handle(quick,now),b=await shared.handle(quick,now+1);
    const replicas=[a,b].map(()=>new HostedRooms(db,{},ctx));
    const processes=[new Realtime(),new Realtime()];
    let incremental=0;
    for(let i=1;i<=21;i++){
      const time=now+i*42;
      const commands=[a,b].map((player,j)=>({...poll(player,i),input:command(i,{dy:j?1:-1,trigger:true,angle:j*3})}));
      const replies=await Promise.all(commands.map((msg,j)=>processes[j].handle(replicas[j],msg,time)));
      await Promise.all(tasks.splice(0));
      const fresh=await shared.read(a.code,time);
      const ref=fresh.room.state(fresh.room.peers.get(b.token)).packet;
      assert.deepEqual(replies[1].packet,ref);
      assert(!replies[1].memory);
      if(replies[1].incremental)incremental++;
    }
    assert(incremental>=15);
  }finally{db.close()}
});

test('out-of-order D1 responses never apply the same queue prefix twice',sql,async()=>{
  const db=await database();
  try{
    const service=new HostedRooms(db),now=Date.now(),a=await service.handle(quick,now);
    const waiting=[];
    const wrap={prepare:sql=>({bind(...args){
      const op=db.prepare(sql).bind(...args);
      return {first:()=>{const result=op.first();return new Promise(f=>waiting.push(()=>f(result)))}};
    }})};
    const replica=new HostedRooms(wrap,{}, {waitUntil(){}});
    replica.streaming=true;
    const run=i=>replica.poll(poll(a,i),now+i*50);
    const first=run(1);waiting.shift()();await first;
    const inFlight=[run(2),run(3),run(4)];
    waiting[1]();await inFlight[1];waiting[0]();waiting[2]();
    const results=await Promise.all(inFlight);
    assert(results[0].stale);
    const full=await service.read(a.code,now+200);
    assert.deepEqual(results[2].packet,full.room.state(full.room.peers.get(a.token)).packet);
  }finally{db.close()}
});
