import test from 'node:test';
import assert from 'node:assert/strict';
import { Layout,dimensions } from '../src/world/layout.js';
import { highlands } from '../src/world/Region.js';
import { MapView } from '../src/editor/View.js';
import { MapDocument } from '../src/editor/Document.js';
import { Match } from '../src/simulation/Match.js';
import { Room } from '../server/Rooms.js';
import { FrameDecoder } from '../src/network/Frame.js';
import { Checkpoint } from '../server/Checkpoint.js';
import { WORLD,REGION } from '../src/config/rules.js';

for(const size of [20,40,80])test('region round trip and camera at '+size/10+' km',()=>{
  const map=highlands(size),dims=dimensions(size);
  assert.equal(map.version,4);
  assert.equal(dims.width,4200*size);assert.equal(dims.height,dims.width);
  assert.equal(map.tiles.filter(t=>t==='block').length,12);
  assert.equal(map.items.filter(o=>o.t==='start').length,1);
  assert(map.items.length>300);
  const json=JSON.stringify(map);
  assert(Buffer.byteLength(json)<WORLD.maxBytes);
  assert.deepEqual(Layout.read(JSON.parse(json)),map);
  for(const iso of [true,false]){
    const v=new MapView({width:2100,height:1260},dims,iso);
    for(const x of [70,dims.width-70])for(const y of [70,dims.height-70]){
      v.fit();const p=v.screen({x,y});
      assert(p.x>=0&&p.x<=2100&&p.y>=0&&p.y<=1260);
      v.focus(v.point(p.x,p.y));
      assert(v.unit>.5);
      assert(Math.abs(v.x-x)<.001&&Math.abs(v.y-y)<.001);
    }
  }
});
test('district and detail brushes, history, size bounds and far terrain',()=>{
  const d=new MapDocument(Layout.empty(40)),a={x:1,y:1},b={x:167999,y:167999};
  const tiles=d.map.tiles.slice();d.stroke(tiles,a,b,'water',0,true);d.commit({tiles});
  assert.equal(tiles.filter(t=>t==='water').length,40);
  d.history(true);assert.equal(d.map.tiles[0],'grass');d.history(false);
  const ground={};d.stroke(ground,b,b,'snow',0);d.commit({ground});d.resize(80);
  assert.equal(d.map.tiles[39*80+39],'water');
  assert.equal(d.map.ground[2399*4800+2399],'snow');
  assert.throws(()=>d.resize(4));
  assert.throws(()=>Layout.read({...d.map,version:3}));
  assert.throws(()=>Layout.read({...d.map,ground:{23040000:'grass'}}));
  assert.throws(()=>Layout.read({...d.map,items:[{t:'start',x:336001,y:180000}]}));
  assert.equal(d.put({t:'home',x:300000,y:310000,turn:0,scale:1}),'');
  assert.throws(()=>d.resize(20));
  const g=new Match(d.map);
  assert(g.arena.solid(300000,310000));
  assert(!g.arena.clear({x:299650,y:310000},{x:300300,y:310000}));
});
test('regional horde, boss, local cargo and two clients beyond 16-bit coordinates',()=>{
  const m=highlands(80),t=performance.now(),g=new Match(m,53,10);
  assert(g.boss);assert.equal(g.arena.sites.length,0);
  assert(g.p.x>160000&&g.p.y>160000);
  const cargo=g.drops.dispatch();assert(cargo);
  assert(Math.hypot(cargo.x-g.p.x,cargo.y-g.p.y)<REGION.nearSites*1.5);
  for(let i=0;i<120;i++)g.stepTeam({1:{dx:1,dy:0,angle:0,trigger:true}});
  console.log('REGION 8 km '+m.items.length+' objects '+g.foes.length+' enemies, 120 ticks with setup '+Math.round(performance.now()-t)+' ms');
  assert(g.foes.length>1);
  assert(g.foes.every(z=>Math.hypot(z.x-g.p.x,z.y-g.p.y)<REGION.retireRadius));
  const r=new Room('ABC123',m,1);r.join(0,'А');const b=r.join(0,'Б');
  const f=new FrameDecoder(m).accept(JSON.parse(JSON.stringify(b.packet)));
  assert.equal(f.players.length,2);assert.equal(f.p.x,r.game.p.x);
  const restored=Checkpoint.decode(Checkpoint.encode(r,0),{}).room.game;
  assert.equal(restored.p.x,r.game.p.x);
  assert.deepEqual(restored.arena.layout.tiles,m.tiles);
});
