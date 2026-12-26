'use strict';
const $=q=>document.querySelector(q), canvas=$('canvas'), c=canvas.getContext('2d');
const sheet=new Image(), keys=new Set(), mouse={x:930,y:420,down:false};
const guns=[
 {name:'Пистолет',icon:16,delay:.25,power:2,range:850},
 {name:'Автомат',icon:19,delay:.09,power:2,range:950},
 {name:'Дробовик',icon:18,delay:.64,power:2,range:375}
];
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)), dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
let p,foes,loot,supplies,drums,fx,clock,wave,left,score,mode='menu',nextSpawn,flash,cycle;
let resting,combo,bonusTimer;
let best=0;
try{best=Number(localStorage.infectionBest)||0}catch{}
function follow(){
 view.x=clamp(p.x-view.w/2,-55,W-view.w+55);
 view.y=clamp(p.y-view.h/2,-52,H-view.h+52);
}
function angleToCursor(){return Math.atan2(mouse.y+view.y-80-p.y,mouse.x+view.x-p.x)}
function reset(){
 p={x:2100,y:1260,hp:100,wait:0,hurt:0,gun:0,ammo:0};
 loot=drops.map(([gun,x,y,ammo])=>({x,y,gun,ammo}));
 supplies=boxes.map(([x,y,med])=>({x,y,med,cool:0}));
 clock=score=flash=cycle=bonusTimer=wave=0;fx=[];follow();newWave();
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
function hurt(n){
 if(p.hurt>0)return;
 p.hp=Math.max(0,p.hp-n);p.hurt=.65;
}
function points(n){
 score+=n;
 if(score>best){best=score;try{localStorage.infectionBest=best}catch{}}
}
function kill(z,damage){
 if(z.hp<=0)return false;
 z.hp-=damage;z.hit=.1;
 if(z.hp>0)return false;
 points(10);effect(46,z,85,.27);return true;
}
function effect(icon,a,size,time){
 fx.push({icon,x:a.x,y:a.y,size,time,total:time});
}
// Adjacent drums share a kill counter. Delay each link so the player can see it spread.
function explode(b,chain={kills:0}){
 if(!b.live)return;
 b.live=false;effect(45,b,365,.46);flash=.15;noise(b,1030);
 if(dist(p,b)<174)hurt(40);
 for(const z of foes){
   if(dist(z,b)>=174||!kill(z,10))continue;
   if(++chain.kills>=2){
     points(10);combo=chain.kills;bonusTimer=1.8;
   }
 }
 for(const other of drums)if(other.live&&!other.fuse&&dist(b,other)<174){
   other.fuse=.16;other.chain=chain;
 }
}
function fire(){
 const type=active(),gun=guns[type],angle=angleToCursor();
 p.wait=gun.delay;
 if(type)p.ammo--;
 noise(p,[480,730,890][type]);
 for(let i=type===2?-4:0;i<=(type===2?4:0);i++){
   const a=angle+i*.067,dx=Math.cos(a),dy=Math.sin(a);
   let limit=ray(p,dx,dy,gun.range),target=null;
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
function tick(dt){
 clock+=dt;left-=dt;flash-=dt;p.wait-=dt;p.hurt-=dt;bonusTimer-=dt;
 if(left<1e-8){
   if(resting)newWave();
   else{resting=true;foes=[];left=10}
 }
 for(const b of drums)if(b.live&&b.fuse&&(b.fuse-=dt)<=0)explode(b,b.chain);
 const held=(a,b)=>Number(keys.has(a)||keys.has(b));
 const dx=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft');
 const dy=held('KeyS','ArrowDown')-held('KeyW','ArrowUp');
 const k=230*dt/(Math.hypot(dx,dy)||1);move(p,k*dx,k*dy);p.walk=dx||dy;follow();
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
 updateHorde(dt);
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
function minimap(){
 // Move the panel away when the player is backed into its corner.
 const right=p.x-view.x>1130&&p.y-view.y>540;
 const x=right?22:1154,y=645;
 c.save();c.translate(x,y);
 rect(0,0,224,140,12,'#fffef9');
 c.translate(7,7);c.scale(.05,.05);
 c.fillStyle='#efece5';c.fillRect(0,0,W,H);
 c.fillStyle='#d3ecad';c.fillRect(120,1800,1160,600);
 c.fillStyle='#bec2b9';
 for(const v of [1400,2800])c.fillRect(v-62,0,124,H);
 for(const v of [840,1680])c.fillRect(0,v-62,W,124);
 c.fillStyle='#494e48';
 for(const b of walls)c.fillRect(b.x-b.w,b.y-b.h,b.w*2,b.h*2);
 c.fillStyle='#ff5343';
 for(const b of drums)if(b.live)c.fillRect(b.x-24,b.y-24,48,48);
 c.lineWidth=28;c.strokeStyle='#287cf9';c.strokeRect(view.x,view.y,view.w,view.h);
 oval(p.x,p.y,116,116,'white');oval(p.x,p.y,84,84,'#056bff');
 c.restore();
}
function hud(){
 c.fillStyle='#fffef9';c.fillRect(0,0,1400,80);c.fillRect(0,800,1400,40);
 c.fillStyle='#171914';c.fillRect(0,77,1400,3);c.fillRect(0,800,1400,2);
 rect(24,22,177,34,10,'white');
 if(p.hp)c.fillStyle='#ff5452',c.fillRect(32,29,p.hp*1.61,20);
 text('♥  '+p.hp,112,47,22);
 sprite(guns[active()].icon,250,40,74);
 text(guns[active()].name+'   '+(active()?p.ammo:'∞'),298,48,23,'#171914','left');
 if(!active()&&p.gun)text('Нужны патроны',299,67,14,'#bb4229','left');
 text(resting?'ПЕРЕДЫШКА':'ВОЛНА  '+wave+' / 5',641,49,28);
 rect(762,17,100,45,12,resting?'#9bdcff':'#c7f640');
 text('0:'+String(Math.ceil(left-1e-8)).padStart(2,'0'),812,49,27);
 text('ОЧКИ  '+score,1090,48,24);text('РЕКОРД  '+best,1290,48,18);
 text(districts[district(p.x,p.y)].toUpperCase(),24,827,17,'#41483a','left');
 text('WASD   движение       ЛКМ   огонь       E   оружие       Esc   пауза',700,827,17,'#545a50');
 text('ЦИКЛ  '+cycle,1375,827,17,'#41483a','right');
 minimap();
 if(bonusTimer>0||resting){
   const label=bonusTimer>0?'ВЗРЫВ  ×'+combo+'    +'+(combo-1)*10+' БОНУС': 'До волны '+(wave%5+1)+'   ·   '+Math.ceil(left-1e-8)+' с';
   rect(538,99,324,44,12,bonusTimer>0?'#ffcd49':'white');text(label,700,129,21);
 }
}
function draw(){
 c.save();c.translate(-view.x,80-view.y);if(flash>0)c.translate(Math.sin(clock*120)*5,Math.cos(clock*115)*4);
 street();
 for(const a of drums)if(a.live&&inView(a.x,a.y))sprite(36,a.x,a.y,a.fuse?96:78);
 for(const a of supplies)if(a.cool<=0&&inView(a.x,a.y))sprite(a.med?27:25,a.x,a.y,62);
 for(const a of loot){
   if(!inView(a.x,a.y))continue;
   oval(a.x,a.y+12,42,12,'#ffd62f85');
   sprite(guns[a.gun].icon,a.x,a.y+Math.sin(clock*4)*3,88);
 }
 for(const z of foes){
   if(!inView(z.x,z.y))continue;
   oval(z.x,z.y+31,21,6,'#0002');
   c.globalAlpha=z.hit>0?.4:1;
   sprite(4+Math.floor(z.step)%4,z.x,z.y-3,92,z.target?z.x>z.target.x:Math.cos(z.heading)<0);c.globalAlpha=1;
 }
 const a=angleToCursor(),flip=Math.cos(a)<0;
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
   const y=p.y-view.y<130?p.y+76:p.y-87,x=clamp(p.x,view.x+120,view.x+1280);
   rect(x-112,y-24,224,37,9,'#ceff40');
   text('E  ·  '+guns[item.gun].name+'  '+item.ammo,x,y+2,20);
 }
 c.restore();
 if(p.hurt>.43){c.fillStyle='#ff372628';c.fillRect(0,0,1400,840)}
 hud();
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
