import test from 'node:test';
import assert from 'node:assert/strict';
import { choices,encodeSuit,outfit,skinId,skins } from '../src/config/skins.js';
import { guns } from '../src/config/weapons.js';
import { Layout,stockCity } from '../src/world/layout.js';
import { Match } from '../src/simulation/Match.js';
import { GAME } from '../src/config/rules.js';
import { Room } from '../server/Rooms.js';
import { Checkpoint } from '../server/Checkpoint.js';
import { FrameDecoder } from '../src/network/Frame.js';

test('wardrobe preserves all sixteen fields including the last colour, across JSON and reconnect',()=>{
  const parts=Object.fromEntries(choices.map(c=>[c.key,c.values.length-1]));
  const id=encodeSuit(parts);
  assert(Number.isSafeInteger(id));assert.equal(skinId(id+1),0);
  assert.deepEqual(outfit(JSON.parse(JSON.stringify(id))),parts);
  for(const i of skins.keys())assert.deepEqual(outfit(encodeSuit(outfit(i))),outfit(i));
  for(const opt of choices){
    const changed={...parts,[opt.key]:0};
    assert.deepEqual(outfit(encodeSuit(changed)),changed);
    assert.throws(()=>encodeSuit({...parts,[opt.key]:opt.values.length}));
  }
  const map=Layout.empty(),r=new Room('ABC123',map,1);
  r.join(0,'А',null,id);
  const peer=r.join(0,'Б',null,7);
  const view=new FrameDecoder(map).accept(JSON.parse(JSON.stringify(peer.packet)));
  assert.equal(view.players[0].skin,id);
  assert.equal(Checkpoint.decode(Checkpoint.encode(r,0),{}).room.game.players[0].skin,id);
});
function range(gun){
  const g=new Match(Layout.empty(),53);
  g.foes=[];g.packs=[];g.drums=[];
  Object.assign(g.p,{gun,ammo:guns[gun].cap});
  return g;
}
function target(g,x,y=0){
  const z=g.horde.create('tank',g.p.x+x,g.p.y+y);g.foes.push(z);return z;
}
function next(g,n){for(let i=0;i<n;i++)g.combat.world(1/GAME.hz)}
test('stock city carries every pickup and the editor format preserves their numeric ids',()=>{
  const ids=new Set(new Match(stockCity).loot.map(o=>o.gun));
  assert.deepEqual(ids,new Set(guns.map((_,i)=>i).slice(1)));
});
test('second barrel starts a timed reload, held fire resumes without input and uses one shell',()=>{
  const g=range(14),fire={angle:0,distance:250,trigger:true};
  const run=n=>{for(let i=0;i<n;i++)g.combat.step(1/GAME.hz,fire)};
  run(15);assert(g.p.reload>0);assert.equal(g.p.ammo,26);
  run(38);assert.equal(g.p.ammo,26);run(15);assert.equal(g.p.ammo,25);
});
test('disk remembers individual hits and keeps travelling, laser marks all seven targets',()=>{
  const d=range(17),a=target(d,93),b=target(d,241);
  d.combat.fire(0,20);next(d,12);
  assert.equal(a.hp,16);assert.equal(b.hp,22);next(d,28);assert.equal(b.hp,16);
  const g=range(16),line=Array.from({length:8},(_,i)=>target(g,80+i*85));
  g.combat.fire(0,400);assert(g.fx.some(f=>f.laser));
  assert(line.slice(0,7).every(z=>z.hp<22));assert.equal(line[7].hp,22);
});
test('mine arms, ignores the owner, can be disarmed by a pulse or triggered by the horde',()=>{
  for(const disarm of [true,false]){
    const g=range(20);g.combat.fire(0,50);next(g,45);
    assert.equal(g.grenades.length,1);assert.equal(g.p.hp,100);
    if(disarm){g.p.gun=23;g.combat.fire(0,200)}
    const z=target(g,100);next(g,2);
    assert.equal(g.grenades.length,0);assert.equal(z.hp,disarm?22:6);
  }
});
test('gas cloud deals repeated damage with clear sight, then expires, frag fuse delays impact',()=>{
  const g=range(19),z=target(g,300);g.combat.fire(0,290);next(g,32);
  assert.equal(z.hp,20);next(g,30);assert.equal(z.hp,18);
  next(g,260);assert.equal(g.grenades.length,0);
  const f=range(24),t=target(f,300);f.combat.fire(0,300);next(f,29);
  assert.equal(t.hp,22);next(f,24);assert.equal(t.hp,9);
});
