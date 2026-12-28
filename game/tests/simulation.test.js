import test from 'node:test';
import assert from 'node:assert/strict';
import { Layout,stockCity } from '../src/world/layout.js';
import { Match } from '../src/simulation/Match.js';
import { guns,rareDrops } from '../src/config/weapons.js';
import { GAME } from '../src/config/rules.js';
import { enemies,wavePlan } from '../src/config/enemies.js';
import { dist } from '../src/core/math.js';

const idle={dx:0,dy:0,angle:0,distance:370,trigger:false,swap:false};
function advance(g,n,overrides={}){
  for(let i=0;i<n;i++)g.step({...idle,...overrides});
}
function range(id,extras=[]){
  const map=Layout.empty();
  map.items.push(...extras);
  const g=new Match(map,42);
  g.foes=[];g.horde.nextSpawn=60;g.packs=[];
  g.p.gun=id;g.p.ammo=id?guns[id].cap:0;
  return g;
}
function target(g,x,y=0,type='normal'){
  const z=g.horde.create(type,g.p.x+x,g.p.y+y);g.foes.push(z);return z;
}
test('every weapon consumes one round and depletes to the starter',()=>{
  assert.equal(guns.length,27);
  guns.forEach((gun,id)=>{
    const g=range(id);
    advance(g,gun.spin?36:1,{trigger:true});
    assert.equal(g.p.ammo,id?gun.cap-1:0,gun.name);
    g.p.ammo=0;assert.equal(g.combat.active(),0);
  });
});
test('fire ignites a cone, cover stops it, saw only reaches nearby targets',()=>{
  const g=range(8,[{t:'wall',x:2270,y:1260}]);
  const a=target(g,80,10),b=target(g,250),c=target(g,-40);
  advance(g,1,{trigger:true});assert(a.burn>0);assert(!b.burn&&!c.burn);
  advance(g,47);assert(a.hp<=0);
  const saw=range(9);
  const front=target(saw,65,21),next=target(saw,80,-25),far=target(saw,170);
  saw.combat.fire(0,200);assert(front.hp<=0&&next.hp<=0&&far.hp===3);
});
test('a bolt hits four distinct enemies, no repeated contact and no wall penetration',()=>{
  const g=range(10),line=[90,175,250,330,410].map(x=>target(g,x));
  advance(g,35,{trigger:true});
  assert.equal(g.score,40);assert(line[4].hp>0);
  const wall=range(10,[{t:'brick',x:2400,y:1260}]);
  const tank=target(wall,110,0,'tank'),behind=target(wall,510);
  advance(wall,1,{trigger:true});advance(wall,29);
  assert.equal(tank.hp,enemies.tank.hp-guns[10].power);
  assert.equal(behind.hp,3);
});
test('electric arc respects distance, cover and link budget',()=>{
  const g=range(11),line=[80,190,290,410,535,600].map(x=>target(g,x));
  g.combat.fire(0,200);
  assert.equal(g.score,50);assert.equal(line[5].hp,3);
  const second=range(11,[{t:'brick',x:2300,y:1260,turn:1}]);
  target(second,120);const blocked=target(second,280);
  second.combat.fire(0,300);assert.equal(blocked.hp,3);
});
test('paired guns alternate muzzles and rockets travel past the pointer',()=>{
  const g=range(12);
  g.combat.fire(0,150);const first=g.p.hand;
  g.combat.fire(0,150);assert.equal(g.p.hand,-first);
  const r=range(13),z=target(r,420);
  r.combat.fire(0,50);advance(r,12);assert(z.hp>0);
  advance(r,30);assert(z.hp<=0);assert.equal(r.grenades.length,0);
});
test('gold flees and drops exactly one rare gun, brute spawns three children after a blast',()=>{
  const g=range(1),gold=target(g,300,0,'gold');
  advance(g,6);assert(dist(gold,g.p)>300);
  g.combat.hit(gold,999);g.combat.hit(gold,999);
  assert.equal(g.loot.length,1);assert(rareDrops.includes(g.loot[0].gun));
  const brute=target(g,500,0,'brute');
  g.combat.blast(brute,175,30);advance(g,1);
  assert.equal(g.foes.filter(z=>z.type==='small').length,3);
});
test('spitter warns before firing and the acid can be dodged or blocked',()=>{
  for(const mode of ['idle','move','cover']){
    const g=range(0),z=target(g,300,0,'spitter');
    advance(g,1);assert(z.windup>0);advance(g,37);assert.equal(g.acid.length,1);
    if(mode==='cover')g.arena.walls.push({x:g.p.x+120,y:g.p.y,w:30,h:80});
    advance(g,58,{dy:mode==='move'?1:0});
    assert.equal(g.p.hp,mode==='idle'?83:100);
  }
});
test('jump commits to a location and does no contact damage before landing',()=>{
  for(const moving of [false,true]){
    const g=range(0),z=target(g,250,0,'jumper');
    advance(g,1);assert(z.windup>0);advance(g,39,{dy:+moving});
    assert(z.flight>0);assert.equal(g.p.hp,100);
    advance(g,23);assert.equal(g.p.hp,moving?100:78);
  }
});
test('old barrel chains give bonus points and blood events only once per kill',()=>{
  const g=range(0,[{t:'barrel',x:2440,y:1260},{t:'barrel',x:2570,y:1260}]);
  target(g,340);target(g,535);
  const events=g.step({...idle,trigger:true});
  assert(events.some(e=>e.kind==='blood'&&e.lethal));advance(g,16);
  assert.equal(g.score,30);assert.equal(g.combo,2);assert.equal(g.p.hp,100);
});
test('weapon exchange, ammo, armor, cargo, booster and damage overflow',()=>{
  const g=range(1),{x,y}=g.p;
  g.loot.push({x,y,gun:9,ammo:30});g.combat.exchange();
  assert.equal(g.p.gun,9);assert.equal(g.loot[0].gun,1);
  g.supplies=['armor','energy','ammo'].map(kind=>({x,y,kind,cool:0}));
  advance(g,1);assert.equal(g.p.armor,50);assert(g.p.ammo>30&&g.p.energy>0);
  g.combat.hurt(60);assert.equal(g.p.hp,90);
  advance(g,360);assert(g.cargo&&g.cargo.flight>0);
  advance(g,360);assert.equal(g.cargo.flight,0);
  Object.assign(g.p,{x:g.cargo.x,y:g.cargo.y});advance(g,1);
  assert.equal(g.p.hp,100);assert.equal(g.p.armor,50);assert.equal(g.cargo,null);
});
test('all ten waves start outside cover with the configured numbers and cycle',()=>{
  const g=new Match(stockCity,29);
  for(let i=1;i<=10;i++){
    assert.equal(g.wave,i);assert.equal(g.foes.length,wavePlan(i,g.rules).total);
    assert(g.foes.every(z=>dist(z,g.p)>=GAME.safeSpawn&&!g.arena.solid(z.x,z.y)));
    // Isolate each full quota in this cycle. Carry-over is tested with live opponents separately.
    for(const z of g.foes)if(z!==g.boss)z.hp=0;
    if(i===10){assert(g.boss);g.combat.hit(g.boss,999)}
    else g.left=0;
    advance(g,1);assert(g.resting);advance(g,600);
  }
  assert.equal(g.cycle,2);assert.equal(g.score,500);
});
test('navigation routes around cover and new enemies still respect it',()=>{
  const g=range(0,[{t:'home',x:2440,y:1260}]);
  const z=target(g,650);z.target={x:g.p.x,y:g.p.y};z.alert=15;
  for(let i=0;i<650;i++){g.horde.chase(z,1/60);assert(!g.arena.solid(z.x,z.y))}
  assert(dist(z,g.p)<70);
});
