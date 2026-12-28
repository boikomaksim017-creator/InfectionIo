import { STRUCTURES,ITEMS } from '../config/survival.js';
import { project } from './iso/Projection.js';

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
  const c=s.c,k=b.kind,def=STRUCTURES[k],h=def.wall?38:29;
  c.save();c.translate(b.x,b.y+20);
  if(ghost)c.globalAlpha=.6;
  const point=(x,y)=>s.cam?project(x,y):{x,y};
  const outline=[point(-b.w,-b.h),point(b.w,-b.h),point(b.w,b.h),point(-b.w,b.h)];
  const face=(pts,tone)=>{
    c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);c.closePath();
    c.fillStyle=tone;c.fill();c.strokeStyle='#19241f';c.lineJoin='round';c.lineWidth=2.7;c.stroke();
  };
  const top=outline.map(p=>[p.x,p.y-h]),foot=outline.map(p=>[p.x,p.y]);
  if(!b.open){
    for(let i=0;i<4;i++){const j=(i+1)%4;face([foot[i],foot[j],top[j],top[i]],def.color)}
    face(top,def.color);c.globalAlpha*=.25;face(top,'white');c.globalAlpha=ghost?.6:1;
    if(def.wall){
      for(let i=-1;i<=1;i++){
        const d=point(i*b.w*.66,i*b.h*.66);
        s.oval(d.x,d.y-h,4,3,'#212a2a');
      }
    }
  }else face(foot,'#bbc7aa66');
  if(k==='turret'){
    const a=s.displayAngle(b.angle||0);
    c.save();c.translate(0,-h);c.rotate(a);
    s.rect(6,-6,39,12,3,'#506571');s.oval(0,0,20,20,'#16201c');s.oval(0,0,17,17,def.color);
    s.oval(6,0,5,5,b.off?'#d3d6d4':b.ammo?'#c7ff60':'#ff6233');c.restore();
  }else if(k==='bed')s.rect(-21,-h-12,42,16,5,'#fff9e0');
  else if(k==='rain'){s.oval(0,-h,21,14,'#183348');s.oval(0,-h,18,11,'#57d6ff')}
  else if(k==='chest')s.rect(-7,-h,14,18,3,'#ffec92');
  const label=def.label+(k==='turret'?' · '+(b.off?'выкл.':b.ammo||0):k==='rain'?' · '+(b.level||0):'');
  if(!ghost&&(!def.wall||b.hp<def.hp||b.kind==='door')){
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
  for(const q of w.nodes)add(q,o=>cacheArt(s,o));
  for(const b of w.blocks)add(b,o=>baseArt(s,o));
  const ghost=s.ui.field?.preview;
  if(ghost)add(ghost,o=>baseArt(s,o,true));
}
