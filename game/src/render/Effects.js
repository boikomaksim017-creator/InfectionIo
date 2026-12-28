import { project,sole } from './iso/Projection.js';
import { planFinish } from './Finish.js';
import { drawFinish } from './Remains.js';
import { clamp,variation } from '../core/math.js';
import { enemies } from '../config/enemies.js';

import { FEEL,inks } from '../config/feedback.js';
import { arsenal } from '../config/weapons.js';

// The artwork includes padding, so account for both drawn height and body width.
export function bloodScale(type){
  const def=enemies[type];
  return Math.sqrt((def.size||92)/92*def.hitbox/enemies.normal.hitbox);
}

function makeStain(index,ink){
 const rng=variation(6354+index*71239);
 const img=document.createElement('canvas');img.width=img.height=224;
 const ctx=img.getContext('2d');ctx.translate(112,112);ctx.scale(1.15,1.15);
 const shapes=[[0,0,35,29,0],[18,-3,27,19,-.28]];
 for(let i=0;i<15;i++){
   const a=(i+rng()*.7)*Math.PI*2/15,offset=23+rng()*12;
   shapes.push([Math.cos(a)*offset,Math.sin(a)*offset,9+rng()*16,5+rng()*8,a]);
 }
 for(let i=0;i<9;i++){
   const a=(rng()-.5)*3.2,len=43+rng()*24;
   shapes.push([Math.cos(a)*len,Math.sin(a)*len,6+rng()*13,1.8+rng()*3,a]);
 }
 for(let i=0;i<27;i++){
   const a=rng()*6.28,len=43+rng()*41,r=1.3+rng()*4;
   shapes.push([Math.cos(a)*len,Math.sin(a)*len,r*1.2,r,a]);
 }
 function blob(x,y,w,h,ang,color){
   ctx.beginPath();ctx.ellipse(x,y,w,h,ang,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
 }
 for(const [x,y,w,h,rot] of shapes)blob(x,y+1,w+1.15,h+1.15,rot,ink[0]);
 for(const [x,y,w,h,rot] of shapes)blob(x,y,w,h,rot,ink[1]);
 for(let i=0;i<10;i++){
   const a=i*2.4,r=7+rng()*14;
   blob(Math.cos(a)*r,Math.sin(a)*r,12+rng()*9,8+rng()*9,a,ink[2]);
 }
 for(const [x,y,w,h,rot] of shapes.slice(2,17)){
   if(y>4||rng()<.28)continue;
   blob(x,y-3,w*.38,h*.23,rot,ink[3]);
 }
 blob(-15,-16,8,2.4,-.48,ink[3]);blob(-4,-19,2.5,2,0,ink[3]);
 return img;
}

export class Effects {
  constructor(painter,game){
    this.painter=painter;
    this.art=new Map();
    this.arena=game.arena;this.bodies=[];this.finishClock=0;
    this.width=game.arena.width;this.height=game.arena.height;
    this.pools=[];this.spray=[];this.popups=[];this.parts=[];
    this.clock=0;this.splatterRandom=variation(192711);
  }
  get limits(){return this.painter.ui?.prefs?.light?FEEL.light:FEEL.limit}
  step(events,clock,elapsed){
    // Interpolate the collapse even between sparse network snapshots.
    this.finishClock+=Number.isFinite(elapsed)?clamp(elapsed,0,.1):Math.max(0,(clock||0)-this.clock);
    clock=Number.isFinite(clock)?Math.max(this.clock,clock):this.clock;
    this.clock=clock;this.tickImpacts();
    this.bodies=this.bodies.filter(b=>this.finishClock-b.born<b.life);
    for(const b of this.bodies){
      for(const f of b.pieces){
        if(f.landed||f.i&&!f.loose||this.finishClock-b.born<f.land)continue;
        f.landed=true;
        const x=b.x+f.dx,y=b.y+f.dy+24*b.scale;
        const tone=b.kind==='acid'?'spitter':b.tone;
        const angle=Math.atan2(f.dy,f.dx);
        this.addPool(x,y,(f.i?9:30)*b.scale,angle,14,tone);
        if(!f.i&&!b.light)this.drops(x,y,angle,tone,b.scale*.77,10,57,3.8,true);
      }
    }
    this.parts=this.parts.filter(f=>f.casing?clock-f.born<f.total:this.finishClock-f.body.born<.98);
    for(const ev of events){
      if(ev.kind==='reward')this.award(ev,ev.value);
      if(ev.head||ev.friendly)this.flag(ev);
      if(ev.kind==='wound')this.wound(ev);
      if(ev.kind==='blood')this.bleed(ev);
      if(ev.kind==='blood'&&ev.lethal||ev.kind==='wound'&&ev.dead)this.finish(ev);
    }
    this.trimParts();
  }
  finish(ev,take){
    if(!this.painter.inView(ev.x,ev.y,460))return;
    const scale=ev.kind==='wound'?1.08:Math.min(1.86,bloodScale(ev.type));
    const b=planFinish(ev,this.arena,scale,this.finishClock,this.limits===FEEL.light,take);
    this.bodies.push(b);
    for(const piece of b.pieces)this.parts.push({body:b,piece});
    this.trimParts();
    return b;
  }
  trimParts(){
    const cap=this.limits.parts;
    while(this.parts.length>cap){
      const first=this.parts[0];
      if(first.casing)this.parts.shift();
      else{
        this.parts.splice(0,6);
        this.bodies=this.bodies.filter(b=>b!==first.body);
      }
    }
    // Resting bodies no longer contribute to the airborne particle count.
    while(this.bodies.length>Math.floor(cap/6))this.bodies.shift();
  }
  drawBodies(){
    for(const b of this.bodies)drawFinish(this.painter,b,this.finishClock-b.born);
  }
  casing(ev){
    const gun=arsenal[ev.key];
    if(typeof gun.icon==='string'&&!gun.mag&&!gun.offset||gun.radius)return;
    const dx=Math.cos(ev.angle),dy=Math.sin(ev.angle),side=dx<0?-1:1;
    this.parts.push({casing:true,shell:!!gun.pellets,x:ev.x+dx*15,y:ev.y+23+dy*15,
      vx:-dy*side*135-dx*76,vy:dx*side*85-dy*80,height:32+this.splatterRandom()*19,
      angle:this.clock*13,time:.71,total:.71,born:this.clock});
    this.trimParts();
    return true;
  }
  addPool(x,y,r,angle,ttl,tone='normal',born=this.clock){
    this.pools.push({x,y,r,angle,ttl,tone,born,variant:Math.floor(this.splatterRandom()*3)});
    this.trimPools();
  }
  trimPools(){
    const cap=this.limits.pools;
    while(this.pools.length>cap){
      const i=this.pools.findIndex(s=>s.r<15);
      this.pools.splice(i<0?0:i,1);
    }
  }
  wound(ev){
    const {x,y,dir,loss,shield,cause,dead}=ev;
    if(shield)this.drops(x,y+21,dir,'armor',.9,10,75,3,false);
    if(!loss)return;
    const radial=['blast','jump','slam'].includes(cause);
    const tone=cause==='blast'?'blast':cause==='acid'?'acid':
      cause==='heavy'||radial?'heavy':'cut';
    const scale=(dead?1.5:1)*(.44+Math.sqrt(loss/40)*.78);
    const spread=radial?6.28:cause==='acid'?2.4:1.15;
    const offset=radial?0:24*scale;
    const tx=x+Math.cos(dir)*offset,ty=y+27+Math.sin(dir)*offset;
    this.addPool(tx,ty,(dead?44:radial?36:24)*scale,dir,18,tone);
    if(cause==='slam'||cause==='jump'){
      const count=cause==='slam'?9:5;
      for(let i=0;i<count;i++){
        const angle=i*6.28/count+dir,r=(cause==='slam'?66:41)*scale;
        this.addPool(tx+r*Math.cos(angle),ty+r*.78*Math.sin(angle),8*scale,angle,12,tone);
      }
    }
    if(cause==='acid')this.addPool(tx+7,ty-6,10*scale,dir,6,'spitter');
    this.drops(x,y+24,dir,tone,scale,radial?28:15,cause==='blast'?160:radial?99:67,spread,true);
  }
  bleed(z){
    const scale=bloodScale(z.type),a=Math.atan2(z.dy,z.dx),feet=z.y+24*scale;
    const offset=(z.lethal?12:29)*scale;
    const spread=z.weapon===4?.36:z.weapon===9?3.55:z.weapon===10?.65:z.weapon===2?1.19:1.75;
    const reach=z.weapon===4?238:z.scatter?179:z.weapon===8?48:132;
    this.addPool(z.x+z.dx*offset,feet+z.dy*offset,(z.lethal?63:21)*scale,a,
      (z.lethal?24:11)+this.splatterRandom()*5,z.type);
    this.drops(z.x,feet,a,z.type,scale,z.lethal?(z.explosive?34:25):9,
      z.lethal?reach:79,z.explosive?6.28:spread,true);
  }
  drops(x,y,a,tone,scale,count,reach,spread,stick){
    if(!this.painter.inView(x,y,360))return;
    const rnd=this.splatterRandom,limits=this.limits;
    count=Math.ceil(count*scale*(limits===FEEL.light?.48:1));
    for(let i=0;i<count;i++){
      const direction=a+(rnd()-.5)*(i%5===0?5.8:spread);
      const length=(17+rnd()*reach)*scale;
      this.spray.push({x,y,ex:Math.cos(direction)*length,ey:Math.sin(direction)*length*.77,
        h:scale*(19+rnd()*29),arc:(8+rnd()*49)*scale,born:this.clock,flight:.16+rnd()*.32,
        r:(2+rnd()*4)*scale,shade:1+i%3,tone,stick:stick&&i%3===0});
    }
    if(this.spray.length>limits.spray)this.spray.splice(0,this.spray.length-limits.spray);
  }
  tickImpacts(){
    let n=0;
    for(const d of this.spray){
      if(this.clock-d.born<d.flight)this.spray[n++]=d;
      else if(d.stick)this.addPool(d.x+d.ex,d.y+d.ey,d.r*1.35,Math.atan2(d.ey,d.ex),12+4*this.splatterRandom(),d.tone,d.born+d.flight);
    }
    this.spray.length=n;
    n=0;
    for(const s of this.pools)if(this.clock-s.born<s.ttl)this.pools[n++]=s;
    this.pools.length=n;
    this.trimPools();
    while(this.popups.length&&this.clock-this.popups[0].born>.88)this.popups.shift();
  }
  flag(e){
    const frame=this.painter.g;
    // Keep the battlefield legible. Other allies still show hits and falls.
    if(frame?.roster&&e.owner!==frame.p.serial&&e.serial!==frame.p.serial)return;
    const key=e.kind+':'+(e.serial??e.id);
    // Keep a single readable callout per victim, even for point-blank buckshot.
    const index=this.popups.findIndex(f=>f.key===key);
    if(index>=0)this.popups.splice(index,1);
    const label=e.friendly?(e.head?'СВОЙ · ХЕДШОТ ×2':'ОГОНЬ ПО СВОИМ'): 'ХЕДШОТ ×2';
    this.popups.push({x:e.x,y:e.y,key,label,friendly:e.friendly,born:this.clock});
    if(this.popups.length>18)this.popups.shift();
  }
  award(z,value){
    // Compact overlapping rewards from the same blast into one legible number.
    const other=this.popups.find(o=>!o.label&&this.clock-o.born<.12&&Math.abs(z.x-o.x)<73&&Math.abs(z.y-o.y)<47);
    if(other){other.value+=value;return}
    this.popups.push({x:z.x,y:z.y,value,born:this.clock});
    if(this.popups.length>18)this.popups.shift();
  }
  drawStains(){
    if(!this.pools.length)return;
    this.painter.c.save();this.painter.c.beginPath();this.painter.c.rect(0,0,this.width,this.height);this.painter.c.clip();
    for(const s of this.pools){
      if(!this.painter.inView(s.x,s.y,s.r*2))continue;
      const ink=inks[s.tone],age=Math.max(0,this.clock-s.born);
      const r=s.r*(.28+.72*(1-Math.pow(1-Math.min(1,age/.23),3)));
      this.painter.c.globalAlpha=Math.min(.96,(s.ttl-age)/4.5);
      this.painter.c.save();this.painter.c.translate(s.x,s.y);this.painter.c.scale(1,.73);this.painter.c.rotate(s.angle);
      if(s.r<15){
        this.painter.oval(0,0,r+.7,r*.73+.7,ink[0]);this.painter.oval(0,0,r,r*.73,ink[1]);
        if(r>5)this.painter.oval(-r*.36,-r*.25,r*.29,r*.13,ink[3]);
      }else{
        const key=s.tone+s.variant;
        if(!this.art.has(key))this.art.set(key,makeStain(s.variant,ink));
        const img=this.art.get(key);
        this.painter.c.drawImage(img,-r*1.93,-r*1.93,r*3.86,r*3.86);
      }
      this.painter.c.restore();
    }
    this.painter.c.restore();
  }
  drawSpray(){
    this.painter.c.save();
    for(const d of this.spray){
      if(!this.painter.inView(d.x,d.y,310))continue;
      const t=clamp((this.clock-d.born)/d.flight,0,1);
      const cam=this.painter.cam;
      const foot=cam?project(d.x-cam.x,d.y-cam.y):null;
      const v=cam?project(d.ex,d.ey):{x:d.ex,y:d.ey};
      const x=(cam?cam.x+foot.x:d.x)+v.x*t;
      const y=(cam?cam.y+foot.y+sole*.58:d.y)+v.y*t-(1-t)*(d.h+4*d.arc*t);
      const angle=Math.atan2(v.y+d.h-4*d.arc*(1-2*t),v.x);
      const r=d.r*(1-.35*t),long=r*(1.18+1.15*(1-t));
      this.painter.c.beginPath();this.painter.c.ellipse(x,y,long,r,angle,0,Math.PI*2);
      this.painter.c.lineWidth=1.4;this.painter.c.strokeStyle=inks[d.tone][0];this.painter.c.fillStyle=inks[d.tone][d.shade];this.painter.c.fill();this.painter.c.stroke();
      if(r>4)this.painter.oval(x-1,y-r*.4,r*.37,r*.2,inks[d.tone][3]);
    }
    this.painter.c.restore();
  }
  drawRewards(){
    this.painter.c.save();this.painter.c.lineJoin='round';this.painter.c.textAlign='center';
    for(const f of this.popups){
      if(!this.painter.inView(f.x,f.y,130))continue;
      const t=clamp((this.clock-f.born)/.88,0,1),boost=f.value>=40;
      const size=(f.label?22:boost?34:26)*(1+.28*Math.sin(Math.min(t*4,1)*Math.PI));
      const cam=this.painter.cam;
      const pos=cam?this.painter.screen(f):f;
      const x=cam?cam.x+(pos.x-cam.w/2)/cam.zoom:pos.x;
      const y=(cam?cam.y+(pos.y-cam.h/2)/cam.zoom:pos.y)-(f.label?79:42)-67*Math.sqrt(t);
      this.painter.c.font='italic 900 '+Math.round(size)+'px Arial';
      this.painter.c.globalAlpha=Math.min(1,(1-t)*4);
      const text=f.label||'+'+f.value;
      this.painter.c.lineWidth=6;this.painter.c.strokeStyle=f.friendly?'#851626':'#122013';
      this.painter.c.strokeText(text,x,y);
      this.painter.c.fillStyle=f.friendly?'#fff4eb':f.label||boost?'#ffdc35':'#d0ff46';
      this.painter.c.fillText(text,x,y);
    }
    this.painter.c.restore();
  }
  drawParts(){
    const p=this.painter,c=p.c;
    for(const f of this.parts){
      if(!f.casing||!p.inView(f.x,f.y,360))continue;
      const t=clamp((this.clock-f.born)/f.total,0,1);
      const d=(1-(1-t)**2)*.49;
      const x=f.x+f.vx*d,y=f.y+f.vy*d;
      // Ballistic first flight, then two progressively smaller rebounds.
      const hop=t<.54?t/.54:t<.82?(t-.54)/.28:(t-.82)/.18;
      const h=t<.54?(1-hop)*(30+4*hop*f.height):
        4*hop*(1-hop)*f.height*(t<.82?.28:.09);
      c.save();c.globalAlpha=Math.min(1,(1-t)*5);
      p.oval(x,y,8,2.7,'#16201635');
      c.translate(x,y-h);c.rotate(f.angle+12*d*(f.part%2?-1:1));
      p.rect(-7,-3.5,14,7,2,f.shell?'#e83921':'#ffce42','#422710',1.8);
      c.fillStyle='#ffed87';c.fillRect(-6,-3,3,6);
      c.restore();
    }
  }
  drawBlast(f,life){
    const t=1-life,r=f.size/2.15,k=1-life*life*life;
    this.painter.c.save();this.painter.c.translate(f.x,f.y);
    this.painter.c.globalAlpha=life*.88;
    this.painter.c.lineWidth=3+8*life;this.painter.c.strokeStyle='#ffae18';this.painter.c.beginPath();this.painter.c.arc(0,0,k*r,0,Math.PI*2);this.painter.c.stroke();
    this.painter.c.lineWidth=4*life;this.painter.c.strokeStyle='#fff9b7';this.painter.c.stroke();
    for(let i=0;i<17;i++){
      const a=i*2.4+f.x,d=(.78+(i%5)*.11)*r*k;
      const dx=Math.cos(a),dy=Math.sin(a);
      this.painter.c.strokeStyle=i%2?'#ff6717':'#ffce17';this.painter.c.lineWidth=5*life;this.painter.c.lineCap='round';
      this.painter.c.beginPath();this.painter.c.moveTo(dx*d,dy*d);this.painter.c.lineTo(dx*(d-31*life),dy*(d-31*life));this.painter.c.stroke();
    }
    this.painter.c.globalAlpha=Math.min(1,life*1.8);
    this.painter.sprite(45,0,0,f.size*(.26+.78*k),false,f.y*.18);
    if(t<.25){this.painter.c.globalAlpha=.9*(1-4*t);this.painter.oval(0,0,r*(.27+k*.5),r*(.27+k*.5),'#fffdf2')}
    this.painter.c.restore();
  }
}
