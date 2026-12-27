import { clamp,variation } from '../core/math.js';
import { enemies } from '../config/enemies.js';

const stainArt=[];
function makeStain(index){
 const rng=variation(6354+index*71239);
 const img=document.createElement('canvas');img.width=img.height=320;
 const ctx=img.getContext('2d');ctx.translate(160,160);ctx.scale(1.65,1.65);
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
 for(const [x,y,w,h,rot] of shapes)blob(x,y+1,w+1.15,h+1.15,rot,'#147321');
 for(const [x,y,w,h,rot] of shapes)blob(x,y,w,h,rot,'#62df14');
 for(let i=0;i<10;i++){
   const a=i*2.4,r=7+rng()*14;
   blob(Math.cos(a)*r,Math.sin(a)*r,12+rng()*9,8+rng()*9,a,'#47c70c');
 }
 for(const [x,y,w,h,rot] of shapes.slice(2,17)){
   if(y>4||rng()<.28)continue;
   blob(x,y-3,w*.38,h*.23,rot,'#c7ff60');
 }
 blob(-15,-16,8,2.4,-.48,'#ecffad');blob(-4,-19,2.5,2,0,'#ecffad');
 return img;
}

export class Effects {
  constructor(painter,game){
    this.painter=painter;
    this.width=game.arena.width;this.height=game.arena.height;
    this.pools=[];this.spray=[];this.popups=[];this.parts=[];
    this.clock=0;this.splatterRandom=variation(192711);
  }
  step(events,clock){
    clock=Number.isFinite(clock)?Math.max(this.clock,clock):this.clock;
    this.clock=clock;this.tickImpacts();
    this.parts=this.parts.filter(f=>(f.time=f.total-clock+f.born)>0);
    for(const ev of events){
      if(ev.kind==='reward')this.award(ev,ev.value);
      if(ev.kind!=='blood')continue;
      this.bleed(ev,ev.dx,ev.dy,ev.lethal,ev.explosive);
      if(!ev.lethal)continue;
      for(let i=0;i<6;i++){
        const angle=i*1.047+ev.x*.4;
        this.parts.push({color:enemies[ev.type].color,part:i+1,x:ev.x,y:ev.y-12,
          vx:Math.cos(angle)*(ev.explosive?225:128)+ev.dx*92,
          vy:Math.sin(angle)*(ev.explosive?164:96)-115+ev.dy*81,angle,total:.58,time:.58,born:clock});
      }
    }
    if(this.parts.length>240)this.parts.splice(0,this.parts.length-240);
  }
  addPool(x,y,r,angle,ttl){
    this.pools.push({x,y,r,angle,ttl,born:this.clock,variant:Math.floor(this.splatterRandom()*10)});
    if(this.pools.length>180){
      // During a chain reaction, let tiny splashes expire before large pools.
      const i=this.pools.findIndex(s=>s.r<15);
      this.pools.splice(i<0?0:i,1);
    }
  }
  bleed(z,dx,dy,lethal,explosive){
    const rnd=this.splatterRandom;
    const scale=z.type==='boss'?1.65:z.type==='tank'?1.34:z.type==='bomber'?1.18:1;
    const mult=lethal?scale:Math.min(1.14,scale);
    const a=Math.atan2(dy,dx),feet=z.y+24*scale;
    const count=lethal?Math.round((explosive?34:25)*scale):10;
    // A broad, glossy pool at the feet and a smaller directional stain on non-lethal hits.
    if(lethal)this.addPool(z.x+dx*13,feet+dy*12,(53+rnd()*14)*mult,a,22+rnd()*7);
    else{
      this.addPool(z.x+dx*34,feet+dy*34,17+rnd()*9,a,10+rnd()*5);

    }
    for(let i=0;i<count;i++){
      const direction=a+(rnd()-.5)*(explosive?6.28:i%4===0?5.8:1.75);
      const length=(22+rnd()*(lethal?132:79))*mult;
      const ex=Math.cos(direction)*length,ey=Math.sin(direction)*length*.77;
      const flight=.16+rnd()*.23+(lethal?.09:0);
      this.spray.push({x:z.x,y:feet,ex,ey,h:scale*(19+rnd()*29),arc:(8+rnd()*49)*mult,
        born:this.clock,flight,r:(2.2+rnd()*(lethal?5:3))*mult,shade:i%3,stick:i%3===0});
    }
    if(this.spray.length>460)this.spray.splice(0,this.spray.length-460);
  }
  tickImpacts(){
    let n=0;
    for(const d of this.spray){
      if(this.clock-d.born<d.flight)this.spray[n++]=d;
      else if(d.stick)this.addPool(d.x+d.ex,d.y+d.ey,d.r*1.35,Math.atan2(d.ey,d.ex),12+4*this.splatterRandom());
    }
    this.spray.length=n;
    n=0;
    for(const s of this.pools)if(this.clock-s.born<s.ttl)this.pools[n++]=s;
    this.pools.length=n;
    while(this.popups.length&&this.clock-this.popups[0].born>.88)this.popups.shift();
  }
  award(z,value){
    // Compact overlapping rewards from the same blast into one legible number.
    const other=this.popups.find(o=>this.clock-o.born<.12&&Math.abs(z.x-o.x)<73&&Math.abs(z.y-o.y)<47);
    if(other){other.value+=value;return}
    this.popups.push({x:z.x,y:z.y,value,born:this.clock});
    if(this.popups.length>18)this.popups.shift();
  }
  drawStains(){
    if(!this.pools.length)return;
    this.painter.c.save();this.painter.c.beginPath();this.painter.c.rect(0,0,this.width,this.height);this.painter.c.clip();
    for(const s of this.pools){
      if(!this.painter.inView(s.x,s.y,s.r*2))continue;
      const age=Math.max(0,this.clock-s.born);
      const r=s.r*(.28+.72*(1-Math.pow(1-Math.min(1,age/.23),3)));
      this.painter.c.globalAlpha=Math.min(.96,(s.ttl-age)/4.5);
      this.painter.c.save();this.painter.c.translate(s.x,s.y);this.painter.c.scale(1,.73);this.painter.c.rotate(s.angle);
      if(s.r<15){
        this.painter.oval(0,0,r+.7,r*.73+.7,'#218222');this.painter.oval(0,0,r,r*.73,'#60d813');
        if(r>5)this.painter.oval(-r*.36,-r*.25,r*.29,r*.13,'#c7ff60');
      }else{
        const img=stainArt[s.variant]??(stainArt[s.variant]=makeStain(s.variant));
        this.painter.c.drawImage(img,-r*1.93,-r*1.93,r*3.86,r*3.86);
      }
      this.painter.c.restore();
    }
    this.painter.c.restore();
  }
  drawSpray(){
    const greens=['#88fc0a','#58dc16','#adff2d'];
    this.painter.c.save();
    for(const d of this.spray){
      if(!this.painter.inView(d.x,d.y,310))continue;
      const t=clamp((this.clock-d.born)/d.flight,0,1);
      const x=d.x+d.ex*t,y=d.y+d.ey*t-(1-t)*(d.h+4*d.arc*t);
      const angle=Math.atan2(d.ey+d.h-4*d.arc*(1-2*t),d.ex);
      const r=d.r*(1-.35*t),long=r*(1.18+1.15*(1-t));
      this.painter.c.beginPath();this.painter.c.ellipse(x,y,long,r,angle,0,Math.PI*2);
      this.painter.c.lineWidth=1.4;this.painter.c.strokeStyle='#17581e';this.painter.c.fillStyle=greens[d.shade];this.painter.c.fill();this.painter.c.stroke();
      if(r>4)this.painter.oval(x-1,y-r*.4,r*.37,r*.2,'#eeffb7');
    }
    this.painter.c.restore();
  }
  drawRewards(){
    this.painter.c.save();this.painter.c.lineJoin='round';this.painter.c.textAlign='center';
    for(const f of this.popups){
      if(!this.painter.inView(f.x,f.y,130))continue;
      const t=clamp((this.clock-f.born)/.88,0,1),boost=f.value>=40;
      const size=(boost?34:26)*(1+.28*Math.sin(Math.min(t*4,1)*Math.PI));
      const y=f.y-42-67*Math.sqrt(t);
      this.painter.c.font='italic 900 '+Math.round(size)+'px Arial';
      this.painter.c.globalAlpha=Math.min(1,(1-t)*4);
      this.painter.c.lineWidth=6;this.painter.c.strokeStyle='#122013';this.painter.c.strokeText('+'+f.value,f.x,y);
      this.painter.c.fillStyle=boost?'#ffdc35':'#d0ff46';this.painter.c.fillText('+'+f.value,f.x,y);
    }
    this.painter.c.restore();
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
