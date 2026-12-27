import test from 'node:test';
import assert from 'node:assert/strict';
import { Delta } from '../src/network/Delta.js';
import { channel } from '../server/Channel.js';
import { Channel } from '../src/network/Channel.js';
import { FrameMonitor } from '../src/client/Performance.js';
import { NET } from '../src/config/coop.js';
import { PROTOCOL,command } from '../src/network/protocol.js';
import { HostedRooms } from '../server/HostedRooms.js';
import { Realtime } from '../server/Realtime.js';
import { database } from '../ci/database.js';

const wire=v=>JSON.parse(JSON.stringify(v));
test('negotiated horde rows preserve snapshot values, order, removals and empty waves',()=>{
  const send=new Delta(),recv=new Delta(),legacy=new Delta();
  const foes=Array.from({length:100},(_,id)=>({
    id,type:id%2?'runner':'normal',hp:3,maxHp:5,x:1000+id,y:490,heading:1.75,step:16.55,
    hit:id%5?undefined:1,target:{x:0},windup:id===2?.375:undefined,
    flight:id===2?.55:undefined,aim:id===2?{x:100,y:201}:undefined,burn:id===8?.83:undefined
  }));
  let bytes=0,original=0;
  for(const [tick,list] of [[],foes,foes.slice(4).reverse(),[]].entries()){
    const packet={tick,frame:{wave:7},foes:list,events:[]};
    const packed=send.encode(packet,true);
    bytes+=JSON.stringify(packed).length;
    original+=JSON.stringify(legacy.encode(packet)).length;
    const frame=recv.decode(wire(packed));
    assert.deepEqual(frame,wire(packet));
    if(frame.foes.length)frame.foes[0].x=-1;
  }
  console.log('PACKED horde bytes='+bytes+' legacy='+original);
  assert(bytes<original*.55);
});

test('server pushes fresh ticks without a new input and suspends the timer on D1 or close',async()=>{
  const listeners={},out=[];
  let push,tick=1,memory=true,stopped=0,disconnected=0;
  const packet=()=>({tick:tick++,foes:[],frame:{},events:[{tick:1}]});
  const socket={addEventListener:(k,fn)=>listeners[k]=fn,send:s=>out.push(JSON.parse(s)),close(){}};
  channel(socket,{
    handle:async()=>({memory,packet:packet()}),
    subscribe:fn=>{push=fn;return ()=>stopped++},push:packet,disconnect:()=>disconnected++
  });
  const post=seq=>listeners.message({data:JSON.stringify({input:command(seq),code:'ABCDEF',token:'test',
    stream:1,version:PROTOCOL,compact:1,push:1})});
  await post(1);push(Date.now()+60);
  assert.equal(out[1].push,1);assert.equal(out[1].base,1);
  assert.equal(out[1].changes.tick,2);assert.deepEqual(out[1].changes.events,[]);
  memory=false;
  await post(2);
  assert.equal(out[2].base,2);assert.equal(stopped,1);
  listeners.close();listeners.close();
  assert.equal(disconnected,1);
});

test('client keeps pushes separate from outstanding RTTs and checks delta ordering',async()=>{
  const original=globalThis.WebSocket;
  globalThis.WebSocket=class{constructor(url,protocol){this.protocol=protocol}send(){}close(){}};
  try{
    const metrics=new FrameMonitor(true);metrics.active=true;
    const session={endpoint:'https://example.test/api',actor:true,reportId:'001122334455',
      decoder:{tick:1},metrics,receive({packet}){this.decoder.tick=packet.tick}};
    const c=new Channel(session);
    assert.equal(c.socket.protocol,'arena.001122334455');
    c.socket.onopen();
    const deliver=data=>c.socket.onmessage({data:JSON.stringify(data)});
    const first=c.send(command(1),0);
    deliver({seq:1,memory:true,packet:{tick:1,frame:{},foes:[]}});
    await first;
    const second=c.send(command(2),1);
    deliver({push:1,memory:true,base:1,changes:{tick:2,frame:{}},horde:[]});
    assert.equal(c.pending.size,1);assert.equal(session.decoder.tick,2);
    assert.equal(metrics.pushes,1);assert.equal(metrics.rtts.length,0);
    deliver({seq:2,memory:true,base:2,changes:{tick:3,frame:{}}});
    assert.equal((await second).packet.tick,3);
    deliver({push:1,memory:true,base:1,changes:{tick:4,frame:{}}});
    assert(c.closed);assert.equal(session.decoder.tick,2);
  }finally{globalThis.WebSocket=original}
});

