'use strict';
const population=[50,62,74,86,100];
function newWave(){
 wave=wave%5+1;
 if(wave===1){
   cycle++;
   drums=barrels.map(([x,y])=>({x,y,live:true}));
 }
 resting=false;foes=[];left=30;nextSpawn=1;
 // Keep the first threats visible. Populate the rest in scattered groups.
 for(let i=0;i<3+wave;i++)spawn(true, null, false);
 for(let n=0;n<200&&foes.length<population[wave-1];n++){
   const leader=spawn(false,null,false);
   for(let j=0;j<wave%3+1&&foes.length<population[wave-1];j++)spawn(false,leader,false);
 }
}
function spawn(local,leader,hidden){
 for(let attempt=0;attempt<120;attempt++){
   let x,y;
   if(leader&&attempt<20){
     x=leader.x+Math.random()*240-120;y=leader.y+Math.random()*240-120;
   }else if(local&&attempt<75){
     const a=Math.random()*Math.PI*2;
     x=p.x+Math.cos(a)*(320+Math.random()*220);y=p.y+Math.sin(a)*(245+Math.random()*80);
   }else{
     x=50+(W-100)*Math.random();y=60+(H-120)*Math.random();
   }
   if(x<40||x>W-40||y<55||y>H-55||solid(x,y,25))continue;
   const d=Math.hypot(x-p.x,y-p.y);
   if(d<255||hidden&&inView(x,y,65)||local&&attempt<75&&!inView(x,y,-28))continue;
   if(quiet(x,y)&&Math.random()<(local?.53:.79))continue;
   if(foes.some(z=>Math.abs(x-z.x)<40&&Math.abs(y-z.y)<40))continue;
   const z={x,y,hp:wave>=4?4:3,speed:57+wave*11+Math.random()*18,
     step:Math.random()*4,alert:0,hit:0,roam:0,route:0,heading:Math.random()*6.28};
   foes.push(z);return z;
 }
 return null;
}
function noise(source,radius){
 for(const z of foes){
   if(dist(z,source)>radius||z.sees)continue;
   z.target={x:source.x,y:source.y};
   z.alert=9;z.route=0;
 }
}
function chase(z,dt){
 const d=dist(z,p);
 z.hit-=dt;z.alert-=dt;z.route-=dt;
 z.sees=d<(z.sees?610:345+wave*15)&&clear(z,p);
 if(z.sees){
   z.target={x:p.x,y:p.y};z.alert=4;
 }
 if(z.target&&!z.sees&&(z.alert<=0||d>1250||dist(z,z.target)<14)){
   z.target=null;z.route=0;z.roam=0;
 }
 let dx,dy,speed;
 if(z.target){
   if(clear(z,z.target,14))z.point=z.target;
   else if(!z.point||z.route<=0||dist(z,z.point)<2){
     z.point=waypoint(z,z.target);z.route=.55;
   }
   dx=z.point.x-z.x;dy=z.point.y-z.y;speed=z.speed;
   if(d<32&&z.sees)hurt(16);
   if(d<22&&z.sees)return;
 }else{
   z.roam-=dt;
   if(z.roam<=0){
     z.heading+=Math.random()*4.6-2.3;z.roam=1.5+Math.random()*3;
   }
   dx=Math.cos(z.heading);dy=Math.sin(z.heading);speed=24;
 }
 const len=Math.hypot(dx,dy),s=Math.min(1,speed*dt/(len||1));
 const x=z.x,y=z.y;
 move(z,dx*s,dy*s);
 if(x===z.x&&y===z.y){z.roam=0;z.route=0}
 z.step+=Math.hypot(x-z.x,y-z.y)/15;
}
function updateHorde(dt){
 if(resting)return;
 nextSpawn-=dt;
 if(nextSpawn<=0&&foes.length<population[wave-1]){
   spawn(false,null,true);nextSpawn=1.5-wave*.15;
 }
 foes=foes.filter(z=>z.hp>0);
 for(let i=0;i<foes.length;i++){
   const z=foes[i];
   chase(z,dt);
   for(let j=0;j<i;j++){
     const other=foes[j],dx=z.x-other.x,dy=z.y-other.y;
     if(Math.abs(dx)>=34||Math.abs(dy)>=34)continue;
     const d=Math.hypot(dx,dy);
     if(d&&d<34){
       const f=(34-d)*dt*6/d;
       move(z,dx*f,dy*f);move(other,-dx*f,-dy*f);
     }
   }
 }
}
