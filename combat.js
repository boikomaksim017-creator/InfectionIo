'use strict';
// Times are seconds. Distances are measured in world units.
// Combat consumes world-space input. Visual effects never change hit detection.
const guns=[
 {name:'Пистолет',icon:16,tier:0,cap:Infinity,delay:.25,power:2,range:850,noise:480,kick:5,
  perk:'Бесконечные патроны'},
 {name:'Автомат',icon:19,tier:2,cap:120,delay:.09,power:2,range:950,noise:730,kick:5,
  perk:'Точный автоматический огонь'},
 {name:'Дробовик',icon:18,tier:1,cap:32,delay:.64,power:2,range:375,noise:890,kick:12,pellets:9,
  perk:'9 дробин веером'},
 {name:'Пистолет-пулемёт',short:'ПП',icon:17,tier:1,cap:120,delay:.065,power:1,range:555,noise:630,kick:4,spread:.077,
  perk:'Высокий темп на малой дистанции'},
 {name:'Снайперская винтовка',short:'Снайперская',icon:20,tier:3,cap:20,delay:.91,power:6,range:1450,noise:980,kick:13,pierce:5,
  perk:'Прошивает до 5 зомби'},
 {name:'Пулемёт',icon:21,tier:3,cap:200,delay:.095,power:3,range:900,noise:930,kick:7,spread:.04,mobility:.72,
  perk:'Тяжёлый огонь  ·  скорость −28%'},
 {name:'Гранатомёт',icon:22,tier:4,cap:10,delay:1.04,power:10,range:790,noise:670,kick:14,radius:182,mobility:.8,
  perk:'Взрыв у цели  ·  береги дистанцию'},
 {name:'Миниган',icon:23,tier:5,cap:300,delay:.04,power:2,range:860,noise:1100,kick:6,spread:.085,mobility:.52,spin:.6,
  perk:'Раскрутка 0,6 с  ·  скорость −48%'}
];
function active(){return p.ammo>0?p.gun:0}
function near(radius=64){
 let item;
 for(const a of loot){
   const d=dist(p,a);
   if(d<radius&&clear(p,a)){item=a;radius=d}
 }
 return item;
}
function exchange(){
 const item=near();
 if(!item)return;
 const old={x:item.x,y:item.y,gun:p.gun,ammo:p.ammo};
 p.gun=item.gun;p.ammo=item.ammo;
 p.spin=p.kick=p.slow=0;
 loot.splice(loot.indexOf(item),1);
 if(old.gun)loot.push(old);
}
function hurt(n){
 if(p.hurt>0)return;
 const shield=Math.min(p.armor,n);
 p.armor-=shield;
 p.hp=Math.max(0,p.hp-(n-shield));p.hurt=.65;p.shieldHit=shield>0;
}
function effect(icon,a,size,time){
 fx.push({icon,x:a.x,y:a.y,size,time,total:time});
}
function kill(z,damage){
 if(z.hp<=0)return false;
 z.hp-=damage;z.hit=.1;
 if(z.hp>0)return false;
 score+=(enemies[z.type]||enemies.normal).reward;
 effect(46,z,65,.2);
 // A head and five black strokes fly apart, then fall and fade.
 for(let i=0;i<6;i++){
   const angle=i*1.047+z.x*.4;
   fx.push({color:(enemies[z.type]||enemies.normal).color,part:i+1,x:z.x,y:z.y-12,vx:Math.cos(angle)*115,
     vy:Math.sin(angle)*92-95,angle,total:.58,time:.58});
 }
 return true;
}
function blast(origin,radius,power,chain){
 effect(45,origin,radius*2.15,.46);
 if(dist(p,origin)<720)flash=.15;
 noise(origin,1030);
 if(dist(p,origin)<radius&&(origin.type!=='bomber'||clear(origin,p)))hurt(40);
 for(const z of foes){
   if(dist(z,origin)>=radius||!kill(z,power))continue;
   if(++chain.kills>=2){
     score+=10;combo=chain.kills;bonusTimer=1.8;
   }
 }
 for(const other of drums)if(other.live&&!other.fuse&&dist(origin,other)<radius){
   other.fuse=.16;other.chain=chain;
 }
}
function explode(b,chain=b.chain||{kills:0}){
 if(!b.live)return;
 b.live=false;blast(b,174,10,chain);
}
// Return contacts in ray order. Obstacles bound the segment before any penetration.
function trace(origin,dx,dy,length){
 const limit=ray(origin,dx,dy,length),hits=[];
 function test(target,r){
   const x=target.x-origin.x,y=target.y-origin.y;
   const along=x*dx+y*dy,offset=x*dy-y*dx;
   if(along<0||Math.abs(offset)>r)return;
   const t=Math.max(0,along-Math.sqrt(r*r-offset*offset));
   if(t<=limit&&along<=limit+r)hits.push({target,t});
 }
 for(const z of foes)if(z.hp>0)test(z,(enemies[z.type]||enemies.normal).hitbox);
 for(const drum of drums)if(drum.live)test(drum,25);
 hits.sort((a,b)=>a.t-b.t);
 return {hits,limit};
}
function bullet(gun,angle){
 const dx=Math.cos(angle),dy=Math.sin(angle);
 const {hits,limit}=trace(p,dx,dy,gun.range);
 let end=limit,budget=gun.pierce||1;
 for(const {target,t} of hits){
   if(target.live){explode(target);end=t;break}
   kill(target,gun.power);
   if(--budget===0){end=t;break}
 }
 fx.push({x:p.x,y:p.y,dx:dx*end,dy:dy*end,sniper:!!gun.pierce,time:.09,total:.09});
}
function fire(angle,distance){
 const type=active(),gun=guns[type],dx=Math.cos(angle),dy=Math.sin(angle);
 p.wait=Math.max(-.016,p.wait)+gun.delay;
 p.kick=gun.kick;p.lastShot=type;
 if(gun.mobility)p.slow=Math.min(.29,gun.delay+.065);
 if(type)p.ammo--;
 noise(p,gun.noise);
 if(gun.radius){
   grenades.push({x:p.x,y:p.y,dx,dy,left:Math.min(distance,gun.range),gun});
 }else{
   const half=((gun.pellets||1)-1)/2;
   const offset=gun.spread?(Math.random()*2-1)*gun.spread:0;
   for(let i=-half;i<=half;i++)bullet(gun,angle+offset+i*.067);
 }
 const muzzle=type===0?36:type===7?66:55;
 effect(44,{x:p.x+dx*muzzle,y:p.y+dy*muzzle},type===0?30:46,.066);
 const side=dx<0?-1:1;
 fx.push({casing:true,x:p.x+dx*15,y:p.y+dy*15,vx:-dy*side*135-dx*76,
   vy:dx*side*85-dy*80-180,angle:clock*13,time:.49,total:.49});
}
function updateCombat(dt,input){
 p.wait-=dt;p.slow-=dt;p.kick=Math.max(0,p.kick-dt*85);
 const gun=guns[active()];
 if(gun.spin){
   p.spin=clamp(p.spin+(input.trigger?dt/gun.spin:-dt*3),0,1);
   p.rotor=(p.rotor+dt*p.spin*23)%(2*Math.PI);
 }else p.spin=0;
 if(input.trigger&&p.wait<=1e-8&&(!gun.spin||p.spin>=1-1e-8)){
   fire(input.angle,input.distance);
 }else if(!input.trigger)p.wait=Math.max(0,p.wait);
 for(const b of drums)if(b.live&&b.fuse&&(b.fuse-=dt)<=0)explode(b);
 for(const g of grenades){
   const step=Math.min(810*dt,g.left);
   const {hits,limit}=trace(g,g.dx,g.dy,step);
   const travel=hits.length?hits[0].t:limit;
   g.x+=g.dx*travel;g.y+=g.dy*travel;g.left-=travel;
   if(hits.length||limit<step||g.left<=1e-8){
     blast(g,g.gun.radius,g.gun.power,{kills:0});g.left=0;
   }
 }
 grenades=grenades.filter(g=>g.left>0);
}
