import test from 'node:test';
import assert from 'node:assert/strict';
import { Layout,stockCity,placement } from '../src/world/layout.js';
import { Match } from '../src/simulation/Match.js';
import { COOP,COVER,NET } from '../src/config/coop.js';
import { GAME } from '../src/config/rules.js';
import { command,PROTOCOL,snapshot } from '../src/network/protocol.js';
import { FrameDecoder } from '../src/network/Frame.js';
import { CouchSession } from '../src/network/CouchSession.js';
import { RemoteSession } from '../src/network/RemoteSession.js';
import { Rooms } from '../server/Rooms.js';
import { gameServer } from '../server/http.js';
import { setTimeout as delay } from 'node:timers/promises';

function range(){
  const layout=Layout.empty(2),{x,y}=layout.items[0];
  layout.items.push({t:'barricade',x:x+68,y,turn:1});
  const g=new Match(layout,512);
  g.foes=[];g.horde.nextSpawn=60;
  return g;
}
test('cover is directional by proximity, blocks walking, acid and distant shots, keeps full walls solid',()=>{
  const g=range(),{p,arena}=g,{x,y}=p;
  const wall=arena.coverAt(p);
  assert.equal(wall.hp,COVER.health);
  const target=g.horde.create('tank',x+190,y);
  g.foes.push(target);
  const hp=target.hp;
  const random=g.random;
  g.random=()=>.9; // Isolate normal pistol damage from the critical roll.
  g.combat.fire(0,320);
  g.random=random;
  assert.equal(target.hp,hp-2);
  assert.equal(g.events.find(e=>e.kind==='blood').head,undefined);
  assert.equal(wall.hp,COVER.health);
  p.x=x-100;
  g.combat.fire(0,320);
  assert.equal(wall.hp,COVER.health-2);assert.equal(target.hp,hp-2);
  p.x=x;
  g.acid.push({x:x+100,y,dx:-1,dy:0,left:300});
  for(let i=0;i<30;i++)g.step(command(i+1,{dx:1}));
  assert(p.x<wall.x-wall.w);assert.equal(p.hp,GAME.health);assert.equal(g.acid.length,0);
  wall.t='fence';
  g.combat.fire(0,320);assert.equal(wall.hp,COVER.health-4);
  assert.equal(arena.coverAt(p),null);
});
test('bolt retains launch cover, zombies breach it and both clients see the opening',()=>{
  const g=range(),{p,arena}=g,wall=arena.coverAt(p);
  const z=g.horde.create('tank',p.x+155,p.y);
  g.foes.push(z);p.gun=10;p.ammo=3;
  g.combat.fire(0,270);
  p.x-=100;
  for(let i=0;i<12;i++)g.step(command(i+1));
  assert(z.hp<z.maxHp);assert.equal(wall.hp,COVER.health);
  z.x=wall.x+wall.w+20;z.pushX=z.pushY=0;
  wall.hp=COVER.damage;
  g.step(command(13));
  assert.equal(wall.hp,0);assert(!arena.dirty);
  assert(arena.clear(p,z));assert.equal(arena.layout.items[1].hp,undefined);
  g.addPlayer(2);
  for(const id of [1,2])assert.equal(new FrameDecoder(arena.layout).accept(snapshot(g,13),id).arena.walls.length,0);
  for(const o of stockCity.items.filter(o=>o.t==='barricade'))assert.equal(placement(stockCity,o,o),'');
});
test('couch auto-aim, independent inputs and pickups, one simulation clock and shared camera',()=>{
  const s=new CouchSession(Layout.empty(),50,1),g=s.match,[a,b]=g.players;
  const start=a.x,other=b.x;
  g.foes=[g.horde.create('normal',b.x+170,b.y)];g.horde.nextSpawn=60;
  g.loot=[{x:b.x,y:b.y,gun:1,ammo:30}];
  g.supplies=[{x:b.x,y:b.y,kind:'armor',cool:0}];
  s.advance(1/GAME.hz,()=>({dx:-1,second:{dx:1,swap:true}}),()=>{});
  assert.equal(g.tick,1);assert(a.x<start&&b.x>other);
  assert.equal(b.armor,GAME.armor);assert.equal(a.armor,0);
  assert.equal(b.ammo,29);assert.equal(g.foes[0].hp,1);assert.equal(a.gun,0);
  assert.equal(g.view.x+g.view.w/2,(a.x+b.x)/2);
  for(let i=0;i<200;i++)s.advance(1/GAME.hz,()=>({dy:-1,second:{dy:1}}),()=>{});
  assert(b.y-a.y<=g.view.h-COOP.screenPadding*2);assert.equal(g.score,10);
});
test('nearest living teammate takes damage, revives in five seconds, simultaneous deaths end the match',()=>{
  const g=range(),a=g.p,b=g.addPlayer(2);
  b.x=a.x-300;b.hurt=0;
  g.foes=[g.horde.create('normal',b.x-18,b.y)];
  g.stepTeam({});
  assert(b.hp<GAME.health);assert.equal(a.hp,GAME.health);
  g.foes=[];b.hurt=0;g.combat.hurt(GAME.health,b);assert(!g.over);
  for(let i=0;i<COOP.respawn*GAME.hz-1;i++)g.stepTeam({});
  assert.equal(b.hp,0);g.stepTeam({});assert.equal(b.hp,GAME.health);
  b.hurt=0;g.combat.hurt(GAME.health,a);g.combat.hurt(GAME.health,b);
  assert(g.over);const tick=g.tick;g.stepTeam({});assert.equal(g.tick,tick);
});
test('room validates maps, tokens, protocol and sequence, expires stuck keys and disconnected peers',()=>{
  const rooms=new Rooms();
  const send=(data,now=0)=>rooms.handle({version:PROTOCOL,...data},now);
  assert.throws(()=>send({action:'create',layout:{}}));
  const owner=send({action:'create',layout:Layout.empty(),first:10});
  const {code,token}=owner;
  assert(owner.waiting);
  const guest=send({action:'join',code});
  assert(guest.packet.bossId);
  const move={action:'poll',token,code,input:{...command(1,{dx:1}),id:2,x:42,score:9999}};
  assert.throws(()=>send({...move,version:1}));
  assert.throws(()=>send({...move,token:'invalid'}));
  send(move);assert.throws(()=>send(move));
  rooms.tick(10);
  const report=send({...move,input:command(2,{dx:1})},10);
  const p=report.packet.players[0];
  assert.equal(p.score,0);assert.equal(p.x,owner.layout.items[0].x+GAME.speed/GAME.hz);
  rooms.tick(NET.idleMs+20);
  assert.equal(send({...move,input:command(3)},NET.idleMs+20).packet.players[0].x,p.x);
  rooms.tick(NET.disconnectMs+5);
  assert.throws(()=>send({...move,token:guest.token,input:command(4)},NET.disconnectMs+6));
  rooms.tick(NET.disconnectMs*2);assert.equal(rooms.list.size,0);
});
test('HTTP match transfers custom cover, inputs, shots, late join, capacity and host departure',async()=>{
  const server=gameServer('test');
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  const [a,b,c,d,e]=Array.from({length:5},()=>new RemoteSession(url+'/api'));
  try{
    assert.equal(await (await fetch(url)).text(),'test');
    assert.equal(await (await fetch(url+'/?atlas')).text(),'test');
    assert.equal((await fetch(url+'/unknown?atlas')).status,404);
    const map=range().arena.layout;
    await a.connect({action:'create',layout:map,first:2});
    assert(!a.frame());
    const join={action:'join',code:a.code};
    await b.connect(join);
    await a.poll();
    assert.equal(a.frame().players.length,2);
    assert.equal(b.frame().p.id,2);assert.equal(b.frame().wave,2);
    assert.equal(b.frame().arena.walls[0].t,'barricade');
    const x=a.frame().p.x,y=b.frame().p.y;
    a.pending={dx:-1,trigger:true,angle:0};b.pending={dy:-1};
    await Promise.all([a.poll(),b.poll()]);
    for(let i=0;i<30&&!(a.frame().p.x<x&&b.frame().p.y<y);i++){
      await delay(20);await Promise.all([a.poll(),b.poll()]);
    }
    assert(a.frame().p.x<x&&b.frame().p.y<y);
    assert(b.events.some(e=>e.kind==='sound'&&e.key===0));
    await c.connect(join);await d.connect(join);
    assert.equal(d.frame().players.length,4);
    await assert.rejects(e.connect(join),/четыре/);
    await a.close();await delay(60);await b.poll();
    assert.equal(b.frame().players.length,3);assert.equal(b.frame().p.id,2);
    await e.connect(join);assert.equal(e.id,1);
  }finally{
    await Promise.all([a,b,c,d,e].map(s=>s.close()));
    server.closeAllConnections();server.close();
  }
});

