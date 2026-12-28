import { ink,paper,glass,rust,gold,accents,shade } from './Ink.js';

export function vehicle(b,type,w,d,n){
  const police=type==='car3',truck=type==='car1',van=type==='car2';
  const k=n%8,body=police?'#faf7de':van&&n%3===0?paper:accents[k];
  const trim=police?'#446896':shade[k];
  const roof=van?39:25,a=truck?-6:van?-w+5:-w*.66,end=w*.52;
  b.box(-w,-d,8,w*2,d*2,22,body,trim,'#65534a',ink,2.7);
  b.box(-w+1,-d,30,w*2-2,d*2,5,body,body,trim);
  if(truck){
    b.flat(36,()=>{
      b.rect(-w+4,-d+5,w-16,2*d-10,glass,ink);
      for(let j=0;j<5;j++)b.rect(-w+8,-d+10+j*13,w-26,9,'#806142');
    });
    if(n%2)b.box(-w+16,-17,36,32,34,23,'#ebb975','#be8147','#8d5c34');
  }
  b.box(a,-d+5,35,end-a,2*d-10,roof,body,body,trim);
  b.face(false,a,d-5,35+roof,()=>{
    b.rect(3,3,end-a-7,roof-7,glass,ink);
    b.path([[6,5],[end-a-20,5],[6,roof-6]],'#6fa3ac',null);
    if(van){
      b.rect(0,0,66,roof,body,ink);
      if(n%3===0){b.rect(25,4,11,30,'#ed4d3a');b.rect(15,14,31,10,'#ed4d3a')}
      else b.text(n%2?'SOS':'GAS',32,27,19,ink);
    }else if(!truck)b.rect((end-a)/2-2,0,6,roof,body,ink);
  });
  b.face(true,end,d-5,roof+35,()=>{
    b.rect(3,4,d*2-16,roof-7,glass,ink);
    b.path([[6,6],[d*2-24,6],[12,roof-5]],'#90c2c2',null);
    b.crack(23,5,2,paper);
  });
  b.face(false,-w,d,34,()=>{
    if(police){b.rect(48,0,62,22,'#345689');b.text('ПОЛИЦИЯ',79,15,11,paper,57)}
    for(let i=0;i<8;i++)b.rect(3+b.rand(w*2-14),b.rand(19),4+b.rand(9),2+b.rand(6),'#753d2cad');
    for(const x of [w*.36,w*1.63]){
      b.dot(x,21,15,15,ink,ink);
      b.dot(x,21,9,9,'#848d82',ink);b.dot(x,21,4,4,glass);
    }
    b.rect(2,1,7,10,'#f34933',ink);
  });
  b.face(true,w,d,31,()=>{
    b.rect(-3,15,d*2+6,10,'#a5a89d',ink);
    for(const x of [4,2*d-21])b.rect(x,2,17,10,paper,ink);
    b.rect(d-15,2,30,12,ink);b.line(d-12,7,d+12,7,'#a9aca5');
    b.rect(d-10,16,20,7,'#ffde81',ink,1);
  });
  if(!police&&n>=8&&n%3!==2){
    // Improvised roof rack. Rope and tarpaulin distinguish the evacuated cars.
    const center=(a+end)/2,half=Math.min(32,(end-a)*.4),z=roof+35;
    for(const y of [-20,17])b.box(center-half,y,z,half*2,4,5,glass,ink,ink);
    b.box(center-half,-15,z+4,half*2,30,15,n%2?'#9fa751':'#db9655',n%2?'#778446':rust,'#604536');
    for(const x of [center-half*.56,center+half*.56])b.box(x,-16,z+4,4,32,16,paper,'#b8b389',ink,ink,1);
  }
  if(police){
    b.flat(60,()=>b.text(String(20+n),17,8,17,glass,30));
    b.box(-21,-19,60,15,38,5,ink,ink,ink);
    for(const s of [-1,1])b.box(-20,s*10-7,65,13,14,6,s>0?'#fe5946':'#52bcfa',s>0?rust:glass,ink);
  }else if(n%3===2){
    b.flat(roof+36,()=>{b.rect(a+4,-20,end-a-8,40,'#536664',ink);b.crack(a+16,-15,3,paper)});
  }
  b.flat(36,()=>{
    for(let i=0;i<8;i++)b.dot(w-9-b.rand(21),b.rand(60)-30,2+b.rand(5),1+b.rand(3),rust);
  });
  if(n%3===1)b.face(false,a,d-4,38+roof,()=>{b.vine(7,2,6);b.vine(21,3,3)});
}
function shrub(b,x,y,n){
  for(let i=0;i<7;i++){
    const u=x+b.rand(41)-20,v=y-b.rand(15),s=10+b.rand(9);
    b.dot(u,v,s,s*.8,n%3===1?'#81984b':'#689352','#3e5736',1.5);
    b.dot(u-2,v-5,s*.8,s*.48,n%3===1?'#bbc957':'#9ccc5e');
    b.line(u-6,v-8,u,v-10,'#d7e58a',2);
  }
}
function lamp(b,n){
  b.box(-9,-9,0,18,18,13,'#c7c7b7',glass,ink);
  const x=[14,-8,0,9,-14,2,20,-4][n%8];
  b.line(0,-10,x,-94,ink,8);b.line(-1,-10,x-1,-94,'#9baba0',3);
  b.line(x,-93,x+25,-107,ink,6);
  b.rect(x+11,-110,33,12,paper,ink,3);
  b.rect(x+14,-105,27,5,gold);
  if(n%2)b.hazard(0,-49,24,11);
  else b.vine(x+18,-96,5);
}
function barrier(b,t,w,d,n){
  const flip=d>w;
  if(flip){[w,d]=[d,w];b.c.scale(-1,1)}
  const crate=t==='crate'||t==='prop38',fence=t==='fence',brick=t==='brick';
  const h=crate?53:fence?62:brick?59:39;
  if(fence){
    b.face(false,-w,0,h,()=>{
      b.rect(0,0,2*w,h,'#42625f35',ink);
      b.c.save();b.c.beginPath();b.c.rect(0,0,2*w,h);b.c.clip();
      for(let i=-h;i<2*w+h;i+=15)for(const s of [-1,1])b.line(i,0,i+s*h,h,'#48524a',1.5);
      b.c.restore();b.board(w,28,45,n%2?.28:-.3);
    });
    for(const i of [-w,0,w])b.box(i-3,-4,0,6,8,h+9,paper,'#74837c',glass);
    return;
  }
  const face=crate?'#d49650':brick?'#c16f50':'#a3aba2';
  b.box(-w,-d,0,2*w,2*d,h,crate?'#ffcd79':brick?'#e7a36f':'#e0dfc8',face,crate?'#885637':brick?'#9c503c':'#74847f');
  b.face(false,-w,d,h,()=>{
    if(brick){
      for(let y=0;y<5;y++){
        b.line(0,12*y,2*w,12*y,'#f8c898',1.6);
        for(let x=14*(1+y%2);x<2*w;x+=28)b.line(x,12*y,x,12*y+11,'#f8c898',1.4);
      }
    }else if(crate){
      for(let x=8;x<2*w;x+=12)b.line(x,2,x,h-1,'#774732');
      for(const j of [6,2*w-7])b.rect(j-3,0,6,h,glass,ink,1.5);
      b.board(w,h/2,w*1.86,n%2?.57:-.57);
      if(n%3===0)b.rect(w-10,14,20,20,paper,ink);
    }else{
      b.rect(1,h-10,2*w-2,9,'#78837d');
      if(t==='barricade'||n%3===0)b.hazard(3,3,2*w-6,13);
      else b.text(['X','13','→','☠'][n%4],w,26,27,rust);
    }
    if(!crate)b.crack(w*.46,1,4,glass);
    if(n%2&&!crate)b.vine(w*1.5,0,4);
  });
  if(crate)b.flat(h,()=>{
    for(const x of [-w+5,w-9])b.rect(x,-d,6,d*2,glass,ink,1);
    b.rect(-17,-16,34,32,n%2?paper:gold,ink,1.5);
    b.text(['↑↑','X','A4','!','02','V','III','→'][n%8],0,7,20,ink,30);
  });
  if(t==='barricade')for(const s of [-1,1])b.box(s*w*.74-6,-6,h,12,12,11,'#ffec88','#ff753d',rust);
}
export function street(b,t,w,d,n){
  if(t==='lamp')return lamp(b,n);
  if(t==='prop42'){shrub(b,-11,-4,n);shrub(b,11,2,n+1);return}
  if(t==='prop40'){
    for(let i=0;i<17;i++){
      const x=b.rand(41)-20,y=b.rand(10);
      b.path([[x,y],[x+b.rand(15)-7,y-7-b.rand(19)],[x+5,y]],['#6d9049','#94b854','#acce6d'][b.rand(3)],null);
    }return;
  }
  if(t==='prop41'||t==='prop4165'){b.flat(0,()=>b.crack(-10,-30,8,'#465450aa'));return}
  if(t==='prop43'){
    b.dot(0,0,30,15,'#465654',ink);b.dot(0,-3,26,12,'#82918a',ink);
    for(let x=-15;x<=15;x+=6)b.line(x-4,-9,x+4,3,glass,3);
    return;
  }
  if(t==='prop39'){
    b.box(-12,-12,0,24,24,4,'#ed692d',rust,rust);
    b.path([[-11,-4],[0,-39],[11,-4]],'#ff793a');
    b.path([[-7,-13],[-4,-23],[4,-23],[7,-13]],paper,null);return;
  }
  if(t==='propbench'){
    if(n%2)b.c.scale(-1,1);
    for(const i of [-33,26])b.box(i,-13,0,6,26,18,glass,ink,ink);
    for(let i=0;i<3;i++)b.box(-45,-15+10*i,18,90,9,5,'#ffbe72',rust,rust);
    b.box(-45,-16,26,90,5,17,'#edb372','#d6985b',rust);
    return;
  }
  if(t==='propparking'){
    b.line(0,0,0,-55,ink,5);
    b.rect(-16,-70,32,34,n%2?'#497ba2':rust,ink);b.text(n%2?'P':'!',0,-43,26,paper);
    b.line(-18,-35,16,-69,'#e7693f',4);return;
  }
  if(t==='barrel'){
    b.rect(-20,-42,40,42,'#e45633',ink);
    b.rect(-17,-41,7,41,'#ff9956');b.rect(12,-41,7,41,rust);
    for(const i of [-31,-10])b.rect(-21,i,42,5,glass,ink,1.4);
    b.dot(0,-42,20,9,'#fc8f44',ink);b.dot(7,-44,5,3,ink);
    b.dot(0,-19,10,10,gold,ink);b.text('!',0,-13,17);return;
  }
  if(t==='fountain'){
    b.dot(0,0,66,32,glass,ink);b.dot(0,-8,66,32,'#ecdfba',ink);
    b.dot(0,-9,57,25,n%2?'#84caba':'#9bb96a',ink);
    b.box(-11,-11,9,22,22,37,paper,'#cdbd9d','#857c69');
    b.dot(0,-47,28,13,'#ede3c3',ink);
    b.dot(0,-50,21,8,'#798f75');b.vine(-14,-45,5);return;
  }
  barrier(b,t,w,d,n);
}
