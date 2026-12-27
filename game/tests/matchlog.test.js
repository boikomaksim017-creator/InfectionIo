import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from '../ci/database.js';
import { HostedRooms } from '../server/HostedRooms.js';
import { archive } from '../server/MatchLog.js';
import { Layout } from '../src/world/layout.js';
import { PROTOCOL,command } from '../src/network/protocol.js';
import { RemoteSession } from '../src/network/RemoteSession.js';

const sql={skip:Number(process.versions.node.split('.')[0])<22};
const quick={version:PROTOCOL,action:'quick'};
const poll=(a,seq)=>({version:PROTOCOL,action:'poll',code:a.code,token:a.token,input:command(seq)});
const leave=a=>({version:PROTOCOL,action:'leave',code:a.code,token:a.token});
const read=(db,id)=>db.prepare('SELECT * FROM match_reports WHERE match_id=?').bind(id).first();
async function setup(db){
  const service=new HostedRooms(db);
  const a=await service.handle({version:PROTOCOL,action:'create',layout:Layout.empty(),name:'UniqueAlice',profile:'a'.repeat(48)},0);
  const b=await service.handle({version:PROTOCOL,action:'join',code:a.code,name:'UniqueBob'},1);
  assert.match(a.reportId,/^[A-F0-9]{12}$/);
  assert.equal(a.reportId,b.reportId);
  const live=await service.read(a.code,1),g=live.room.game;
  g.foes=[];g.horde.nextSpawn=60;g.packs=[];
  await service.save(live);
  return {a,b,service};
}
async function hit(service,a,which,at){
  const live=await service.read(a.code,at),g=live.room.game;
  g.foes=which.map(i=>{
    const p=g.players[i];p.hp=1;p.hurt=0;
    return g.horde.create('normal',p.x,p.y-10);
  });
  assert(await service.save(live));
}
test('report distinguishes one casualty, revival and team defeat after deleting the room',sql,async()=>{
  const db=await database();
  try{
    const {a,b,service}=await setup(db);
    await hit(service,a,[0],1);
    const first=await service.handle(poll(b,1),21);
    assert.equal(first.packet.frame.over,false);
    assert.deepEqual(first.packet.players.map(p=>p.hp),[0,100]);
    const entry=await read(db,a.reportId);
    assert.equal(entry.reason,'active');
    assert.deepEqual(JSON.parse(entry.players).map(p=>p.hp),[0,100]);
    assert(!JSON.stringify(first.packet).includes(a.reportId));
    const live=await service.read(a.code,21);
    live.room.game.foes=[];
    await service.save(live);
    for(let i=1;i<=13;i++)await service.handle(poll(b,i+1),21+i*400);
    assert(JSON.parse((await read(db,a.reportId)).events).some(e=>e.kind==='respawn'));
    await hit(service,a,[0,1],5222);
    const end=await service.handle(poll(b,15),5250);
    assert(end.packet.frame.over);
    for(const seat of [a,b])await service.handle({...leave(seat),observation:{
      gameOver:true,shownHp:100,hp:0,alive:0,over:true,channel:'SECRET',token:a.token,extra:'UniqueBob'}},5251);
    assert.equal(await service.read(a.code,5252),null);
    const report=await read(db,a.reportId),events=JSON.parse(report.events);
    assert.equal(report.reason,'all_dead');
    assert.deepEqual(JSON.parse(report.players).map(p=>p.hp),[0,0]);
    assert.equal(events.filter(e=>e.kind==='death'&&e.cause==='contact').length,3);
    assert.equal(events.filter(e=>e.kind==='end').length,1);
    assert.equal(events.at(-1).client.shownHp,100);
    for(const secret of ['UniqueAlice','UniqueBob','a'.repeat(48),a.token,b.token,'SECRET'])
      assert(!JSON.stringify(report).includes(secret));
    assert(!report.events.includes(a.code));
  }finally{db.close()}
});
test('timeout of last living teammate has its own report, independent of a reused public slot',sql,async()=>{
  const db=await database();
  try{
    const s=new HostedRooms(db),a=await s.handle(quick,0),b=await s.handle(quick,1);
    const live=await s.read(a.code,1),room=live.room;
    room.game.players[0].hp=0;room.game.players[0].respawn=5;
    room.peers.get(a.token).lastSeen=4900;
    live.time=4900;live.tickAt=4900;
    await s.save(live);
    const packet=await s.handle(poll(a,1),5010);
    assert(packet.packet.frame.over);
    const report=await read(db,a.reportId);
    assert.equal(report.reason,'last_alive_timeout');
    assert(JSON.parse(report.events).some(e=>e.kind==='timeout'&&e.hp===100));
    await s.handle(leave(a),5011);
    const c=await s.handle(quick,5012);
    assert.equal(c.code,b.code);assert.notEqual(c.reportId,b.reportId);
    assert.equal((await read(db,b.reportId)).reason,'last_alive_timeout');
  }finally{db.close()}
});
test('client marks Game Over separately from its last visible frame in the existing leave request',async()=>{
  const s=new RemoteSession();
  s.reportId='123456789012';s.token='test';s.decoder={tick:90};
  s.current={p:{hp:30},players:[{hp:30}],over:false};
  s.rendered();
  s.current.p.hp=0;s.current.over=true;s.decoder.tick=92;
  let body;s.request=async data=>{body=data};
  await s.close(true);
  assert.equal(body.action,'leave');
  const v=body.observation;
  assert.deepEqual([v.gameOver,v.shownHp,v.shownTick,v.hp,v.tick],[true,30,90,0,92]);
});
test('journal is bounded, prunes old reports, ignores older writes and survives storage errors',sql,async()=>{
  const db=await database();
  try{
    const {a,b,service}=await setup(db);
    const live=await service.read(a.code,1),r=live.room;
    for(let i=0;i<60;i++)r.log.add(r.game,'hit',r.game.p,{loss:i});
    assert.equal(r.log.data.events.length,28);
    assert.equal(r.log.data.events[0].loss,32);
    r.leave(r.peers.get(a.token),2);
    const row=r.log.capture(r,2,42);
    await archive(db,row);
    const stale=[...row];stale[2]=41;stale[5]='older';
    await archive(db,stale);
    assert.equal((await read(db,a.reportId)).revision,42);
    await archive(db,['ABC012345678',8*86400000,...row.slice(2)]);
    assert.equal(await read(db,a.reportId),undefined);
    const fail=new HostedRooms({...db,batch:async()=>{throw Error('offline')}});
    await fail.handle(leave(a),4);
    assert.equal((await service.handle(poll(b,1),24)).packet.players.length,1);
  }finally{db.close()}
});

