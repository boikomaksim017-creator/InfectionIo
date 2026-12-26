'use strict';
const $=q=>document.querySelector(q), canvas=$('canvas'), c=canvas.getContext('2d');
const sheet=new Image(), keys=new Set(), mouse={x:930,y:420,down:false};
let practice=false,mode='menu',best=0,swapPending=false,tap=false;
try{best=Number(localStorage.infectionBest)||0}catch{}
function angleToCursor(){return Math.atan2(mouse.y+view.y-80-p.y,mouse.x+view.x-p.x)}
function resume(){
 if(mode==='menu'||mode==='dead'){
   const first=Number($('#startWave').value)||1;
   practice=first>1;
   reset(first);
 }
 $('button').blur?.();
 mode='play';$('section').hidden=true;
}
function stop(dead=false){
 mode=dead?'dead':'pause';mouse.down=swapPending=tap=false;keys.clear();
 $('h1').textContent=dead?'ИГРА ОКОНЧЕНА':'ПАУЗА';
 $('#result').textContent='Волна '+wave+' из '+waves.length+'　·　Очки '+score+'　·　Рекорд '+best;
 $('#setup').hidden=!dead;
 $('button').textContent=dead?'Ещё раз':'Продолжить';$('section').hidden=false;
}
$('button').onclick=resume;
onblur=()=>{if(mode==='play')stop()};
onkeydown=e=>{
 if(e.repeat||e.target?.tagName==='SELECT')return;
 if(e.code==='Escape'&&mode==='play')return stop();
 if(mode!=='play'){
   if((e.code==='Enter'||mode==='pause'&&e.code==='Escape')&&!$('button').disabled)resume();
   return;
 }
 keys.add(e.code);
 if(e.code==='KeyE')swapPending=true;
};
onkeyup=e=>keys.delete(e.code);
function aim(e){
 const b=canvas.getBoundingClientRect();
 mouse.x=(e.clientX-b.left)*1400/b.width;mouse.y=(e.clientY-b.top)*840/b.height;
}
canvas.onpointermove=aim;
canvas.onpointerdown=e=>{if(!e.button&&mode==='play'){aim(e);mouse.down=tap=true;canvas.setPointerCapture(e.pointerId)}};
onpointerup=onpointercancel=()=>mouse.down=false;
function advance(dt){
 const held=(a,b)=>Number(keys.has(a)||keys.has(b));
 tick(dt,{
   dx:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),
   dy:held('KeyS','ArrowDown')-held('KeyW','ArrowUp'),
   swap:swapPending,trigger:mouse.down||tap,angle:angleToCursor(),
   distance:Math.hypot(mouse.x+view.x-p.x,mouse.y+view.y-80-p.y)
 });
 swapPending=tap=false;
 if(!practice&&score>best){best=score;try{localStorage.infectionBest=best}catch{}}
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
 for(const a of loot)if(guns[a.gun].tier>=4){
   oval(a.x,a.y,83,83,'#1b1d1b');oval(a.x,a.y,61,61,tiers[guns[a.gun].tier][1]);
 }
 eventMap();
 if(boss){
   oval(boss.x,boss.y,145,145,'#171714');oval(boss.x,boss.y,114,114,'#bf5edb');
   oval(boss.x,boss.y,54,54,'#fff04b');
 }
 c.lineWidth=28;c.strokeStyle='#287cf9';c.strokeRect(view.x,view.y,view.w,view.h);
 oval(p.x,p.y,116,116,'white');oval(p.x,p.y,84,84,'#056bff');
 c.restore();
}
function hud(){
 c.fillStyle='#fffef9';c.fillRect(0,0,1400,80);c.fillRect(0,800,1400,40);
 c.fillStyle='#171914';c.fillRect(0,77,1400,3);c.fillRect(0,800,1400,2);
 rect(24,9,177,31,9,'white');
 if(p.hp)c.fillStyle='#ff5452',c.fillRect(32,15,p.hp*1.61,19);
 text('♥  '+p.hp,112,32,21);
 sprite(28,38,57,31);
 rect(60,50,100,14,5,'#f1f3f5','#191c19',2);
 if(p.armor){c.fillStyle='#4cacf6';c.fillRect(63,53,94*p.armor/armorMax,8)}
 text(String(p.armor),181,64,18);
 const gun=guns[active()];
 rect(213,12,75,53,11,tiers[gun.tier][1],'#191c19',2);
 sprite(gun.icon,251,39,68);
 text(gun.short||gun.name,304,33,21,'#171914','left');
 if(!active()&&p.gun)text('Нет патронов  ·  '+(guns[p.gun].short||guns[p.gun].name),304,58,14,'#bb4229','left');
 else if(gun.spin&&p.spin>0&&p.spin<.999){
   text('Раскрутка',304,57,15,'#af3919','left');
   rect(395,46,99,10,5,'#fff','#1b1b1a',2);
   c.fillStyle='#ff6745';c.fillRect(397,48,95*p.spin,6);
 }else text(active()?p.ammo+' / '+gun.cap:'∞',304,59,20,active()&&p.ammo<=gun.cap*.2?'#cc3318':'#454a43','left');
 text(resting?'ПЕРЕДЫШКА':'ВОЛНА  '+wave+' / '+waves.length,641,49,27);
 rect(762,17,100,45,12,resting?'#9bdcff':'#c7f640');
 text(timer(left),812,49,27);
 text('ОЧКИ  '+score,1090,48,24);text(practice?'ТРЕНИРОВКА':'РЕКОРД  '+best,1290,48,18);
 text(districts[district(p.x,p.y)].toUpperCase(),24,827,17,'#41483a','left');
 text('WASD   движение       ЛКМ   огонь       E   оружие       Esc   пауза',700,827,17,'#545a50');
 text('ЦИКЛ  '+cycle,1375,827,17,'#41483a','right');
 minimap();
 eventHud();
 encounterHud();
}
const introductions={
 2:'Бегуны  ·  Быстрые, но хрупкие',
 4:'Танки  ·  Замани их к бочкам',
 6:'Взрывники  ·  Стреляй до взрыва',
 10:'Босс  ·  Выбегай из красного круга'
};
function timer(seconds){
 const t=Math.max(0,Math.ceil(seconds-1e-8));
 return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
}
function encounterHud(){
 if(boss){
   const ratio=boss.hp/boss.maxHp;
   rect(494,90,412,39,12,'#fffefa');
   text(ratio>.5?'БОСС':'ЯРОСТЬ',553,116,19,'#58265d');
   rect(607,100,206,18,6,'#eee8ea','#171914',2);
   c.fillStyle=ratio>.5?'#b469e4':'#ff5650';c.fillRect(611,104,198*ratio,10);
   text(boss.hp+' / '+boss.maxHp,855,116,16);
 }
 let label='',color='white';
 if(resting){
   const next=wave%waves.length+1;
   const prefix=finalResult||(next===waves.length?'Приближается босс':'Передышка');
   label=prefix+'   ·   Волна '+next+' через '+Math.ceil(left-1e-8)+' с';
   if(finalResult)color='#d6fa83';
 }else if(bonusTimer>0){
   label='ВЗРЫВ  ×'+combo+'    +'+(combo-1)*10+' БОНУС';color='#ffcd49';
 }else if(waveNotice>0)label=introductions[wave];
 if(label){
   const y=boss?139:96;
   rect(438,y,524,38,10,color);text(label,700,y+26,19);
 }
}
function drawWarning(z){
 const def=enemies[z.type],r=def.radius,progress=1-z.windup/def.windup;
 c.save();
 oval(z.x,z.y,r,r,'#ff43232b');
 c.lineWidth=3;c.strokeStyle='#c9261d';c.setLineDash([9,6]);
 c.beginPath();c.arc(z.x,z.y,r,0,Math.PI*2);c.stroke();
 c.setLineDash([]);c.lineWidth=7;
 c.beginPath();c.arc(z.x,z.y,r-5,-Math.PI/2,Math.PI*(progress*2-.5));c.stroke();
 c.restore();
}
function drawEnemy(z){
 const def=enemies[z.type],flip=z.target?z.x>z.target.x:Math.cos(z.heading)<0;
 const sway=def.icon?Math.sin(z.step*1.65):0;
 const icon=def.icon||4+Math.floor(z.step)%4;
 const size=(def.size||92)*(z.windup?1+.045*Math.sin(clock*31):1);
 const bounce=z.windup?0:Math.abs(sway)*(z.type==='runner'?6:3);
 oval(z.x,z.y+size*.34,def.space*1.1,def.space*.28,'#17191424');
 c.globalAlpha=z.hit>0?.48:1;
 sprite(icon,z.x,z.y-bounce-3,size,flip,sway*.045);
 c.globalAlpha=1;
 if(z.type==='tank'&&z.hp<z.maxHp){
   rect(z.x-29,z.y-65,58,9,4,'#fff','#1b191e',2);
   c.fillStyle='#b469e4';c.fillRect(z.x-27,z.y-63,54*z.hp/z.maxHp,5);
 }
 if(z.windup){
   const y=z.y-size*.57-12;
   oval(z.x,y,14,14,'#de2d20');text('!',z.x,y+8,22,'white');
 }
}
// Label, light fill, outline. Names make the colours optional for identifying rarity.
const tiers=[
 ['Базовое','#eeefe7','#555e56'],['Обычное','#c2ee73','#3d7921'],
 ['Редкое','#98d5ff','#166ec6'],['Эпическое','#d2afff','#743db0'],
 ['Легендарное','#ffcc5d','#ad5407'],['Уникальное','#ff947e','#bb2f1e']
];
function showItem(item){
 const gun=guns[item.gun],tier=tiers[gun.tier];
 const x=clamp(p.x,view.x+194,view.x+1206);
 const y=p.y-view.y<222?p.y+78:p.y-213;
 const ready=dist(item,p)<64;
 c.save();c.translate(x,y);
 rect(-180,4,368,141,13,'#171914');
 rect(-184,0,368,141,13,'#fffef9');
 rect(-171,12,65,57,10,tier[1],'#171914',2);
 sprite(gun.icon,-139,40,65);
 text(gun.name,-93,31,20,'#141713','left');
 text(tier[0]+'   ·   '+item.ammo+' / '+gun.cap,-93,56,16,tier[2],'left');
 text(gun.perk,-170,87,16,'#222721','left');
 text('Урон '+gun.power+(gun.pellets?' × '+gun.pellets:'')+'   ·   '+(1/gun.delay).toFixed(1).replace('.',',')+' выстр./с',-170,123,15,'#545a50','left');
 const label=ready?(p.gun?'E   Обменять':'E   Поднять'):'Подойди';
 rect(43,98,130,34,8,ready?'#ccf846':'#efefe7','#1b201c',2);
 text(label,108,121,16);
 c.restore();
}
function drawEffects(){
 for(const g of grenades){
   const trail=Math.min(36,Math.hypot(p.x-g.x,p.y-g.y));
   c.beginPath();c.moveTo(g.x-g.dx*trail,g.y-g.dy*trail);c.lineTo(g.x,g.y);
   c.strokeStyle='#ff9f19';c.lineWidth=6;c.stroke();
   oval(g.x,g.y,10,10,'#161916');oval(g.x,g.y,6,6,'#ffd03c');
 }
 for(const f of fx){
   const t=f.total-f.time,life=f.time/f.total;
   if(f.ring){
     c.globalAlpha=life;c.strokeStyle='#bc2f1e';c.lineWidth=10*life;
     c.beginPath();c.arc(f.x,f.y,f.size*(1-life*.78),0,Math.PI*2);c.stroke();
   }else if(f.part||f.casing){
     const x=f.x+f.vx*t,y=f.y+f.vy*t+380*t*t;
     c.save();c.globalAlpha=Math.min(1,life*2.7);
     c.translate(x,y);c.rotate(f.angle+14*t);
     if(f.casing)sprite(47,0,0,29);
     else if(f.part===1){
       oval(0,0,11,11,'#141810');oval(0,0,8,8,f.color);
       oval(3,-2,2,2,'black');oval(7,-2,1.5,2,'black');
     }else{
       c.strokeStyle='#121412';c.lineWidth=4;c.lineCap='round';c.beginPath();
       c.moveTo(-10,0);c.lineTo(1,-2);c.lineTo(11,2);c.stroke();
     }
     c.restore();
   }else if(f.icon){
     c.globalAlpha=Math.min(1,life*1.6);
     sprite(f.icon,f.x,f.y,f.size*(1.2-.5*life));
   }else{
     c.globalAlpha=life;c.strokeStyle=f.sniper?'#a346e3':'#ffa60c';c.lineWidth=f.sniper?5:3;
     c.beginPath();c.moveTo(f.x,f.y);c.lineTo(f.x+f.dx,f.y+f.dy);c.stroke();
   }
 }
 c.globalAlpha=1;
}