const sql={skip:Number(process.versions.node.split('.')[0])<22};
for(const n of [2,3,6])test(n+' live seats converge from D1 to one in-memory simulation without prefilled contacts',sql,async()=>{
  const db=await database();
  try{
    const shared=new HostedRooms(db),now=Date.now(),rt=new Realtime(),seats=[];
    for(let i=0;i<n;i++)seats.push(await shared.handle({action:'quick',version:PROTOCOL},now+i));
    const services=seats.map(()=>new HostedRooms(db));
    const post=(i,seq,at)=>rt.handle(services[i],{version:PROTOCOL,action:'poll',code:seats[i].code,
      token:seats[i].token,input:command(seq,{dx:1}),since:0},now+at);
    for(let i=0;i<n;i++){
      const reply=await post(i,1,10+i);
      if(i<n-1)assert.equal(reply.reason,1);
      else assert(reply.memory);
    }
    const packets=await Promise.all(seats.map((_,i)=>post(i,2,35)));
    assert(packets.every(x=>x.memory&&x.packet.players.length===n));
    const tick=packets[0].packet.tick;
    const frames=seats.map((s,i)=>rt.push(services[i],s,now+71));
    assert(frames.every(p=>p.tick>tick&&p.tick===frames[0].tick));
    assert.equal(rt.push(services[0],seats[0],now+NET.pushIdleMs+60),undefined);
    assert.equal(rt.push(services[0],{...seats[0],token:'wrong'},now+76),undefined);
    await rt.disconnect(services[0],seats[0]);
    const state=await shared.read(seats[0].code,now+77);
    assert.equal(state.room.peers.size,n);
    assert([...state.room.peers.values()].every(p=>p.seq===2));
  }finally{db.close()}
});

test('the split-worker fallback is accounted separately and never fakes a RAM response',sql,async()=>{
  const db=await database();
  try{
    const service=new HostedRooms(db),now=Date.now();
    const a=await service.handle({version:PROTOCOL,action:'quick'},now);
    await service.handle({version:PROTOCOL,action:'quick'},now+1);
    const rt=new Realtime(),m=new FrameMonitor(true);
    m.active=true;
    const r=await rt.handle(service,{code:a.code,token:a.token,version:PROTOCOL,
      action:'poll',input:command(1)},now+2);
    assert.equal(r.reason,1);
    m.reply(60,true,r.memory,42,1,true,60,r.reason,r.actor);
    assert.equal(m.ram,0);assert.equal(m.split,1);assert.equal(m.ws,1);
    assert.equal(rt.push(service,a,now+35),undefined);
    assert.equal(m.actor,0);
  }finally{db.close()}
});

test('a late poll acknowledgement and leave do not duplicate one diagnostic window',sql,async()=>{
  const db=await database();
  try{
    const service=new HostedRooms(db),now=Date.now();
    const a=await service.handle({version:PROTOCOL,action:'quick'},now);
    const seat={code:a.code,token:a.token,version:PROTOCOL};
    const perf={avg:60,frames:300,ms:5000,clientTick:300,ws:87,split:87};
    await service.handle({...seat,action:'poll',input:command(1),perf},now+20);
    await service.handle({...seat,action:'leave',perf},now+200);
    const row=await db.prepare('SELECT count(*) n FROM match_performance WHERE match_id=?').bind(a.reportId).first();
    assert.equal(row.n,1);
  }finally{db.close()}
});
