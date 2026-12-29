import { PickupCard } from './PickupCard.js';
import { Arena } from '../world/Arena.js';
import { arsenal } from '../config/weapons.js';
import { LIFE } from '../config/survival.js';
import { SCREEN } from '../config/rules.js';
import { $ } from '../editor/Palette.js';

// A drag belongs to its original pointer until release, even outside the pad.
export class Controls {
  constructor(app){
    this.app=app;
    this.move=$('#movePad');
    this.fire=$('#firePad');
    this.panel=$('#touchControls');
    this.pickup=new PickupCard(app);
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
    $('#touchSwap').onclick=()=>{
      if(app.mode!=='play')return;
      if(app.scene?.g?.survival&&app.scene.mobile)return this.pickup.useFieldButton();
      app.swap=true;
    };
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
      this.app.clearInput({keepTab:true});
      this.show();
      this.hideCursor=true;
    }else this.layout=size;
  }
  show(){
    this.panel.hidden=!this.touch||this.app.mode!=='play';
    if($('#touchAction'))$('#touchAction').hidden=this.panel.hidden||!this.app.scene?.g?.survival;
    $('#touchSwap').hidden=!this.app.scene?.g?.survival&&!!arsenal[this.app.scene?.g?.activeGun]?.windup;
    $('#touchRank').hidden=this.panel.hidden||!this.app.session?.remote;
    if(this.app.mode==='play'){this.layout=this.size();this.app.scene?.resize?.()}
  }
  reset(){
    this.pickup.hide();
    this.panel.hidden=true;
    $('#touchRank').hidden=true;
    this.releasePads();
  }
  releasePads(){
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
      if(this.shot.el===this.fire)this.setFiring(false);
      this.shot=null;
      app.mouse.down=false;
      if(cancel){
        app.tap=false;
        app.session?.cancelFire?.();
      }
      this.hideCursor=this.touch;
      $('#fireKnob').style.transform='';
    }
  }
  setFiring(active){
    const {app}=this;
    if(this.firing===active)return;
    this.firing=app.mouse.down=active;
    this.fire.setAttribute?.('data-firing',String(active));
    // A stick is continuous input. Never enqueue a tap or leave a pending shot on return.
    if(!active)app.session?.cancelFire?.();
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
    const {mouse,scene}=this.app;
    const screen=a=>scene?.cam?scene.screen(a):{x:a.x-view.x,y:a.y-view.y};
    if(this.assist&&!this.app.field?.kind&&this.shot?.el===this.fire){
      const game=this.app.scene.g;
      const target=assistedTarget(p,view,game.foes,arsenal[game.activeGun],game.arena.walls,game.coverId,this.direction,scene.cam?screen:null);
      if(target){
        const q=screen(target);mouse.x=q.x;mouse.y=q.y+SCREEN.top;
        return;
      }
    }
    const pos=screen(p);
    const reach=this.app.field?.kind?this.reach||LIFE.range:190;
    mouse.x=pos.x+Math.cos(this.direction)*reach;
    mouse.y=pos.y+SCREEN.top+Math.sin(this.direction)*reach;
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
      // A touch on the rim is still a tap. Require a deliberate drag and full travel.
      const shot=this.shot;
      if(Math.hypot(e.clientX-shot.startX,e.clientY-shot.startY)>=6)shot.dragged=true;
      if(shot.placing)this.reach=Math.min(1,length/range)*LIFE.buildReach;
      this.setFiring(!shot.placing&&!!shot.dragged&&length>=range);
      if(length>range*.16)this.direction=Math.atan2(y,x);
      this.hideCursor=length<=range*.16;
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
      if(this[slot]||app.field?.tab&&this.touch)return;
      try{el.setPointerCapture(e.pointerId)}catch{return}
      this[slot]={id:e.pointerId,el,startX:e.clientX,startY:e.clientY,placing:!!app.field?.kind};
      this.drag(e,kind,el);
      if(kind==='aim'&&!app.field?.kind)app.mouse.down=app.tap=true;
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
export function assistedTarget(p,view,foes,gun,walls,cover,direction=null,screen=null){
  let target=null,best=gun.range;
  for(const z of foes){
    const q=screen?screen(z):{x:z.x-view.x,y:z.y-view.y};
    if(z.hp<=0||q.x<0||q.x>view.w||q.y<0||q.y>view.h)continue;
    const dx=z.x-p.x,dy=z.y-p.y,d=Math.hypot(dx,dy);
    if(d>best||d<=(gun.radius||0))continue;
    const a=screen?screen(p):null;
    const angle=a?Math.atan2(q.y-a.y,q.x-a.x):Math.atan2(dy,dx);
    if(direction!==null&&Math.cos(angle-direction)<Math.cos(Math.PI/12))continue;
    const blocked=Arena.traceWalls(walls,p,dx,dy,1,0,(gun.icon==='saw'||gun.cone&&!gun.burn)?null:cover).wall;
    if(!blocked){target=z;best=d}
  }
  return target;
}
