import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAME } from '../src/config/rules.js';
import { healthState,ScorePulse } from '../src/render/Hud.js';
import { pickupState } from '../src/client/PickupCard.js';

test('card follows the exact exchange boundary, current equipment and life state',()=>{
  const g={p:{x:10,y:15,hp:100,gun:0},nearItem:{x:10+GAME.exchange,y:15}};
  assert.equal(pickupState(g).ready,false);
  assert.equal(pickupState(g).label,'Подойди ближе');
  g.nearItem.x-=.1;
  assert.equal(pickupState(g).label,'Взять');
  g.p.gun=1;
  assert.equal(pickupState(g).label,'Сменить');
  assert.equal(pickupState({...g,over:true}),null);
  assert.equal(pickupState({...g,nearItem:null}),null);
  g.p.hp=0;
  assert.equal(pickupState(g),null);
});
test('health warning thresholds recover after healing and clear at death',()=>{
  assert.deepEqual([51,50,31,30,16,15,0,100].map(healthState),
    ['ok','warn','warn','low','low','critical','dead','ok']);
});
test('score starts quietly, groups bursts, expires and resets on a new score or clock',()=>{
  const score=new ScorePulse(50);
  score.update(50,5);assert.equal(score.gain,0);
  score.update(60,5.1);score.update(80,5.3);
  assert.equal(score.gain,30);assert.equal(score.total,80);
  score.update(90,6);assert.equal(score.gain,10);
  score.update(90,7.2);assert.equal(score.gain,0);
  score.update(110,8);score.update(110,1);assert.equal(score.gain,0);
  score.update(120,1.1);score.update(0,1.2);assert.equal(score.gain,0);
});
