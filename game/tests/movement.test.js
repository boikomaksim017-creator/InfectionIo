import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/Rooms.js';
import { Checkpoint } from '../server/Checkpoint.js';
import { Motion } from '../src/network/Motion.js';
import { GAME,WORLD } from '../src/config/rules.js';
import { guns } from '../src/config/weapons.js';
import { Layout } from '../src/world/layout.js';
import { Match } from '../src/simulation/Match.js';
import { command,snapshot } from '../src/network/protocol.js';
import { FrameDecoder } from '../src/network/Frame.js';

function lastRound(gun){
  const map=Layout.empty(),start=map.items[0];
  for(const [i,t] of ['med','armor','energy','ammo','ammo','ammo'].entries())
    map.items.push({t,x:start.x-500-i*100,y:start.y});
  const g=new Match(map,42,5);
  g.foes=[];g.packs=[];g.horde.nextSpawn=60;
  Object.assign(g.p,{gun,ammo:1,spin:1,hp:70,energy:2});
  return g;
}

for(const gun of [5,7]){
  test('holding fire into the pistol keeps movement finite after the last round of '+guns[gun].name,()=>{
    const g=lastRound(gun),p=g.p,{x,y}=p;
    const run=command(1,{dx:1,trigger:true});
    g.step(run);
    assert.equal(p.ammo,0);
    assert.equal(p.lastShot,gun);
    const stride=GAME.speed*GAME.boost/GAME.hz;
    assert(Math.abs(p.x-x-stride*guns[gun].mobility)<1e-8);
    let before;
    for(let i=0;i<20&&p.lastShot===gun;i++){before=p.x;g.step(run)}
    assert.equal(p.lastShot,0);
    assert.equal(p.slow,0);
    assert(Number.isFinite(p.x)&&Number.isFinite(p.y),'pistol shot at tick '+g.tick+' left '+p.x+', '+p.y);
    assert(Math.abs(p.x-before-stride)<1e-8);
    assert.equal(p.y,y);
    assert.equal(p.hp,70);
    assert.equal(p.armor,0);
    assert.equal(p.ammo,0);
    assert(g.supplies.every(s=>s.cool<=0));
    const packet=JSON.parse(JSON.stringify(snapshot(g,1)));
    const frame=new FrameDecoder(g.arena.layout).accept(packet);
    assert.equal(frame.p.x,p.x);
    assert.equal(frame.p.y,p.y);
    const released=p.x;
    g.step(command(2,{dy:1}));
    assert.equal(p.x,released);
    assert(p.y>y);
  });
}
test('firing without walking cannot collect distant health, armor or ammunition',()=>{
  const g=lastRound(5),{x,y}=g.p;
  for(let i=0;i<12;i++)g.step(command(i+1,{trigger:true}));
  const {hp,armor,ammo}=g.p;
  assert.deepEqual({hp,armor,ammo},{hp:70,armor:0,ammo:0});
  assert.equal(g.p.x,x);
  assert.equal(g.p.y,y);
});

test('invalid displacements do not move either axis or award remote supplies',()=>{
  const g=lastRound(5),{x,y}=g.p;
  for(const [dx,dy] of [[NaN,1],[1,-Infinity],[null,1]]){
    g.arena.move(g.p,dx,dy);
    assert.deepEqual([g.p.x,g.p.y],[x,y]);
  }
  g.p.x=NaN;
  g.drops.pickup(g.p);
  assert.equal(g.p.hp,70);
  assert.equal(g.p.ammo,1);
  assert.equal(g.p.armor,0);
});

test('legacy slowdown after a pistol shot has a normal stride on both sides',()=>{
  const g=lastRound(7),{p}=g;
  Object.assign(p,{ammo:0,slow:.1,lastShot:0});
  const motion=new Motion(),decoder=new FrameDecoder(g.arena.layout);
  const old=decoder.accept(snapshot(g,0)),walk=command(1,{dx:1}),x=p.x;
  motion.accept(old,0);
  motion.step(1/GAME.hz,walk,1);
  g.step(walk);
  assert.equal(p.x,x+GAME.speed*GAME.boost/GAME.hz);
  assert.equal(old.p.x,p.x);
  const invalid=snapshot(g,1);
  invalid.players[0].x=null;
  assert.equal(decoder.accept(invalid),null);
  assert.equal(decoder.tick,0);
  assert.equal(old.p.x,p.x);
  g.step(walk);
  assert.equal(decoder.accept(snapshot(g,2)).p.x,p.x);
});

test('legacy null position is recovered privately and a real corner stays playable',()=>{
  const room=new Room('Q00001',Layout.empty(),5);
  room.started=true;
  const first=room.join(0),second=room.join(0);
  const g=room.game,[a,b]=g.players;
  g.foes=[];g.packs=[];g.horde.nextSpawn=60;
  Object.assign(a,{x:NaN,y:NaN,gun:5,ammo:13,hp:73,armor:12,points:1433});
  Object.assign(b,{x:WORLD.marginX,y:WORLD.marginTop});
  g.follow();
  const saved=Checkpoint.encode(room,0);
  const {room:loaded}=Checkpoint.decode(saved);
  const p=loaded.peers.get(first.token).player,q=loaded.peers.get(second.token).player;
  const {start}=loaded.game.arena;
  assert.deepEqual([p.x,p.y],[start.x,start.y]);
  assert.deepEqual([p.gun,p.ammo,p.hp,p.armor,p.points],[5,13,73,12,1433]);
  assert.deepEqual([q.x,q.y],[WORLD.marginX,WORLD.marginTop]);
  assert.deepEqual(loaded.game.view,loaded.game.viewFor(p));
  assert.deepEqual(loaded.log.data.events.filter(e=>e.kind==='position_recovered'),
    [{kind:'position_recovered',serial:p.serial,tick:0,wave:5}]);
  assert(loaded.log.dirty);
  assert(!JSON.stringify(loaded.state(loaded.peers.get(first.token))).includes('position_recovered'));
  for(const peer of loaded.peers.values())peer.accept(command(1,{dx:1,dy:1}),1);
  loaded.step(17);
  assert(p.x>start.x&&p.y>start.y);
  assert(q.x>WORLD.marginX&&q.y>WORLD.marginTop);
  const next=Checkpoint.decode(Checkpoint.encode(loaded,17)).room;
  assert.equal(next.log.data.events.filter(e=>e.kind==='position_recovered').length,1);
});
