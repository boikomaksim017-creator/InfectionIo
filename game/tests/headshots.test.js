import { Room } from '../server/Rooms.js';
import { Checkpoint } from '../server/Checkpoint.js';
import { variation } from '../src/core/math.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/simulation/Match.js';
import { Layout } from '../src/world/layout.js';
import { guns,aimedShot } from '../src/config/weapons.js';
import { COMBAT,GAME } from '../src/config/rules.js';
import { snapshot,command } from '../src/network/protocol.js';
import { planFinish } from '../src/render/Finish.js';
import { Effects } from '../src/render/Effects.js';
import { CouchSession } from '../src/network/CouchSession.js';

function setup(weapon=0,roll=.99){
  const g=new Match(Layout.empty(),45);
  const a=g.p,b=g.addPlayer(2);
  Object.assign(a,{gun:weapon,ammo:30});
  Object.assign(b,{hurt:0,x:a.x+90,y:a.y});
  g.foes=[];g.packs=[];g.drums=[];g.events=[];
  g.random=()=>roll;
  return {g,a,b};
}
test('bullet headshots double damage at the right threshold for either team',()=>{
  for(const [roll,head] of [[0,true],[.1499,true],[.15,false],[.999,false]]){
    const {g,a,b}=setup(0,roll);
    b.armor=4;
    const z=g.horde.create('tank',a.x+190,a.y);
    g.foes=[z];
    g.combat.fire(0,300);
    assert.equal(b.armor,0);
    assert.equal(b.hp,head?92:98);
    assert.equal(z.hp,z.maxHp);
    const e=JSON.parse(JSON.stringify(snapshot(g,1))).events.find(e=>e.kind==='wound');
    assert.equal(!!e.head,head);assert(e.friendly);assert.equal(e.owner,a.serial);
    b.y+=100;
    g.combat.fire(0,300);
    assert.equal(z.hp,z.maxHp-(head?4:2));
    assert.equal(!!g.events.find(e=>e.kind==='blood').head,head);
  }
  assert(!('head' in command(1,{head:true,friendly:false})));
});
test('all 14 weapons can hurt allies without awarding points and retain the correct lethal animation',()=>{
  for(const [i,gun] of guns.entries()){
    const {g,a,b}=setup(i,.01);
    b.hp=1;g.combat.fire(0,100);
    for(let n=0;n<40;n++)g.combat.world(1/60);
    const wounds=g.events.filter(e=>e.kind==='wound'&&e.serial===b.serial);
    assert.equal(wounds.length,1,gun.name);
    const [e]=wounds;
    assert(e.dead&&e.friendly,gun.name);
    assert.equal(e.owner,a.serial);assert.equal(e.weapon,i);
    assert.equal(!!e.head,aimedShot(gun));
    const body=planFinish(e,g.arena,1,0);
    if(e.head)assert(body.pieces[1].loose);
    assert.equal(body.weapon,i);
    assert.equal(g.score+a.points+a.kills,0);
    if(!gun.radius)assert.equal(a.hp,100);
  }
});
test('one shotgun roll per target, one friendly warning and no immunity against bites',()=>{
  const {g,a,b}=setup(2);
  b.y+=200;
  const z=g.horde.create('tank',a.x+66,a.y);z.hp=70;g.foes=[z];
  let rolls=0;g.random=()=>{rolls++;return 0};
  g.combat.fire(0,200);
  assert.equal(rolls,1);
  assert.equal(z.hp,70-9*4);
  const fx=new Effects({inView:()=>true},g);
  fx.step(g.events,0);
  assert.equal(fx.popups.filter(e=>e.label).length,1);
  b.y=a.y;g.foes=[];g.events=[];
  g.combat.fire(0,200);g.combat.fire(0,200);
  assert.equal(b.hp,76);
  fx.step(g.events,.1);
  assert.equal(fx.popups.filter(e=>e.friendly).length,1);
  g.combat.hurt(10,b,'contact',z);
  assert.equal(b.hp,56);
});
test('horde contact and heavy attacks can headshot in solo, area damage cannot',()=>{
  for(const cause of ['contact','heavy','acid','jump','slam','blast']){
    for(const roll of [.099,.10]){
      const {g,a}=setup(0,roll);g.players=[a];
      const z=g.horde.create('normal',a.x+10,a.y);
      g.combat.hurt(10,a,cause,z);
      const head=roll<.10&&['contact','heavy'].includes(cause);
      assert.equal(a.hp,head?80:90);
      assert.equal(!!g.events[0].head,head);
    }
  }
});
test('spawn shield, friendly cooldown, walls, piercing and chain lightning',()=>{
  const {g,a,b}=setup();
  b.hurt=1;g.combat.fire(0,150);assert.equal(b.hp,100);
  b.hurt=0;g.combat.fire(0,150);assert.equal(b.hp,94);
  g.tick+=Math.ceil(COMBAT.allyCooldown*GAME.hz);g.combat.fire(0,150);assert.equal(b.hp,88);
  for(const id of [0,4,8,9,10,11]){
    const {g,a,b}=setup(id);
    g.arena.walls.push({x:a.x+45,y:a.y,w:10,h:100});
    g.combat.fire(0,300);for(let n=0;n<24;n++)g.combat.world(1/60);
    assert.equal(b.hp,100,guns[id].name);
  }
  for(const id of [4,10,11]){
    const {g,a,b}=setup(id);
    const z=g.horde.create('tank',a.x+190,a.y);
    z.id=b.serial;g.foes=[z];
    g.combat.fire(0,300);
    for(let n=0;n<24;n++)g.combat.world(1/60);
    assert.equal(b.hp,100-COMBAT.allyDamage[id]);assert.equal(a.hp,100);
    assert.equal(z.hp,z.maxHp-guns[id].power);
  }
});
test('both peers see the same critical wound before and after checkpoint restore',()=>{
  const room=new Room('ABC123',Layout.empty(),1);
  room.join(0,'А');room.join(0,'Б');
  const g=room.game;
  g.foes=[];g.packs=[];g.horde.nextSpawn=60;
  g.players[1].hurt=0;
  g.random=variation(2000); // First roll is below .15.
  const raw=Checkpoint.encode(room,0);
  for(const copy of [room,Checkpoint.decode(raw).room]){
    const [one,two]=copy.peers.values();
    one.accept({...command(1,{trigger:true,angle:0}),head:false,damage:999},1);
    copy.step(17);
    const read=peer=>copy.state(peer).packet.events.find(e=>e.kind==='wound');
    const e=read(one);
    assert.deepEqual(e,read(two));
    assert(e.head&&e.friendly);assert.equal(e.loss,12);
    assert.equal(copy.log.data.events.at(-1).owner,one.player.serial);
    const restored=Checkpoint.decode(Checkpoint.encode(copy,17)).room.game;
    restored.combat.fire(0,300);
    assert.equal(restored.players[1].hp,88);
  }
});
test('couch auto-fire waits when a teammate blocks the line',()=>{
  const s=new CouchSession(Layout.empty(),21,1),g=s.match,[a,b]=g.players;
  g.foes=[g.horde.create('tank',a.x-140,a.y)];
  const fire=()=>s.simulate(command(1)).some(e=>e.kind==='sound'&&e.owner===b.serial);
  assert(!fire());a.y+=110;assert(fire());
});
