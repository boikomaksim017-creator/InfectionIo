import { STRUCTURES,ITEMS } from '../config/survival.js';
import { outdoors } from './FrontierArt.js';
import { project,sole } from './iso/Projection.js';

// Original geometric sprites. The same painter is used at both camera angles.
export function cacheArt(s,q){
  const c=s.c,{x,y}=q,item=ITEMS[q.kind],color=item?.[1]||'#e3ff70';
  c.save();c.translate(x,y);
  s.oval(0,23,29,9,'#171b253e');
  s.rect(-20,-8,40,31,6,color,'#161c1b',3);
  s.rect(-22,-12,44,12,4,color,'#161c1b',3);
  s.rect(-4,-5,8,11,2,'#fff5b4','#161c1b',2);
  const title=item?.[0]||'Рюкзак',w=title.length*9+22;
  s.rect(-w/2,-42,w,24,7,'#16221ef0','#fdfbe6',1.5);
  s.text(title,0,-25,14,'white');
  c.restore();
}
export function baseArt(s,b,ghost=false,sample=false){
  const c=s.c,k=b.kind,def=STRUCTURES[k];
  const h=k==='low'?29:def.gate?90:def.wall?103:k==='chest'?72:k==='box'?38:29;
  c.save();c.translate(b.x,b.y+(s.cam?sole:16));
  if(!sample&&!ghost&&h>55&&s.g.p){
    const player=s.screen(s.g.p),wall=s.screen(b);
    if(Math.abs(player.x-wall.x)<b.w+b.h+19&&wall.y>player.y&&wall.y-player.y<h+45)c.globalAlpha=.41;
  }
  if(ghost)c.globalAlpha=.6;
  const opacity=c.globalAlpha;
  const point=(x,y)=>s.cam?project(x,y):{x,y};
  const outline=[point(-b.w,-b.h),point(b.w,-b.h),point(b.w,b.h),point(-b.w,b.h)];
  const face=(pts,tone)=>{
    c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);c.closePath();
    c.fillStyle=tone;c.fill();c.strokeStyle='#19241f';c.lineJoin='round';c.lineWidth=2.7;c.stroke();
  };
  const top=outline.map(p=>[p.x,p.y-h]),foot=outline.map(p=>[p.x,p.y]);
  const stroke=(x,y,z,dx,dy,dz,color,width)=>{
    const a=point(x,y),d=point(dx,dy);
    c.beginPath();c.moveTo(a.x,a.y-z);c.lineTo(d.x,d.y-dz);c.strokeStyle=color;c.lineWidth=width;c.stroke();
  };
  if(!b.open){
    // Only the two camera-facing sides are visible in this projection.
    for(let i=s.cam?1:2;i<=2;i++){
      const j=i+1;
      face([foot[i],foot[j],top[j],top[i]],def.color);
      if(i===1){c.fillStyle='#18221b32';c.fill()}
    }
    face(top,def.color);c.globalAlpha*=.25;face(top,'white');c.globalAlpha=opacity;
    if(def.wall){
      const z=b.turn?b.h:b.w,beams=k==='timber'||k==='hatch'?9:k==='rock'?4:3;
      for(let i=1;i<beams;i++){
        const n=z*(2*i/beams-1),x=b.turn?b.w:n,y=b.turn?n:b.h;
        stroke(x,y,0,x,y,h,'#342b2266',2);
        stroke(b.turn?-b.w:x,b.turn?y:-b.h,h,x,y,h,'#1b281b66',2);
      }
      const along=(left,z,right,d,tone,width)=>{
        const v=b.turn?b.w:b.h;
        if(b.turn)stroke(v,left,z,v,right,d,tone,width);
        else stroke(left,v,z,right,v,d,tone,width);
      };
      if(k==='timber'){
        for(const y of [16,h-15]){
          along(-z,y,z,y,'#52321d',12);along(-z,y,z,y,'#e1a15e',7);
        }
        along(-z+9,22,z-9,h-21,'#52321d',10);
        along(-z+9,22,z-9,h-21,'#dc9c56',5);
        for(const n of [-z+6,z-6]){
          along(n,0,n,h+4,'#432d1b',12);
          along(n,0,n,h+3,'#905425',7);
          const d=point(b.turn?b.w:n,b.turn?n:b.h);
          for(const y of [16,h-15])s.oval(d.x,d.y-y,2.7,2.7,'#322b23');
        }
      }else if(k==='rock'){
        for(const y of [23,73])along(-z,y,z,y,'#364452',2);
      }else if(k==='steel'||k==='low'){
        for(const n of [-z+12,0,z-12])along(n,0,n,h,'#384741',8);
        if(k==='low')along(-z,h,z,h,'#e9b957',4);
      }
      if(def.gate){
        const x=b.turn?b.w:-z+5,y=b.turn?-z+5:b.h;
        stroke(x,y,6,b.w,b.h,h-6,'#533923',8);
        stroke(x,y,h-6,b.w,b.h,6,'#533923',8);
        s.oval(0,-29,7,7,'#fce065');
      }else if(k==='rock')stroke(-b.w,b.h,h/2,b.w,b.h,h/2,'#303a4e',2);
    }
  }else face(foot,'#93d99855');
  if(def.gate){
    for(const i of [-1,1]){
      const x=b.turn?0:(b.w-4)*i,y=b.turn?(b.h-4)*i:0;
      stroke(x,y,0,x,y,h+4,'#352f21',13);stroke(x,y,2,x,y,h+4,'#c79854',8);
      const q=point(x,y);s.oval(q.x,q.y-h-4,6,5,b.open?'#7eff93':'#ffb74b');
    }
  }
  if(ghost){
    const edge=b.problem?'#ef3c35':b.snapped?'#37f8fd':'#90ff42';
    c.globalAlpha=1;
    c.beginPath();for(const [x,y] of top)c.lineTo(x,y);c.closePath();c.lineWidth=5;c.strokeStyle=edge;c.stroke();
    if(b.snapped)for(const d of top)s.oval(d[0],d[1],5,5,edge);
  }

  if(k==='turret'){
    const a=s.displayAngle(b.angle||0);
    c.save();c.translate(0,-h);c.rotate(a);
    s.rect(6,-6,39,12,3,'#506571');s.oval(0,0,20,20,'#16201c');s.oval(0,0,17,17,def.color);
    s.oval(6,0,5,5,b.off?'#d3d6d4':b.ammo?'#c7ff60':'#ff6233');c.restore();
  }else if(k==='bed')s.rect(-21,-h-12,42,16,5,'#fff9e0');
  else if(k==='rain'){s.oval(0,-h,21,14,'#183348');s.oval(0,-h,18,11,'#57d6ff')}
  else if(k==='box'){
    for(const n of [-19,19]){
      stroke(n,-b.h,h,n,b.h,h,'#493528',7);
      stroke(n,b.h,0,n,b.h,h,'#493528',7);
    }
    stroke(-b.w,b.h,h-13,b.w,b.h,h-13,'#5c3617',3);
    stroke(b.w,b.h,h-13,b.w,-b.h,h-13,'#5c3617',3);
    const q=point(0,b.h);
    s.rect(q.x-7,q.y-h+3,14,18,3,'#ffeb88','#493217',2);
    s.oval(q.x,q.y-h+11,2,3,'#473731');
  }else if(k==='chest'){
    for(let i=0;i<2;i++){
      const end=(n,y)=>i?point(b.w,n):point(n,b.h);
      const rail=(u,v,w,d,color,size)=>{
        const a=end(u),t=end(w);
        c.beginPath();c.moveTo(a.x,a.y-v);c.lineTo(t.x,t.y-d);c.strokeStyle=color;c.lineWidth=size;c.stroke();
      };
      if(!s.cam&&i)break;
      rail(-30,37,30,37,'#263934',5);
      for(const x of [-29,0,29])rail(x,0,x,h,'#263934',4);
      for(const x of [-14,14])for(const y of [17,54]){
        rail(x-11,y,x+11,y,'#20352d',24);
        rail(x-10,y,x+10,y,i?'#ad7049':'#e5a84e',19);
        rail(x-5,y+3,x+5,y+3,'#fff5cd',4);
      }
    }
    const cap=outline.map(a=>[a.x*1.14,a.y*1.14-h-1]);
    face(cap,'#8dc1b0');
    s.rect(-14,-h-9,28,17,3,'#1c3730','#132920',2);s.text('▤',0,-h+5,16,'#e5fa9c');
  }
  if(sample){c.restore();return}
  const label=def.label+(def.capacity?' · '+(b.stock??0)+'/'+def.capacity:k==='turret'?' · '+(b.off?'выкл.':b.ammo||0):k==='rain'?' · '+(b.level||0):'');
  if(!ghost&&(!def.wall||b.hp<def.hp||def.gate)){
    const w=label.length*8.6+16;
    s.rect(-w/2,-h-55,w,22,6,'#16221e','#fffdea',1);
    s.text(label,0,-h-39,14,'white');
    s.rect(-27,-h-30,54,6,2,'#2a2425','#2a2425',1);
    c.fillStyle='#beea65';c.fillRect(-26,-h-29,52*b.hp/def.hp,4);
  }
  c.restore();
}
export function settlement(s,add){
  const w=s.g.survival;
  if(!w)return;
  outdoors(s,add);
  for(const q of w.nodes)add(q,o=>cacheArt(s,o));
  for(const b of w.blocks)add(b,o=>baseArt(s,o));
  const ghost=s.ui.field?.preview;
  if(ghost)add(ghost,o=>baseArt(s,o,true));
}
