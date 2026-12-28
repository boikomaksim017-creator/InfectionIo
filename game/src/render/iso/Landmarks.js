import { ink,paper,glass,rust,gold,accents,shade } from './Ink.js';
import { pigments } from '../../config/places.js';

function star(b,x,y,r,color){
  b.path(Array.from({length:10},(_,i)=>{
    const a=i*Math.PI/5,l=i%2?r*.46:r;
    return [x+Math.sin(a)*l,y-Math.cos(a)*l];
  }),color,ink,1.3);
}
export function terrain(b,key){
  b.rect(-140,-140,280,280,pigments[key]);
  for(let i=-140;i<140;i+=70){
    if(key==='pier'){
      for(let j=0;j<3;j++){
        const y=i+j*70/3;
        b.line(-140,y,140,y,'#906546',2);b.line(-140,y+2,140,y+2,'#efca98');
        for(let x=-139+j*44;x<140;x+=140){
          b.line(x,y,x,y+23,'#936c54');
          for(const d of [5,17])b.dot(x+5,y+d,1.8,1.8,glass);
          b.line(x+10,y+12,x+31+b.rand(57),y+11,'#aa785791',1.4);
        }
      }
    }else if(key==='rails'){
      for(let x=-132;x<140;x+=28)b.rect(x,i+5,10,60,'#866b58','#625141',1);
      for(const y of [i+16,i+54]){
        b.rect(-140,y-3,280,7,'#46585d');b.rect(-140,y-2,280,3,'#e1e4dc');
        for(let x=-127;x<140;x+=28)b.dot(x,y+2,2,2,ink);
      }
    }else if(key==='mosaic'){
      for(let j=-140;j<140;j+=70){
        b.rect(i,j,70,70,(i+j)%140?'#f8eaca':'#f6c6a9','#c18d7d');
        b.dot(i+35,j+35,23,23,(i+j)%140?'#f5d477':'#a2dcd7','#ac8767',2);
        star(b,i+35,j+35,17,paper);
      }
    }
  }
  for(let j=0;j<130;j++){
    const x=b.rand(268)-134,y=b.rand(268)-134;
    b.rect(x,y,b.rand(6)+1,1+b.rand(3),j%2?'#ffffff55':'#34463326');
    if(key==='snow'&&j%9===0){
      b.dot(x,y,16,6,'#a8cddf74');b.dot(x-3,y-3,18,6,'#f8ffff');
      b.line(x+4,y-8,x+4,y+2,'white');b.line(x-1,y-3,x+9,y-3,'white');
    }
    if(key==='moss'&&j%3===0){
      b.dot(x,y,7,5,'#507a4b55');
      b.path([[x-8,y-7],[x,y],[x+5,y-12],[x+3,y+1],[x-3,y+2]],j%2?'#739e4d':'#d7e87c',null);
      if(j%12===0)b.dot(x,y-5,3,3,'#ffe792');
    }
    if(key==='clay'&&j%12===0){
      b.dot(x,y,9,4,'#a85e3f');b.dot(x-1,y-2,8,3,'#f7be87');
      b.crack(x-8,y,4,'#96463154');
    }
  }
  if(key==='mosaic'||key==='pier')b.crack(b.rand(140)-70,-96,12,'#553c3177');
}