test('names, ranking and kill ownership survive respawn and slot changes',async()=>{
  const {standings}=await import('../src/render/Hud.js');
  const rooms=new Rooms();
  const a=rooms.handle({version:PROTOCOL,action:'quick',name:'  Вася!  '},1);
  const b=rooms.handle({version:PROTOCOL,action:'quick',name:'Вася',points:900},2);
  assert.deepEqual(b.packet.players.map(p=>p.name),['Вася','Вася 2']);
  const room=rooms.list.get(a.code),g=room.game,p=g.players[1];
  assert.equal(p.points,0);
  const z=g.horde.create('normal',p.x+50,p.y);
  z.hp=1;g.foes=[z];g.drums=[];
  g.combat.fire(0,200,p);
  assert.equal(p.kills,1);
  assert.equal(p.points,g.score);assert(p.points>0);
  assert.equal(standings(g.players)[0],p);
  assert.equal(g.players[0].id,1);
  g.spawnPlayer(p);
  assert.equal(p.kills,1);
  room.leave(room.peers.get(b.token));
  const c=room.join(3,'Кот');
  assert.equal(c.id,p.id);
  const next=g.players[1];
  const target=g.horde.create('normal',next.x+60,next.y);
  g.combat.hit(target,100,1,0,0,false,0,p.serial);
  assert.equal(next.points,0);
});

