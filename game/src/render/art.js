import { floors } from '../config/places.js';
import { sprite } from './iso/Pack.js';
import { variation,TAU } from '../core/math.js';
import { enemies } from '../config/enemies.js';

const INK='#17201e',METAL='#c9d6d3',DARK='#526262',PAPER='#fffefa';
function line(c,x,y,u,v,w=4,color=INK){
  c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function path(c,pts,fill,stroke=INK,w=3){
  c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  c.fillStyle=fill;c.fill();
  if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke()}
}
function box(c,x,y,w,h,fill,r=3,stroke=INK){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=3;c.stroke()}
}
function dot(c,x,y,r,fill,stroke=INK){
  c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=3;c.stroke()}
}
function pistol(c){
  path(c,[[-21,-7],[12,-7],[12,5],[-4,5],[-9,19],[-21,19],[-16,4]],DARK);
  box(c,-21,-10,46,12,PAPER);box(c,12,-10,13,12,'#ffb628');
  for(let i=0;i<3;i++)line(c,-16+i*4,-7,-17+i*4,-2,2);
}
function weapon(c,id){
  if(id==='twin'){
    c.save();c.translate(-9,-12);pistol(c);c.restore();
    c.translate(10,9);pistol(c);return;
  }
  if(id==='bow'){
    path(c,[[-41,-8],[13,-6],[13,5],[-22,6],[-37,11]],'#be7440');
    path(c,[[6,-34],[25,-10],[25,10],[6,34],[15,11],[15,-11]],'#68dbab');
    line(c,7,-34,-24,0,2);line(c,7,34,-24,0,2);line(c,-30,0,39,0,4);
    path(c,[[33,-6],[46,0],[33,6]],METAL);
    return;
  }
  if(id==='rocket'){
    box(c,-20,4,10,19,DARK);box(c,-34,-11,60,22,'#708556');
    path(c,[[-45,-16],[-33,-10],[-33,10],[-45,16]],DARK);
    box(c,-19,-19,23,9,METAL);box(c,10,-13,9,26,'#ffcf33');
    path(c,[[25,-10],[36,-9],[47,0],[36,9],[25,10]],'#ff604d');
    line(c,-29,-6,5,-6,3,'#bcd78d');return;
  }
  if(id==='saw'){
    box(c,-9,-10,55,22,METAL,11);
    for(let i=0;i<7;i++)for(const d of [-1,1])line(c,i*6,d*10,i*6+3,d*13,3);
    line(c,1,1,37,1,3,DARK);box(c,-46,-6,24,17,INK);
    box(c,-27,-24,19,21,PAPER);box(c,-34,-14,33,31,'#ff932d',6);
    for(let i=0;i<3;i++)line(c,-27+i*6,-4,-27+i*6,7,3);return;
  }
  box(c,-26,1,11,20,DARK);box(c,-36,-13,48,25,METAL);
  if(id==='fire'){
    box(c,-16,7,25,17,'#fc5c30',7);box(c,-26,-17,22,10,'#faac1e');
    box(c,7,-6,27,12,DARK);box(c,28,-10,9,20,METAL);
    path(c,[[39,5],[38,-4],[45,-16],[44,-7],[50,-2],[47,6]],'#ff962b',INK,2);
    dot(c,-10,0,6,'#ff6126');return;
  }
  box(c,-37,-11,22,22,'#57468a');
  box(c,-17,-8,31,16,'#4adfff');box(c,13,-4,22,8,DARK);
  for(let i=0;i<4;i++)box(c,-11+i*7,-12,4,24,PAPER,2);
  dot(c,36,0,10,'#6beaff');dot(c,34,-3,4,'white',null);
  path(c,[[-25,-9],[-33,1],[-28,1],[-30,8],[-21,-2],[-26,-2]],'#fbe63a',null);
}
function monster(c,type){
  const color=enemies[type].color,large=type==='brute',head=large?15:19;
  line(c,1,0,-12,20,7);line(c,-12,20,-21,34,7);
  line(c,0,0,14,20,7);line(c,14,20,24,29,7);
  if(type==='jumper'){
    line(c,-13,13,-30,19,8);line(c,-30,19,-15,33,6);
    path(c,[[-25,-16],[-36,-31],[-17,-25],[-19,-39],[-8,-31]],color);
  }
  line(c,0,-18,0,9,8);
  line(c,0,-9,18,-6,6);line(c,18,-6,35,-13,6);
  line(c,0,-5,18,6,6);line(c,18,6,32,1,6);
  if(large){
    dot(c,-3,5,28,'#b062be');dot(c,1,9,19,'#ebafe7');
    for(const x of [-10,0,10])dot(c,x,11,4,'#a6fa42',null);
  }
  dot(c,-3,-23,head,color);
  dot(c,2,-25,2.4,INK,null);dot(c,10,-25,2.4,INK,null);
  line(c,-2,-31,5,-28,3);line(c,9,-28,13,-31,3);
  if(type==='gold'){
    path(c,[[-20,-37],[-24,-51],[-10,-43],[-4,-55],[4,-42],[15,-51],[13,-37]],'#ffd62c');
    dot(c,-4,-43,3,'#ee5630',null);line(c,-14,-28,-11,-33,3,PAPER);
  }else if(type==='spitter'){
    dot(c,-15,-2,12,'#9bfc22');dot(c,12,-14,9,'#276a39');dot(c,15,-14,5,'#c7ff33',null);
    dot(c,23,-9,3,'#68e531',null);
  }else line(c,2,-16,10,-18,2);
}
export function vector(c,id){
  c.lineCap='round';c.lineJoin='round';
  if(enemies[id])monster(c,id);
  else if(id==='brick'){
    box(c,-49,-11,98,22,'#9e5241');
    for(let row=0;row<2;row++)for(let i=0;i<5;i++){
      const left=-48+i*21-row*10;
      box(c,Math.max(-48,left),row*10-10,Math.min(48,left+19)-Math.max(-48,left),8,(i+row)%2?'#e79265':'#c96a51',1,null);
    }
  }else if(id==='barricade'){
    box(c,-49,-10,98,21,'#62462e',4);
    for(const row of [0,1]){
      const n=4+row,w=96/n,y=-10+row*10;
      for(let i=0;i<n;i++){
        const x=-48+i*w;
        box(c,x,y,w,10,row?'#cf9756':'#efc477',4);
        line(c,x+4,y+3,x+w-5,y+3,1.3,'#fff0ad');
      }
    }
    for(const x of [-30,30]){
      box(c,x-5,-11,10,22,'#14899c',2);
      line(c,x-2,-2,x+2,-5,1.6,'white');line(c,x-2,5,x+2,2,1.6,'white');
    }
  }else if(id==='fence'){
    box(c,-49,-6,98,12,'#95603e');
    for(let x=-44;x<49;x+=11){
      path(c,[[x-4,10],[x-4,-6],[x,-12],[x+4,-6],[x+4,10]],'#ecba78',INK,1.4);
      dot(c,x,2,1.4,INK,null);
    }
  }else weapon(c,id);
}

