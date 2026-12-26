'use strict';
// Each row sets the starting population, including all specials and the boss.
// Replacements can only fill vacancies in the same class.
const waves=[
 // total, runners, tanks, bombers
 [ 50, 0, 0, 0], [ 55, 5, 0, 0], [ 60, 8, 0, 0], [ 66, 8, 4, 0],
 [ 72,10, 5, 0], [ 78,10, 5, 5], [ 84,12, 6, 6], [ 90,13, 7, 7],
 [ 96,14, 8, 8], [100,14, 8, 8]
];
const enemies={
 normal:{hp:3,hitbox:22,space:17,damage:16,reward:10,color:'#c4f438'},
 runner:{hp:2,hitbox:22,space:17,damage:12,reward:15,color:'#ff8c18',icon:8,size:106},
 tank:{hp:22,hitbox:36,space:33,damage:28,reward:40,color:'#cd91de',icon:9,size:104},
 bomber:{hp:4,hitbox:29,space:25,reward:25,color:'#ffe21b',icon:10,size:93,windup:.85,radius:132},
 boss:{hp:180,hitbox:58,space:55,reward:500,color:'#c06dd6',icon:11,size:146,windup:.95,radius:166}
};
let boss=null,roster,waveNotice,finalResult;
function makeEnemy(type,x,y){
 const def=enemies[type],hp=def.hp+(type==='normal'&&wave>=6?1:0);
 const speed=type==='runner'?210+wave*2:type==='tank'?58+wave*2:
   type==='bomber'?122:type==='boss'?148:61+wave*5+Math.random()*18;
 return {type,x,y,speed,hp,maxHp:hp,step:Math.random()*4,alert:0,hit:0,roam:0,
   route:0,heading:Math.random()*6.28,windup:0,cooldown:0};
}
function newWave(){
 wave=wave%waves.length+1;
 if(wave===1)cycle++;
 if(!drums||wave===1)drums=barrels.map(([x,y])=>({x,y,live:true}));
 resting=false;foes=[];nextSpawn=1;boss=null;finalResult='';waveNotice=2.8;
 const [total,runner,tank,bomber]=waves[wave-1],final=wave===waves.length;
 left=final?60:30;
 roster={runner,tank,bomber,normal:total-runner-tank-bomber-Number(final)};
 if(final){
   // Try points on a ring first so the boss is visible even near map edges.
   const start=Math.random()*Math.PI*2;
   for(const radius of [438,365,550,300]){
     for(let i=0;i<36;i++){
       const a=start+i*Math.PI/18,x=p.x+Math.cos(a)*radius,y=p.y+Math.sin(a)*radius;
       if(x<85||x>W-85||y<95||y>H-90||solid(x,y,65)||!inView(x,y,-74))continue;
       if(!clear(p,{x,y}))continue;
       boss=makeEnemy('boss',x,y);foes.push(boss);break;
     }
     if(boss)break;
   }
   if(!boss){
     const fallback=[[700,840],[2100,840],[700,1680],[2100,1680]]
       .filter(([x,y])=>Math.hypot(x-p.x,y-p.y)>300)
       .sort(([x,y],[u,v])=>Math.hypot(x-p.x,y-p.y)-Math.hypot(u-p.x,v-p.y))[0];
     boss=makeEnemy('boss',...fallback);foes.push(boss);
   }
 }
 // Introduce each new class within view, then scatter small packs across town.
 const pending={...roster};
 let local=4+Math.floor(wave/2);
 for(const type of Object.keys(pending)){
   if(pending[type]&&spawn(type,true)){pending[type]--;local--}
 }
 seedPacks(pending);
 const pool=[];
 for(const type of Object.keys(pending))for(let i=0;i<pending[type];i++)pool.push(type);
 let leader=null;
 while(pool.length){
   const type=pool.splice(Math.floor(Math.random()*pool.length),1)[0];
   const nearby=local>0;
   if(nearby)local--;
   const z=spawn(type,nearby,nearby?null:leader);
   leader=nearby||pool.length%3===0?null:z;
 }
}
function spawn(type,local=false,leader=null,hidden=false){
 const space=enemies[type].space;
 for(let attempt=0;attempt<140;attempt++){
   let x,y;
   if(leader&&attempt<20){
     x=leader.x+Math.random()*240-120;y=leader.y+Math.random()*240-120;
   }else if(local&&attempt<80){
     const a=Math.random()*Math.PI*2;
     x=p.x+Math.cos(a)*(320+Math.random()*220);y=p.y+Math.sin(a)*(245+Math.random()*80);
   }else{
     x=50+(W-100)*Math.random();y=60+(H-120)*Math.random();
   }
   if(x<40||x>W-40||y<55||y>H-55||solid(x,y,space+8))continue;
   const d=Math.hypot(x-p.x,y-p.y);
   if(d<255||hidden&&inView(x,y,65)||local&&attempt<80&&!inView(x,y,-30))continue;
   if(quiet(x,y)&&Math.random()<(local?.53:.79))continue;
   if(foes.some(z=>Math.abs(x-z.x)<90&&Math.hypot(x-z.x,y-z.y)<space+enemies[z.type].space+6))continue;
   const z=makeEnemy(type,x,y);foes.push(z);return z;
 }
 return null;
}
function noise(source,radius){
 for(const z of foes){
   if(dist(z,source)>radius||z.sees||z===boss)continue;
   z.home=null;z.target={x:source.x,y:source.y};
   z.alert=9;z.route=0;
 }
}
// Both area attacks freeze in place while the warning ring fills.
// A bomber shot during this window is defused. A boss pauses after the slam.
function areaAttack(z,d,dt){
 const def=enemies[z.type];
 if(!def.windup)return false;
 if(z.windup>0){
   z.windup=Math.max(0,z.windup-dt);
   if(z.windup>1e-8)return true;
   z.windup=0;
   if(z.type==='bomber'){
     z.hp=0;
     blast(z,def.radius,9,{kills:0});
   }else{
     if(d<def.radius&&clear(z,p))hurt(35);
     fx.push({ring:true,x:z.x,y:z.y,size:def.radius,time:.34,total:.34});
     flash=.14;z.cooldown=1.6;
   }
   return true;
 }
 if(z.cooldown>0){
   z.cooldown-=dt;
   return z.cooldown>.86;
 }
 if(z.sees&&d<(z.type==='boss'?124:82)){
   z.windup=def.windup;
   return true;
 }
 return false;
}
function chase(z,dt){
 const d=dist(z,p);
 z.hit-=dt;z.alert-=dt;z.route-=dt;
 z.sees=d<(z.sees?610:345+wave*15)&&clear(z,p);
 if(areaAttack(z,d,dt))return;
 if(z.sees||z===boss){
   z.home=null;z.target={x:p.x,y:p.y};z.alert=4;
 }
 if(z!==boss&&z.target&&!z.sees&&(z.alert<=0||d>1250||dist(z,z.target)<14)){
   z.target=null;z.route=0;z.roam=0;
 }
 let dx,dy,speed;
 if(z.target){
   if(clear(z,z.target,14))z.point=z.target;
   else if(!z.point||z.route<=0||dist(z,z.point)<2){
     z.point=waypoint(z,z.target);z.route=.55;
   }
   dx=z.point.x-z.x;dy=z.point.y-z.y;speed=z.speed*(z===boss&&z.hp<=z.maxHp/2?1.26:1);
   const def=enemies[z.type];
   if(def.damage&&d<def.space+15&&z.sees)hurt(def.damage);
   if(d<22&&z.sees)return;
 }else{
   z.roam-=dt;
   if(z.roam<=0){
     if(z.home&&dist(z,z.home)>104)z.heading=Math.atan2(z.home.y-z.y,z.home.x-z.x);
     else z.heading+=Math.random()*4.6-2.3;
     z.roam=z.home?1+Math.random():1.5+Math.random()*3;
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
 foes=foes.filter(z=>z.hp>0);
 nextSpawn-=dt;
 if(nextSpawn<=0&&foes.length<waves[wave-1][0]){
   const missing={...roster};
   for(const z of foes)if(z!==boss)missing[z.type]--;
   const type=Object.keys(missing).find(k=>missing[k]>0);
   if(type)spawn(type,false,null,true);
   nextSpawn=1.45-wave*.065;
 }
 for(let i=0;i<foes.length;i++){
   const z=foes[i];
   if(z.hp<=0)continue;
   chase(z,dt);
   if(z.hp<=0)continue;
   for(let j=0;j<i;j++){
     const other=foes[j],dx=z.x-other.x,dy=z.y-other.y;
     if(other.hp<=0||Math.abs(dx)>=92||Math.abs(dy)>=92)continue;
     const spacing=enemies[z.type].space+enemies[other.type].space;
     const d=Math.hypot(dx,dy);
     if(d&&d<spacing){
       const f=(spacing-d)*dt*6/d;
       if(!z.windup&&z!==boss)move(z,dx*f,dy*f);
       if(!other.windup&&other!==boss)move(other,-dx*f,-dy*f);
     }
   }
 }
 foes=foes.filter(z=>z.hp>0);
}
