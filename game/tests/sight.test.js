import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlands } from '../src/world/Region.js';
import { Arena } from '../src/world/Arena.js';
import { Layout } from '../src/world/layout.js';
import { Match } from '../src/simulation/Match.js';
import { Survival } from '../src/simulation/Survival.js';
import { visibleSurvivor,eyes } from '../src/simulation/Vision.js';
import { AI,GAME } from '../src/config/rules.js';
import { STRUCTURES,SIGHT } from '../src/config/survival.js';
import { COVER } from '../src/config/coop.js';
import { guns } from '../src/config/weapons.js';
import { command } from '../src/network/protocol.js';

const map=highlands(80),dt=1/GAME.hz;
function base(type='normal',kind='hatch'){
  const g=new Match(map,741),w=new Survival(g),p=g.p;
  w.enter(p);w.next=Infinity;
  w.action(p,{task:'track.camp'});
  const camp=w.view(p).to;
  p.x=camp.x;p.y=camp.y;p.bag={wood:8,scrap:3};
  w.action(p,{task:'build.'+kind+'.0',angle:Math.PI/2});
  const b=w.base.all[0];assert(b,p.notice);
  p.x=b.x;p.y=b.y-85;
  const z=g.horde.create(type,b.x,b.y+48);
  Object.assign(z,{heading:-Math.PI/2,born:0,roam:120});
  g.foes=[z];
  const toggle=()=>w.action(p,{task:'service'});
  const advance=frames=>{for(let i=0;i<frames;i++)g.step(command(g.tick+1))};
  return {g,w,p,b,z,toggle,advance};
}
test('two eye rays respect sight range, rear blind spot, corners, dead players and a narrow slit',()=>{
  const arena=new Arena(Layout.empty(2)),z={x:400,y:400,heading:0,type:'normal'};
  const g={arena,players:[]},p={x:504,y:400,hp:100};
  g.players=[{x:395,y:400,hp:100},{x:401,y:400,hp:0},{x:410,y:460,hp:100},p];
  assert.equal(visibleSurvivor(g,z),p);
  const a=eyes(z);
  const block=(y,h)=>({x:454,y,w:1,h,t:'wall'});
  arena.walls=[block(397,3)];
  assert(!arena.clear(a.left,p));assert(arena.clear(a.right,p));
  assert.equal(visibleSurvivor(g,z),p);
  arena.walls.push(block(403,3));assert.equal(visibleSurvivor(g,z),null);
  arena.walls=[block(381,15),block(419,15)];assert.equal(visibleSurvivor(g,z),p);
  p.x=z.x+SIGHT.range+1;assert.equal(visibleSurvivor(g,z),null);
  z.heading=Math.PI;assert.equal(visibleSurvivor(g,z),g.players[0]);
});
test('a silent survivor behind a closed door or wall never authorizes a breach',()=>{
  for(const kind of ['hatch','door','timber']){
    const {b,g,z,p,advance}=base('normal',kind);
    assert(!g.arena.clear(z,p));advance(2*GAME.hz);
    assert.equal(b.hp,STRUCTURES[kind].hp);assert(!z.target&&!z.sees);
    assert.equal(p.hp,100);
  }
});
test('close the door and move silently: the search stays at the last sighting and expires',()=>{
  const {p,z,b,toggle,advance}=base();
  toggle();assert(b.open);
  advance(1);assert(z.sees);const seen={x:p.x,y:p.y};
  toggle();assert(!b.open);
  p.x+=48;advance(2);
  assert(!z.sees);assert.deepEqual(z.target,seen);assert.equal(z.cue,'sight');
  // Keep the sentry on this side of the door while testing the memory timer.
  z.speed=0;advance(AI.alertSeconds*GAME.hz+2);
  assert(!z.target);assert.equal(b.hp,STRUCTURES.hatch.hp);
});
test('a gunshot permits a timed strike only toward its fixed source, never the moving shooter',()=>{
  const {g,w,z,p,b,advance}=base();
  const origin={x:p.x,y:p.y};
  g.combat.fire(-Math.PI/2,120,p);p.x+=65;
  advance(1);assert.equal(z.cue,'shot');assert(!z.sees);
  assert.deepEqual(z.target,origin);assert.equal(b.hp,STRUCTURES.hatch.hp-COVER.damage);
  const saved=JSON.parse(JSON.stringify(w.save()));
  const restored=new Match(map),other=new Survival(restored,saved);
  other.enter(restored.p,structuredClone(p));
  assert.deepEqual(restored.foes[0].target,origin);
  assert.equal(restored.foes[0].cue,'shot');
  advance(AI.soundMemory*GAME.hz+1);
  assert(!z.target);const hp=b.hp;assert(hp>0);
  advance(GAME.hz*2);assert.equal(b.hp,hp);
  delete saved.foes[0].cue;
  const legacy=new Match(map);new Survival(legacy,saved);
  assert(!legacy.foes[0].target);
});
test('only shots within hearing range give a position, not harvesting, melee or incidental blasts',()=>{
  const {g,z,p,b,advance}=base();
  g.horde.noise(p,1000);
  g.combat.blast({x:p.x,y:p.y},10,1);
  p.gun=18;p.ammo=10;g.combat.fire(-Math.PI/2,100,p);
  assert(!z.target);advance(1);assert.equal(b.hp,STRUCTURES.hatch.hp);
  p.gun=p.ammo=0;p.y=z.y-guns[0].noise-1;
  g.combat.fire(-Math.PI/2,100,p);assert(!z.target);
  p.y+=2;g.combat.fire(-Math.PI/2,100,p);
  assert.equal(z.cue,'shot');assert.deepEqual(z.target,{x:p.x,y:p.y});
});
test('a nearby hidden player cannot mask a visible teammate or steal their pursuit',()=>{
  const {g,w,z,p,advance}=base();
  z.heading=0;const q=g.addPlayer(2);w.enter(q);
  q.x=z.x+175;q.y=z.y;
  // Face diagonally so both candidates fall inside the cone.
  z.heading=-Math.PI/4;
  assert.equal(visibleSurvivor(g,z),q);
  advance(1);assert(z.sees);assert.deepEqual(z.target,{x:q.x,y:q.y});
  assert.notEqual(z.target.x,p.x);
  q.hp=0;g.horde.chase(z,dt);assert(!z.sees);assert.equal(z.target.x,q.x);
});
test('a closing door cancels a spitter wind-up and sound alone cannot start a spit',()=>{
  const {g,p,b,z,toggle,advance}=base('spitter');
  toggle();advance(1);assert(z.windup>0);
  toggle();assert(!b.open);advance(1);assert(!z.windup&&!z.aim);
  g.combat.fire(-Math.PI/2,100,p);advance(GAME.hz);
  assert.equal(g.acid.length,0);assert(!z.windup);assert.equal(p.hp,100);
});
test('a shot behind a walker turns it around, but contact still requires sight',()=>{
  const {g,z,p,b,toggle,advance}=base();
  toggle();assert(b.open);z.heading=Math.PI/2;
  p.y=z.y-22;advance(1);
  assert(!z.sees);assert.equal(p.hp,100);
  g.combat.fire(-Math.PI/2,120,p);advance(1);
  assert(!z.sees);assert.equal(p.hp,100);
  advance(1);assert(z.sees);assert(p.hp<100);
});
test('a crowd of 100 hidden survivors cannot pull 120 walkers through a closed door',()=>{
  const {g,b,p,toggle}=base();
  const players=Array.from({length:100},(_,i)=>({...p,hp:100,x:b.x+2+i%10*3,y:b.y-46-Math.floor(i/10)*4}));
  const walkers=Array.from({length:120},(_,i)=>({x:b.x-2-i%12*3,y:b.y+45+Math.floor(i/12)*4,heading:-Math.PI/2,type:'normal'}));
  const view={arena:g.arena,players};
  const start=performance.now();
  for(const z of walkers)assert.equal(visibleSurvivor(view,z),null);
  const elapsed=performance.now()-start;
  const times=[];
  for(let i=0;i<15;i++){
    const before=performance.now();
    for(const z of walkers)assert.equal(visibleSurvivor(view,z),null);
    times.push(performance.now()-before);
  }
  times.sort((a,b)=>a-b);
  toggle();assert(b.open);
  for(const z of walkers)assert.equal(visibleSurvivor(view,z),players[0]);
  console.log('SIGHT 120 walkers x 100 hidden players, first pass',elapsed.toFixed(2),'ms, subsequent median',times[7].toFixed(2),'ms');
});