function train(b,key,w,d,n){
  const light=accents[n],dark=shade[n],engine=key==='engine',freight=key==='freight';
  const base=freight?0:19,h=freight?82:59;
  if(!freight){
    b.box(-w,-d,9,w*2,d*2,11,glass,glass,ink);
    b.face(false,-w,d,23,()=>{
      for(const x of [25,53,2*w-53,2*w-25]){
        b.dot(x,11,12,12,ink);b.dot(x,11,7,7,'#859695');b.dot(x,11,3,3,glass);
      }
    });
  }
  b.box(-w,-d,base,w*2,d*2,h,paper,light,dark);
  b.face(false,-w,d,base+h,()=>{
    b.rect(1,h-13,2*w-2,10,dark);
    if(freight){
      for(let x=10;x<w*2-4;x+=14){
        b.line(x,4,x,h-5,dark,5);b.line(x+2,5,x+2,h-6,'#ffffff55',2);
      }
      b.rect(13,17,85,32,ink);b.text('Q–0'+(n+1),55,42,24,paper);
      b.hazard(2*w-65,h-26,57,15);
    }else{
      b.rect(1,29,w*2-2,7,paper);
      for(let x=8;x<w*2-24;x+=32){
        b.rect(x,6,24,20,glass,ink);b.line(x+3,17,x+11,9,'#b5ecf1',3);
        if(b.rand(4)===0)b.board(x+12,17,33,.43);
      }
      b.rect(2*w-51,3,40,h-6,dark,ink);b.rect(2*w-46,8,30,17,glass,ink);
      b.line(2*w-31,3,2*w-31,h-3,ink);
      b.text('13',32,52,17,ink);
    }
    for(let i=0;i<17;i++)b.rect(b.rand(w*2-6),h-4-b.rand(12),4,3+b.rand(6),'#86492eab');
  });
  b.face(true,w,d,h+base,()=>{
    if(freight){
      for(let j=0;j<2;j++){
        b.rect(3+j*d,4,d-6,h-8,dark,ink);
        for(const x of [11,31])b.line(x+j*d,6,x+j*d,h-6,paper,3);
      }
    }else{
      b.rect(6,5,d*2-12,23,glass,ink);
      b.line(d,5,d,28,ink,4);b.hazard(4,44,d*2-8,12);
      for(const x of [13,2*d-13])b.dot(x,36,6,6,engine?gold:'#f65541',ink);
    }
  });
  b.flat(base+h,()=>{
    for(let x=-w+9;x<w;x+=15)b.line(x,-d+3,x,d-3,'#79685166',3);
    b.crack(-w+30+b.rand(65),-d+5,6);
  });
  if(engine){
    b.box(-87,-35,base+h,118,70,12,light,dark,glass);
    b.flat(base+h+12,()=>{
      for(const x of [-60,-4]){
        b.dot(x,0,24,24,glass,ink);
        for(let j=-14;j<=14;j+=7)b.line(x-13,j,x+13,j,paper,2);
      }
    });
    b.box(64,-28,base+h,45,56,7,glass,glass,ink);
  }
}
function tower(b,key,n){
  const color=accents[n];
  if(key==='beacon'){
    b.dot(0,0,73,36,glass,ink,3);
    for(let i=0;i<4;i++){
      const y=-i*33,r=52-i*6;
      b.path([[-r,y],[-r+6,y-33],[r-6,y-33],[r,y],[r*.66,y+10],[0,y+14],[-r*.66,y+10]],i%2?'#ed6545':paper);
      b.path([[r*.6,y+9],[r*.55,y-24],[r-6,y-33],[r,y]],'#5f372c47',null);
    }
    b.rect(-12,-27,24,36,glass,ink);b.dot(0,-71,9,10,'#86d2dc',ink,3);
    b.dot(0,-127,50,16,glass,ink);b.rect(-26,-161,52,30,'#ffec75',ink,4);
    for(let x=-12;x<=12;x+=12)b.line(x,-158,x,-132,rust,2);
    b.dot(0,-161,36,10,color,ink);
    b.path([[-36,-162],[0,-188],[36,-162],[0,-154]],color);
    b.line(0,-188,0,-203);b.dot(0,-202,4,4,'#ff7156',ink);
    b.crack(-22,-103,5);
    if(n%2)b.board(1,-8,39,-.45);
    if(n&2)b.vine(25,-130,7);
  }else if(key==='signal'){
    b.box(-25,-22,0,50,44,13,glass,glass,ink);
    b.rect(-6,-110,12,99,paper,ink);
    for(let i=0;i<3;i++)b.rect(-5,-28-i*21,10,10,rust);
    b.rect(-19,-135,38,83,glass,ink,3);
    for(let i=0;i<3;i++){
      b.dot(0,-119+i*25,10,10,i===n%3?['#ff5233',gold,'#beff67'][i]:ink,ink);
      b.line(-11,-131+i*25,10,-131+i*25,paper);
    }
    b.rect(6,-52,32,19,color,ink);b.text('0'+n,22,-37,14);
  }else{
    const crane=key==='gantry',paint=crane?gold:'#da6742';
    b.box(-65,-50,0,130,100,16,'#a7a896',glass,ink);
    for(const s of [-1,1]){
      b.line(55*s,-12,14*s,-158,ink,13);b.line(55*s,-12,14*s,-158,paint,7);
      for(let i=0;i<4;i++){
        const a=49-10*i,y=-24-i*33;
        b.line(s*a,y,-s*(a-9),y-33,ink,5);b.line(s*a,y,-s*(a-9),y-33,paint,2);
      }
    }
    b.hazard(-55,-26,110,13);
    if(crane){
      b.line(-67,-133,10,-182,ink,4);b.line(10,-182,126,-133,ink,4);
      b.rect(-82,-146,216,15,paint,ink,3);
      for(let j=0;j<10;j++)b.line(-77+j*20,-144,-68+j*20,-134,rust,3);
      b.line(-66,-135,-66,-148,glass,3);
      b.rect(-58,-131,54,39,paint,ink);b.rect(-52,-125,42,19,glass,ink);
      b.line(105,-131,105,-90+n*7,ink,3);b.line(118,-131,105,-90+n*7,ink,3);
      b.hazard(89,-90+n*7,32,15);b.path([[105,-75+n*7],[105,-64+n*7],[117,-69+n*7]],null,ink,5);
    }else{
      b.rect(-30,-165,60,15,paint,ink);b.rect(-13,-181,26,16,glass,ink);
      b.line(0,-181,0,-200);b.path([[0,-199],[30,-193],[0,-186]],color);
      b.box(15,9,0,39,35,49,glass,ink,rust);
      b.flat(49,()=>b.dot(34,26,13,13,color,ink));
    }
  }
}

