import test from 'node:test';
import assert from 'node:assert/strict';
import { Motion } from '../src/network/Motion.js';
import { Effects } from '../src/render/Effects.js';
import { GAME } from '../src/config/rules.js';

test('a late tick cannot rewind presentation time or add lasting prediction drift',()=>{
  const frame=tick=>({clock:tick/GAME.hz,p:{hp:0}});
  const motion=new Motion();
  motion.accept(frame(0),0);
  for(let i=0;i<9;i++)motion.step(.05,{},0);
  const ahead=motion.frame.clock;
  assert(ahead>.4);
  motion.accept(frame(1),0);
  assert.equal(motion.frame.clock,ahead);
  motion.step(.016,{},0);
  assert.equal(motion.frame.clock,ahead);
  motion.accept(frame(55),0);
  assert.equal(motion.frame.clock,55/GAME.hz);
  motion.step(.016,{},0);
  assert.equal(motion.frame.clock,55/GAME.hz+.016);
  const next=new Motion();
  next.accept(frame(0),0);
  assert.equal(next.frame.clock,0);
});

test('fresh stains and rewards survive delayed time samples and expire normally',()=>{
  const radii=[],labels=[];
  const c={save(){},restore(){},beginPath(){},rect(){},clip(){},translate(){},scale(){},rotate(){},
    strokeText(){},fillText(text,x,y){labels.push(y)}};
  const painter={c,inView:()=>true,oval(x,y,w,h){radii.push(w,h)}};
  const effects=new Effects(painter,{arena:{width:500,height:500}});
  effects.step([{kind:'reward',x:100,y:100,value:20}],1);
  effects.addPool(100,100,5,0,10);
  for(const time of [.55,NaN,.8]){
    effects.step([],time);
    effects.drawStains();
    effects.drawRewards();
    assert.equal(effects.clock,1);
  }
  assert.equal(radii.length,12);
  assert(radii.every(r=>Number.isFinite(r)&&r>0));
  assert.deepEqual(labels,[58,58,58]);
  effects.step([],11);
  assert.equal(effects.pools.length,0);
  assert.equal(effects.popups.length,0);
});
