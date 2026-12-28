import { ink,paper,glass,rust,gold,accents,shade } from './Ink.js';

const signs=['АПТЕКА','МАРКЕТ','МОТЕЛЬ','КАФЕ','РАДИО','СЕРВИС','ВОДА','ПОЧТА','КИНО','ВОКЗАЛ','БАР','КЛИНИКА'];
const paint=['#f5e4bd','#ffd9ab','#f3e7d2','#ebdcc2','#e1e9d8','#fff0ca'];
function pane(b,x,y,w,h,style){
  b.rect(x-3,y-3,w+6,h+7,paper,ink);
  b.rect(x,y,w,h,style===1?'#e49545':glass,ink);
  if(style===1)b.rect(x+3,y+3,w-6,h*.68,'#ffe289');
  else{
    b.path([[x+2,y+2],[x+w*.74,y+2],[x+2,y+h*.61]],'#79b3b0',null);
    if(style===2)b.path([[x,y+h],[x+6,y+h*.48],[x+12,y+h*.59],[x+w*.58,y+4],[x+w-4,y+h*.4],[x+w,y+h]],'#202f31',null);
  }
  b.line(x+w/2,y,x+w/2,y+h,paper,2);
  b.line(x,y+h*.4,x+w,y+h*.4,paper,2);
  b.rect(x-5,y+h+2,w+10,5,'#c7c1a8',ink,1.5);
  if(style===0||style===3){
    b.board(x+w/2,y+h*.55,w+15,-.26);
    b.board(x+w/2,y+h*.38,w+12,style===0?.34:-.16);
  }
}
function masonry(b,w,h){
  for(let n=0;n<3;n++){
    const x=b.rand(w-38),y=h-12-b.rand(h-35);
    for(let i=0;i<5;i++){
      const row=Math.floor(i/2);
      b.rect(x+(i%2)*14+(row%2)*6,y-row*7,12,5,['#c58258','#b26645','#d39364'][b.rand(3)]);
    }
  }
  b.crack(10+b.rand(w-24),7,4);
  for(let i=0;i<20;i++)b.rect(b.rand(w-8),b.rand(h-4),3+b.rand(6),2,'#633f282c');
}
function tower(b,x,y,z,n){
  b.box(x,y,z,41,38,25,'#d7e1ca','#98aca8','#5f7777');
  b.face(false,x,y+38,z+25,()=>{
    b.rect(3,4,35,17,glass,ink);
    for(let j=6;j<21;j+=4)b.line(5,j,36,j,'#a0b7ad',1.7);
  });
  b.flat(z+25,()=>{
    b.dot(x+20,y+19,15,15,glass,ink);
    for(let i=-12;i<=12;i+=5)b.line(x+10,y+19+i,x+30,y+19+i,'#799995');
  });
  if(n%2)b.box(x+8,y-6,z,13,13,47,'#574d40','#b56947','#824633');
}
// A broken rescue helicopter on a few depot roofs.
function wreck(b,z,n){
  const c=b.c;
  c.save();c.translate(-20,-z-15);
  if(n%4===1)c.scale(-1,1);
  b.dot(0,0,85,27,'#27332f6e');
  for(let i=0;i<34;i++)b.dot(b.rand(160)-80,b.rand(42)-21,b.rand(9)+1,b.rand(4)+1,'#24383077');
  c.rotate(.23);
  b.path([[-3,-39],[-82,-43],[-91,-63],[-101,-64],[-98,-33],[-16,-19]],paper);
  b.rect(-79,-43,10,12,rust,ink,1);
  b.line(-106,-32,-81,-54,ink,4);b.line(-103,-54,-83,-31,ink,4);
  b.dot(-93,-43,5,5,gold,ink);
  for(const x of [4,52])b.line(x,-14,x-9,3,ink,5);
  b.line(-23,3,65,3,ink,5);b.line(65,3,78,-3,ink,5);
  b.path([[-33,-39],[0,-57],[47,-56],[78,-37],[88,-18],[68,-7],[-2,-10],[-33,-28]],n%4===1?'#e98b46':paper,ink,3);
  b.path([[38,-52],[49,-52],[75,-35],[78,-25],[43,-24]],glass);
  b.path([[47,-48],[54,-45],[70,-30],[61,-30]],'#84bdc1',null);
  b.crack(48,-45,3,paper);
  b.rect(3,-47,30,34,glass,ink);
  b.rect(4,-27,28,13,'#b8663b',ink);
  b.rect(-14,-38,5,16,rust);b.rect(-20,-33,17,5,rust);
  b.line(12,-57,12,-70,ink,7);
  b.line(-62,-60,83,-79,ink,6);b.line(12,-70,52,-43,ink,5);
  b.line(-64,-60,-55,-61,gold,4);b.line(78,-78,86,-79,gold,4);
  b.dot(12,-70,7,5,'#929d94',ink);
  c.restore();
}
function roof(b,w,d,z,n,kind,k){
  const home=kind==='home',shed=kind==='depot';
  const main=accents[k],dark=shade[k];
  b.box(-w-5,-d-5,z,2*w+10,2*d+10,10,home?main:'#bfc3ad',paper,'#958e76',ink,2.4);
  b.flat(z+10,()=>{
    b.rect(-w,-d,2*w,2*d,home?main:shed?'#aabbb5':'#c3c0ac',ink,1.6);
    for(let i=-w+8;i<w;i+=home?19:14){
      b.line(i,-d+2,i,d-2,'#34473949',2);
      b.line(i+3,-d+2,i+3,d-2,'#ffffe673',2);
    }
    for(let i=0;i<36;i++)b.rect(b.rand(w*2-12)-w+4,b.rand(d*2-9)-d+3,b.rand(9)+2,3,'#55442925');
    if(n%4===2||n%7===0){
      const x=-w*.33,y=d*.28;
      b.path([[x-46,y-17],[x-20,y-37],[x,y-25],[x+20,y-38],[x+44,y+2],[x+31,y+26],[x+13,y+20],[x-7,y+39],[x-30,y+26]],'#364444',ink,3);
      for(const i of [-23,-6,16])b.board(x+i,y,62,1.22+i*.01);
    }else if(!home){
      b.rect(-w+23,-d+23,w*.9,d*.82,'#87928c',ink,2);
      b.text(n%3?'SOS':'H',-w*.55+22,-d*.59+35,47,paper,w*.82);
    }
  });
  if(home){
    b.box(-w-4,-6,z+10,2*w+8,12,5,paper,main,dark);
    b.box(-w+18,-d+21,z+10,26,27,42,'#edc3a0','#cd7551','#965336');
    b.box(-w+15,-d+18,z+52,32,33,6,'#514f43','#c9a48a','#9d7460');
  }else{
    b.box(-w-5,d-3,z+10,2*w+10,8,7,paper,'#b1aa94','#777664');
    b.box(w-3,-d-5,z+10,8,2*d+2,7,paper,'#b1aa94','#777664');
  }
  if(shed&&n%6===3)return wreck(b,z+10,n);
  const u=w-75,v=-d+21;
  switch(n%6){
    case 0:case 3:
      tower(b,u,v,z+10,n);
      if(shed)tower(b,u-60,v,z+10,n+1);
      break;
    case 1:
      for(let j=0;j<2;j++){
        b.box(u-34,v+j*31,z+10,89,29,6,'#365460','#6f9290',ink);
        b.flat(z+16,()=>{
          for(let i=1;i<6;i++)b.line(u-34+i*15,v+j*31,u-34+i*15,v+j*31+29,'#98c2c4',1.7);
          b.line(u-34,v+j*31+14,u+55,v+j*31+14,'#98c2c4',1.7);
        });
      }
      break;
    case 2:
      b.box(u,v,z+10,50,45,38,'#e1e8c2','#7fb9b5','#537c81');
      b.box(u-2,v-2,z+48,54,49,6,'#e9dfba','#87918b',glass);
      b.face(false,u,v+45,z+48,()=>b.text('H₂O',25,24,17,ink));
      break;
    case 4:
      b.box(u,v,z+10,25,26,12,paper,'#958675',glass);
      b.face(false,u+12,v+12,z+22,()=>{
        b.line(0,0,0,-61,ink,4);
        for(let i=0;i<3;i++)b.line(-25+i*5,-55+i*10,24-i*5,-55+i*10,ink,3);
        b.dot(0,-62,4,4,'#ff5537',ink);
      });
      break;
    default:
      for(let j=0;j<3;j++)b.box(u+18*j,v+12,z+10,13,19,21+j*12,ink,'#bb7951','#8c4a31');
  }
}
export function block(b,kind,w,d,n){
  const home=kind==='home',shed=kind==='depot',k=(n*3+Number(home))%8;
  const h=(home?79:shed?99:94)+(n%3)*7,W=2*w,D=2*d;
  b.box(-w,-d,0,W,D,h,'#817865',paint[n%paint.length],['#b4b59f','#c4b095','#9eb1a6'][n%3],ink,3);
  b.face(true,w,d,h,()=>{
    b.rect(0,h-14,D,13,'#6e7466',ink);
    b.rect(1,1,D-2,14,'#48391e40');
    masonry(b,D,h);
    if(shed){
      for(let i=10;i<D;i+=19)b.line(i,2,i,h-13,'#656e6280',2);
      b.rect(26,20,D-52,28,glass,ink);
      b.text('БЛОК  '+(n+1),D/2,41,21,paper,D-60);
      b.hazard(25,h-30,53,12);
    }else{
      for(let i=0;i<2;i++)pane(b,18+i*(D/2-2),24,D*.28,32,(i+n)%4);
    }
    b.rect(D-12,0,7,h-4,'#89998f',ink);
    for(let i=15;i<h;i+=27)b.rect(D-14,i,11,5,'#4d635e',ink,1);
    if(n%2)b.vine(9,1,7);
  });
  b.face(false,-w,d,h,()=>{
    b.rect(0,h-12,W,12,'#8e8d77',ink);
    b.rect(0,1,W,12,'#50402829');masonry(b,W,h);
    const door=home?46:shed?W*.57:50;
    b.rect(w-door/2-4,h-64,door+8,64,paper,ink);
    b.rect(w-door/2,h-60,door,60,shed?'#667d79':n%3?'#8f6343':glass,ink);
    if(shed){
      for(let i=8;i<56;i+=8)b.line(w-door/2,h-i,w+door/2,h-i,'#303f40',1.6);
      b.hazard(w-door/2+2,h-12,door-4,9);
      b.text('0'+(n%9+1),w*.2,h-22,27,ink);
    }else{
      b.rect(w-16,h-53,32,21,'#8ebfbb',ink);
      b.dot(w+15,h-22,3,3,gold,ink);
      if(n%3!==1)b.board(w,h-24,door+16,.24);
      const windowWidth=w*.45;
      for(const s of [-1,1])pane(b,w+s*w*.64-windowWidth/2,h-53,windowWidth,34,(n+(s+1)/2)%4);
    }
    if(!home){
      b.rect(9,2,W-18,30,shade[k],ink);
      b.rect(11,3,W-22,25,accents[k]);
      b.text(shed?['ЭВАКУАЦИЯ','СКЛАД','КАРАНТИН','АНГАР'][n%4]:signs[n%signs.length],w,24,22,ink,W-74);
      if(!shed){
        for(let i=0;i<16;i++)b.rect(9+i*(W-18)/16,31,(W-18)/16,10,i%2?paper:shade[k],ink,1);
      }
    }else{
      b.rect(w-17,4,34,16,glass,ink);
      b.text(String(12+n),w,17,13,paper);
    }
    if(n%2===0){
      b.rect(W-35,h-40,22,29,'#efdd96',ink,1);
      b.text('!',W-24,h-18,20,rust);
    }
  });
  roof(b,w,d,h,n,kind,k);
  b.face(false,-w,d,h+10,()=>{
    for(let i=0;i<3+n%3;i++)b.vine(6+b.rand(W-12),0,2+b.rand(7));
    if(n%3===0){
      b.line(0,9,w*.48,27,ink);b.line(w*.48,27,w,12,ink);
      for(let j=1;j<6;j++)b.dot(j*w/6,15+12*Math.sin(j/6*Math.PI),3,5,j%2?gold:'#fd5f3d',ink,1);
    }
  });
}
