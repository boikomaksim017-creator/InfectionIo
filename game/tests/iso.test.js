import test from 'node:test';
import assert from 'node:assert/strict';
import { project,inverse,azimuth,camera,offset,worldControls } from '../src/render/iso/Projection.js';
import { sets } from '../src/render/iso/Pack.js';
import { assistedTarget } from '../src/client/Controls.js';

test('city pack has distinct sheet IDs and numbered variants',()=>{
  assert.equal(new Set(sets.map(a=>a[0])).size,sets.length);
  assert.equal(sets.reduce((n,a)=>n+a[2],0),512);
});
test('isometric aim and walk directions round trip for all quadrants and analog magnitudes',()=>{
  for(let i=0;i<64;i++){
    const a=i*Math.PI/32,x=Math.cos(a)*.67,y=Math.sin(a)*.67;
    const pos=project(x,y),q=inverse(pos.x,pos.y);
    assert(Math.hypot(q.x-x,q.y-y)<1e-10);
    const v=worldControls({dx:x,dy:y});
    assert(Math.abs(Math.hypot(v.dx,v.dy)-.67)<1e-10);
    assert(Math.cos(azimuth(Math.atan2(v.dy,v.dx))-a)>.999999);
  }
  const diagonal=worldControls({dx:1,dy:1});
  assert(Math.abs(Math.hypot(diagonal.dx,diagonal.dy)-1)<1e-10);
  assert(Math.abs(azimuth(Math.atan2(diagonal.dy,diagonal.dx))-Math.PI/4)<1e-10);
  assert.deepEqual(worldControls({dx:0,dy:0}),{dx:0,dy:0});
});
test('shared view keeps both survivors in frame and assisted fire checks the projected angle',()=>{
  const p={x:100,y:100,hp:1},b={x:1300,y:620,hp:1},view={w:1400,h:720};
  const shared=camera({players:[p,b],p},view,true);
  for(const a of [p,b]){
    const q=offset(shared,a);
    assert(q.x>=80&&q.x<=1320&&q.y>=90&&q.y<=630);
  }
  const screen=o=>offset(camera({players:[p],p},view,false),o);
  const target={x:200,y:0,hp:2},wrong={x:165,y:100,hp:2};
  assert.equal(assistedTarget(p,view,[wrong,target],{range:350},[],null,0,screen),target);
});
