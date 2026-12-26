'use strict';
const $=q=>document.querySelector(q), canvas=$('canvas'), c=canvas.getContext('2d');
const sheet=new Image(), keys=new Set(), mouse={x:930,y:420,down:false};
const guns=[
 {name:'Пистолет',icon:16,delay:.25,power:2,range:850},
 {name:'Автомат',icon:19,delay:.09,power:2,range:950},
 {name:'Дробовик',icon:18,delay:.64,power:2,range:375}
];
const cars=[[290,260,32],[1070,245,34],[340,652,35],[1110,630,33]];
const barrels=[[476,279],[940,560],[200,490],[1220,367],[733,188],[616,700]];
const boxes=[[160,185],[1220,710],[700,610],[690,285],[145,690,1],[1240,185,1]];
const scenery=[[42,62,171,99],[42,1340,680,101],[42,88,735,85],[42,1300,145,78],
 [43,406,455,65],[43,1170,469,69],[41,845,315,72],[41,504,601,71],
 [39,171,290,48],[39,187,309,42],[39,965,696,45],[39,961,213,50],
 [40,110,363,59],[40,576,165,48],[40,820,727,60],[40,1030,720,54],[40,1297,525,54]];
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)), dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
let p,foes,loot,supplies,drums,fx,clock,wave,left,score,mode='menu',nextSpawn,flash,cycle;
let best=0;
try{best=Number(localStorage.infectionBest)||0}catch{}
function reset(){
 p={x:700,y:438,hp:100,wait:0,hurt:0,gun:0,ammo:0};
 loot=[[1,550,395,90],[2,855,488,24],[2,165,570,24],[1,1185,303,90]].map(([gun,x,y,ammo])=>({x,y,gun,ammo}));
 supplies=boxes.map(([x,y,med])=>({x,y,med,cool:0}));
 clock=score=flash=cycle=0; wave=0; fx=[]; newWave();
}
function newWave(){
 wave=wave%5+1;
 if(wave===1){cycle++; drums=barrels.map(([x,y])=>({x,y,live:true}))}
 foes=[]; left=30;nextSpawn=1;
 for(let i=0;i<(wave===5?50:6+wave*2);i++)spawn();
}
function spawn(){
 let x,y;
 do{
   const along=Math.random()<.5,edge=Math.random()<.5;
   x=along?35+Math.random()*1330:edge?30:1370;
   y=along?edge?130:758:150+Math.random()*580;
 }while(dist(p,{x,y})<340);
 foes.push({x,y,hp:wave>=4?4:3,speed:45+wave*11+Math.random()*24,
   step:Math.random()*4,alert:0,hit:0});
}
function resume(){
 if(mode==='dead')reset();
 mode='play';$('section').hidden=true;
}
function stop(dead=false){
 mode=dead?'dead':'pause';mouse.down=false;keys.clear();
 $('h1').textContent=dead?'ИГРА ОКОНЧЕНА':'ПАУЗА';
 $('#result').textContent='Волна '+wave+' из 5　·　Очки '+score+'　·　Рекорд '+best;
 $('button').textContent=dead?'Ещё раз':'Продолжить';$('section').hidden=false;
}
$('button').onclick=resume;
onblur=()=>{if(mode==='play')stop()};
onkeydown=e=>{
 if(e.repeat)return;
 if(e.code==='Escape'&&mode==='play')return stop();
 if(mode!=='play'){
   if((e.code==='Enter'||mode==='pause'&&e.code==='Escape')&&!$('button').disabled)resume();
   return;
 }
 keys.add(e.code);
 if(e.code==='KeyE'){
   const item=near();
   if(!item)return;
   const old={x:item.x,y:item.y,gun:p.gun,ammo:p.ammo};
   p.gun=item.gun;p.ammo=item.ammo;
   loot.splice(loot.indexOf(item),1);
   if(old.gun)loot.push(old);
 }
};
onkeyup=e=>keys.delete(e.code);
function aim(e){
 const b=canvas.getBoundingClientRect();
 mouse.x=(e.clientX-b.left)*1400/b.width;mouse.y=(e.clientY-b.top)*840/b.height;
}
canvas.onpointermove=aim;
canvas.onpointerdown=e=>{if(!e.button&&mode==='play'){aim(e);mouse.down=true;canvas.setPointerCapture(e.pointerId)}};
onpointerup=onpointercancel=()=>mouse.down=false;
function near(){return loot.find(a=>dist(a,p)<61)}
function active(){return p.ammo?p.gun:0}
function move(a,dx,dy){
 for(const axis of ['x','y']){
   const old=a[axis];
   a[axis]+=axis==='x'?dx:dy;
   if(cars.some(([x,y])=>Math.abs(a.x-x)<91&&Math.abs(a.y-y)<53))a[axis]=old;
 }
 a.x=clamp(a.x,24,1376);a.y=clamp(a.y,129,756);
}
function hurt(n){
 if(p.hurt>0)return;
 p.hp=Math.max(0,p.hp-n);p.hurt=.65;
}
function kill(z,damage){
 if(z.hp<=0)return;
 z.hp-=damage;z.hit=.1;
 if(z.hp<=0){
   score+=10;effect(46,z,85,.27);
   if(score>best){best=score;try{localStorage.infectionBest=best}catch{}}
 }
}
function effect(icon,a,size,time){
 fx.push({icon,x:a.x,y:a.y,size,time,total:time});
}
function explode(b){
 b.live=false;effect(45,b,320,.4);flash=.15;
 if(dist(p,b)<154)hurt(40);
 for(const z of foes)if(dist(z,b)<154)kill(z,10);
}
// Intersect a ray with a car's padded rectangular footprint.
function blocker(a,dx,dy,limit,pad=0){
 let hit=null;
 for(const car of cars){
   const x=car[0]-a.x,y=car[1]-a.y,w=78+pad,h=39+pad;
   const tx=x/(dx||1e-8),ty=y/(dy||1e-8);
   const rx=w/Math.abs(dx||1e-8),ry=h/Math.abs(dy||1e-8);
   const start=Math.max(0,tx-rx,ty-ry);
   if(start<=Math.min(tx+rx,ty+ry)&&start<limit){hit=car;limit=start}
 }
 return {hit,limit};
}
function fire(){
 const type=active(),gun=guns[type],angle=Math.atan2(mouse.y-p.y,mouse.x-p.x);
 p.wait=gun.delay;
 if(type)p.ammo--;
 for(const z of foes)if(dist(z,p)<[400,600,760][type])z.alert=2;
 for(let i=type===2?-4:0;i<=(type===2?4:0);i++){
   const a=angle+i*.067,dx=Math.cos(a),dy=Math.sin(a);
   let {limit}=blocker(p,dx,dy,gun.range),target=null;
   for(const a of [...foes,...drums]){
     if(a.hp<=0||a.live===false)continue;
     const x=a.x-p.x,y=a.y-p.y,t=x*dx+y*dy;
     if(t>=0&&t<limit&&Math.abs(x*dy-y*dx)<(a.live?26:24)){target=a;limit=t}
   }
   if(target)target.live?explode(target):kill(target,gun.power);
   fx.push({x:p.x,y:p.y,dx:dx*limit,dy:dy*limit,time:.085,total:.085});
 }
 effect(44,{x:p.x+Math.cos(angle)*49,y:p.y+Math.sin(angle)*49},37,.075);
}
function chase(z,dt){
 let dx=p.x-z.x,dy=p.y-z.y;
 const d=Math.hypot(dx,dy);
 const car=blocker(z,dx,dy,1,13).hit;
 if(car){
   const [x,y]=car;
   // Pick a visible corner. Prefer one with a clear second leg.
   let cost=Infinity;
   for(const u of [-100,100])for(const v of [-62,62]){
     const q={x:x+u,y:y+v};
     if(blocker(z,q.x-z.x,q.y-z.y,1,13).hit)continue;
     const extra=blocker(q,p.x-q.x,p.y-q.y,1,13).hit===car?500:0;
     const length=dist(z,q)+dist(q,p)+extra;
     if(length<cost){cost=length;dx=q.x-z.x;dy=q.y-z.y}
   }
 }
 const speed=z.speed*(z.alert>0?1.32:1),s=speed*dt/(Math.hypot(dx,dy)||1);
 if(d>22)move(z,dx*s,dy*s);
 if(d<34)hurt(16);
 z.step+=dt*speed/15;z.hit-=dt;z.alert-=dt;
}
function tick(dt){
 clock+=dt;left-=dt;flash-=dt;p.wait-=dt;p.hurt-=dt;
 if(left<=0)newWave();
 nextSpawn-=dt;
 if(nextSpawn<=0&&foes.length<50){spawn();nextSpawn=1.1-wave*.15}
 const held=(a,b)=>Number(keys.has(a)||keys.has(b));
 const dx=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft');
 const dy=held('KeyS','ArrowDown')-held('KeyW','ArrowUp');
 const k=230*dt/(Math.hypot(dx,dy)||1);move(p,k*dx,k*dy);p.walk=dx||dy;
 for(const b of supplies){
   b.cool-=dt;
   if(b.cool>0||dist(b,p)>44)continue;
   if(b.med&&p.hp<100)p.hp=Math.min(100,p.hp+35);
   else if(!b.med&&p.gun&&p.ammo<(p.gun===1?120:32))
     p.ammo=Math.min(p.gun===1?120:32,p.ammo+(p.gun===1?45:12));
   else continue;
   b.cool=18;effect(46,b,48,.25);
 }
 if(mouse.down&&p.wait<=0)fire();
 foes=foes.filter(z=>z.hp>0);
 for(const z of foes){
   chase(z,dt);
   for(const other of foes){
     const d=dist(z,other);
     if(d&&d<33){
       const f=(33-d)*dt*6/d;
       move(z,(z.x-other.x)*f,(z.y-other.y)*f);
     }
   }
 }
 fx=fx.filter(a=>(a.time-=dt)>0);
 if(!p.hp)stop(true);
}
function sprite(i,x,y,s,flip=false,angle=0){
 c.save();c.translate(x,y);c.rotate(angle);if(flip)c.scale(-1,1);
 c.drawImage(sheet,i%8*256,Math.floor(i/8)*256,256,256,-s/2,-s/2,s,s);c.restore();
}
function text(str,x,y,size,color='#151716',align='center'){
 c.textAlign=align;c.font='italic 900 '+size+'px Arial';c.fillStyle=color;c.fillText(str,x,y);
}
function rect(x,y,w,h,r,fill,line='#171914',width=3){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
 c.strokeStyle=line;c.lineWidth=width;c.stroke();
}
function oval(x,y,w,h,color){
 c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=color;c.fill();
}
function street(){
 c.fillStyle='#fffef9';c.fillRect(0,0,1400,840);
 rect(8,88,1384,714,26,'#f1f1ec','#353730',2);
 for(const x of [70,895])for(const y of [146,530]){
   rect(x,y,435,213,19,'white','#abaea6',2);
   for(let j=1;j<6;j++)c.fillStyle='#dedfd8',c.fillRect(x+72*j,y+18,3,121);
 }
 for(let x=30;x<1400;x+=77){c.fillStyle='#fff';c.fillRect(x,444,42,6)}
 for(let i=0;i<8;i++)for(let x of [58,1290])c.fillRect(x,371+i*20,54,10);
 for(const a of scenery)sprite(...a);
 for(const [x,y,id] of cars){oval(x,y+38,79,16,'#0002');sprite(id,x,y,181)}
}
function draw(){
 c.save();if(flash>0)c.translate(Math.sin(clock*120)*5,Math.cos(clock*115)*4);
 street();
 for(const a of drums)if(a.live)sprite(36,a.x,a.y,78);
 for(const a of supplies)if(a.cool<=0)sprite(a.med?27:25,a.x,a.y,62);
 for(const a of loot){
   oval(a.x,a.y+12,42,12,'#ffd62f85');
   sprite(guns[a.gun].icon,a.x,a.y+Math.sin(clock*4)*3,88);
 }
 for(const z of foes){
   oval(z.x,z.y+31,21,6,'#0002');
   c.globalAlpha=z.hit>0?.4:1;
   sprite(4+Math.floor(z.step)%4,z.x,z.y-3,92,z.x>p.x);c.globalAlpha=1;
 }
 const a=Math.atan2(mouse.y-p.y,mouse.x-p.x),flip=Math.cos(a)<0;
 oval(p.x,p.y+35,29,9,'#167aff');oval(p.x,p.y+35,24,6,'white');
 c.globalAlpha=p.hurt>0?.55:1;
 sprite(p.walk?1:0,p.x+(flip?-22:22),p.y-5+(p.walk?Math.sin(clock*21)*3:0),106,flip);
 sprite(guns[active()].icon,p.x+Math.cos(a)*21,p.y+Math.sin(a)*21,active()?68:49,flip,flip?a-Math.PI:a);
 c.globalAlpha=1;text('▼',p.x,p.y-44,22,'#1579ff');
 for(const f of fx){
   c.globalAlpha=f.time/f.total;
   if(f.icon)sprite(f.icon,f.x,f.y,f.size*(1.2-.5*c.globalAlpha));
   else{c.strokeStyle='#ffae00';c.lineWidth=3;c.beginPath();c.moveTo(f.x,f.y);c.lineTo(f.x+f.dx,f.y+f.dy);c.stroke()}
 }
 c.globalAlpha=1;
 const item=near();
 if(item){
   const y=p.y<200?p.y+76:p.y-87;
   rect(p.x-112,y-24,224,37,9,'#ceff40');
   text('E  ·  '+guns[item.gun].name+'  '+item.ammo,p.x,y+2,20);
 }
 c.restore();
 if(p.hurt>.43){c.fillStyle='#ff372628';c.fillRect(0,0,1400,840)}
 rect(24,22,183,36,12,'white');
 if(p.hp)c.fillStyle='#ff5452',c.fillRect(32,29,p.hp*1.67,22);
 text('♥  '+p.hp,114,48,22);
 sprite(guns[active()].icon,268,40,75);
 text(guns[active()].name+'   '+(active()?p.ammo:'∞'),320,49,24,'#171914','left');
 text('ВОЛНА  '+wave+' / 5',650,51,30);
 rect(769,17,100,47,14,'#c7f640');text('0:'+String(Math.ceil(left)).padStart(2,'0'),819,50,27);
 text('ОЧКИ  '+score,1115,49,25);text('РЕКОРД  '+best,1300,49,19);
 text('WASD   движение       ЛКМ   огонь       E   оружие       Esc   пауза',700,829,18,'#555951');
 if(mode==='play'){
   c.lineWidth=2;c.strokeStyle='#111';c.beginPath();c.arc(mouse.x,mouse.y,10,0,7);c.stroke();oval(mouse.x,mouse.y,3,3,'#f33');
 }
}
let last=0;
function frame(now){
 let dt=Math.min(.1,(now-last)/1000);last=now;
 if(mode==='play'){
   while(dt>0&&mode==='play'){tick(Math.min(dt,1/60));dt-=1/60}
   draw();
 }
 requestAnimationFrame(frame);
}
sheet.onload=()=>{
 reset();draw();$('button').disabled=false;$('button').textContent='Играть';
 requestAnimationFrame(frame);
};
sheet.onerror=()=>$('#result').textContent='Не удалось открыть atlas.webp';
sheet.src='atlas.webp';