function draw(){
 c.save();c.translate(-view.x,80-view.y);if(flash>0)c.translate(Math.sin(clock*120)*5,Math.cos(clock*115)*4);
 street();
 lightCity();
 for(const a of drums)if(a.live&&inView(a.x,a.y))sprite(36,a.x,a.y,a.fuse?96:78);
 for(const a of supplies)if(a.cool<=0&&inView(a.x,a.y))sprite(gearIcons[a.kind]||(a.med?27:25),a.x,a.y,a.kind?69:62);
 drawCargo();
 for(const a of loot){
   if(!inView(a.x,a.y))continue;
   const tier=tiers[guns[a.gun].tier];
   c.globalAlpha=dist(a,p)<55?.28:1;
   oval(a.x,a.y+13,45,13,tier[2]);
   oval(a.x,a.y+11,42,11,tier[1]);
   if(guns[a.gun].spin&&dist(p,a)>60)text('★',a.x,a.y-25,24,tier[2]);
   c.globalAlpha=1;
   sprite(guns[a.gun].icon,a.x,a.y+Math.sin(clock*4)*3,88);
 }
 for(const z of foes)if(z.windup)drawWarning(z);
 for(const z of foes)if(inView(z.x,z.y))drawEnemy(z);
 const a=angleToCursor(),flip=Math.cos(a)<0;
 if(p.energy>0){
   oval(p.x,p.y+35,36,13,'#ffbf19');
   for(let i=0;i<5;i++){
     const phase=clock*2+i*1.257;
     oval(p.x+33*Math.cos(phase),p.y+35+12*Math.sin(phase),3,3,'#ffcc11');
   }
 }
 oval(p.x,p.y+35,29,9,'#167aff');oval(p.x,p.y+35,24,6,'white');
 c.globalAlpha=p.hurt>0?.55:1;
 sprite(p.walk?1:0,p.x+(flip?-22:22),p.y-5+(p.walk?Math.sin(clock*21)*3:0),106,flip);
 const gun=guns[active()],kick=p.kick,side=flip?-1:1;
 const reach=(active()?gun.spin?30:23:20)-kick;
 sprite(gun.icon,p.x+Math.cos(a)*reach,p.y+Math.sin(a)*reach,
   active()?gun.spin?88:74:49,flip,a+(flip?-Math.PI:0)-side*kick*.014);
 if(gun.spin&&p.spin>0){
   // Barrel tips turn around the muzzle as the motor comes up to speed.
   c.save();c.translate(p.x+Math.cos(a)*reach,p.y+Math.sin(a)*reach);
   c.rotate(a-side*kick*.014);
   for(let j=0;j<3;j++){
     const phase=p.rotor+2*Math.PI*j/3;
     oval(35+Math.cos(phase)*3,Math.sin(phase)*8,2,2,'#121411');
   }
   c.restore();
 }
 c.globalAlpha=1;
 text('▼',p.x,p.y-44,22,'#1579ff');
 drawEffects();
 const item=near(103);
 if(item&&!mouse.down&&!foes.some(z=>z.windup&&dist(p,z)<200))showItem(item);
 c.restore();
 if(p.hurt>.43){c.fillStyle=p.shieldHit?'#3294ff32':'#ff372628';c.fillRect(0,0,1400,840)}
 hud();
 if(mode==='play'){
   const gun=guns[active()];
   if(gun.spin&&p.spin>0){
     c.lineWidth=5;c.strokeStyle='#ff542f';c.beginPath();
     c.arc(mouse.x,mouse.y,18,-Math.PI/2,p.spin*2*Math.PI-Math.PI/2);c.stroke();
   }
   c.lineWidth=2;c.strokeStyle='#111';c.beginPath();c.arc(mouse.x,mouse.y,10,0,7);c.stroke();oval(mouse.x,mouse.y,3,3,'#f33');
 }
}
let last=0;
function frame(now){
 let dt=Math.min(.1,(now-last)/1000);last=now;
 if(mode==='play'){
   while(dt>0&&mode==='play'){advance(Math.min(dt,1/60));dt-=1/60}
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
