import test from 'node:test';
import assert from 'node:assert/strict';
import { Layout,stockCity,catalog } from '../src/world/layout.js';
import { highlands } from '../src/world/Region.js';
import { Match } from '../src/simulation/Match.js';
import { GAME,SUPPLY,FRONT } from '../src/config/rules.js';
import { COOP } from '../src/config/coop.js';
import { wavePlan } from '../src/config/enemies.js';
import { dist,visible } from '../src/core/math.js';
import { snapshot } from '../src/network/protocol.js';
import { Checkpoint } from '../server/Checkpoint.js';
import { Room } from '../server/Rooms.js';

function advance(g,ticks){
  for(let i=0;i<ticks;i++)g.stepTeam({});
}

test('one shared death drop retains the exact ammo through revival and another pickup',()=>{
  for(const ammo of [0,19]){
    const g=new Match(Layout.empty(),56),p=g.p,q=g.addPlayer(2);
    g.foes=[];
    Object.assign(p,{gun:5,ammo});
    const {x,y}=p;
    g.combat.hurt(200,p);g.combat.hurt(200,p);
    const packet=snapshot(g,0);
    assert.deepEqual(packet.frame.loot,[{x,y,gun:5,ammo}]);
    assert.equal(packet.events.find(e=>e.dead).held,ammo?5:0);
    assert.equal(p.gun,0);
    advance(g,COOP.respawn*GAME.hz);
    assert.equal(p.hp,GAME.health);
    assert.equal(p.gun,0);
    assert.equal(g.loot.length,1);
    Object.assign(q,{x,y});
    g.combat.exchange(q);
    assert.equal(q.gun,5);assert.equal(q.ammo,ammo);
    assert.equal(g.loot.length,0);
  }
});
test('starter and axe never drop, rare loot never evicts a recovered weapon',()=>{
  for(const [skin,gun] of [[0,0],[1001,27]]){
    const g=new Match(Layout.empty());
    Object.assign(g.p,{skin,gun});
    g.combat.hurt(500);assert.deepEqual(g.loot,[]);
  }
  const g=new Match(Layout.empty());
  const p=g.p;
  Object.assign(p,{gun:2,ammo:7});
  g.loot=Array.from({length:GAME.limitLoot-1},(_,x)=>({x,y:200,gun:1,ammo:8}));
  const gold=()=>g.horde.onDeath(g.horde.create('gold',400,400));
  gold();g.combat.hurt(200,p);gold();
  assert.equal(g.loot.length,GAME.limitLoot);
  assert.deepEqual(g.loot.at(-1),{x:p.x,y:p.y,gun:2,ammo:7});
});

test('most non-starter loot moves, remains clear and is deterministic without editing the map',()=>{
  const before=structuredClone(stockCity);
  const a=new Match(stockCity,123),b=new Match(stockCity,123),c=new Match(stockCity,456);
  assert.deepEqual(stockCity,before);
  assert.deepEqual(a.loot,b.loot);assert.deepEqual(a.supplies,b.supplies);
  assert.notDeepEqual(a.loot,c.loot);assert.notDeepEqual(a.supplies,c.supplies);
  for(const group of [a.loot,a.supplies]){
    const origins=before.items.filter(o=>group===a.loot?catalog[o.t].gun:['med','ammo','armor','energy'].includes(o.t));
    assert.equal(group.length,origins.length);
    let movable=0,moved=0;
    for(const [i,item] of group.entries()){
      const src=origins[i];
      if(dist(src,a.p)<=SUPPLY.starterRadius){assert.equal(dist(src,item),0);continue}
      movable++;
      if(!dist(item,src))continue;
      moved++;
      assert(!a.arena.solid(item.x,item.y));
      assert([...a.loot,...a.supplies].every(b=>b===item||dist(item,b)>=SUPPLY.spacing));
    }
    assert.equal(moved,Math.round(movable*.75));
  }
});
test('per-item cooldowns use game seconds and cannot refill under a waiting player',()=>{
  const g=new Match(Layout.empty(),781);
  const {x,y}=g.p;
  Object.assign(g.p,{gun:1,ammo:1,hp:3});
  const times={med:120,ammo:60,armor:90,energy:75};
  g.supplies=Object.keys(times).map(kind=>({kind,x,y,cool:0}));
  g.drops.collect(1/GAME.hz);
  for(const b of g.supplies)assert.equal(b.cool,times[b.kind]);
  for(let tick=1;tick<=120*GAME.hz;tick++){
    g.drops.collect(1/GAME.hz);
    for(const b of g.supplies){
      assert.equal(b.cool>0,tick<times[b.kind]*GAME.hz);
      if(!b.cool)assert(dist(g.p,b)>=SUPPLY.playerGap);
    }
  }
  assert.equal(g.p.hp,38);
  assert.equal(GAME.dropInterval,100);
});

