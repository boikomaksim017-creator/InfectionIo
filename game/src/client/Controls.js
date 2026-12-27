import { guns } from '../config/weapons.js';
import { SCREEN } from '../config/rules.js';
import { $ } from '../editor/Palette.js';

// A drag belongs to its original pointer until release, even outside the pad.
export class Controls {
  constructor(app){
    this.app=app;
    this.move=$('#movePad');
    this.fire=$('#firePad');
    this.panel=$('#touchControls');
    this.touch=!!window.matchMedia?.('(pointer:coarse)').matches;
    const size=$('#padSize'),assist=$('#assist');
    try{
      const saved=localStorage.getItem('infectionPads');
      if(['small','medium','large'].includes(saved))size.value=saved;
      assist.checked=localStorage.getItem('infectionAim')==='1';
    }catch{}
    const apply=()=>{
      this.assist=!!assist.checked;
      this.panel.setAttribute?.('data-size',size.value);
    };
    apply();
    size.onchange=assist.onchange=()=>{
      apply();
      try{
        localStorage.setItem('infectionPads',size.value);
        localStorage.setItem('infectionAim',this.assist?'1':'0');
      }catch{}
    };
    $('#touchRank').onclick=()=>{app.showBoard=!app.showBoard};
    this.bind(app.canvas,'aim');
    this.bind(this.move,'move');
    this.bind(this.fire,'fire');
    $('#touchSwap').onclick=()=>{if(app.mode==='play')app.swap=true};
    $('#touchMenu').onclick=()=>{if(app.mode==='play')app.stop()};
    window.onpointerup=e=>this.release(e.pointerId,false);
    window.onpointercancel=e=>this.release(e.pointerId,true);
    this.reset();
    const resize=()=>this.syncSize();
    window.onresize=resize;
    window.visualViewport?.addEventListener('resize',resize);
    if(window.ResizeObserver)new window.ResizeObserver(resize).observe(app.canvas);
  }
  size(){
    const b=this.app.canvas.getBoundingClientRect(),v=window.visualViewport;
    return [window.innerWidth,window.innerHeight,v?.width,v?.height,v?.scale,b.width,b.height].join('/');
  }
  syncSize(){
    if(this.app.mode!=='play')return;
    const size=this.size();
    if(this.layout===size)return;
    // Resizing an embedded page can leave pointers captured without a cancel.
    // Compare actual sizes so a late observer cannot cancel a fresh press.
    if(this.layout!==undefined){
      this.app.clearInput();
      this.show();
      this.hideCursor=true;
    }else this.layout=size;
  }
  show(){
    this.panel.hidden=!this.touch||this.app.mode!=='play';
    $('#touchRank').hidden=this.panel.hidden||!this.app.session?.remote;
    if(this.app.mode==='play'){this.layout=this.size();this.app.scene?.resize?.()}
  }
  reset(){
    this.panel.hidden=true;
    $('#touchRank').hidden=true;
    for(const slot of [this.walk,this.shot]){
      if(!slot)continue;
      const {id,el}=slot;
      this.release(id,true);
      if(el.hasPointerCapture?.(id))el.releasePointerCapture(id);
    }
    this.dx=this.dy=0;
    this.direction=null;
    this.hideCursor=this.touch;
  }
  release(id,cancel){
    if(this.walk?.id===id){
      this.walk=null;
      this.dx=this.dy=0;
      $('#moveKnob').style.transform='';
    }
    if(this.shot?.id===id){
      const {app}=this;
      this.shot=null;this.centerFire=false;
      app.mouse.down=false;
      if(cancel){
        app.tap=false;
        app.session?.cancelFire?.();
      }
      this.hideCursor=this.touch;
      $('#fireKnob').style.transform='';
    }
  }
  aim(e){
    const b=this.app.canvas.getBoundingClientRect();
    if(!b.width||!b.height)return;
    const mouse=this.app.mouse;
    const scene=this.app.scene;
    const visible=scene?.mobile?scene.view:null;
    mouse.x=(e.clientX-b.left)*(visible?.w??SCREEN.width)/b.width;
    mouse.y=(e.clientY-b.top)*(visible?.h??SCREEN.height)/b.height+(visible?SCREEN.top:0);
    this.direction=null;
    this.hideCursor=false;
  }
  project(p,view){
    if(this.direction===null)return;
    const mouse=this.app.mouse;
    if(this.assist&&this.centerFire){
      const game=this.app.scene.g;
      const target=assistedTarget(p,view,game.foes,guns[game.activeGun],game.arena.walls,game.coverId);
      if(target){
        mouse.x=target.x-view.x;mouse.y=target.y-view.y+SCREEN.top;
        return;
      }
    }
    mouse.x=p.x-view.x+Math.cos(this.direction)*190;
    mouse.y=p.y-view.y+SCREEN.top+Math.sin(this.direction)*190;
  }
  drag(e,kind,el){
    if(kind==='aim'){this.aim(e);return}
    const b=el.getBoundingClientRect();
    const x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2;
    const length=Math.hypot(x,y),range=b.width*.3;
    if(!range)return;
    const scale=1/Math.max(range,length),dx=x*scale,dy=y*scale;
    const knob=kind==='move'?$('#moveKnob'):$('#fireKnob');
    knob.style.transform='translate('+dx*range+'px,'+dy*range+'px)';
    if(kind==='move'){
      this.dx=length<range*.16?0:dx;
      this.dy=length<range*.16?0:dy;
    }else{
      this.centerFire=length<=range*.25;
      if(length>range*.16)this.direction=Math.atan2(y,x);
      else if(this.direction===null)this.direction=this.app.scene.angleToCursor();
      this.hideCursor=false;
    }
  }
  bind(el,kind){
    const app=this.app,slot=kind==='move'?'walk':'shot';
    el.oncontextmenu=e=>e.preventDefault();
    el.onpointerdown=e=>{
      if(app.mode!=='play'||e.button!==0)return;
      e.preventDefault();
      if(e.pointerType==='touch'&&!this.touch){this.touch=true;this.show()}
      this.syncSize();
      if(this[slot])return;
      try{el.setPointerCapture(e.pointerId)}catch{return}
      this[slot]={id:e.pointerId,el};
      this.drag(e,kind,el);
      if(kind!=='move')app.mouse.down=app.tap=true;
    };
    el.onpointermove=e=>{
      if(app.mode!=='play')return;
      if(this[slot]?.id===e.pointerId){
        if(!(e.buttons&1)){this.release(e.pointerId,true);return}
        this.drag(e,kind,el);
      }else if(kind==='aim'&&!this.shot&&!e.buttons&&e.pointerType==='mouse')this.aim(e);
    };
    el.onlostpointercapture=e=>this.release(e.pointerId,true);
  }
}

// Aim assistance is optional and only selects an angle. Server collision and damage stay unchanged.
export function assistedTarget(p,view,foes,gun,walls,cover){
  let target=null,best=gun.range;
  for(const z of foes){
    if(z.hp<=0||z.x<view.x||z.x>view.x+view.w||z.y<view.y||z.y>view.y+view.h)continue;
    const dx=z.x-p.x,dy=z.y-p.y,d=Math.hypot(dx,dy);
    if(d>best||d<=(gun.radius||0))continue;
    const blocked=walls.some(w=>{
      if(cover!=null&&w.id===cover&&gun.icon!=='saw')return false;
      const tx=(w.x-p.x)/(dx||1e-10),rx=w.w/Math.abs(dx||1e-10);
      const ty=(w.y-p.y)/(dy||1e-10),ry=w.h/Math.abs(dy||1e-10);
      return Math.max(0,tx-rx,ty-ry)<=Math.min(1,tx+rx,ty+ry);
    });
    if(!blocked){target=z;best=d}
  }
  return target;
}