function wild(b,key,n){
  const color=accents[n],dark=shade[n];
  if(key==='dome'){
    b.dot(0,0,110,54,glass,ink,3);
    b.dot(0,-29,101,83,'#d7eaf0',ink,3);
    for(const a of [-1,1]){
      b.path([[0,-111],[a*42,-73],[a*63,-23],[a*61,34],[a*16,51],[0,52]],null,'#789ab1',3);
      b.path([[a*41,-103],[a*42,-73],[a*81,-76],[a*63,-23],[a*100,-28],[a*61,34]],null,'#789ab1',3);
    }
    b.path([[-81,-76],[-42,-73],[0,-87],[42,-73],[81,-76]],null,'#789ab1',3);
    b.dot(0,-108,31,9,paper,ink);b.dot(0,-112,23,6,color,ink);
    b.box(-40,25,0,80,54,51,paper,color,dark);
    b.face(false,-40,79,51,()=>{b.rect(15,9,50,42,glass,ink);b.line(40,9,40,50,ink,4);b.hazard(4,0,72,8)});
    b.crack(45,-77,5);
    if(n%2)b.board(22,16,52,.24);
    for(const x of [-43,-34,-23])b.path([[x,-45],[x+5,-46],[x+2,-25-b.rand(11)]],paper,glass,1);
  }else if(key==='spruce'){
    b.rect(-7,-57,14,68,rust,ink);
    for(let i=0;i<3;i++){
      const r=47-i*8,y=-12-i*33;
      b.path([[-r,y],[0,y-57],[r,y],[r*.3,y-4],[0,y+7],[-r*.4,y-5]],['#336361','#488377','#69a18b'][i]);
      b.path([[-r*.85,y-15],[0,y-60],[r*.85,y-15],[12,y-19],[0,y-10],[-9,y-22]],'#f6ffff','#5d7781');
      b.dot(b.rand(18)-9,y-20,8,3,'#c7e4f2');
    }
  }else if(key==='radar'){
    b.box(-50,-45,0,100,90,25,paper,color,dark);
    b.rect(-12,-89,24,64,glass,ink);b.hazard(-22,-45,44,12);
    const c=b.c;c.save();c.translate(0,-108);c.rotate(n%2?-.55:.55);
    b.path([[-76,0],[76,0],[40,41],[0,51],[-40,41]],'#8eaab7',ink,3);
    b.dot(0,0,76,29,paper,ink,3);b.dot(0,0,56,19,'#bedbe3',glass);
    for(const x of [-60,0,60])b.line(x,0,0,-58,glass,3);
    b.dot(0,-58,9,9,color,ink);c.restore();
    b.line(-28,-26,-52,-103,glass,3);
    b.path([[-52,-103],[-83,-96],[-71,-86],[-52,-91]],color);
  }else if(key==='mesa'){
    for(let i=0;i<4;i++){
      const r=108-i*14-b.rand(7),y=18-i*28,x=b.rand(16)-8;
      const rim=[[-r+x,y-28],[x-r*.7,y-50],[x+r*.4,y-53],[x+r,y-24],[x+r*.63,y-4],[x-r*.49,y-9]];
      b.path([...rim.slice(0,1),...rim.slice(3).reverse().map(([a,t])=>[a,t+25]),[x+r,y-5],[x+r,y-24]],i%2?'#cc6440':'#ad4e39');
      b.path(rim,i===3?'#ffc68b':'#eb9361');
      b.line(x-r*.43,y-11,x+r*.55,y-7,'#ffd895',3);
      b.crack(x-15,y-33,3);
    }
  }else if(key==='cactus'){
    for(const a of [-1,1]){
      const y=-52+a*9;
      for(const [w,t] of [[17,ink],[12,'#72aa61']])b.path([[0,-26],[a*23,-34],[a*28,y],[a*28,y-7]],null,t,w);
    }
    b.dot(0,-41,15,51,'#8dc755',ink,3);b.line(-4,-82,-4,-1,'#577c42',3);
    for(let i=0;i<7;i++)b.line(8,-73+i*10,12,-76+i*10,paper);
    for(const i of [-1,0,1])b.dot(i*7,-94+4*Math.abs(i),5,7,i?'#ff7755':gold,ink,1.3);
  }else if(key==='glasshouse'){
    b.box(-119,-77,0,238,154,61,'#bfefde','#8dd5b7','#5c9d8b');
    b.path([[-169,-79],[-103,-148],[102,-46],[35,23]],'#a3e6dc');
    b.path([[35,23],[102,-46],[169,-44]],'#71baad');
    for(let i=0;i<=6;i++){
      const x=-169+i*34,y=-79+i*17;
      b.line(x,y,x+66,y-69,glass,5);b.line(x,y,x,y+61,glass,5);
      if(i%2)b.line(x+25,y-15,x+57,y-49,paper,4);
      if(i<6)b.vine(x+11,y-6,4+b.rand(6));
    }
    b.line(-138,-111,68,-9,glass,4);b.crack(-15,-74,5);
    b.face(true,119,77,61,()=>{
      b.rect(42,1,71,59,glass,ink);b.hazard(43,2,70,12);b.line(77,14,77,60,paper);
      b.vine(120,1,7);b.board(63,35,59,.44);
    });
  }else if(key==='spores'){
    for(const [x,y,h] of [[-8,-10,66],[24,4,43],[-29,11,30]]){
      const r=h*.51;
      b.dot(x,y-h*.39,r*.42,h*.55,paper,ink);
      b.dot(x,y-h,r,r*.65,x===24?gold:color,ink,3);
      b.dot(x,y-h+r*.31,r*.91,r*.22,dark,ink);
      for(let j=0;j<7;j++)b.dot(x+b.rand(r)-r/2,y-h-b.rand(r*.44),r*.12,r*.08,paper);
    }
  }else{
    for(let i=0;i<7;i++){
      const a=i*.89,x=Math.cos(a)*57,y=Math.sin(a)*31;
      b.path([[0,1],[x*.5-11,y*.5-13],[x,y-8],[x*.6+9,y*.6+9]],i%2?'#68a050':'#bed85d');
    }
    b.line(0,-12,-12,-74,ink,20);b.line(0,-12,-12,-74,'#6fb95d',14);
    b.dot(0,-80,48,41,n%2?'#ee7354':'#c73554',ink,3);
    b.path([[-43,-88],[45,-95],[29,-68],[-19,-65]],'#4e2f44');
    for(let j=0;j<5;j++){
      const x=-33+j*15;
      b.path([[x,-88],[x+10,-89],[x+6,-76]],paper,ink,1);
      b.dot(x,-105+b.rand(8),4,3,gold);
    }
    b.vine(30,-58,6);
  }
}

