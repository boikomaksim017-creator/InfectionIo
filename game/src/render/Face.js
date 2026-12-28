import { brush,ink } from './Ink.js';
import { palette,complexions,dyes } from '../config/skins.js';

const snow='#fff9e6',glass='#77ebf6',shade='#762f2f47',red='#ff5237';
// Origin at the centre of the face. The same head is used for detached parts.
export function face(c,p,turn=1,back=false,action='',monster=''){
  const {box,oval,line,poly}=brush(c,2.1);
  const skin=monster?p.skin:complexions[p.tone],hair=dyes[p.dye],gear=palette[p.accent];
  const w=[18,16,19][p.face],h=17,dx=turn*5;
  c.save();
  if(p.hat===4)oval(-2,-2,23,22,gear);
  if(p.hat===5)poly([-13,-10,-29,-14,-25,-7,-32,-3,-14,-3],gear);
  if(p.hair===5)oval(-12,-19,9,9,hair);
  box(-w,-h,2*w,34,p.face===1?15:p.face===0?8:12,skin);
  c.save();c.clip();poly([-21,-19,-10,-12,-12,1,-5,12,21,8,19,21,-24,20],shade,null);
  oval(7,-12,9,3,'#fff4',null);c.restore();
  if(p.face===2)poly([-13,6,-6,16,9,17,17,8,15,4,0,9],shade,null);
  oval(-w+1,2,4,5,skin);line(-w,1,-w+1,3,1.8,shade);
  if(!back){
    c.save();c.translate(dx,1);
    if(p.beard===1||p.beard===3||p.beard===4||p.beard===5){
      const shape=p.beard===5?[-5,12,7,12,4,21,-3,19]:p.beard===4?
        [-w+2-dx,-6,-10,-7,-9,10,-16,6]:[-w+2-dx,-3,-10,5,0,9,w-dx-1,4,12,14,2,p.beard===1?16:21,-11,15,-w+2-dx,6];
      poly(shape,p.beard===1?'#43252c66':hair,p.beard===1?null:ink,1.5);
      if(p.beard===3)line(-8,13,-5,16,2,'#fff5');
    }
    const dead=action==='dead',hurt=action==='hurt';
    for(const s of [-1,1]){
      const x=s*6.6,y=-2;
      if(p.eyes===3&&s===-1)line(x-2,-10,x+1,4,2,'#a34439');
      if(dead||hurt||action==='blink'){
        line(x-3,y-2,x+3,y+1,2.5);
        if(dead)line(x+3,y-2,x-3,y+1,2.5);
      }else{
        const r=p.eyes===2?5.4:p.eyes===1||action==='shoot'?2.7:4.5;
        oval(x,y,5.1,r,monster?'#fff38d':snow,ink,1.6);
        oval(x+1.6*turn,y+.3,monster?1.8:2.4,Math.min(r,3),monster?'#e7372a':ink,null);
        if(!monster)oval(x+turn,y-1,.85,.85,snow,null);
      }
      const lift=[-3,0,3,s===1?1:-4][p.brow];
      line(s*2,-6.5,s*11,-6.5+lift,2.7,monster?ink:hair);
    }
    poly([0,0,2,3,-1,3],null,'#723b3988',1.3);
    const mouth=hurt||monster?3:p.mouth;
    if(mouth===0)poly([-5,7,7,5,4,9,-2,9],snow,ink,1.5);
    if(mouth===1)box(-7,5,14,6,2,snow,ink,1.5);
    if(mouth===2)line(-5,8,5,7,2);
    if(mouth===3){oval(0,8,7,4.7,ink);oval(0,10,4,1.8,'#e66254',null)}
    if(monster||mouth===1)for(let i=-5;i<5;i+=4)box(i,5,3,i===-1?2:4,.6,snow,ink,.55);
    if(p.beard===2)poly([0,3,7,4,12,9,4,8,0,6,-3,8,-12,9,-7,4],hair,ink,1.5);
    if(p.gear===1||p.gear===2){
      line(-w+1-dx,-4,9,-4,3);
      if(p.gear===1)for(const x of [-12,1]){
        box(x,-7,11,9,3,'#283346',ink,2);line(x+2,-5,x+7,-5,1.6,glass);
      }else{box(-14,-8,27,11,4,'#147089');box(-12,-6,23,5,2,glass,null);line(7,-6,4,-2,2,snow)}
    }
    if(p.gear===3||p.gear===4){
      poly([-w+2-dx,0,-1,2,w-dx,0,11,12,1,16,-11,12],p.gear===4?gear:'#3e505f');
      if(p.gear===3)for(const x of [-8,7]){oval(x,10,5.6,5.6,gear);line(x-2,10,x+2,10,2)}
      else for(let j=0;j<2;j++)line(-8,6+j*3,7,5+j*3,1.5,shade);
    }
    if(p.gear===5){line(-14,-5,12,-1,2.5);oval(-6,-2,6,5,'#343244')}
    if(p.gear===6){line(4,8,17,11,5);line(5,8,17,11,3,'#99532b');line(16,11,18,11,3,red)}
    if(p.gear===7){
      box(-12,-10,24,21,7,snow);box(-7,6,14,9,3,snow);
      for(const x of [-6,6])oval(x,-2,4,4,ink);for(let x=-4;x<6;x+=4)line(x,9,x,14,1.6);
    }
    c.restore();
  }else if(p.hair||p.hat===4)box(-w,-17,2*w,29,10,p.hat===4?gear:hair);
  if(!p.hat||p.hat===5){
    if(p.hair===1||p.hair===3){
      const mo=p.hair===3;
      poly(mo?[-8,-14,-16,-24,-8,-22,-9,-28,3,-23,10,-26,13,-16,5,-11]:
        [-18,0,-22,-16,-16,-14,-18,-22,-7,-17,-3,-24,3,-18,14,-22,19,-13,13,-10,-7,-12,-13,-5],hair);
      line(-7,-17,2,-16,2,'#fff4');
    }
    if([2,5,6].includes(p.hair)){
      poly([-18,0,-20,-12,-13,-20,4,-22,18,-17,21,-10,12,-12,p.hair===2?2:9,p.hair===2?-3:-13,1,-11,-10,-12,-14,0],hair);
      line(-12,-16,1,-19,2,'#fff4');
    }
    if(p.hair===4||p.hair===7){
      for(let i=0;i<6;i++)oval(-15+6*i,-13-Math.sin(i*.65)*4,6,6,hair,ink,1.5);
      for(let i=0;i<3;i++)box(-22+i*3,-11,5,(p.hair===7?23:9)-i*2,2,hair,ink,1.4);
    }
  }
  switch(p.hat){
    case 1:case 7:
      box(-20,-23,39,16,[14,14,2,2],gear);
      box(-21,-12,42,5,2,'#455467');box(-21,-10,8,15,3,gear);
      if(p.hat===7){box(-4,-23,7,14,1,snow);oval(-17,-2,6,7,'#556673')}
      else {line(-12,-18,-7,-18,2,snow);box(-6,-17,11,4,1,'#34434a',null)}
      break;
    case 2:
      box(-19,-22,36,13,[11,11,2,2],gear);box(back?-26:-9,-13,34,5,2,gear);
      box(1,-19,9,5,1,snow,null);break;
    case 3:
      c.save();c.rotate(.17);oval(-3,-16,22,9,gear);box(-17,-12,33,5,1,ink);oval(6,-16,4,4,'#ffcb50');c.restore();break;
    case 4:poly([-21,-4,-20,-19,-4,-25,14,-21,20,-7,12,-12,-8,-11,-18,-2],gear);break;
    case 5:box(-19,-14,38,6,2,gear);line(-11,-12,0,-12,1.4,'#fff7');break;
    case 6:box(-18,-24,36,16,8,gear);box(-21,-15,41,7,2,gear);for(let i=-17;i<18;i+=5)line(i,-14,i,-10,1.6,shade);break;
  }
  c.restore();
}
