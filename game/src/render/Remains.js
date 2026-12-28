import { inks } from '../config/feedback.js';
import { enemies } from '../config/enemies.js';
import { face } from './Face.js';
import { infectedLook } from './Survivor.js';
import { helm } from './Juggernaut.js';
import { heavySkin,outfit,palette } from '../config/skins.js';
import { arsenal } from '../config/weapons.js';
import { clamp } from '../core/math.js';
import { project,sole } from './iso/Projection.js';
import { pose } from './Finish.js';

const dark='#1c2021',ivory='#fff4c9',unit=t=>clamp(t,0,1);
function line(c,a,b,x,y,w,color){
  c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(a,b);c.lineTo(x,y);c.stroke();
}
function oval(c,x,y,w,h,fill,edge=null,weight=1.6){
  c.beginPath();c.ellipse(x,y,w,h,0,0,6.2832);c.fillStyle=fill;c.fill();
  if(edge){c.strokeStyle=edge;c.lineWidth=weight;c.stroke()}
}
function stump(c,x,y,dye){
  line(c,x,y,x-3,y-6,4,dark);line(c,x,y,x-3,y-6,2,ivory);
  oval(c,x,y,5.1,3.8,dye[2],dye[0]);
  oval(c,x+3,y+1,2.4,2.5,dye[1]);oval(c,x-1,y-1,2,1,dye[3]);
}
function segment(c,b,p,t,dye,cloth){
  const {i,loose,u,side}=p,{variant:v,kind,mask,human,skin}=b;
  const heavy=human&&heavySkin(skin);
  const char=kind==='fire'&&t>.18,shock=kind==='tesla'&&t<.36;
  const coat=char?'#503531':shock?'#c3fcff':cloth;
  const outline=shock?'#12428b':dark;
  const cut=loose&&u>.04;
  const flail=Math.sin((u*1.35+.17)*Math.PI)*(1-u);
  if(i===1){
    c.translate(0,-22);c.rotate(side*(.21+flail*.28));c.scale(side,1);
    if(cut)stump(c,0,10,dye);
    if(char)oval(c,0,0,16,15,'#52332c',outline,2.4);
    else {
      c.save();c.scale(.93,.93);
      if(heavy){
        c.translate(0,39);helm(c,heavy,false,heavy.id===1002);
      }else face(c,human?outfit(skin):infectedLook(b.tone),1,false,'dead',human?'':b.tone);
      c.restore();
    }
    if(shock||kind==='acid'){
      oval(c,3,6,5,3,outline);line(c,0,5,5,5,1.2,ivory);
    }
    if(cut||kind==='rail'){
      oval(c,-8,-4,5,5,dye[1],dye[0]);line(c,-10,-5,-7,-6,2,dye[3]);
      line(c,-5,-3,-5,3,2,dye[2]);
    }
    return;
  }
  if(i===0){
    line(c,0,-13,0,9,heavy?38:23,outline);line(c,0,-13,0,9,heavy?32:18,heavy?heavy.steel:coat);
    if(heavy)line(c,-14,-8,14,-8,6,heavy.accent);
    if(human)line(c,-5,4,5,4,4,dark);
    if(shock){
      line(c,0,-12,0,7,3,ivory);
      for(let j=0;j<3;j++)line(c,-6,-10+j*5,6,-10+j*5,2.3,ivory);
    }else{
      const wound=kind==='buck'||kind==='boom'?9:5;
      oval(c,1,-3,wound,wound*.9,dye[2],dye[0]);
      oval(c,-1,-4,wound*.58,wound*.55,dye[0]);oval(c,4,-6,2,1.5,dye[3]);
      if(kind==='saw'){
        line(c,-7,4,8,-5,5,dye[0]);line(c,-7,3,8,-6,2,ivory);
      }
    }
    if(mask&&u>.04){
      if(mask&1)stump(c,0,-14,dye);
      if(mask&24)stump(c,0,9,dye);
      if(!b.light&&mask>=6){
        for(const [w,color] of [[4.8,dye[0]],[2.5,dye[1]]]){
          c.beginPath();c.moveTo(2,1);c.bezierCurveTo(23,7,0,17,13+Math.sin(23*t)*(1-u)*7,19);
          c.strokeStyle=color;c.lineWidth=w;c.stroke();
        }
      }
    }
    if(kind==='bolt'){
      c.rotate(p.angle-p.twist);line(c,-35,-5,22,-5,5,dark);line(c,-35,-5,22,-5,2,'#70eca1');
      line(c,-32,-5,-37,-10,3,'#27a96f');line(c,-32,-5,-37,0,3,'#27a96f');
      line(c,17,-9,24,-5,3,ivory);line(c,17,-1,24,-5,3,ivory);
    }
    return;
  }
  const leg=i>=4,s=i%2?1:-1;
  c.translate(s*(leg?3:5),leg?8:-10);
  const a=leg?s*(.17+v*.11+flail*.42):s*(.87+.34*v+flail*1.55);
  c.rotate(a+(i%2?.2:-.2)*Math.sin(15*t+i)*(1-u));
  const len=leg?12:10;
  const ex=side*(leg?-5:6),ey=len*1.92;
  for(const [w,col] of [[heavy?18:11,outline],[heavy?13:7,heavy?heavy.shade:leg&&human?palette[outfit(skin).trousers]:coat]]){
    line(c,0,0,0,len,w,col);line(c,0,len,ex,ey,w,col);
  }
  if(leg)line(c,ex-2,ey,ex+5,ey,5,outline);
  else oval(c,ex,ey,3.3,3.2,coat,outline);
  if(cut)stump(c,0,0,dye);
}

