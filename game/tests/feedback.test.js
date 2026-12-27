import test from 'node:test';
import assert from 'node:assert/strict';
import { Effects,bloodScale } from '../src/render/Effects.js';
import { Feedback,Streak } from '../src/render/Feedback.js';
import { enemies } from '../src/config/enemies.js';
import { FEEL,inks,milestones } from '../src/config/feedback.js';
import { Match } from '../src/simulation/Match.js';
import { Layout } from '../src/world/layout.js';
import { guns } from '../src/config/weapons.js';
import { GAME } from '../src/config/rules.js';
import { makeSound } from '../src/audio/Sound.js';
import { snapshot,PROTOCOL } from '../src/network/protocol.js';
import { FrameDecoder } from '../src/network/Frame.js';

function setup(light=false){
  const g=new Match(Layout.empty(),29);
  const sounds=[],pulses=[];
  const scene={inView:()=>true,ui:{prefs:{light,pulse:n=>pulses.push(n)},mode:'play',
    audio:{soundAt:k=>sounds.push(k)},session:{remote:false}}};
  const effects=scene.effects=new Effects(scene,g);
  const feedback=new Feedback(scene);
  return {effects,feedback,scene,g,sounds,pulses};
}
test('distinct size-scaled stains and landing droplets for every enemy',()=>{
  const colors=new Set();
  for(const type of Object.keys(enemies)){
    const {effects}=setup();
    effects.step([{kind:'blood',type,x:120,y:220,lethal:true,dx:1,dy:0}],0);
    const pool=effects.pools[0];
    assert.equal(pool.r,63*bloodScale(type));
    colors.add(inks[pool.tone][1]);
    assert(effects.spray.every(d=>d.tone===type));
    assert.equal(effects.parts.length,6);
    effects.step([],1);
    assert(effects.pools.length>1&&effects.pools.every(q=>q.tone===type));
    assert.equal(effects.parts.length,0);
  }
  assert.equal(colors.size,Object.keys(enemies).length);
  assert(bloodScale('small')<bloodScale('normal')&&bloodScale('tank')<bloodScale('boss'));
});
test('armor, immunity, actual loss, incoming angle and damage sources survive a network snapshot',()=>{
  for(const cause of ['contact','blast','heavy','acid','jump','slam']){
    const {g,effects}=setup();
    const p=g.addPlayer(2),source={x:p.x-100,y:p.y,dx:1,dy:0};
    p.hurt=0;p.armor=25;
    g.combat.hurt(20,p,cause,source);
    g.combat.hurt(50,p,cause,source);
    assert.equal(g.events.length,1);
    effects.step(g.events,0);
    assert.equal(effects.pools.length,0);
    assert(effects.spray.length&&effects.spray.every(d=>d.tone==='armor'&&!d.stick));
    p.hurt=0;g.events=[];g.combat.hurt(20,p,cause,source);
    const packet=JSON.parse(JSON.stringify(snapshot(g,4))),hit=packet.events[0];
    assert.equal(packet.version,PROTOCOL);
    assert.equal(new FrameDecoder(g.arena.layout).accept(packet,2).p.hp,85);
    assert.equal(hit.serial,p.serial);assert.equal(hit.loss,15);assert.equal(hit.shield,5);
    assert.equal(hit.dir,0);assert.equal(hit.cause,cause);
    effects.step(packet.events,1);
    assert.equal(effects.pools[0].tone,cause==='contact'?'cut':['acid','blast'].includes(cause)?cause:'heavy');
    if(cause==='slam')assert.equal(effects.pools.length,10);
    if(cause==='jump')assert.equal(effects.pools.length,6);
    if(cause==='acid')assert.equal(effects.pools[1].tone,'spitter');
    p.hurt=0;g.events=[];g.combat.hurt(100,p,cause,source);
    assert.equal(g.events[0].loss,85);assert.equal(g.events[0].dead,true);
  }
});
test('server ticks define personal series, including simultaneous kills and a break of exactly 3 seconds',()=>{
  const s=new Streak(),levels=[];
  for(let i=1;i<=50;i++)if(s.add(i*5,i/12))levels.push(i);
  assert.deepEqual(levels,[3,5,10,20,30,50]);assert.equal(s.title,milestones[50]);
  s.add(s.last+GAME.hz*3,10);assert.equal(s.count,1);
  const {feedback,g,sounds}=setup(),b=g.addPlayer(2),score=g.score;
  for(const player of [g.p,b,g.p,g.p]){
    const z=g.horde.create('normal',400,400);
    g.combat.hit(z,100,1,0,20,false,0,player.serial);
  }
  feedback.step(g.events,g);
  assert.equal(feedback.streak.count,3);assert.equal(feedback.streak.title,milestones[3]);
  assert.equal(g.score-score,40);assert.equal(b.kills,1);assert.equal(g.p.kills,3);
  assert.equal(sounds.filter(x=>x==='streak').length,1);
  feedback.step([{kind:'wound',serial:g.p.serial,loss:100,dead:true}],g);
  assert.equal(feedback.streak.count,0);
});
test('local prediction and its confirmed echo only emit one casing, pulse and report',()=>{
  const {g,scene,feedback,effects,sounds,pulses}=setup();
  scene.ui.session.remote=true;
  const shot={kind:'sound',owner:g.p.serial,key:2,angle:0,x:0,y:0};
  feedback.step([],g,shot);feedback.step([shot],g);
  assert.deepEqual(sounds,[2,'brass']);assert.equal(pulses.length,1);
  assert.equal(effects.parts.length,1);
  feedback.step([{kind:'blood',id:1,owner:3}],g);
  assert.equal(feedback.markerEnd,0);
  feedback.step([{kind:'blood',id:2,owner:g.p.serial,lethal:true,tick:24}],g);
  assert(feedback.kill&&feedback.markerEnd>0);
});
test('visual budgets stay bounded in a large chain reaction and do not consume match RNG',()=>{
  for(const light of [true,false]){
    const {effects,g}=setup(light),before=g.random.state(),limits=light?FEEL.light:FEEL.limit;
    effects.step(Array.from({length:120},(_,i)=>({kind:'blood',type:i?'normal':'boss',lethal:true,
      dx:1,dy:0,explosive:true,x:90,y:100})),1);
    assert(effects.parts.length<=limits.parts&&effects.spray.length<=limits.spray);
    effects.step([],1.6);assert(effects.pools.length<=limits.pools);
    effects.step([],40);assert(!effects.pools.length&&!effects.parts.length);
    assert.equal(before,g.random.state());
  }
});
test('the audio context produces distinct non-silent effects for every weapon and impact',()=>{
  const ctx={createBuffer:(c,n)=>{const a=new Float32Array(n);return {getChannelData:()=>a}}};
  const hashes=new Set();
  for(const key of [...guns.keys(),'hit','splat','shield','brass','streak','boom','motor']){
    const samples=makeSound(ctx,key).getChannelData(0);
    assert(samples.every(Number.isFinite)&&samples.some(x=>Math.abs(x)>.05));
    hashes.add(samples.slice(1,11).join(','));
  }
  assert.equal(hashes.size,guns.length+7);
});

