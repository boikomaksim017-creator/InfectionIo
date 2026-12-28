import { axe } from './Juggernaut.js';
import { juggernauts } from '../config/skins.js';
import { HEAVY } from '../config/rules.js';
import { arsenal } from '../config/weapons.js';
import { ink,brush } from './Ink.js';

const steel='#879aa5',light='#e0f2ed',dark='#384657',gold='#ffb22b',red='#f65333',aqua='#50f2ff';
const accents=[gold,'#f8882b','#bf7144','#48bda8','#aa92fa',gold,'#85aa4b',gold,'#ff6935','#e6ce2d','#81ebaf',aqua,light,'#d9513e','#d66941','#ffae28','#ff396d','#f7982f','#8be7cf','#acdf37',red,'#e7bf6a','#7fcb86','#77acff','#8baf48','#f6dd9c','#ef537d'];
export function weaponIcon(c,icon){
  const id=arsenal.findIndex(g=>g.icon===icon);
  if(id<0)return false;
  if(arsenal[id].offset){
    for(const s of [-1,1]){
      c.save();c.translate(s*-8,s*13);c.scale(.79,.79);model(c,id);c.restore();
    }
  }else model(c,id);
  return true;
}
// Local frame is 100 wide. The barrel points right. The slide and magazine
// move separately so the world model and HUD use exactly the same receiver.
export function model(c,id,kick=0,load=0,spin=0){
  if(id===HEAVY.axe){
    c.save();c.scale(.81,.81);c.translate(-31,0);axe(c,juggernauts[0]);c.restore();return;
  }
  const {box,oval,line,poly}=brush(c,3),tone=accents[id];
  const grip=(x,y,w=12)=>{poly([x,y,x+w,y,x+w-4,y+19,x-5,y+18],dark);line(x,y+13,x+5,y+13,2,steel)};
  const band=(x,y,n)=>{for(let i=0;i<n;i++)line(x+i*5,y,x+i*5-1,y+5,2.4)};
  const shine=(x,y,w)=>line(x,y,x+w,y,2,'#ffffffaa');
  if(id===18){
    poly([-20,-6,44,-13,36,1,25,7,-20,7],steel);poly([-16,3,33,0,41,-10,35,1,24,5,-16,5],light,null);
    box(-44,-6,26,13,4,'#ad5934');band(-37,-3,3);box(-22,-11,6,22,2,gold);return;
  }
  if(id===20){
    poly([-43,13,-34,-6,34,-6,43,13],dark);box(-44,11,88,9,3,steel);
    box(-27,-15,54,14,4,'#758558');box(-12,-22,24,10,5,red);shine(-6,-19,8);
    for(let i=-2;i<=2;i++)line(i*13,-1,i*13-4,6,5,gold);return;
  }
  if(id===19||id===24){
    oval(18,-23,10,10,null);box(-10,-29,21,14,4,dark);
    box(-20,-19,40,47,id===19?8:17,tone);box(-20,-8,40,23,4,dark);
    if(id===19){oval(0,1,8,7,tone);for(const x of [-3,3])oval(x,2,1.7,2,ink,null);box(-5,6,10,5,1,tone,null)}
    else {for(const y of [-6,6])for(const x of [-17,-5,7])box(x,y,10,10,2,tone,null)}
    poly([-14,-30,13,-30,27,-10,26,6,20,6,19,-8,9,-23,-14,-23],steel);shine(-13,-14,9);return;
  }
  if(id===10){
    poly([-44,11,-38,-2,32,-2,30,4,-21,6,-34,14],dark);
    poly([-16,-3,24,-25,24,24],null,ink,2);
    poly([23,-28,13,0,23,28],null,ink,8);poly([23,-28,13,0,23,28],null,tone,3);
    line(-25,-4,38,-4,6);line(-25,-4,38,-4,2,light);poly([33,-10,46,-4,33,2],tone);grip(-18,1);return;
  }
  if([0,12,15,21,25,26].includes(id)){
    const smg=id===15||id===26,rev=id===21;
    box(-16,1,25,16,6,null);grip(-23,3,17);
    box(-30,-10,smg?56:48,20,4,dark);
    if(smg){box(6,7+load*10,13,21,2,steel);box(5,23+load*10,15,5,1,tone);box(23,-10,16,10,2,ink);band(-8,-5,4)}
    if(rev){box(-30,-15,65,16,3,steel);oval(-9,-1,14,13,tone);for(const y of [-7,0,7])line(-14,y,-5,y,3)}
    else{
      const w=id===25?71:smg?54:62;
      box(-32-kick,-16,w,16,3,tone);shine(-28-kick,-13,w-8);band(-25-kick,-10,3);
      box(w-39-kick,-20,6,5,1,red);
      if(id===25)box(22,-1,14,8,1,steel);
      if(smg)box(-17,-23,18,8,2,dark);
    }
    line(-21,14+load*6,-12,14+load*6,4,tone);return;
  }
  if(id===9||id===17){
    box(-42,-9,21,24,7,null);box(-23,-24,24,25,7,null);
    if(id===9){
      box(-5,-11,50,24,12,steel);box(-4,-6,43,14,7,light);
      for(let j=0;j<7;j++)for(const y of [-11,12])line(j*5+4,y,j*5+5,y+Math.sign(y)*3,2);
    }else{
      c.save();c.translate(21,-2);c.rotate(spin);
      const teeth=[];for(let i=0;i<24;i++){let a=Math.PI*i/12,r=i%2?25:19;teeth.push(Math.cos(a)*r,Math.sin(a)*r)}
      poly(teeth,light);oval(0,0,13,13,steel);oval(0,0,6,6,gold);c.restore();
    }
    box(-33,-14,38,31,5,tone);shine(-28,-10,28);band(-24,-3,4);box(-28,9,27,7,2,dark);return;
  }
  grip(-19,3);
  if(id===6||id===13){
    box(-43,-14,77,22,4,'#85984d');box(-46,-17,9,28,2,dark);
    if(id===13){poly([26,-15,36,-15,47,-4,36,9,26,9],tone);grip(13,2,9)}
    else{oval(1,8,17,16,steel);oval(1,8,8,8,dark);box(27,-16,15,26,3,ink)}
    box(-14,-22,19,10,2,steel);shine(-36,-10,54);band(-32,-7,3);line(14,-12,14,6,5,gold);return;
  }
  if([8,11,16,23].includes(id)){
    box(-44,-11,31,23,7,dark);box(-33,-15,52,29,6,steel);box(12,-10,32,18,3,dark);
    box(-28,-10,40,18,4,ink);box(-24,-6,31,9,3,tone,null);shine(-21,-4,24);
    if(id===8){box(-10,6,27,21,8,red);line(-3,16,9,16,4,gold);box(32,-14,11,25,3,tone)}
    if(id===11||id===23)for(let i=0;i<3;i++)box(15+i*9,-13,5,24,2,tone);
    if(id===23)oval(-13,-2,15,15,tone),oval(-13,-2,8,8,ink);
    if(id===16){box(-12,-22,23,9,2,dark);box(32,-13,8,24,1,tone);line(16,-1,44,-1,3,tone)}
    return;
  }
  poly([-45,-10,-20,-7,-13,3,-30,6,-45,15],id===2||id===14?tone:dark);
  box(-46,-11,6,27,2,ink);box(-7,-8,51,10,2,steel);
  if(id===5||id===7){box(-8,1,24,23,4,'#707a43');band(-3,11,3)}
  if(id===7){
    for(let j=0;j<4;j++)box(4,-16+j*8,40,7,2,steel);
    for(let x of [18,35])box(x,-18,6,35,2,dark);
  }else if(id===2||id===14){
    c.save();c.translate(0,-3);c.rotate(load*.46);
    box(-6,-10,50,8,2,dark);box(1,-2,id===14?43:32,8,2,steel);box(2,1,25,11,2,tone);band(7,4,4);c.restore();
  }else{
    if(id!==5)poly([-5,5,8,5,11,20+load*11,0,24+load*11],steel);
    box(7,-10,id===4?12:22,16,3,tone);box(38,-10,9,13,2,dark);
  }
  box(-25,-12,32,19,3,tone);shine(-21,-9,24);line(-16-kick,-3,-5-kick,-3,4);band(-23,-3,2);
  if(id===4||id===22){box(-18,-23,29,9,2,dark);box(6,-26,9,14,2,aqua);box(-22,-25,8,13,2,steel)}
  if(id===1||id===3||id===5||id===7)box(-17,-19,18,8,2,id===3?aqua:dark);
}
