import { Controls } from '../src/client/Controls.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameApp } from '../src/client/GameApp.js';

// Headless controller contract. Pixel output and CSS require a separate visual pass.
test('menu → brush → test match → pause → editor → stock city → restart',()=>{
  const html=readFileSync(new URL('../ui/index.html',import.meta.url),'utf8');
  const noop=()=>{};
  const ctx=new Proxy({getImageData:()=>({data:[0,0,0,255]}),scale:(x,y)=>assert(Number.isFinite(x)&&Number.isFinite(y)),createRadialGradient:()=>({addColorStop:noop})},{get:(target,k)=>target[k]??noop});
  const el=()=>({
    dataset:{},options:[],value:'',classList:{toggle:noop},style:{},setAttribute:noop,
    add(o){this.options.push(o)},replaceChildren(...args){this.options=args},
    append(...args){this.options.push(...args)},blur:noop,click(){this.onclick?.({target:this})},
    getContext:()=>ctx,setPointerCapture:noop,getBoundingClientRect:()=>({left:0,top:0,width:2100,height:1260})
  });
  const elements=new Map([['h1',el()],['section',el()]]);
  for(const [,id] of html.matchAll(/\bid="([^"]+)"/g)){
    assert(!elements.has('#'+id));elements.set('#'+id,el());
  }
  const get=id=>elements.get('#'+id);
  get('startWave').options=Array.from({length:10},(_,i)=>({textContent:String(i+1)}));
  get('badgeSkin').width=get('badgeSkin').height=100;
  get('plan').width=2100;get('plan').height=1260;
  Object.assign(globalThis,{
    document:{querySelector:q=>{assert(elements.has(q),q);return elements.get(q)},createElement:el,querySelectorAll:()=>[]},
    window:{},localStorage:{getItem:()=>null,setItem:noop},requestAnimationFrame:noop,confirm:()=>true,
    Option:class{constructor(label,value){this.textContent=label;this.value=value}}
  });
  const app=new GameApp(el(),{});
  assert.equal(app.mode,'menu');
  get('editMap').click();get('emptyMap').click();
  const e=app.editor;
  for(const group of get('groups').options)group.click();
  e.choose('water');
  assert(e.camera.iso);
  get('editorIso').click();assert(!e.camera.iso);
  const evt=x=>({clientX:x,clientY:120,button:0,isPrimary:true});
  get('plan').onpointerdown(evt(100));get('plan').onpointerup(evt(800));
  assert(Object.keys(e.map.ground).length>=20);
  get('undo').click();assert.equal(Object.keys(e.map.ground).length,0);
  get('redo').click();
  e.choose('car0');get('resize').click();get('rotate').click();
  get('plan').onpointerdown(evt(420));
  assert.equal(e.map.items.at(-1).turn,1);
  get('testMap').click();assert(app.practice);
  app.frame(0);app.frame(50);app.stop();
  get('editMap').click();assert.equal(app.mode,'editor');
  get('leave').click();app.start('',8);
  assert.equal(app.session.frame().wave,8);assert(app.practice);
  app.frame(0);app.frame(50);app.stop(true);
  window.onkeydown({code:'KeyR',target:{tagName:'BODY'}});
  assert.equal(app.mode,'play');assert.equal(app.session.frame().score,0);
});

test('movement and aim release independently, cancel loses queued shots and a new drag works',()=>{
  const canvas=()=>({style:{},setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})});
  const nodes=new Map();
  globalThis.window={};
  globalThis.document={};
  document.querySelector=q=>{if(!nodes.has(q))nodes.set(q,canvas());return nodes.get(q)};
  const app={mode:'play',mouse:{},canvas:canvas()};
  const ui=new Controls(app);
  const event=(pointerId,clientX,clientY)=>({pointerId,clientX,clientY,pointerType:'touch',buttons:1,button:0,preventDefault(){}});
  ui.move.onpointerdown(event(1,85,50));
  app.canvas.onpointerdown(event(2,90,50));
  assert.equal(ui.dx,1);
  assert.equal(app.mouse.down,true);
  window.onpointerup(event(3,10,40));
  assert.equal(app.mouse.down,true);
  ui.move.onlostpointercapture(event(1,85,50));
  assert.equal(ui.dx,0);
  assert.equal(app.mouse.down,true);
  window.onpointercancel(event(2,90,50));
  assert(!app.tap&&!app.mouse.down);
  ui.fire.onpointerdown(event(4,50,50));
  assert(!app.mouse.down&&!app.tap);
  ui.fire.onpointermove(event(4,50,10));
  ui.project({x:200,y:200},{x:0,y:0});
  assert.equal(app.mouse.y,90);
  assert(app.mouse.down);
  ui.fire.onpointermove({...event(4,50,10),buttons:0});
  assert(!app.mouse.down);
  ui.move.onpointerdown(event(5,50,20));
  assert.equal(ui.dy,-1);
  ui.reset();
  assert.equal(ui.dy,0);
});

