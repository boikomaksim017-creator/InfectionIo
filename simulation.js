'use strict';
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
let p,foes,loot,supplies,drums,fx,grenades,clock,wave,left,score,nextSpawn,flash,cycle;
let resting,combo,bonusTimer;
function follow(){
 view.x=clamp(p.x-view.w/2,-55,W-view.w+55);
 view.y=clamp(p.y-view.h/2,-52,H-view.h+52);
}
function reset(start=1){
 p={x:2100,y:1260,hp:100,armor:0,energy:0,wait:0,hurt:0,gun:0,ammo:0,spin:0,kick:0,slow:0,lastShot:0,rotor:0};
 loot=drops.map(([gun,x,y])=>({x,y,gun,ammo:guns[gun].cap}));
 supplies=boxes.map(([x,y,med])=>({x,y,med,cool:0}));
 clock=score=flash=bonusTimer=0;fx=[];grenades=[];drums=null;
 resetEvents();
 wave=start-1;cycle=start>1?1:0;follow();newWave();
}
function collect(dt){
 for(const b of supplies){
   b.cool-=dt;
   if(b.cool>0||dist(b,p)>44)continue;
   if(b.kind){
     if(!takeGear(b))continue;
   }else if(b.med&&p.hp<100)p.hp=Math.min(100,p.hp+35);
   else if(!b.med&&p.gun&&p.ammo<guns[p.gun].cap){
     const cap=guns[p.gun].cap;
     p.ammo=Math.min(cap,p.ammo+Math.ceil(cap*.375));
   }else continue;
   b.cool=b.kind?30:18;effect(46,b,48,.25);
 }
}
// Simulation accepts input values only. It can run without DOM, storage or a canvas.
function tick(dt,input){
 clock+=dt;left-=dt;flash-=dt;p.hurt-=dt;bonusTimer-=dt;waveNotice-=dt;
 if(left<1e-8){
   if(resting)newWave();
   else finishWave(false);
 }
 fx=fx.filter(a=>(a.time-=dt)>0);
 if(input.swap)exchange();
 updateCombat(dt,input);
 const speed=p.slow>0?guns[p.lastShot].mobility:1;
 const k=230*(p.energy>0?boostFactor:1)*speed*dt/Math.max(1,Math.hypot(input.dx,input.dy));
 move(p,k*input.dx,k*input.dy);
 p.walk=input.dx||input.dy;
 follow();
 updateEvents(dt);
 if(p.hp>0)collect(dt);
 updateHorde(dt);
 if(!resting&&boss&&boss.hp<=0&&p.hp>0)finishWave(true);
}
function finishWave(victory){
 if(boss)finalResult=victory?'Босс повержен  +500':'Ты пережил атаку босса';
 resting=true;foes=[];packs=[];boss=null;left=10;
}
