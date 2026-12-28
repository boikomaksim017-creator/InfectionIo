import test from 'node:test';
import assert from 'node:assert/strict';
import { guns } from '../src/config/weapons.js';
import { finishes } from '../src/config/finishes.js';
import { planFinish,pose } from '../src/render/Finish.js';
import { Effects } from '../src/render/Effects.js';
import { Match } from '../src/simulation/Match.js';
import { Layout } from '../src/world/layout.js';
import { PROTOCOL,snapshot } from '../src/network/protocol.js';

function setup(weapon,hp=1){
  const g=new Match(Layout.empty(),196);
  g.foes=[];g.packs=[];g.drums=[];g.events=[];
  const z=g.horde.create('normal',g.p.x+80,g.p.y);
  z.hp=hp;g.foes.push(z);
  Object.assign(g.p,{gun:weapon,ammo:1});
  g.combat.fire(0,100);
  g.p.gun=0;
  for(let i=0;i<80;i++)g.combat.world(1/60);
  return g;
}
test('all fatal weapons survive delayed impact, ammunition depletion and network serialization',()=>{
  for(const [weapon,gun] of guns.entries()){
    const g=setup(weapon);
    const packet=JSON.parse(JSON.stringify(snapshot(g,1)));
    assert.equal(packet.version,PROTOCOL);
    const deaths=packet.events.filter(e=>e.kind==='blood'&&e.lethal);
    assert.equal(deaths.length,1,gun.name);
    assert.equal(deaths[0].weapon,weapon,gun.name);
    assert.equal(deaths[0].owner,g.p.serial);
    const before=g.random.state(),b=planFinish(deaths[0],g.arena,1,0);
    assert.equal(b.kind,finishes[weapon].kind);
    assert.deepEqual(b,planFinish(g.events.find(e=>e.kind==='blood'&&e.lethal),g.arena,1,0));
    assert.equal(g.random.state(),before);
  }
  const fire=setup(8,3);
  assert.equal(fire.events.find(e=>e.lethal).weapon,8);
});
test('three distinct trajectories per cause, both projections, with bounded fragments',()=>{
  const arena={width:400,height:500,walls:[{x:170,y:220,w:10,h:210}]};
  for(const weapon of Object.keys(finishes)){
    const shots=new Set();
    for(let i=0;i<3;i++){
      const b=planFinish({weapon,x:85,y:235,dx:1,dy:0,type:'normal'},arena,1,0,false,i);
      for(const f of b.pieces){
        assert(b.x+f.dx<=153.01);assert(b.x+f.dx>=0);
        for(const iso of [true,false])for(const t of [0,.15,.45,.6,.87,1.3,2]){
          const p=pose(b,f,t,iso);
          assert([p.x,p.y,p.angle,p.squish,p.twist].every(Number.isFinite));
        }
      }
      shots.add(JSON.stringify([b.mask,pose(b,b.pieces[0],.4,true).twist]));
    }
    assert.equal(shots.size,3,weapon);
  }
});
test('lethal wounds carry the real blast or attack and preserve outfit and dropped weapon',()=>{
  for(const weapon of ['barrel','bomber',6,13,'jump','slam','acid','heavy','contact']){
    const g=new Match(Layout.empty(),32);
    Object.assign(g.p,{skin:3,gun:4,ammo:9,hp:3,hurt:0});
    const cause=finishes[weapon].kind==='boom'?'blast':weapon;
    g.combat.hurt(100,g.p,cause,{type:weapon,x:g.p.x-10,y:g.p.y,dx:1,dy:0});
    const wound=g.events.find(e=>e.kind==='wound');
    assert.equal(wound.weapon,weapon);
    assert.equal(wound.skin,3);assert.equal(wound.held,4);
    const fx=new Effects({inView:()=>true},g);
    fx.step([wound],1);fx.step([],1,.08);
    assert.equal(fx.bodies[0].kind,finishes[weapon].kind);
    assert.equal(fx.finishClock,1.08);assert.equal(g.tick,0);
    fx.step([],6);assert.equal(fx.bodies.length,0);
  }
});
