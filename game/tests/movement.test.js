import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME } from '../src/config/rules.js';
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