test('motion starts before network reply, stops at walls and resets on death',async()=>{
  const {Motion}=await import('../src/network/Motion.js');
  const motion=new Motion(),g=range(),decoder=new FrameDecoder(g.arena.layout);
  const frame=decoder.accept(snapshot(g,0));
  const x=frame.p.x;
  motion.accept(frame,0);
  motion.step(1/60,{dx:1,trigger:true},1);
  assert(frame.p.x>x);assert(motion.flash>0);
  assert.equal(g.p.x,x);
  for(let i=0;i<60;i++)motion.step(1/60,{dx:1},1);
  assert(frame.p.x<g.arena.walls[0].x);
  assert(!frame.arena.solid(frame.p.x,frame.p.y));
  g.tick++;g.players[0].hp=0;
  const dead=decoder.accept(snapshot(g,1));
  motion.accept(dead,1);motion.step(.04,{dx:-1},2);
  assert.equal(dead.p.x,x);assert.equal(motion.history.length,0);
});

test('overlapping polls cap concurrency, ignore stale errors, poses and duplicate effects',async()=>{
  const s=new RemoteSession(),g=range();
  const waits=[];
  s.request=async data=>{
    if(data.action==='quick')return {id:1,layout:g.arena.layout,period:50,packet:snapshot(g,0)};
    return new Promise((resolve,reject)=>waits.push({resolve,reject}));
  };
  await s.connect({action:'quick'});
  const calls=[s.poll(),s.poll(),s.poll(),s.poll()];
  assert.equal(waits.length,3);
  g.tick=3;g.emit('sound',{key:0,x:1,y:2});
  waits[2].resolve({packet:snapshot(g,3)});
  await calls[2];
  g.tick=2;
  waits[1].resolve({packet:snapshot(g,2)});
  waits[0].reject(Error('Устаревшая команда'));
  await Promise.all(calls);
  assert.equal(s.inFlight,0);
  assert.equal(s.decoder.tick,3);
  assert.equal(s.events.length,1);
  assert(Number.isFinite(s.rtt));
});

test('LAN profiles resume their own public or private seat without merging names',()=>{
  const rooms=new Rooms();
  const quick={version:PROTOCOL,action:'quick',name:'Bob',profile:'a'.repeat(48)};
  const first=rooms.handle(quick,1);
  const same=rooms.handle(quick,2);
  assert.equal(same.packet.players.length,1);
  assert.notEqual(first.token,same.token);
  const other=rooms.handle({...quick,profile:'b'.repeat(48)},3);
  assert.equal(other.packet.players.length,2);
  const privateGame=rooms.handle({...quick,action:'create',layout:Layout.empty()},4);
  const join={...quick,action:'join',code:privateGame.code,profile:'c'.repeat(48)};
  const b=rooms.handle(join,5),c=rooms.handle(join,6);
  assert.equal(b.id,c.id);assert.equal(c.packet.players.length,2);
  assert.notEqual(c.token,b.token);
});

test('release replaces pending held fire during congestion, but a quick tap survives',async()=>{
  const s=new RemoteSession(),g=range();
  s.request=async()=>({id:1,layout:g.arena.layout,period:50,packet:snapshot(g,0)});
  await s.connect({action:'quick'});
  s.inFlight=s.limit;
  const step=(trigger,dx=0)=>s.advance(.016,()=>({trigger,dx,dy:0}),()=>{});
  s.sent=command(1,{trigger:true});
  step(true,1);
  step(false);
  assert.equal(s.pending.trigger,false);
  assert.equal(s.pending.dx,0);
  s.sent=command(2,{});
  step(true);
  step(false);
  assert.equal(s.pending.trigger,true);
  s.cancelFire();
  assert.equal(s.pending.trigger,false);
  step(true,-1);
  s.clearPending();
  assert.deepEqual(s.pending,{});
});
