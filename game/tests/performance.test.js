import test from 'node:test';
import assert from 'node:assert/strict';
import { FrameMonitor,sceneLoad } from '../src/client/Performance.js';
import { MONITOR,NET } from '../src/config/coop.js';
import { database } from '../ci/database.js';
import { HostedRooms } from '../server/HostedRooms.js';
import { Realtime } from '../server/Realtime.js';
import { PROTOCOL,command } from '../src/network/protocol.js';

function setup(){
  const o={x:10,y:15},far={x:950,y:15};
  return {view:{x:0,y:0,w:200,h:100},effects:{parts:[1,2],spray:[1],pools:[1,2]},
    g:{wave:7,cycle:1,clock:22,players:[{},{}],fx:[],foes:[o,far],drums:[{...o,live:false}],
      arena:{objects:[{...o,t:'start'},{...far,t:'lamp'},{...o,t:'crate',hp:0},{...o,t:'home'}]},
      loot:[o],supplies:[{...o,cool:2}],acid:[],grenades:[]}};
}

test('scene counters exclude hidden, destroyed and duplicate map objects',()=>{
  assert.deepEqual(sceneLoad(setup()),{objects:2,total:3,zombies:1,foes:2,players:2,particles:3,stains:2,fx:0});
});

test('five second frame log includes stalls, 1% lows, UTF-8 bytes and raw jitter',()=>{
  const s=setup(),m=new FrameMonitor(true);
  m.frame(0,0,s,false);
  m.reply(10,true,true,0,1,true,1);
  m.reply(30,false,false,8,2,true,55);
  m.reply(20,true,false,1,3,false,70);
  m.traffic(true,'Я');m.traffic(false,'abc');
  for(let i=1;i<=200;i++)m.frame(i*20,3,s,false);
  m.frame(4200,18,s,false);
  m.frame(4700,21,s,false);
  m.frame(5000,10,s,false);
  const a=m.take();
  assert.equal(a.frames,203);assert.equal(a.avg,40.6);
  assert.equal(a.min,2);assert.equal(a.low,3);assert.equal(a.stalls,3);
  assert.equal(a.worst,500);assert.equal(a.frame95,20);assert.equal(a.draw95,3);
  assert.equal(a.rtt,20);assert.equal(a.jitter,15);assert.equal(a.gap,54);
  assert.equal(a.decode,2);assert.equal(a.ram,1);assert.equal(a.server,3);
  assert.equal(a.ws,2);assert.equal(a.http,1);assert.equal(a.up,2);assert.equal(a.down,3);
  assert(JSON.stringify({version:PROTOCOL,stream:1,token:'a'.repeat(48),code:'ABCDEF',input:command(1),perf:a}).length<NET.bodyExtra);
  assert.equal(m.take(),undefined);
  m.done(a,false);assert.equal(m.take(),a);
  m.done(a,true);assert.equal(m.take(),undefined);
});

test('wave boundary, pause and visibility reset never count idle time as a slow frame',()=>{
  const s=setup(),m=new FrameMonitor(true);
  m.frame(0,2,s,false);m.frame(16,3,s,false);
  s.g.wave++;m.frame(32,3,s,true);
  m.suspend();m.traffic(true,'test');
  m.frame(50000,2,s,false);m.frame(50020,2,s,false);m.suspend();
  assert.deepEqual(m.queue.map(x=>[x.wave,x.ms,x.up]),[[7,16,0],[8,16,0],[8,20,0]]);
  for(let i=0;i<20;i++){m.frame(0,2,s,false);m.frame(20,2,s,false);m.suspend()}
  assert.equal(m.queue.length,MONITOR.maxPending);
});

const sql={skip:Number(process.versions.node.split('.')[0])<22};
const quick={version:PROTOCOL,action:'quick'};
const poll=(a,seq,perf)=>({version:PROTOCOL,action:'poll',code:a.code,token:a.token,input:command(seq),perf});
const sample={avg:60,frames:300,ms:5000,low:30,down:75000};
const count=async db=>(await db.prepare('SELECT count(*) n FROM match_performance').bind().first()).n;

test('only admitted clients log numeric metrics, bounded per seat and independent of gameplay',sql,async()=>{
  const db=await database();
  try{
    const service=new HostedRooms(db);
    const a=await service.handle({...quick,name:'PrivateName'},1);
    const b=await service.handle(quick,2);
    const bad={...sample,rtt:'PrivateName',up:-1,token:a.token,profile:b.token,note:'secret',draw:1e25};
    const reply=await service.handle(poll(a,1,bad),30);
    assert(!JSON.stringify(reply).includes('75000'));
    await service.handle(poll(a,2,sample),60);
    await service.handle(poll(b,1,sample),80);
    await assert.rejects(service.handle(poll(a,2,sample),1050));
    await service.handle(poll(a,3,{frames:'secret'}),1100);
    assert.equal(await count(db),2);
    const row=await db.prepare('SELECT * FROM match_performance WHERE player=?').bind(a.id).first();
    assert.equal(row.match_id,a.reportId);assert.equal(row.players,2);
    assert.deepEqual(JSON.parse(row.metrics),sample);
    const state=await db.prepare('SELECT state FROM rooms WHERE code=?').bind(a.code).first();
    assert(!state.state.includes('"down":75000'));
    await service.handle({...poll(a,4,sample),action:'leave'},1250);
    assert.equal(await count(db),3);
    const c=await service.handle(quick,MONITOR.keepMs+3000);
    await service.handle(poll(c,1,sample),MONITOR.keepMs+3100);
    assert.equal(await count(db),1);
  }finally{db.close()}
});

test('RAM path saves before disconnect and a failed diagnostic write cannot fail a poll',sql,async()=>{
  const db=await database();
  try{
    const service=new HostedRooms(db),rt=new Realtime(),now=Date.now();
    const a=await service.handle(quick,now);
    assert((await rt.handle(service,poll(a,1,sample),now+2)).memory);
    assert.equal(await count(db),1);
    db.batch=async()=>{throw Error('offline')};
    assert((await rt.handle(service,poll(a,2,sample),now+20)).packet);
    assert.equal(await count(db),1);
  }finally{db.close()}
});
