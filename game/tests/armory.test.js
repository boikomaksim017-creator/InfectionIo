import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlands } from '../src/world/Region.js';
import { Match } from '../src/simulation/Match.js';
import { Survival } from '../src/simulation/Survival.js';
import { LIFE,STRUCTURES,loadout } from '../src/config/survival.js';
import { command,PROTOCOL } from '../src/network/protocol.js';
import { Rooms,Room } from '../server/Rooms.js';

const map=highlands(80),copy=o=>JSON.parse(JSON.stringify(o));
function setup(data,hero){
  const g=new Match(map,741),w=new Survival(g,data),p=g.p;
  w.enter(p,hero);
  return {g,w,p,act:(task,angle=0)=>w.action(p,{task,angle})};
}
function give(g,p,gun,ammo,load=0){
  const item={x:p.x,y:p.y,gun,ammo,load};
  g.loot.push(item);g.combat.exchange(p);
  return item;
}
function build(f,kind){
  const {w,g,p,act}=f;act('track.camp');const {x,y}=w.view(p).to;
  p.x=x;p.y=y;act('build.'+kind+'.0');
  const b=w.base.all[0];assert(b,p.notice);
  p.x=b.x-(STRUCTURES[kind].wall?0:85);p.y=b.y-(STRUCTURES[kind].wall?85:0);
  assert.equal(w.nearBlock(p),b);
  assert(!g.arena.solid(p.x,p.y));return b;
}
test('four portable weapons retain their own ammunition, full belts refuse loot, pistol is permanent',()=>{
  const {p,w,g,act}=setup();
  give(g,p,1,39);give(g,p,1,0);give(g,p,14,7,1);give(g,p,5,183);
  assert.equal(p.gun,1);assert.equal(p.ammo,39);
  const fifth=give(g,p,7,93);
  assert(g.loot.includes(fifth));assert.equal(p.ammo,39);
  const racks=loadout(p);assert.equal(new Set(racks.map(a=>a.uid)).size,4);
  act('equip.'+racks[2].uid);
  assert.equal(p.gun,14);assert.equal(p.load,1);
  act('equip.0');assert.equal(p.gun,0);assert(loadout(p).every(Boolean));
  act('equip.'+racks[1].uid);assert.equal(p.ammo,0);
  act('use.rounds');assert(p.ammo>0);const ammo=p.ammo;
  act('equip.'+racks[0].uid);assert.equal(p.ammo,39);
  const back=setup(copy(w.save()),copy(p));
  assert.equal(loadout(back.p)[1].ammo,ammo);assert.equal(back.p.ammo,39);
  const n=back.g.loot.length;
  back.act('discard.'+racks[0].uid);back.act('discard.'+racks[0].uid);
  assert.equal(back.g.loot.length,n+1);assert.equal(back.g.loot.at(-1).ammo,39);
  assert.equal(back.p.gun,0);
  assert(!command(1,{task:'draw.1.0'}).task);
  assert(!command(1,{task:'equip.-2'}).task);
  assert(!command(1,{task:'stash.2.-1.9'}).task);
});
test('reordering occupied or empty slots keeps the active gun and never restarts its reload',()=>{
  const {p,g,act}=setup();
  give(g,p,1,39,2);give(g,p,5,183);const [a,b]=loadout(p);
  p.reload=.67;
  const move=(item,to)=>act('move.'+item.uid+'.'+to);
  move(a,2);move(a,2);
  assert.deepEqual(loadout(p),[b,a,null,null]);assert.equal(p.slot,2);
  move(b,2);
  assert.deepEqual(loadout(p),[a,b,null,null]);assert.equal(p.slot,1);
  move(a,4);
  assert.deepEqual(loadout(p),[null,b,null,a]);assert.equal(p.slot,4);
  assert.equal(p.reload,.67);assert.equal(p.load,2);
  for(const key of ['0','5','a','01','-1','1.2'])assert(!command(1,{task:'move.'+a.uid+'.'+key}).task);
  move({uid:9999},1);assert.deepEqual(loadout(p),[null,b,null,a]);
  act('equip.0');move(b,4);
  assert.equal(p.slot,0);assert.deepEqual(loadout(p),[null,a,null,b]);
});
test('box and warehouse have separate limits, save item identities and spill contents on destruction',()=>{
  for(const kind of ['box','chest']){
    const f=setup(),{g,p,w,act}=f,b=build(f,kind),def=STRUCTURES[kind];
    b.store.wood=def.capacity-1;p.bag={wood:3};
    act('put.wood');assert.equal(p.bag.wood,2);assert.equal(b.store.wood,def.capacity);
    act('getOne.wood');assert.equal(p.bag.wood,3);
    const deposit=()=>{
      give(g,p,1,21);
      const uid=p.heldId;act('stash.'+uid+'.'+b.id);return uid;
    };
    for(let i=0;i<def.rack;i++)deposit();
    assert.equal(b.rack.length,def.rack);const uid=deposit();assert.equal(p.heldId,uid);
    act('salvage');assert(b.hp>0);
    const data=copy(w.save()),back=setup(data,copy(p));
    assert.deepEqual(back.w.base.all[0].rack,b.rack);
    assert.equal(back.w.armory.serial,uid);
    assert(!('rack' in w.view(p).blocks[0]));
    assert.equal(w.view(p).block.rack.length,def.rack);
    g.combat.damageCover(b,500);w.base.clean();assert.equal(w.bags.length,1);
    assert.equal(w.bags[0].arms.length,def.rack);
    act('take');assert.equal(loadout(p).filter(Boolean).length,4);
    assert.equal(w.bags[0].arms.length,def.rack-3);
    assert.equal(w.bags[0].bag.wood,def.capacity-1-45);
  }
});
test('death drops the equipped gun once and preserves every spare in a recoverable bag',()=>{
  const {g,w,p,act}=setup();p.bag={};
  give(g,p,2,7);give(g,p,1,24);const before=g.loot.length,xy={x:p.x,y:p.y};
  p.hurt=0;g.combat.hurt(999,p,'contact');
  for(let i=0;i<311;i++)g.step(command(i+1));
  assert(p.hp>0);assert.equal(g.loot.length,before+1);
  assert.equal(g.loot.at(-1).ammo,7);assert.equal(w.bags[0].arms[0].ammo,24);
  Object.assign(p,xy);act('take');assert.equal(w.bags.length,0);
  assert.equal(loadout(p)[0].ammo,24);
});
test('two survivors cannot withdraw one gun twice or access storage at a distance',()=>{
  const rooms=new Rooms(),a='a'.repeat(48),b='b'.repeat(48);
  const host=rooms.handle({version:PROTOCOL,action:'survival',profile:a},10);
  const r=rooms.list.get(host.code),g=r.game,p=g.p,w=g.survival;
  const act=task=>w.action(p,{task,angle:0});
  const box=build({g,p,w,act},'box');give(g,p,5,102);
  const id=p.heldId;act('stash.'+id+'.'+box.id);
  const packet=r.join(11,'второй',b),other=r.peers.get(packet.token).player;
  const task='draw.'+id+'.'+box.id;
  other.x=p.x-750;other.y=p.y;w.action(other,{task});
  assert.equal(box.rack.length,1);assert.equal(w.view(other).block,null);
  other.x=p.x;other.y=p.y;
  w.action(other,{task});act(task);assert(!box.rack.length);
  assert.equal(loadout(other)[0].ammo,102);assert(!loadout(p).some(Boolean));
  const view=r.state(r.peers.get(host.token)).packet;
  assert(!view.frame.roster.some(a=>'arms' in a));
  assert(!view.frame.survival.blocks.some(b=>'rack' in b));
  const saved=copy(r.saveWorld()),back=new Room(host.code,map,1,saved);
  const hero=back.join(51,'второй',b).packet.players[0];
  assert.equal(loadout(hero)[0].uid,id);
});
test('old warehouse and equipped gun migrate without losing resources or ammunition',()=>{
  const f=setup(),b=build(f,'chest');b.store={stone:23};const saved=copy(f.w.save());
  delete saved.weaponSerial;delete saved.blocks[0].rack;
  const hero=copy(f.p);delete hero.heldId;delete hero.slot;delete hero.arms;
  hero.gun=1;hero.ammo=19;
  const back=setup(saved,hero);assert.equal(loadout(back.p)[0].ammo,19);
  assert.equal(back.w.base.all[0].store.stone,23);assert.deepEqual(back.w.base.all[0].rack,[]);
});
test('a solid wall stops the shot, low cover grants the shoot-over privilege',()=>{
  for(const kind of ['timber','rock','steel','low']){
    const f=setup(),{g,p}=f;p.bag={wood:10,stone:10,scrap:10};
    const b=build(f,kind);
    p.x=b.x;p.y=b.y-54;
    const pass=g.arena.coverAt(p)?.id;
    const shot=g.arena.trace(p,0,1,140,0,pass);
    if(kind==='low'){assert.equal(pass,b.id);assert(!shot.wall)}
    else{assert.equal(pass,undefined);assert.equal(shot.wall,b)}
  }
});
