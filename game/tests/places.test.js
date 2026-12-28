import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from '../ci/database.js';
import { HostedRooms } from '../server/HostedRooms.js';
import { Rooms } from '../server/Rooms.js';
import { PROTOCOL } from '../src/network/protocol.js';
import { places } from '../src/config/places.js';
import { WORLD } from '../src/config/rules.js';
import { Layout,stockCity,decor,isWall } from '../src/world/layout.js';
import { expedition } from '../src/world/expedition.js';
import { Match } from '../src/simulation/Match.js';
import { MapStore } from '../src/editor/Storage.js';
import { MapDocument } from '../src/editor/Document.js';

function reachable(arena){
  const step=10,cols=arena.width/step,rows=arena.height/step;
  const seen=new Uint8Array(cols*rows);
  const index=(x,y)=>Math.round(y/step)*cols+Math.round(x/step);
  const q=[index(arena.start.x,arena.start.y)];
  seen[q[0]]=1;
  for(let i=0;i<q.length;i++){
    for(const n of [q[i]-1,q[i]+1,q[i]-cols,q[i]+cols]){
      if(seen[n])continue;
      const x=n%cols*step,y=Math.floor(n/cols)*step;
      if(x<WORLD.marginX||x>arena.width-WORLD.marginX||y<WORLD.marginTop||y>arena.height-WORLD.marginBottom)continue;
      if(!arena.solid(x,y)){seen[n]=1;q.push(n)}
    }
  }
  for(const a of arena.objects.filter(o=>!isWall(o)&&!decor(o.t))){
    assert.equal(seen[index(a.x,a.y)],1,a.t+' at '+a.x+','+a.y);
  }
}
for(const p of places)test(p.name+' • routes, kit, save format and boss wave',()=>{
  const map=expedition(p.id),copy=Layout.read(JSON.parse(JSON.stringify(map)));
  assert.deepEqual(copy,map);assert.deepEqual(map,expedition(p.id));
  assert.equal(map.name,p.name);
  assert(Object.values(map.ground).includes(p.floor));
  for(const [key] of p.kit)assert(map.items.some(o=>o.t===key),key);
  const g=new Match(map,42,10);
  assert.equal(g.wave,10);assert(g.boss);
  assert.equal(g.arena.nests.length,8);
  assert(!g.arena.solid(g.p.x,g.p.y));
  reachable(g.arena);
  for(let i=0;i<120;i++)g.step({dx:1,dy:0,aim:0,fire:true});
  assert(Number.isFinite(g.p.x)&&Number.isFinite(g.p.y));
  assert.deepEqual(copy,map);
});
test('editing a preset never replaces the stock layout',()=>{
  assert.equal(new Set(places.map(p=>p.id)).size,6);
  const s=new MapStore(),initial=s.get('rail');
  const doc=new MapDocument(initial,m=>s.add(m,false));
  doc.commit({name:'Другая станция'});
  assert.equal(s.get('rail').name,'Станция 13');assert(!s.maps.has('rail'));
  assert.equal(s.get(''),stockCity);
});
test('public arenas are isolated by location for Node and D1',async()=>{
  const db=await database();
  try{
    for(const service of [new Rooms(),new HostedRooms(db,{})]){
      const t=Date.now();
      const join=(zone,dt)=>service.handle({version:PROTOCOL,action:'quick',zone,layout:Layout.empty()},t+dt);
      const a=await join('port',0),b=await join('rail',20),c=await join(undefined,40),d=await join('port',60);
      assert.equal(a.layout.name,places[0].name);assert.equal(b.layout.name,places[1].name);
      assert.equal(c.layout.name,stockCity.name);assert.equal(new Set([a.code,b.code,c.code]).size,3);
      assert.equal(a.code,d.code);assert.equal(d.packet.players.length,2);
      await assert.rejects(async()=>join('other',80),/Неизвестная локация/);
    }
  }finally{db.close()}
});