test('actual enemy attacks and barrels tag player wounds at their source',()=>{
  for(const [type,cause] of [['normal','contact'],['tank','heavy'],['jumper','jump'],['boss','slam'],
    ['spitter','acid'],['bomber','blast'],['barrel','blast']]){
    const {g}=setup(),p=g.p;
    g.foes=[];g.packs=[];g.horde.nextSpawn=60;
    p.hurt=p.armor=0;
    const z=g.horde.create(type==='barrel'?'normal':type,p.x+20,p.y);
    if(type==='barrel')g.combat.explode({...z,live:true});
    else{
      if(type==='spitter')g.acid.push({x:p.x-5,y:p.y,dx:1,dy:0,left:300});
      else{
        g.foes.push(z);z.alert=1;z.target=p;
        if(type==='jumper'){z.flight=.001;z.aim={x:p.x,y:p.y}}
        if(type==='boss'){g.boss=z;z.windup=.001}
        if(type==='bomber')z.windup=.001;
      }
      g.step({dx:0,dy:0,angle:0});
    }
    const hit=g.events.find(e=>e.kind==='wound');
    assert.equal(hit?.cause,cause,type);
    assert.equal(hit.loss,100-p.hp);
  }
});
test('ordinary and shotgun impacts remain identical after a JSON checkpoint',()=>{
  const {g}=setup();
  for(const scatter of [false,true]){
    const z=g.horde.create('normal',g.p.x+30,g.p.y);
    g.combat.scatter=scatter;
    g.combat.hit(z,1,1,0,1,false,0,g.p.serial);
    const hit=g.events.filter(e=>e.kind==='blood').at(-1);
    assert.equal(!!hit.scatter,scatter);
    assert.deepEqual(JSON.parse(JSON.stringify(hit)),hit);
  }
});