// Tiled painterly surfaces are generated once. Sampling is independent of camera motion.
export class Textures {
  constructor(){this.images=new Map()}
  get(ctx,key){
    if(!this.images.has(key)&&floors.includes(key))this.images.set(key,sprite('biomes',floors.indexOf(key)).img);
    if(!this.images.has(key)){
      const img=document.createElement('canvas');img.width=img.height=140;
      const c=img.getContext('2d'),rng=variation(6138);
      c.fillStyle={road:'#d7d9d4',grass:'#cfeaa3',sand:'#f7dda4',water:'#79d4ec',block:'#fffdf5'}[key];
      c.fillRect(0,0,140,140);c.lineCap='round';
      if(key==='block'){
        for(let i=0;i<=140;i+=70){
          line(c,i,0,i,140,1,'#eeeae0');line(c,0,i,140,i,1,'#eeeae0');
        }
      }else if(key==='water'){
        for(let i=0;i<6;i++){
          const x=(i%2)*54+12,y=10+i*22;
          c.beginPath();c.moveTo(x,y);
          for(let j=0;j<3;j++)c.quadraticCurveTo(x+j*18+9,y+8,x+j*18+18,y);
          c.strokeStyle=i%2?'#c0f7ff':'#55bcd8';c.lineWidth=3;c.stroke();
        }
      }else for(let i=0;i<(key==='grass'?10:58);i++){
        const x=6+rng()*128,y=7+rng()*126;
        if(key==='grass'){
          for(let a=-1;a<=1;a++)line(c,x+a*3,y,x+a*5,y-3-rng()*4,2,i%2?'#98c172':'#edfbb7');
        }else{
          const color=key==='sand'?(i%2?'#dfbc81':'#ffefbf'):(i%2?'#c4c9c4':'#e9ebe5');
          line(c,x,y,x+1+rng()*3,y,1+rng(),color);
        }
      }
      this.images.set(key,img);
    }
    return ctx.createPattern(this.images.get(key),'repeat');
  }
}
