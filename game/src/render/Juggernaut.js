import { brush,ink } from './Ink.js';
import { HEAVY } from '../config/rules.js';
import { arsenal } from '../config/weapons.js';

const silver='#b5cddd',white='#f3ffff';
export function axe(c,s){
  const {box,poly,line,oval}=brush(c,2.7);
  box(-25,-4,102,8,2,s.shade);
  for(let i=-21;i<46;i+=7)line(i,-2,i+3,2,2,s.steel);
  box(-28,-7,9,14,2,s.accent);
  poly([45,-22,58,-16,65,-30,81,-35,87,-22,91,-6,90,10,82,30,67,37,48,35,55,22,55,15,44,20,48,5,47,-8],silver);
  poly([47,-20,59,-14,66,-28,78,-32,81,-11,78,10,69,25,51,33,57,20,57,10,46,18,50,5,49,-8],s.shade,ink,1.8);
  poly([70,-27,76,-29,78,-12,75,8,67,22,57,27,65,16,70,2],s.accent,null);
  poly([82,-29,89,-6,88,10,81,28,66,35,74,28,84,8,86,-6],white,null);
  line(76,-17,77,-6,2,s.glow);
  box(47,-10,21,21,4,s.steel);
  oval(58,0,6,6,s.accent);oval(58,0,2.6,2.6,s.glow,null);
  for(const x of [37,43])box(x,-6,4,12,1,s.rim,ink,1.5);
}

export function helm(c,s,back,ice){
  const {box,poly,line,oval}=brush(c,2.8);
  poly([-22,-32,-22,-48,-14,-60,2,-64,17,-60,24,-47,23,-31,14,-20,-12,-20],s.steel);
  poly([-19,-49,-13,-58,3,-61,16,-58,19,-53,2,-57],white,null);
  poly([-8,-61,1,-64,9,-62,13,-47,2,-45],s.accent,ink,2);
  if(ice)for(const d of [-1,1]){
    c.save();c.scale(d,1);
    poly([16,-50,28,-55,31,-68,34,-53,24,-39,18,-41],white);
    poly([21,-48,32,-55,24,-42],s.accent,null);
    c.restore();
  }
  if(back){
    box(-14,-46,30,19,4,s.shade);
    for(let i=-9;i<13;i+=6)line(i,-41,i,-32,3,s.accent);
    return;
  }
  poly([-13,-46,5,-43,25,-48,22,-31,7,-25,-10,-33],ink);
  poly([-10,-43,6,-39,23,-44,20,-38,7,-34,-6,-37],s.accent,null);
  line(-4,-40,6,-37,2,s.glow);line(10,-38,20,-41,2,s.glow);
  poly([-9,-31,7,-35,20,-32,18,-22,8,-17,-5,-20],s.shade);
  for(let i=0;i<4;i++)line(i*4,-29,i*4,-24,2,s.glow);
  oval(-17,-37,7,10,s.shade);oval(-17,-37,3,6,s.accent,null);
}
export function heavyFighter(c,s,x,y,flip,step,pose){
  c.save();c.translate(x,y);c.scale(flip?-1:1,1);
  const {box,poly,line,oval}=brush(c,3),ice=s.id===1002;
  const angle=pose.angle||0,back=Math.sin(angle)<-.55;
  const wind=(pose.wind||0)/HEAVY.windup;
  const recover=Math.max(0,(pose.wait||0)-(arsenal[HEAVY.axe].delay-HEAVY.windup-.32))/.32;
  const tilt=wind?-(1-wind)*1.12:recover>.8?1.12-2.24*(recover-.8)/.2:1.4*recover;
  for(const d of [-1,1]){
    const u=d*(13+5*step),v=34-Math.max(0,d*step)*7;
    line(d*11,5,u,v-6,21);line(d*11,5,u,v-6,15,s.shade);
    box(u-11,v-14,25,16,5,s.steel);
    box(u-11,v-4,26,6,2,ink);
    box(u-10,v-23,19,13,4,s.shade);
    line(u-5,v-18,u+4,v-18,3,s.accent);
  }
  c.translate(0,-Math.abs(step)*3+recover*3);
  const swing=Math.atan2(Math.sin(angle),Math.abs(Math.cos(angle)))*.85-.37+tilt;
  const grip=()=>{
    const fx=7+Math.max(0,-tilt)*11;
    for(const h of [-10,26]){
      const elbow=h<0?-31:31,hx=fx+h*Math.cos(swing),hy=3+h*Math.sin(swing);
      line(elbow,3,hx,hy,17);line(elbow,3,hx,hy,11,s.steel);
      line(elbow,0,hx,hy-3,2,s.rim);
    }
    c.save();c.translate(fx,3);c.rotate(swing);
    axe(c,s);
    for(const h of [-10,26]){
      box(h-8,-9,17,19,5,s.shade);
      box(h-8,-8,16,10,3,s.steel,ink,2);
      for(const i of [-4,0,4])line(h+i,-6,h+i,-2,2,s.rim);
    }
    c.restore();
  };
  if(back)grip();
  for(const d of [-1,1]){
    c.save();c.scale(d,1);
    box(18,-41,13,45,5,s.shade);box(19,-38,11,9,2,s.accent);
    line(27,-14,32,5,19);line(27,-14,32,5,12,s.steel);
    c.restore();
  }
  box(-23,-24,48,41,9,s.shade);
  poly([-26,-20,-10,-27,17,-25,27,-16,22,0,4,10,-21,1],s.steel);
  poly([-16,-13,4,-6,21,-14,17,-5,4,2,-13,-5],s.accent);
  box(-19,9,40,9,2,ink);box(-5,8,14,11,2,s.rim);
  helm(c,s,back,ice);
  for(const d of [-1,1]){
    c.save();c.scale(d,1);
    poly([17,-25,26,-32,40,-25,45,-8,28,-4,20,-9],s.steel);
    poly([19,-24,27,-30,38,-24,39,-20,27,-24],s.rim,null);
    poly([22,-15,41,-19,44,-10,27,-6],s.accent,ink,2);
    if(!ice)for(let i=0;i<2;i++)line(27+i*7,-15-i,31+i*7,-9-i,3);
    oval(30,-21,2.4,2.4,white,ink,1.5);
    c.restore();
  }
  if(back){
    box(-16,-23,34,32,5,s.shade);
    for(let j=0;j<3;j++)line(-8,-15+j*7,10,-15+j*7,3,s.accent);
  }else grip();
  c.restore();
}
export function heavyPortrait(canvas,s,angle,step){
  const c=canvas.getContext('2d'),flip=Math.cos(angle)<0,k=Math.min(canvas.width,canvas.height)/164;
  c.clearRect(0,0,canvas.width,canvas.height);
  c.save();c.translate(canvas.width/2,canvas.height/2);c.scale(k,k);
  const x=-26*Math.cos(angle),y=11-22*Math.sin(angle);
  brush(c).oval(x,y+34,34,7,'#16213238',null);
  heavyFighter(c,s,x,y,flip,step,{angle});
  c.restore();
}
export function axeStatus(p){
  return p.wind>0?'Замах':p.wait>0?p.wait.toFixed(1).replace('.',',')+' с':'Готово';
}
