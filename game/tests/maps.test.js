import test from 'node:test';
import assert from 'node:assert/strict';
import { Layout,footprint,stockCity } from '../src/world/layout.js';
import { MapDocument } from '../src/editor/Document.js';
import { Match } from '../src/simulation/Match.js';
import { CITY } from '../src/config/city.js';
import { command,snapshot } from '../src/network/protocol.js';
import { LocalSession } from '../src/network/LocalSession.js';

test('legacy JSON including nonstandard city footprints migrates without changing IDs',()=>{
  const old={...CITY,items:CITY.items.filter(o=>!/^gun(8|9|1[0-3])$/.test(o.t))};
  const migrated=Layout.read(JSON.parse(JSON.stringify(old)));
  assert.equal(migrated.version,3);assert.equal(migrated.items.length,303);
  assert.deepEqual(Layout.read(migrated),migrated);
});
test('reject invalid coordinates, unknown catalog entries, missing starts and unsafe sizes',()=>{
  const a=Layout.empty();
  for(const bad of [{version:42},{items:[]},{items:a.items.concat(a.items)},{size:99},
    {items:a.items.concat({x:100,y:100,t:'__proto__'})},{ground:{999999:'sand'}},
    {items:a.items.concat({x:1,y:100,t:'home'})},{items:a.items.concat({x:120,y:220,t:'wall',turn:5})},
    {settings:{waves:2,count:100000,bossEvery:1,bossHp:30}}]){
    assert.throws(()=>Layout.read({...a,...bad}));
  }
});
test('brush interpolation, undo, redo and resize preserve world positions',()=>{
  const doc=new MapDocument(Layout.empty(2)),ground={};
  doc.stroke(ground,{x:10,y:95},{x:302,y:95},'water',0);
  assert.equal(Object.keys(ground).length,5);
  doc.commit({ground});doc.history(true);assert.deepEqual(doc.map.ground,{});
  doc.history(false);assert.equal(doc.map.ground[40],'water');
  doc.resize(4);assert.equal(doc.map.ground[80],'water');
  assert.equal(doc.put({t:'home',x:4000,y:1300}),'');
  assert.throws(()=>doc.resize(2));doc.history(true);doc.resize(2);
  assert.equal(doc.map.ground[40],'water');
});
test('cover rotates and scales in physics, breaks on hit, restores on restart',()=>{
  const doc=new MapDocument(Layout.empty());
  const fence={t:'fence',x:2340,y:1260,turn:1,scale:1.5};
  assert.deepEqual(footprint(fence),{w:28.5,h:126});
  assert.equal(doc.put(fence),'');
  assert(doc.put({t:'med',x:2340,y:1350}));
  const g=new Match(doc.map);g.foes=[];
  assert(g.arena.solid(2340,1350));
  for(let i=0;i<7;i++)g.combat.fire(0,500);
  assert(!g.arena.solid(2340,1350));
  assert(new Match(doc.map).arena.solid(2340,1350));
});
test('nests, custom waves, population and boss settings survive serialization',()=>{
  for(const size of [2,3,4]){
    const m=Layout.empty(size);m.settings={waves:4,count:22,bossEvery:2,bossHp:265};
    m.items.push({t:'nest',x:340,y:660});
    const g=new Match(JSON.parse(JSON.stringify(m)),5,2);
    assert.equal(g.foes.length,22);assert.equal(g.boss.x,340);assert.equal(g.boss.hp,265);
    assert.equal(g.rules.waves,4);
    m.settings.bossEvery=0;
    const noBoss=new Match(m,3,4);
    assert(!noBoss.boss);assert.equal(noBoss.foes[0].x,340);
  }
});
test('fixed steps replay identically across frame rates with independent worlds',()=>{
  const a=new LocalSession(stockCity,951,9),b=new LocalSession(stockCity,951,9);
  const read=()=>({dx:.5,trigger:true,angle:.5,distance:300});
  for(let i=0;i<60;i++)a.advance(1/30,read,()=>{});
  for(let i=0;i<240;i++)b.advance(1/120,read,()=>{});
  assert.equal(a.ack,120);assert.deepEqual(a.snapshot(),b.snapshot());
  assert.doesNotThrow(()=>JSON.stringify(a.snapshot()));
  const copy=snapshot(a.match,a.ack);copy.players[0].hp=0;
  assert(a.match.p.hp>0);
  assert.throws(()=>a.submit(command(120)));
  assert.throws(()=>a.submit({...command(121),version:999}));
  assert.equal(command(1,{dx:9}).dx,1);assert.equal(command(1,{dy:Infinity}).dy,0);
});
import { FrameDecoder } from '../src/network/Frame.js';
test('wire projection reconstructs a renderable frame without a simulation instance',()=>{
  const s=new LocalSession(stockCity,26,10);
  const decoder=new FrameDecoder(stockCity);
  s.submit(command(1,{trigger:true,angle:.5,distance:250}));
  const wire=JSON.parse(JSON.stringify(s.snapshot())),frame=decoder.accept(wire);
  assert.equal(frame.boss.id,s.frame().boss.id);
  assert.deepEqual(frame.view,s.frame().view);
  assert.equal(frame.activeGun,s.frame().activeGun);
  assert.equal(frame.arena.walls.length,s.frame().arena.walls.length);
  assert.equal(decoder.accept(wire),null);
  assert(!('combat' in frame));
});
import { lagoon } from '../src/world/lagoon.js';
import { placement } from '../src/world/layout.js';
import { readFileSync } from 'node:fs';
test('example is editable and matches the supplied JSON, with all new guns at spawn',()=>{
  const m=lagoon();
  assert.deepEqual(m,JSON.parse(readFileSync(new URL('../examples/Lagoon.json',import.meta.url))));
  for(const item of m.items)assert.equal(placement(m,item,item),'');
  const g=new Match(m,900,8);
  assert.deepEqual(g.loot.map(a=>a.gun),[8,9,10,11,12,13]);
  for(const key of ['brute','jumper','spitter','gold'])assert(g.foes.some(z=>z.type===key));
  assert(g.foes.some(z=>z.target));
});