function carnival(b,key,n){
  const color=accents[n],dark=shade[n];
  if(key==='wheel'){
    b.box(-74,-37,0,148,74,14,glass,glass,ink);
    const point=(i,r)=>[Math.cos(i*Math.PI/6)*r,Math.sin(i*Math.PI/6)*r-105];
    for(const r of [89,76]){b.dot(0,-105,r,r,'#ffffff0d',ink,7);b.dot(0,-105,r,r,'#ffffff0d',color,3)}
    for(let i=0;i<12;i++){
      b.line(0,-105,...point(i,88),glass,3);
      const [x,y]=point(i,88);
      if(i===(n+4)%12)continue;
      b.rect(x-12,y-2,24,21,accents[(i+n)%8],ink);b.rect(x-9,y,18,8,glass);
      b.line(x-12,y-3,x+12,y-3,paper,3);
    }
    for(const a of [-1,1]){
      b.line(a*47,5,0,-105,ink,12);b.line(a*47,5,0,-105,'#ef6d4c',7);
    }
    b.vine(-79,-101,4+b.rand(6));b.vine(70,-68,4+b.rand(4));
    b.dot(0,-105,22,22,gold,ink,3);star(b,0,-105,18,color);
  }else if(key==='circus'){
    b.rect(-88,-68,176,77,paper,ink);b.dot(0,8,88,26,paper,ink);
    for(let i=0;i<9;i++){
      const x=-90+i*20,y=28-19*Math.pow((i-4)/4,2);
      b.rect(x,-63,20,y+63,i%2?paper:'#ed6556',ink,1);
    }
    b.path([[-28,28],[0,-56],[28,28],[0,34]],glass);
    for(let i=0;i<10;i++){
      const x=-100+i*20,y=-49-18*Math.pow((i-5)/5,2);
      b.path([[0,-130],[x,y],[x+20,y]],i%2?color:paper,ink,1.6);
      b.dot(x+10,y,10,9,i%2?dark:gold,ink);
    }
    b.line(0,-130,0,-159,ink,4);b.path([[0,-159],[43,-150],[0,-138]],'#f86451');
    b.dot(0,-60,19,19,gold,ink);star(b,0,-60,16,'#ff7461');
    b.board(13,10,60,-.28);b.vine(-68,-54,5+b.rand(5));b.crack(56,-29,5);
  }else{
    b.box(-53,-32,7,106,64,41,paper,'#ed7052',dark);
    b.face(false,-53,32,48,()=>{
      for(let j=4;j<100;j+=22)b.rect(j,1,8,38,paper);
      b.rect(18,6,71,22,gold,ink);b.text('POP!',54,24,19);
      for(const x of [18,87]){b.dot(x,42,13,13,ink);b.dot(x,42,7,7,paper)}
    });
    for(const x of [-50,48])b.line(x,-42,x,-88,ink,5);
    for(let i=0;i<42;i++)b.dot(b.rand(84)-42,-40-b.rand(23),5,5,i%2?paper:gold,'#9b682f',1);
    b.box(-56,-36,84,112,72,9,paper,color,dark);
    b.flat(93,()=>{for(let x=-54;x<50;x+=23)b.rect(x,-35,11,70,color)});
  }
}
export function landmark(b,key,w,d,n){
  if(['wagon','freight','engine'].includes(key))train(b,key,w,d,n);
  else if(['beacon','gantry','signal','derrick'].includes(key))tower(b,key,n);
  else if(['wheel','circus','popcorn'].includes(key))carnival(b,key,n);
  else wild(b,key,n);
  // A scatter of chipped paint, stones and fragments along the foot of the facade.
  for(let i=0;i<9;i++){
    const x=(b.r()-.52)*w*1.35,y=(w+d)*.36+b.rand(12)-Math.abs(x)*.32;
    b.dot(x,y,2+b.rand(6),2+b.rand(3),i%3?['#a39578',paper,glass][b.rand(3)]:accents[n],ink,1.3);
  }
}