test('resizing releases capture and queued input, duplicate notifications preserve new gestures',()=>{
  let width=400,observe,visual,clears=0;
  const captured=new Set();
  const element=()=>({
    style:{},getBoundingClientRect:()=>({width,height:240,left:0,top:0}),
    setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),
    releasePointerCapture:id=>captured.delete(id)
  });
  const nodes=new Map();
  globalThis.document={querySelector(q){if(!nodes.has(q))nodes.set(q,element());return nodes.get(q)}};
  globalThis.window={innerWidth:400,innerHeight:740,
    visualViewport:{height:740,addEventListener(type,fn){visual=fn}},
    ResizeObserver:class{constructor(fn){observe=fn}observe(){}}
  };
  const app={mode:'play',canvas:element(),mouse:{},editor:{},keys:new Set(['KeyW']),swap:true,
    session:{clearPending(){clears++}},clearInput:GameApp.prototype.clearInput};
  const controls=app.controls=new Controls(app);
  controls.show();
  const down=pointerId=>({pointerId,pointerType:'touch',clientX:60,clientY:120,button:0,preventDefault(){}});
  controls.move.onpointerdown(down(1));
  controls.fire.onpointerdown({...down(2),clientX:200});
  controls.fire.onpointermove({...down(2),buttons:1});
  assert(controls.dx<0&&app.mouse.down);
  window.visualViewport.height=600;
  visual();
  assert.equal(captured.size,0);
  assert(!app.keys.size&&!app.swap&&!app.tap&&!app.mouse.down&&!controls.dx&&!controls.dy);
  assert.equal(controls.direction,null);
  assert.equal(controls.panel.hidden,false);
  assert.equal(clears,1);
  width=320;
  app.canvas.onpointerdown(down(3));
  observe();window.onresize();visual();
  assert.equal(clears,2);
  assert(app.mouse.down&&captured.has(3));
  width=300;observe();
  assert(!app.mouse.down&&!captured.size);
  assert.equal(clears,3);
  app.mode='editor';width=440;observe();
  assert.equal(clears,3);
});

test('right stick requires full travel after a drag, even with aim assist',()=>{
  const el=()=>({style:{},setPointerCapture(){},getBoundingClientRect:()=>({width:200,height:200,left:0,top:0})});
  const nodes=new Map();
  globalThis.window={};
  globalThis.document={querySelector(q){if(!nodes.has(q))nodes.set(q,el());return nodes.get(q)}};
  let pending=false;
  const app={mode:'play',canvas:el(),mouse:{down:false},session:{cancelFire(){pending=false}}};
  const ui=new Controls(app);
  const event=(x,y=0)=>({clientX:100+x,clientY:100+y,pointerId:1,button:0,buttons:1,pointerType:'touch',preventDefault(){}});
  for(const assist of [false,true]){
    ui.assist=assist;
    for(const x of [0,59,60,85]){
      ui.fire.onpointerdown(event(x));
      ui.fire.onpointermove(event(x+1));
      assert(!app.mouse.down&&!app.tap);
      window.onpointerup(event(x+1));
      assert(!app.mouse.down&&!app.tap);
    }
    ui.fire.onpointerdown(event(0));
    ui.fire.onpointermove(event(0,59));
    assert.equal(ui.direction,Math.PI/2);
    assert(!app.mouse.down&&!app.tap);
    ui.fire.onpointermove(event(0,60));
    assert(app.mouse.down&&!app.tap);
    pending=true;
    ui.fire.onpointermove(event(0,59));
    assert(!app.mouse.down&&!app.tap&&!pending);
    ui.fire.onpointermove(event(36,-48));
    assert(app.mouse.down);
    ui.fire.onpointermove(event(180,0));
    assert(app.mouse.down);
    pending=true;
    window.onpointerup(event(180));
    assert(!app.mouse.down&&!app.tap&&!pending);
  }
});
