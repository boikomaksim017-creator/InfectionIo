import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlands } from '../src/world/Region.js';
import { Survival } from '../src/simulation/Survival.js';
import { Match } from '../src/simulation/Match.js';
import { LIFE,LAND,plan,DESTINATIONS } from '../src/config/survival.js';
import { dist } from '../src/core/math.js';
import { GAME } from '../src/config/rules.js';
import { command,PROTOCOL } from '../src/network/protocol.js';
import { FrameDecoder } from '../src/network/Frame.js';
import { Rooms,Peer } from '../server/Rooms.js';

const map=highlands(80);
test('a later pointer move cannot redirect a pending build or repeat it',()=>{
  const peer=new Peer({id:1},0);
  peer.accept(command(1,{task:'build.timber.1',angle:1.75,distance:208}),1);
  peer.accept(command(2,{angle:0,distance:53,dy:1}),2);
  const a=peer.consume(3);
  assert.equal(a.task,'build.timber.1');assert.equal(a.angle,1.75);
  assert.equal(a.distance,208);assert.equal(a.dy,1);
  const next=peer.consume(4);assert(!next.task);assert.equal(next.angle,0);
});
function setup(data){
  const g=new Match(map,1313),w=new Survival(g,data),p=g.p;
  w.enter(p);w.next=1e6;
  return {g,w,p,e:w.expeditions,act:(task,angle=0,distance=0)=>w.action(p,{task,angle,distance})};
}
function stand(g,e,p,a){
  for(const [x,y] of [[1,0],[0,1],[-1,0],[0,-1]]){
    p.x=a.x+79*x;p.y=a.y+79*y;
    if(!g.arena.solid(p.x,p.y)&&e.target(p)?.id===a.id)return true;
  }
  return false;
}
test('trees and outcrops are local, finite, shared, saved and regrow away from camp',()=>{
  for(const kind of ['wood','stone']){
    const {g,w,p,e,act}=setup(),start=g.arena.start;
    const a=e.live.find(o=>o.kind===kind&&dist(start,o)<800&&stand(g,e,p,o));
    assert(a,kind);
    p.bag={wood:48};act('harvest');assert(!e.state.has(a.id));
    p.bag={};
    for(let i=1;i<=3;i++){
      g.clock=i;act('harvest');act('harvest');
      assert.equal(p.bag[kind],LAND[kind]*i);
    }
    assert(!g.arena.solid(a.x,a.y));
    const next=setup(JSON.parse(JSON.stringify(w.save())));
    assert(!next.g.arena.solid(a.x,a.y));
    next.p.x=a.x;next.p.y=a.y;
    next.g.clock=LAND.regen+6;next.e.update();assert(!next.g.arena.solid(a.x,a.y));
    Object.assign(next.p,{x:start.x,y:start.y+850});
    next.g.clock+=LIFE.restockDelay+1;next.e.update();assert(next.g.arena.solid(a.x,a.y));
  }
});
test('existing map spruce can be chopped by a peer and the other client loses its collider',()=>{
  const rooms=new Rooms(),host=rooms.handle({version:PROTOCOL,action:'survival',profile:'a'.repeat(48)},1);
  const r=rooms.list.get(host.code),g=r.game,p=g.p,e=g.survival.expeditions;
  const guest=r.join(2,'Гость','b'.repeat(48)),peer=r.peers.get(guest.token);
  const a=e.raw.find(t=>stand(g,e,p,t));assert(a);
  peer.player.x=p.x;peer.player.y=p.y;e.update();
  const dec=new FrameDecoder(map),frame=()=>dec.accept(JSON.parse(JSON.stringify(r.state(peer).packet)),guest.id);
  assert(frame().arena.solid(a.x,a.y));
  for(let i=0;i<3;i++){g.clock=i+1;g.tick=(i+1)*GAME.hz;e.harvest(p)}
  const f=frame();assert(f.arena.objects[a.id].felled);assert(!f.arena.solid(a.x,a.y));
  assert.equal(peer.player.bag.wood,LIFE.start.wood);
  assert(!command(1,{task:'harvest.wood'}).task);
});
test('flush wall, doorway, right angle, passage safety, rotation and restoration',()=>{
  const {p,w,g,act}=setup(),a=g.arena;
  const u=a.start.x,v=a.start.y;
  act('track.camp');
  const origin=w.view(p).to;
  assert(origin&&origin.x===u&&origin.y===v+LAND.clearing);
  assert(!a.solid(origin.x,origin.y,340));
  assert(!w.nodes.some(o=>dist(o,origin)<420));
  const {x,y}=origin;p.bag={wood:32,stone:10};
  p.x=x-84;p.y=y+128;act('build.timber.0',-Math.PI/2,128);
  p.x=x+84;act('build.hatch.0',-Math.PI/2,128);
  const [left,door]=w.base.all;assert(door,p.notice);
  assert.equal(left.x+left.w,door.x-door.w);assert.equal(left.y,door.y);
  p.x=door.x+68+134;p.y=door.y+100;
  act('build.rock.1',Math.PI,134);
  const right=w.base.all[2];assert(right,p.notice);
  assert.equal(right.y-right.h,door.y+door.h);
  assert.equal(right.x+right.w,door.x+door.w);
  p.x=door.x;p.y=door.y+80;
  assert(!a.clear(p,{x:p.x,y:p.y-150}));
  act('service');assert(door.open);assert(a.clear(p,{x:p.x,y:p.y-150}));
  p.y=door.y;act('service');assert(door.open);
  p.y+=80;act('service');assert(!door.open);
  const next=setup(JSON.parse(JSON.stringify(w.save())));
  assert(next.g.arena.solid(door.x,door.y));
  assert(dist(p,plan(p,'timber',0,0,[],999999))<350);
});
test('a complete ten-section base closes with an exact one-panel opening',()=>{
  const {p,w,g,act}=setup();act('track.camp');const {x,y}=w.view(p).to;
  p.x=x;p.y=y;p.bag={wood:40};
  const add=(dx,dy,k='timber',turn=0)=>{
    const n=w.base.all.length;
    act('build.'+k+'.'+turn,Math.atan2(dy,dx),Math.hypot(dx,dy));
    assert.equal(w.base.all.length,n+1,p.notice+' '+dx+' '+dy);
    const b=w.base.all.at(-1);assert.deepEqual([b.x-x,b.y-y],[dx,dy]);
  };
  add(0,-168);add(168,-168);add(-168,-168);
  for(const s of [-1,1]){add(236*s,-68,'timber',1);add(236*s,100,'timber',1)}
  add(-168,200);add(168,200);add(0,200,'hatch');
  for(let i=0;i<360;i++){
    const a=i*Math.PI/180;
    assert(!g.arena.clear(p,{x:p.x+400*Math.cos(a),y:p.y+400*Math.sin(a)}));
  }
  p.y+=112;act('service');assert(g.arena.clear(p,{x,y:y+310}));
  assert.equal(p.bag.wood,1);
});
test('military expedition, complete perimeter, guarded weapons, exit and depletion',()=>{
  const {g,w,p,e,act}=setup();
  for(const key of Object.keys(DESTINATIONS)){
    act('track.'+key);
    const q=w.view(p).to;assert(q&&dist(p,q)<11000,key);
  }
  act('track.fort');const target=w.view(p).to;
  const a=e.places.find(o=>o.x===target.x&&o.y===target.y);
  const initial=g.loot.length;
  p.x=a.x;p.y=a.y+2210;e.update();
  const guards=g.foes.filter(o=>o.post===a.id);
  assert.equal(guards.length,24);assert(guards.every(o=>dist(p,o)>LAND.avoid));
  assert(g.loot.length>=initial+3);
  assert.equal(w.nodes.filter(o=>o.post===a.id).length,5);
  p.y=a.y+401;
  assert(g.arena.solid(a.x,a.y+330));act('passage');assert(!g.arena.solid(a.x,a.y+330));
  p.y=a.y+330;act('passage');assert(a.open);
  g.foes=[];e.update();assert(a.ready>g.clock);
  const n=g.loot.length;
  p.x+=4400;e.update();p.x-=4400;e.update();
  assert.equal(g.loot.length,n);
  assert(!g.foes.some(o=>o.post===a.id));
  const next=setup(JSON.parse(JSON.stringify(w.save())));
  assert.equal(next.g.loot.length,n);
  assert(next.e.places.find(o=>o.id===a.id).open);
  console.log('OUTPOST sites',e.places.length,'guards',guards.length,'near resources',e.live.filter(o=>dist(p,o)<1200).length);
});
test('old survival saves attach the new landscape without spending materials',()=>{
  const {w,g,p,act}=setup();act('build.chest.0');assert.equal(p.bag.wood,1);
  const data=JSON.parse(JSON.stringify(w.save()));delete data.explored;
  const next=setup(data);assert.equal(next.w.base.all.length,1);
  assert(next.e.places.length>100);assert.equal(next.g.arena.layout.version,g.arena.layout.version);
});