test('a single distant front approaches the old position, never follows a fleeing player blindly',()=>{
  for(const seed of [1,59,101]){
    const g=new Match(Layout.empty(),seed,8),p=g.p;
    const {x,y}=p;
    const lead=g.foes[0],dx=lead.x-x,dy=lead.y-y;
    assert.equal(g.foes.length,wavePlan(8,g.rules).total);
    assert(g.foes.every(z=>(z.x-x)*dx+(z.y-y)*dy>0&&!visible(g.view,z.x,z.y,FRONT.margin)));
    p.x-=Math.sign(dx)*740;p.y-=Math.sign(dy)*450;
    advance(g,1);
    for(const z of g.foes)if(z.type!=='gold')assert.deepEqual(z.target,{x,y});
  }
});
test('the whole front respects every living player and ignores nests in their view',()=>{
  const map=Layout.empty(3);
  map.items.push({t:'nest',x:340,y:660});
  const g=new Match(map,184);
  const partner=g.addPlayer(2);
  Object.assign(partner,{x:340,y:660});
  g.foes=[];g.finish(false);g.horde.begin();
  assert.equal(g.foes.length,wavePlan(2,g.rules).total);
  for(const z of g.foes)for(const p of g.players){
    assert(dist(z,p)>=GAME.safeSpawn);
    assert(!visible(g.viewFor(p),z.x,z.y,FRONT.margin));
  }
});

test('supplies stay in their regional settlement after repeated refreshes',()=>{
  const g=new Match(highlands(80),15);
  const homes=g.arena.objects.filter(o=>['med','ammo','energy','armor'].includes(o.t));
  for(let turn=0;turn<3;turn++){
    for(const [index,b] of g.supplies.entries()){
      assert(dist(b,homes[index])<=SUPPLY.localRange);
      assert(!g.arena.solid(b.x,b.y));
      b.cool=.001;
    }
    g.drops.collect(1/GAME.hz);
  }
});

test('a cleared wave stays clear and wounded survivors fight during rest, then join the next wave',()=>{
  const g=new Match(Layout.empty(),11),p=g.p;
  for(const z of g.foes)g.combat.hit(z,999);
  advance(g,12*GAME.hz);assert.equal(g.foes.length,0);
  const z=g.horde.create('normal',p.x+20,p.y);
  z.hp=1;g.foes.push(z);g.left=0;
  advance(g,1);
  assert(g.resting&&p.hp<GAME.health);assert.equal(g.foes[0],z);
  p.hurt=20;
  advance(g,GAME.rest*GAME.hz);
  assert.equal(g.wave,2);assert.equal(g.foes[0],z);assert.equal(z.hp,1);
  assert.equal(g.foes.length,wavePlan(2,g.rules).total+1);
  assert(g.foes.slice(1).every(a=>dist(a,p)>=GAME.safeSpawn));
});
test('overlapping waves stay bounded and a timed-out boss leaves survivors intact',()=>{
  const g=new Match(Layout.empty(),22);
  for(let wave=2;wave<=10;wave++){
    const survivors=g.foes.slice();
    g.finish(false);g.horde.begin();
    assert(g.foes.length<=GAME.maxCount);
    assert(survivors.every(z=>g.foes.includes(z)));
  }
  const boss=g.boss;assert(boss);
  const count=g.foes.length;
  g.finish(false);assert(!g.foes.includes(boss));assert.equal(g.foes.length,count-1);
});
test('a saturated map can launch another attack without teleporting or cloning survivors',()=>{
  const g=new Match(Layout.empty(),440);
  const idle=Array.from({length:GAME.maxCount},(_,i)=>{
    const z=g.horde.create('normal',g.p.x+(i%2?1000:-1000),g.p.y+i);
    z.hp=1;return z;
  });
  const points=idle.map(({x,y,hp,id})=>({x,y,hp,id}));
  g.foes=idle.slice();g.finish(false);g.horde.begin();
  const active=g.foes.filter(z=>z.marching);
  assert(active.length>0&&active.length<=g.horde.plan.total);
  assert(active.every(z=>z.x===active[0].x));
  assert.deepEqual(g.foes.map(({x,y,hp,id})=>({x,y,hp,id})),points);
});
test('server restores the same loot, moving front and future supply rolls for both players',()=>{
  const r=new Room('ABC123',stockCity,1);
  r.join(0,'А');r.join(0,'Б');
  const g=r.game;
  g.supplies[0].cool=.05;
  Object.assign(g.p,{gun:3,ammo:8});
  g.combat.hurt(200);
  const clone=Checkpoint.decode(Checkpoint.encode(r,0)).room.game;
  for(const game of [g,clone])advance(game,8);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot(g,1))),JSON.parse(JSON.stringify(snapshot(clone,1))));
  assert.equal(g.random.state(),clone.random.state());
});