function signature(c,b,t,p,dye){
  const {kind,variant:v,light}=b;
  c.save();
  if((kind==='fire'||kind==='acid')&&t<1.17){
    const fire=kind==='fire',k=unit((1.17-t)*2.8);
    c.globalAlpha*=k;
    for(let i=0;i<(light?5:12);i++){
      const phase=(t*(fire?1.86:1.28)+i*.371)%1,x=Math.sin(i*37+v)*18+phase*6,y=9-phase*(fire?83:43);
      const size=(1-phase)*(fire?10:7);
      if(fire&&phase>.7)oval(c,x,y,2,3,'#ffb537');
      else if(fire){
        oval(c,x,y,size,1.97*size,'#f3521b','#a5361e');
        oval(c,x+1,y+3,size*.7,1.22*size,i%2?'#ffcd32':'#fff79a');
      }else oval(c,x,y,size,size,'#9bff32','#2f9540',2);
    }
  }else if(kind==='tesla'&&t<.49){
    c.globalAlpha*=unit((.49-t)*6);
    for(let s=-1;s<=1;s+=2){
      for(const [w,col] of [[6,'#245cf5'],[2.2,'#daffff']]){
        c.lineWidth=w;c.strokeStyle=col;c.beginPath();c.moveTo(0,-31);
        for(let j=0;j<8;j++)c.lineTo(s*(17+9*Math.sin(j*21+Math.floor(t*23))),-28+j*8);
        c.lineTo(0,20);c.stroke();
      }
    }
  }else if(t<.27){
    c.rotate(p.angle);const a=t/.27;
    c.globalAlpha*=1-a;
    if(kind==='saw'||kind==='bite'){
      c.rotate(kind==='saw'?-.72:1.02);
      for(let j=0;j<(kind==='bite'?3:1);j++){
        const y=j*8-5;
        line(c,-43+32*a,y,30+60*a,y,7,dye[0]);line(c,-39+32*a,y,30+60*a,y,3,ivory);
      }
    }else if(kind==='boom'||kind==='slam'){
      c.beginPath();c.ellipse(0,0,12+112*a,10+53*a,0,0,Math.PI*2);
      c.strokeStyle='#ffdd75';c.lineWidth=8*(1-a);c.stroke();
    }else{
      const r=kind==='rail'?146:kind==='buck'?79:44;
      for(let i=0;i<(light?3:8);i++){
        const y=(i-3.5)*(kind==='rail'?1.5:5);
        const x=r*(.44+a)*(.67+.33*Math.cos(21*i));
        line(c,4,y*.08,x,y,5,dye[0]);line(c,4,y*.08,x,y,2.8,dye[1]);
        oval(c,x+5,y,3,2,dye[3],dye[0],1);
      }
      if(kind==='rail')line(c,-29,0,r,0,2.5,'#fff6b4');
    }
  }
  c.restore();
}

export function drawFinish(scene,b,age){
  const iso=!!scene.cam,c=scene.c,{scale,x,y,human,tone}=b;
  if(age<0||age>=b.life||!scene.inView(x,y,460))return;
  const dye=inks[tone],cloth=human?palette[outfit(b.skin).cloth]:enemies[tone].color;
  const origin=iso?project(x-scene.cam.x,y-scene.cam.y):{x,y};
  const fade=b.kind==='acid'?unit((1.18-age)*2.9):unit((b.life-age)*1.6);
  if(!fade)return;
  c.save();c.lineCap='round';c.lineJoin='round';
  c.translate(iso?scene.cam.x+origin.x:x,iso?scene.cam.y+origin.y+sole:y+29*scale);
  c.globalAlpha*=fade*(1-.38*unit((age-.83)*3));
  const root=pose(b,b.pieces[0],age,iso);
  for(const i of [4,5,2,0,1,3]){
    const f=b.pieces[i],p=f.loose?pose(b,f,age,iso):root;
    if(!i||f.loose){
      const size=i?9:23;
      oval(c,p.x,p.ground,size*scale,size*.3*scale,'#16201637');
      if(f.loose&&p.u>.03&&p.u<.82&&!b.light){
        const prev=pose(b,f,Math.max(0,age-.041),iso);
        line(c,prev.x,prev.y,p.x,p.y,3.8*scale,dye[2]);oval(c,prev.x,prev.y,2.8*scale,2.4*scale,dye[1]);
      }
    }
    c.save();c.translate(p.x,p.y);c.scale(scale,scale*p.squish);c.rotate(p.twist);
    segment(c,b,{...p,i},age,dye,cloth);
    c.restore();
  }
  if(b.head&&age<.13){
    const t=age/.13;
    c.save();c.translate(0,-48*scale-b.air);c.scale(scale,scale);
    c.globalAlpha*=1-t;
    for(let i=0;i<10;i++){
      c.rotate(Math.PI/5);
      line(c,7+14*t,0,(i%2?25:34)+17*t,0,i%2?4:6,i%2?'#fff5b4':dye[1]);
    }
    c.restore();
  }
  if(age<1.17){
    c.save();c.translate(root.x,root.y);c.scale(scale,scale);signature(c,b,age,root,dye);c.restore();
  }
  if(human&&arsenal[b.held]){
    const t=unit(age/.63),k=1-(1-t)**2;
    scene.sprite(arsenal[b.held].icon,-root.side*(19+63*k),-27*(1-t)-160*t*(1-t),b.held?71:46,false,k*5);
  }
  c.restore();
}
