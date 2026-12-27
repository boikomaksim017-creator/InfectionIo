import { RemoteSession } from '../src/network/RemoteSession.js';
import { NET } from '../src/config/coop.js';
import { stockCity } from '../src/world/layout.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { channel } from '../server/Channel.js';
import { Delta } from '../src/network/Delta.js';
import { Rooms } from '../server/Rooms.js';
import { command,PROTOCOL } from '../src/network/protocol.js';

test('ordered deltas preserve the authoritative baseline across prediction and event removal',()=>{
  const send=new Delta(),recv=new Delta();
  const packet={tick:1,players:[{x:2}],events:[{kind:'blood'}],frame:{loot:[1],score:1}};
  const first=recv.decode(send.encode(packet));
  first.players[0].x=100;
  const next={...packet,tick:2,events:[],frame:{...packet.frame,score:2}};
  const encoded=send.encode(next);
  assert(!encoded.changes.players&&!encoded.changes.frame.loot);
  assert.deepEqual(recv.decode(encoded),next);
  assert.throws(()=>new Delta().decode(encoded));
});

test('stream uses the existing seat and only accepts increasing inputs',async()=>{
  const rooms=new Rooms(),a=rooms.handle({version:PROTOCOL,action:'quick'},Date.now());
  const sent=[],events={};
  let closed=false;
  channel({addEventListener:(k,cb)=>events[k]=cb,send:s=>sent.push(JSON.parse(s)),close:()=>closed=true},rooms);
  const post=body=>events.message({data:JSON.stringify(body)});
  await post({code:a.code,token:a.token,version:PROTOCOL,stream:1,input:command(1)});
  rooms.tick(Date.now()+20);
  await post({input:command(2,{dx:1})});
  assert.equal(sent[0].packet.players.length,1);
  assert.equal(sent[1].base,0);
  assert(!JSON.stringify(sent).includes(a.token));
  await post({input:command(2)});
  assert(closed);
});

// Simulate the same server committing a command immediately before its socket breaks.
test('wave 7 reconnect keeps one avatar, drains HTTP and tolerates a lost acknowledgement',async()=>{
  const original=globalThis.WebSocket;
  const rooms=new Rooms(),s=new RemoteSession('https://example.test/api');
  const sockets=[],requests=[];
  let now=Date.now(),hold,release;
  const host=rooms.handle({version:PROTOCOL,action:'create',layout:stockCity,first:7},now);
  const partner=rooms.handle({version:PROTOCOL,action:'join',code:host.code},now);
  rooms.handle({version:PROTOCOL,action:'leave',code:host.code,token:partner.token},now);
  function apply(input){
    now+=40;rooms.tick(now);
    return rooms.handle({version:PROTOCOL,action:'poll',code:host.code,token:host.token,input},now);
  }
  globalThis.WebSocket=class{
    constructor(){sockets.push(this)}
    close(){}
    send(raw){
      const {stream,input,token}=JSON.parse(raw);
      if(!this.hasSeat){
        this.valid=stream===1&&token===host.token;
        this.hasSeat=true;
      }
      const {packet}=apply(input);
      if(this.break)return this.onclose();
      this.onmessage({data:JSON.stringify({seq:input.seq,packet,memory:true})});
    }
  };
  s.request=async data=>{
    if(data.action==='create')return {...host,stream:1,period:NET.cloudPollMs};
    if(data.action==='leave')return {};
    requests.push(data.input.seq);
    const reply=apply(data.input);
    if(hold)await new Promise(r=>release=r);
    return reply;
  };
  try{
    await s.connect({action:'create'});
    await s.poll();
    assert.equal(s.frame().wave,7);
    const serial=s.frame().p.serial;
    const step=()=>s.advance(.1,()=>({dx:1,dy:0}),()=>{});
    step();sockets[0].onopen();
    await s.poll();
    assert.equal(s.transport,'WS');
    sockets[0].break=true;
    await s.poll();
    assert.equal(requests.at(-1),s.seq);
    step();await Promise.resolve();
    assert.equal(s.transport,'HTTP');
    assert(s.retryAt>0);
    const next=s.retryAt;
    s.prepareStream(next-1);
    assert.equal(sockets.length,1);
    s.prepareStream(next);
    assert.equal(sockets.length,2);
    hold=true;
    step();
    assert.equal(s.inFlight,1);
    const seq=s.seq;
    sockets[1].onopen();
    step();
    assert.equal(s.seq,seq);
    release();await new Promise(r=>setImmediate(r));
    assert.equal(s.inFlight,0);
    assert.equal(s.wasSocket,false);
    const oldTick=s.decoder.tick;
    for(let i=0;i<NET.stableReplies;i++){step();await Promise.resolve()}
    assert.equal(s.transport,'WS');
    assert(sockets[1].valid&&s.decoder.tick>oldTick);
    assert.equal(s.frame().wave,7);
    assert.equal(s.frame().players.length,1);
    assert.equal(s.frame().p.serial,serial);
    assert.equal(s.retryDelay,NET.reconnectMs);
    assert(!s.error);
  }finally{await s.close();globalThis.WebSocket=original}
});

test('reconnect retries are bounded, do not overlap and stop after leaving',async()=>{
  const original=globalThis.WebSocket,s=new RemoteSession('https://example.test/api');
  let attempts=0;
  globalThis.WebSocket=class{
    constructor(){if(++attempts===1)throw Error('offline')}
    close(){}
  };
  try{
    s.stream=true;s.current={};
    let now=123;
    for(let i=0;i<8;i++){
      s.prepareStream(now);
      s.channel?.socket.onerror();
      s.prepareStream(now);
      assert.equal(s.retryAt-now,Math.min(NET.reconnectMs*2**i,NET.reconnectMaxMs));
      s.prepareStream(s.retryAt-1);
      assert.equal(attempts,i+1);
      now=s.retryAt;
    }
    s.prepareStream(now);s.prepareStream(now+500);
    assert.equal(attempts,9);
    await s.close();
    s.prepareStream(now+90000);
    assert.equal(attempts,9);
    assert(s.channel.closed);
  }finally{await s.close();globalThis.WebSocket=original}
});
