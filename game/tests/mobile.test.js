import test from 'node:test';
import assert from 'node:assert/strict';
import { mobileView,fitCanvas } from '../src/render/Mobile.js';
import { Controls,assistedTarget } from '../src/client/Controls.js';
import { SCREEN } from '../src/config/rules.js';

const arena={width:4200,height:2520};
test('phone rotates without stretching geometry or moving the network camera',()=>{
  const server={x:123,y:717,w:1400,h:720};
  for(const [w,h] of [[393,596],[748,393],[320,408],[430,295],[1200,850]]){
    for(const [x,y] of [[1760,1140],[40,50],[4150,2470]]){
      const p={x,y,hp:100};
      const camera=mobileView({arena,p,view:server},w,h);
      assert(Math.abs(camera.w/camera.h-w/h)<1e-8);
      assert(x>camera.x&&x<camera.x+camera.w);
      assert(y>camera.y&&y<camera.y+camera.h);
      const mouse={};
      const canvas={getBoundingClientRect:()=>({width:w,height:h,left:9,top:15})};
      Controls.prototype.aim.call({app:{canvas,scene:{mobile:true,view:camera},mouse}},
        {clientX:9+(x-camera.x)*w/camera.w,clientY:15+(y-camera.y)*h/camera.h});
      assert(Math.abs(mouse.x+camera.x-x)<1e-8);
      assert(Math.abs(mouse.y+camera.y-y-SCREEN.top)<1e-8);
    }
  }
  assert.deepEqual(server,{x:123,y:717,w:1400,h:720});
});
test('retina resolution is capped and a temporarily hidden surface is safe',()=>{
  const canvas={clientWidth:1024,clientHeight:1280};
  fitCanvas(canvas,4);
  assert(canvas.width*canvas.height<2202000);
  canvas.clientWidth=0;
  assert.equal(fitCanvas(canvas,3),null);
});
test('optional aim respects cover, weapon range, explosion radius and the visible field',()=>{
  const p={x:100,y:100},camera={x:0,y:0,w:300,h:500},wall={id:1,t:'barricade',x:140,y:100,w:10,h:20};
  const front={x:180,y:100,hp:10},side={x:100,y:245,hp:10};
  const targets=[front,side,{x:111,y:100,hp:0},{x:-1,y:100,hp:10}];
  const aim=(gun,cover=null)=>assistedTarget(p,camera,targets,gun,[wall],cover);
  assert.equal(aim({range:400}),side);
  assert.equal(assistedTarget(p,camera,targets,{range:400},[],null,Math.PI/2),side);
  assert.equal(assistedTarget(p,camera,targets,{range:400},[],null,Math.PI),null);
  assert.equal(aim({range:400},1),front);
  assert.equal(aim({range:400,icon:'saw'},1),side);
  assert.equal(aim({range:400,icon:'blade',cone:1.28},1),side);
  assert.equal(aim({range:400,icon:'pulse',cone:.8},1),side);
  assert.equal(assistedTarget(p,camera,targets,{range:400},[{...wall,t:'home'}],1),side);
  assert.equal(aim({range:120}),null);
  assert.equal(aim({range:400,radius:180}),null);
});
