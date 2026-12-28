import { heavyFighter,heavyPortrait } from './Juggernaut.js';
import { heavySkin,outfit,palette,complexions } from '../config/skins.js';
import { enemies } from '../config/enemies.js';
import { guns } from '../config/weapons.js';
import { brush,ink } from './Ink.js';
import { face } from './Face.js';
import { model } from './Arsenal.js';

const dark='#374255',white='#fffcdf',gold='#ffd445';
const features={
  normal:[1,1,0,0],runner:[2,3,5,0],tank:[0,0,1,0],brute:[0,1,0,0],boss:[0,3,0,5],
  bomber:[1,0,6,0],small:[1,4,0,0],gold:[0,6,3,1],spitter:[2,7,0,0],jumper:[2,2,5,0]
};
export function infectedLook(type){
  const [shape,hair,hat,gear]=features[type];
  return {face:shape,hair,hat,gear,skin:enemies[type].color,eyes:type==='normal'?2:0,
    brow:0,beard:0,dye:type==='boss'?5:7,accent:type==='gold'?3:type==='runner'?2:0};
}

function legs(c,p,step,bob,z){
  const {box,poly,line}=brush(c),color=z?dark:palette[p.trousers];
  for(const s of [-1,1]){
    let x=s*(9+step*8),y=31-Math.max(0,s*step)*8;
    const knee=s*7+4,leg=[s*5,7-bob,knee,19-bob,x,y];
    poly(leg,null,ink,13);poly(leg,null,color,8.5);
    if(p.pants===1||z)line(knee,21-bob,x,y,7,z?p.skin:complexions[p.tone]);
    if(p.pants===2)box(knee-5,16-bob,11,8,2,dark);
    if(p.pants===3)for(let j=0;j<3;j++)line(knee-4,14-bob+j*4,knee,16-bob+j*4,2.4,'#101624ad');
    const shoe=p.boots===1?white:p.boots===2?palette[p.accent]:dark;
    box(x-6,y-5,15,9,3,shoe);line(x-4,y+2,x+7,y+2,2,ink);line(x,y-2,x+4,y-2,1.8,p.boots?ink:white);
  }
}
function jacket(c,p,back,z){
  const {box,line,poly,oval}=brush(c);
  const suit=z?enemies[z].color:palette[p.cloth],color=palette[p.accent];
  const armor=p.shirt===2||p.shirt===3||z==='tank'||z==='boss';
  if(z==='spitter'||p.shirt===3||p.shirt===5)box(-19,-11,15,23,4,z?'#a7f844':color);
  box(-13,-12,26,25,6,suit);
  poly([-12,-8,-6,-8,-6,5,11,6,10,12,-10,11], '#18253552',null);
  if(p.shirt===1||p.shirt===5){line(2,-8,2,10,2);line(4,-4,4,0,2,white);box(-10,1,8,5,1,color)}
  if(armor){
    box(-13,-10,26,19,4,dark);
    for(const x of [-10,-3,4])box(x,p.shirt===3?-6:-1,6,p.shirt===3?12:7,1,color,ink,1.5);
    line(-8,-6,7,-6,2,white);
  }
  if(p.shirt===4){line(1,-8,1,4,5,'#ee3834');line(-5,-2,7,-2,5,'#ee3834')}
  if(z){
    poly([-11,-7,-3,-5,-5,2,2,1,0,8,-9,5],z==='bomber'?'#ff4e21':'#464056');
    line(4,-5,8,0,2,ink);line(2,-2,5,2,2,ink);
    if(z==='bomber')for(const x of [-7,0,7])box(x-3,-7,7,14,2,'#ef4e2a');
    if(z==='boss')for(let x of [-16,13])poly([x-6,-6,x,-18,x+7,-7,x+5,1,x-5,1],gold);
    if(z==='spitter')oval(-16,-9,6,8,'#c6fb38');
  }
  if(back){box(-10,-8,21,17,4,color);box(-7,1,15,7,2,dark)}
  box(-12,8,24,5,1,dark);box(0,8,6,5,1,gold,ink,1.3);
}
function arm(c,x,y,u,v,skin,cloth,glove,near){
  const {poly,line,oval,box}=brush(c),elbow=x*.6+u*.36-3,mid=y+7+v*.45;
  poly([x,y,elbow,mid,u,v],null,ink,12);
  line(x,y,elbow,mid,8,cloth);line(elbow,mid,u,v,7.8,skin);
  if(near)line(elbow,mid-2,(u+elbow)/2,(v+mid)/2-2,1.7,'#fff6');
  oval(u,v,5.6,5.4,glove,ink,2);box(u-2,v-4,6,3,1.5,skin,null);
}
export function survivor(c,id,x,y,flip=false,step=0,pose={}){
  const style=heavySkin(id);
  if(style)return heavyFighter(c,style,x,y,flip,step,pose);
  const p=outfit(id),skin=complexions[p.tone],sleeve=p.shirt?palette[p.cloth]:skin;
  const {angle=0,kick=0,weapon=0,hand=1,load=0,clock=0,action='',rotor=0}=pose;
  const gun=guns[weapon]||guns[0],twin=gun.offset,blade=weapon===18,toss=[19,20,24].includes(weapon);
  const back=Math.sin(angle)<-.52,bob=Math.abs(step)*2;
  const aim=Math.atan2(Math.sin(angle),Math.abs(Math.cos(angle)));
  c.save();c.translate(x,y);c.scale(flip?-1:1,1);
  legs(c,p,step,bob);c.translate(0,-bob);
  function carry(s,far){
    const shift=twin?s*twin:0,hit=!twin||s===hand?kick:0;
    const a=aim-hit*(blade?.21:.013)+load*.48;
    const k=toss?.35:twin||weapon===0||weapon===21||weapon===25?.55:gun.spin?.93:.79;
    const d=(toss?22:twin?29:gun.spin?28:25)-hit*.6-load*7;
    const grip=d-(toss?5:13)*k;
    const cx=Math.cos(a),cy=Math.sin(a);
    const point=(r,t)=>[cx*r-cy*t,cy*r+cx*t+1];
    if(!twin&&!toss&&!blade&&weapon!==0){
      arm(c,7,-3,...point(d+12*k-load*17,shift+9+load*8),skin,sleeve,dark,false);
    }
    c.save();c.translate(...point(d,shift));c.rotate(a);c.scale(k,k);
    model(c,weapon,hit*.43,load,rotor+clock*5);c.restore();
    arm(c,far?8:-10,-3,...point(grip,shift+6),skin,sleeve,dark,true);
  }
  if(weapon===-1)arm(c,9,-3,15,12-step*5,skin,sleeve,dark,false);
  else if(twin)carry(-1,true);
  else if([0,18,19,20,21,24,25].includes(weapon))arm(c,9,-3,14,8,skin,sleeve,dark,false);
  if(back&&!twin&&weapon!==-1)carry(1,false);
  jacket(c,p,back);
  c.save();c.translate(0,-22);c.rotate(aim*.105-hitTilt(kick));
  face(c,p,Math.abs(Math.cos(angle)),back,action);c.restore();
  if(weapon===-1)arm(c,-10,-3,-14,12+step*5,skin,sleeve,dark,true);
  else if(!back||twin)carry(1,false);
  c.restore();
}
function hitTilt(kick){return Math.min(.09,kick*.008)}
export function portrait(canvas,id,angle=.32,weapon=1,step=0,time=0){
  const style=heavySkin(id);
  if(style)return heavyPortrait(canvas,style,angle,step,time);
  const c=canvas.getContext('2d'),size=canvas.width;
  c.clearRect(0,0,size,size);
  c.save();c.scale(size/120,size/120);
  const x=60-Math.cos(angle)*(weapon===-1?0:12);
  const cy=weapon===-1?66:61-Math.sin(angle)*9;
  brush(c).oval(x,cy+35,29,6,'#16263834',null);
  survivor(c,id,x,cy,Math.cos(angle)<0,step,{angle,weapon,clock:time});
  c.restore();
}
export function infected(c,type,step){
  const p=infectedLook(type),big=['tank','brute','boss'].includes(type),bob=Math.abs(step)*3;
  c.save();c.scale(big?1.18:.93,1);legs(c,p,step,bob,true);
  c.translate(0,-bob);c.rotate(type==='runner'?.29:.13);
  function reach(s){
    const y=2+s*step*6;
    arm(c,s*9,-3,25,y,p.skin,dark,p.skin,true);
    const {line}=brush(c);
    for(let i=-1;i<=1;i++)line(28,y+i*2,33+Math.abs(i),y+2+i*3,2);
  }
  reach(1);jacket(c,p,false,type);
  c.save();c.translate(1,-20);c.rotate(-.08+step*.09);face(c,p,1,false,'',type);
  if(type==='boss'||type==='gold')brush(c).poly([-14,-14,-18,-28,-6,-21,0,-31,7,-21,16,-27,12,-14],gold);
  if(type==='spitter')brush(c).oval(9,13,3,6,'#91e642');
  c.restore();reach(-1);c.restore();
}
