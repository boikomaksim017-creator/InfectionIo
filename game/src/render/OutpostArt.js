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
export function baseArt(s,b,ghost=false){
  const c=s.c,k=b.kind,def=STRUCTURES[k],h=def.gate?65:def.wall?45:29;
  c.save();c.translate(b.x,b.y+(s.cam?sole:16));
  if(ghost)c.globalAlpha=.6;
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
    face(top,def.color);c.globalAlpha*=.25;face(top,'white');c.globalAlpha=ghost?.6:1;
    if(def.wall){
      const z=b.turn?b.h:b.w,beams=k==='timber'||k==='hatch'?9:k==='rock'?4:3;
      for(let i=1;i<beams;i++){
        const n=z*(2*i/beams-1),x=b.turn?b.w:n,y=b.turn?n:b.h;
        stroke(x,y,0,x,y,h,'#342b2266',2);
        stroke(b.turn?-b.w:x,b.turn?y:-b.h,h,x,y,h,'#1b281b66',2);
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
  else if(k==='chest')s.rect(-7,-h,14,18,3,'#ffec92');
  const label=def.label+(k==='turret'?' · '+(b.off?'выкл.':b.ammo||0):k==='rain'?' · '+(b.level||0):'');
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
