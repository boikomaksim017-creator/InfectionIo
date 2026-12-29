import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlands } from '../src/world/Region.js';
import { Match } from '../src/simulation/Match.js';
import { Survival } from '../src/simulation/Survival.js';
import { Rooms,Room } from '../server/Rooms.js';
import { PROTOCOL,command } from '../src/network/protocol.js';
import { mapView,mapPoint } from '../src/render/FieldMap.js';
import { readProgress,writeProgress,progressSummary } from '../src/client/SaveSlot.js';
const map=highlands(80),copy=o=>JSON.parse(JSON.stringify(o));
function setup(old){
  const g=new Match(map,741),w=new Survival(g,old?.world),p=g.p;
  w.enter(p,old?.hero);
  return {g,w,p,act:task=>w.action(p,{task})};
}
test('world selection uses actual dimensions and clamps every zoom level at the edge',()=>{
  const size=336000;
  for(const zoom of [1,2,64,256]){
    const v=mapView(size,{x:-20,y:size+5},zoom);
    assert.deepEqual(mapPoint(v,-2,2,size),{x:0,y:size-1});
    assert.deepEqual(mapPoint(v,.5,.5,size),{x:Math.round(size/(2*zoom)),y:Math.round(size-size/(2*zoom))});
  }
  assert.deepEqual(mapPoint(mapView(size,{x:0,y:size},256),.5,.5,size),{x:656,y:335344});
});
test('a base pin survives death separately from a bed, other routes and old saves',()=>{
  const {p,w,g,act}=setup(),start={x:p.x,y:p.y};
  act('pin');assert.deepEqual(p.basePin,start);assert.equal(p.guide,'base');
  act('track.wood');assert.deepEqual(p.basePin,start);
  act('pin.207300.215380');const target={x:207300,y:215380};
  assert.deepEqual(p.basePin,target);assert.equal(w.view(p).to.x,target.x);
  for(const bad of ['pin.0','pin.-3.2','pin.1.1.1','pin.4.a','pin.3.1e4','pin.00.4'])assert(!command(1,{task:bad}).task);
  act('pin.336000.0');assert.deepEqual(p.basePin,target);
  g.combat.hurt(999,p,'contact');
  for(let i=1;i<=311;i++)g.step(command(i));
  assert(p.hp>0);assert.equal(p.home,0);assert(Math.abs(p.x-start.x)<700);assert.deepEqual(p.basePin,target);
  act('track.base');assert.equal(w.view(p).to.y,target.y);
  const old=copy({hero:p,world:w.save()});delete old.hero.basePin;old.hero.guide='nearest';
  assert.equal(setup(old).p.basePin,null);
  act('unpin');assert.equal(p.guide,'nearest');assert.equal(p.basePin,null);
});
test('the room retains each private pin after a restart without exposing it in roster',()=>{
  const rooms=new Rooms(),a='a'.repeat(48),b='b'.repeat(48);
  const h=rooms.handle({version:PROTOCOL,action:'survival',profile:a},10);
  const room=rooms.list.get(h.code),owner=room.peers.get(h.token);
  owner.accept(command(1,{task:'pin.12413.17171'}),12);room.step(30);
  const guest=room.join(31,'Гость',b),target={x:12413,y:17171};
  assert.equal(guest.packet.players[0].basePin,null);
  assert(!guest.packet.frame.roster.some(row=>'basePin' in row));
  assert.deepEqual(room.state(owner).packet.players[0].basePin,target);
  const back=new Room(h.code,map,1,copy(room.saveWorld()));
  assert.deepEqual(back.join(50,'Хозяин',a).packet.players[0].basePin,target);
});
test('manual solo slot keeps hero, world and timestamp together and preserves the previous save on errors',()=>{
  const {g,p,act}=setup(),s={match:g},old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  let raw;
  try{
    const mock={getItem:()=>raw,setItem:(key,r)=>{assert.equal(key,'infection-long-v1');raw=r}};
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:mock});
    act('build.chest.0');act('pin');p.bag.stone=9;
    writeProgress(s);const saved=readProgress();assert(progressSummary(saved).includes('День 1'));
    const back=setup(saved);assert.deepEqual(back.p.basePin,p.basePin);
    assert.equal(back.w.base.all[0].kind,'chest');assert.equal(back.p.bag.stone,9);
    const previous=raw;mock.setItem=()=>{throw Error('quota')};
    assert.throws(()=>writeProgress(s),/quota/);assert.equal(raw,previous);
    raw='{';assert.throws(()=>readProgress(),/Не удалось/);assert.equal(raw,'{');
  }finally{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage}
});
