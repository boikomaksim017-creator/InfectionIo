import { landmarks,floors } from '../../config/places.js';
import { landmark,terrain } from './Landmarks.js';
import { catalog } from '../../world/layout.js';
import { Ink,ink,paper,glass,rust,gold } from './Ink.js';
import { block } from './Blocks.js';
import { street,vehicle } from './Street.js';
import { U,V } from './Projection.js';

// A sheet is four columns wide. The same recipes feed both the renderer and PNG export.
export const sets=[
  ['home','Жилые дома',24],['shop','Магазины',24],['depot','Промзона',24],
  ['car0','Седаны',16],['car1','Пикапы',16],['car2','Фургоны',16],['car3','Патруль',16],
  ['wall','Бетон',8],['brick','Кирпич',8],['barricade','Баррикады',8],['crate','Ящики',8],
  ['lamp','Фонари',8],['prop42','Кусты',16],['prop40','Сухостой',8],
  ['kit','Малая архитектура',8],['hazard','Зона карантина',16],['scrap','Обломки',16],
  ['leaks','Разливы',16],['asphalt','Повреждения дорог',16],['growth','Зарастание',16],
  ['papers','Следы эвакуации',16],['tracks','Колея',16],['paving','Покрытия',24],
  ...landmarks.map(([key,label])=>[key,label,8]),['biomes','Ландшафты',24]
];
export const kit=['fence','propbench','propparking','prop39','prop43','fountain','barrel','prop38'];
export const stains=['hazard','scrap','leaks','asphalt','growth','papers','tracks'];
export const materials=['road','block','grass','sand','water','parking'];
const counts=Object.fromEntries(sets.map(([key,,n])=>[key,n]));
export function variant(key,x,y){
  let a=Math.imul(x,73856093)^Math.imul(y,19349663);
  a=Math.imul(a^(a>>>13),1597334677);
  return ((a^(a>>>16))>>>0)%(counts[key]||8);
}
function surface(b,t){
  const k=materials.indexOf(t);
  b.rect(-140,-140,280,280,['#b7bdb7','#e8e5ce','#bcd78a','#efcf93','#70becc','#c9cbc0'][k]);
  if(k===1)for(let i=-140;i<140;i+=70){
    b.line(i,-140,i,140,'#c7c7b5',2);b.line(-140,i,140,i,'#c7c7b5',2);
    b.line(i+2,-140,i+2,140,'#fffce6',2);
  }
  for(let i=0;i<165;i++){
    const x=b.rand(272)-136,y=b.rand(272)-136;
    b.rect(x,y,b.rand(6)+1,1+b.rand(3),i%2?'#ffffff47':'#34463320');
    if(k===2&&i%5===0)b.path([[x-4,y-5],[x,y],[x+5,y-7]],null,'#87a94c');
    if(k===4&&i%9===0)b.line(x,y,x+13,y,'#b9eef2',3);
  }
  if(k===0||k===5)b.crack(b.rand(130)-65,-80,10,'#41494342');
}
function decal(b,key,n){
  const c=b.c;
  c.rotate((n%4)*Math.PI/2+(b.r()-.5)*.24);
  if(key==='hazard'){
    c.globalAlpha=.77;
    const paint=[paper,gold,'#a94b35','#55645b'][n%4];
    if(n%3===0){
      b.dot(0,0,49,49,'#fff1c244',paint,5);
      for(let i=0;i<3;i++){c.rotate(Math.PI*2/3);b.path([[0,10],[-18,34],[18,34]],paint,null)}
      b.dot(0,0,6,6,paint);
    }else{
      b.text(['SOS','ЗОНА 04','СТОП','БАЗА','ВЫХОД','XIII','HELP','КПП'][n%8],0,6,32,paint,129);
      b.line(-61,-27,62,-27,paint,4);b.line(-61,17,62,17,paint,4);
      if(n%2)b.path([[-29,30],[7,30],[7,24],[31,39],[7,54],[7,48],[-29,48]],paint,null);
    }
    c.globalCompositeOperation='destination-out';
    for(let i=0;i<47;i++)b.rect(b.rand(120)-60,b.rand(80)-40,b.rand(13),b.rand(6),ink);
    c.globalCompositeOperation='source-over';c.globalAlpha=1;
  }else if(key==='asphalt'){
    b.crack(0,-62,13,'#36443a9c');b.crack(0,0,6,'#29363588');
    for(let i=0;i<22;i++)b.dot(b.rand(60)-30,b.rand(94)-47,b.rand(3)+1,b.rand(2)+1,'#26393465');
  }else if(key==='leaks'){
    const color=['#434636aa','#6ea832ad','#9053398f','#59889390'][n%4];
    for(let j=0;j<20;j++){
      const x=b.rand(93)-46,y=b.rand(76)-38,r=j<6?12+b.rand(16):2+b.rand(6);
      b.dot(x,y,r,r*.79,color);if(j<6)b.line(x-r/2,y-r*.46,x+3,y-r*.46,'#fffadd88',2);
    }
  }else if(key==='tracks'){
    for(const x of [-32,32]){
      const len=b.rand(5);
      for(let i=len;i<14;i++){
        c.globalAlpha=.13+b.r()*.21;
        b.line(x-6,-65+i*10,x+6,-60+i*10,ink,6);
      }
    }
  }else if(key==='papers'){
    for(let i=0;i<6;i++){
      c.save();c.translate(b.rand(98)-49,b.rand(80)-40);c.rotate(b.r()*3);
      b.rect(-9,-12,20,26,'#56564655');b.rect(-10,-13,19,24,paper,'#b2aa87',1);
      b.rect(-7,-10,13,5,i%2?rust:glass);
      for(let j=0;j<3;j++)b.rect(-7,j*4-2,10,1.7,'#867d6a');
      c.restore();
    }
  }else if(key==='growth'){
    for(let i=0;i<59;i++){
      const x=b.rand(117)-58,y=b.rand(63)-31;
      b.dot(x,y,b.rand(12)+2,b.rand(9)+2,['#7f9a4f90','#64904588','#a1b85c99'][i%3]);
      b.path([[x-4,y],[x-8,y-11],[x+2,y],[x+8,y-16],[x+5,y+4]],i%2?'#c3d66b':'#6d8942',null);
    }
  }else{
    for(let i=0;i<24;i++){
      const x=b.rand(113)-56,y=b.rand(80)-40,s=3+b.rand(11);
      b.path([[x,y],[x+s,y-3],[x+s+3,y+s*.5],[x+3,y+s*.8]],['#a09c8b','#b27253','#ede7cd','#9cbeb4'][(i+n)%4],'#5b635b',1.2);
    }
    if(n%2)b.board(11,0,93,-.33);
  }
}
export function sprite(key,n,w,d,scale=1){
  if(key==='kit'){key=kit[n];n=0}
  const desc=catalog[key],kind=desc?.kind;
  const tile=key==='paving'||key==='biomes',mark=stains.includes(key),building=kind&&kind!=='fountain';
  const car=key.startsWith('car'),flip=car&&(d>w);
  w=w??desc?.w??35;d=d??desc?.h??35;
  const width=tile?280:mark?160:Math.ceil((w+d)*U+42)*2;
  const foot=tile?140:mark?80:Math.ceil((w+d)*V)+(desc?.rise?desc.rise+44:building?210:137);
  const height=tile?280:mark?160:foot+Math.ceil((w+d)*V)+42;
  const img=document.createElement('canvas');
  img.width=Math.ceil(width*scale);img.height=Math.ceil(height*scale);
  const c=img.getContext('2d');c.scale(scale,scale);c.translate(width/2,foot);
  const b=new Ink(c,n+key.length*33);
  if(key==='biomes')terrain(b,floors[n%6]);
  else if(tile)surface(b,materials[n%6]);
  else if(mark)decal(b,key,n);
  else{
    if(key==='lamp')b.dot(6,1,18,8,'#25393652');
    if(desc.w||key==='barrel'){
      b.flat(0,()=>{
        b.rect(-w+11,-d+3,w*2+10,d*2+5,'#25393629');
        b.rect(-w+4,-d+2,w*2,d*2,'#192b3140');
      });
    }
    if(desc.rise){
      if(d>w)c.scale(-1,1);
      landmark(b,key,desc.w,desc.h,n);
    }else if(building)block(b,kind,w,d,n);
    else if(car){
      if(flip)c.scale(-1,1);
      vehicle(b,key,Math.max(w,d),Math.min(w,d),n);
    }else street(b,key,w,d,n);
  }
  return {img,width,height,foot};
}
