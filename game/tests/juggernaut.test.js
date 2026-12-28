import test from 'node:test';
import assert from 'node:assert/strict';
import { healthState } from '../src/render/Hud.js';
import { Match } from '../src/simulation/Match.js';
import { Layout } from '../src/world/layout.js';
import { startKit } from '../src/config/classes.js';
import { guns,rareDrops } from '../src/config/weapons.js';
import { Rooms,Room } from '../server/Rooms.js';
import { Checkpoint } from '../server/Checkpoint.js';
import { PROTOCOL,snapshot } from '../src/network/protocol.js';

function setup(){
  const g=new Match(Layout.empty(),196);
  g.foes=[];g.packs=[];g.drums=[];g.events=[];
  g.p.skin=1001;startKit(g.p);
  return g;
}
test('Juggernaut commits on tap, hits a wide arc after windup and repeats every 72 ticks',()=>{
  const g=setup(),p=g.p;
  for(const [x,y] of [[90,0],[45,90],[-70,0],[160,0]]){
    const z=g.horde.create('normal',p.x+x,p.y+y);
    z.hp=40;g.foes.push(z);
  }
  const advance=trigger=>g.combat.step(1/60,{trigger,angle:0},p);
  advance(true);
  assert.equal(snapshot(g,1).players[0].wind,.35);
  for(let i=0;i<20;i++)advance(false);
  assert.equal(g.foes[0].hp,40);
  advance(false);
  assert.deepEqual(g.foes.map(z=>z.hp),[24,24,40,40]);
  for(let i=0;i<71;i++)advance(true);
  assert.equal(g.foes[0].hp,24);
  advance(true);assert.equal(g.foes[0].hp,8);
  assert.equal(p.ammo,0);assert.equal(g.combat.active(),27);
});
test('Juggernaut kit survives pickups, healing and respawn without leaking to ordinary loot',()=>{
  const g=setup(),p=g.p,{x,y}=p;
  g.loot=[{x,y,gun:3,ammo:90}];g.combat.exchange();
  assert.equal(g.loot.length,1);assert.equal(g.combat.near(),undefined);
  assert.equal(p.gun,27);assert(!guns[27]&&!rareDrops.includes(27));
  assert.equal(healthState(45,p),'low');
  assert.equal(healthState(45),'warn');
  p.hp=145;g.supplies=[{x,y,kind:'ammo',cool:0},{x,y,kind:'med',cool:0}];
  g.drops.pickup(p);
  assert.equal(p.hp,150);assert.equal(g.supplies[0].cool,0);
  p.wind=.3;p.hp=0;g.spawnPlayer(p);
  assert.deepEqual([p.wind,p.hp,p.gun,p.ammo],[0,150,27,0]);
});
test('Juggernaut has a larger hit radius and axe respects cover and friendly fire',()=>{
  const g=setup(),p=g.p,q=g.addPlayer(2);
  Object.assign(q,{x:p.x+80,y:p.y+23,hurt:0});
  const hits=()=>g.combat.trace(p,1,0,180,null,p.serial).hits.length;
  assert.equal(hits(),0);q.skin=1002;startKit(q);assert.equal(hits(),1);
  q.y=p.y+28;assert.equal(hits(),0);
  const old=g.arena.trace;
  g.arena.trace=()=>({limit:40,wall:{hp:0}});
  g.combat.fire(0,100);assert.equal(q.hp,150);
  g.arena.trace=old;
  g.combat.fire(0,100);assert.equal(q.hp,130);
});
test('ordinary join preserves the existing loadout and ammo',()=>{
  const r=new Room('Q00001',Layout.empty(),5);
  Object.assign(r.game.p,{gun:5,ammo:1,hp:79});
  r.join(0,'Runner',null,4);
  assert.deepEqual([r.game.p.gun,r.game.p.ammo,r.game.p.hp],[5,1,79]);
});
test('Juggernaut server kit cannot change class or heal on reconnect after checkpoint',()=>{
  const rooms=new Rooms(),profile='b'.repeat(48);
  const a=rooms.handle({version:PROTOCOL,action:'create',layout:Layout.empty(),profile,skin:1001},0);
  const b=rooms.handle({version:PROTOCOL,action:'join',code:a.code,skin:1003},0);
  assert.deepEqual(b.packet.players.map(p=>[p.skin,p.hp,p.activeGun]),[[1001,150,27],[0,100,0]]);
  const r=rooms.list.get(a.code);
  r.game.p.hp=61;r.game.p.wind=.2;
  const copy=Checkpoint.decode(Checkpoint.encode(r,0),{}).room;
  const p=copy.join(1,'Max',profile,5).packet.players[0];
  assert.deepEqual([p.skin,p.hp,p.activeGun,p.wind],[1001,61,27,.2]);
  const q=copy.join(2,'Max',profile,1002).packet.players[0];
  assert.deepEqual([q.skin,q.hp,q.activeGun],[1002,61,27]);
});