test('readable report segments preserve the last two player views and all 28 events',sql,async()=>{
  const db=await database();
  try{
    const {service,a,b}=await setup(db);
    const {room}=await service.read(a.code,1);
    for(let i=0;i<28;i++)room.log.add(room.game,'hit',room.game.p,{cause:'contact',hp:50,loss:i,shield:0,armor:0});
    for(const seat of [a,b])room.leave(room.peers.get(seat.token),20,'leave',
      {hp:1,shownHp:12,shownTick:52,channel:'WS',alive:1,rtt:63});
    const row=room.log.capture(room,20,99);
    await archive(db,row);
    const main=await read(db,a.reportId);
    const history=()=>db.prepare('SELECT * FROM match_history WHERE match_id=?').bind(a.reportId).first();
    const parts=await history();
    const cells=[1,2,3,4,5].map(n=>parts['earlier_'+n]).concat(main.events);
    assert(cells.every(v=>v.length<=1400));
    assert.deepEqual(cells.flatMap(v=>JSON.parse(v)),room.log.data.events);
    assert.equal(JSON.parse(main.events).filter(e=>e.client).length,2);
    await archive(db,['BA0012345678',9*86400000,...row.slice(2)]);
    assert.equal(await history(),undefined);
  }finally{db.close()}
});
