'use strict';
// Pickups and events run on the simulation clock, including the breaks between waves.
const gearSpots={
 armor:[[1915,1420],[515,635],[2350,710],[3380,575],[590,870],
        [3570,1120],[310,2020],[2220,2355],[3180,1860]],
 energy:[[2290,1120],[855,645],[2000,425],[3740,645],[1335,985],
         [3500,1540],[580,2040],[1730,2020],[3690,2350]]
};
const gearIcons={armor:28,energy:29};
const armorMax=50,boostDuration=8,boostFactor=1.3;
const descent=6,crateLife=26,dropInterval=40;
let cargo,untilDrop,receipt,receiptTime,packs;
function resetEvents(){
 cargo=null;untilDrop=6;receipt='';receiptTime=0;packs=[];
 for(const [kind,spots] of Object.entries(gearSpots)){
   for(const [x,y] of spots)supplies.push({x,y,kind,cool:0});
 }
}
function notifyLoot(label){
 receipt=label;receiptTime=1.8;
}
function takeGear(b){
 if(b.kind==='armor'){
   if(p.armor>=armorMax)return false;
   notifyLoot('Броня  +'+(armorMax-p.armor));
   p.armor=armorMax;
 }else{
   if(p.energy>0)return false;
   p.energy=boostDuration;
   notifyLoot('Скорость  +30%');
 }
 return true;
}
function clearLanding(x,y){
 if(x<85||x>W-85||y<85||y>H-85||solid(x,y,74))return false;
 for(const list of [loot,supplies,drums])for(const obj of list){
   if(Math.hypot(x-obj.x,y-obj.y)<105)return false;
 }
 for(const [lx,ly] of lamps)if(Math.hypot(x-lx,y-ly+34)<100)return false;
 for(const [,sx,sy,s] of scenery)if(Math.hypot(x-sx,y-sy)<s*.5+44)return false;
 return true;
}
// The same nearby ring can be completely blocked near a map corner.
// Keep a set of alternate open sites for those cases.
const openSites=[];
for(let x=100;x<W-85;x+=80)for(let y=100;y<H-85;y+=80){
 if(!solid(x,y,74))openSites.push({x,y});
}
function dispatch(){
 // Prefer an open spot the player can see for the first drop.
 const local=clock<dropInterval;
 let fallback=null;
 for(let i=0;i<200;i++){
   const a=Math.random()*2*Math.PI,r=320+Math.random()*(local?260:560);
   const x=Math.round(p.x+r*Math.cos(a)),y=Math.round(p.y+r*Math.sin(a));
   if(!clearLanding(x,y))continue;
   const candidate={x,y,flight:descent,life:crateLife};
   fallback=candidate;
   if(local&&(!inView(x,y,-110)||y<view.y+225||!clear(p,candidate)))continue;
   return candidate;
 }
 if(fallback)return fallback;
 const nearby=openSites.filter(a=>dist(a,p)>=320).sort((a,b)=>dist(p,a)-dist(p,b));
 const site=nearby.find(a=>clearLanding(a.x,a.y));
 return site?{...site,flight:descent,life:crateLife}:null;
}
function takeCargo(){
 p.armor=armorMax;
 p.hp=Math.min(100,p.hp+35);
 if(p.gun)p.ammo=guns[p.gun].cap;
 notifyLoot(p.gun?'Груз  ·  Броня, аптечка и патроны':'Груз  ·  Броня и аптечка');
 effect(46,cargo,96,.4);
 cargo=null;
}
function updateEvents(dt){
 p.energy=p.energy-dt<1e-8?0:p.energy-dt;
 receiptTime-=dt;
 untilDrop-=dt;
 if(!cargo&&untilDrop<=1e-8){
   cargo=dispatch();
   untilDrop=cargo?dropInterval:1;
   return;
 }
 if(!cargo)return;
 if(cargo.flight>0){
   cargo.flight-=dt;
   if(cargo.flight>1e-8)return;
   cargo.flight=0;
   effect(46,cargo,103,.35);
   noise(cargo,760);
 }else{
   cargo.life-=dt;
   if(cargo.life<=1e-8){cargo=null;return}
 }
 if(p.hp>0&&dist(p,cargo)<53)takeCargo();
}

// Dense groups consume the current wave budget. Never add extra enemies or
// move an existing enemy into a player's view to make a pack.
function seedPacks(pending){
 packs=[];
 const count=wave<5?2:3;
 for(let group=0;group<count;group++){
   const size=Math.min(6+Math.floor(wave/3),pending.normal);
   if(size<6)break;
   const offset=Math.floor(Math.random()*openSites.length);
   for(let tryNo=0;tryNo<openSites.length;tryNo++){
     const {x,y}=openSites[(offset+tryNo)%openSites.length];
     if(x<160||x>W-160||y<160||y>H-160)continue;
     const d=Math.hypot(x-p.x,y-p.y);
     if(quiet(x,y)||d<770||group===0&&tryNo<openSites.length/2&&d>1450||solid(x,y,125))continue;
     if(packs.some(q=>Math.hypot(q.x-x,q.y-y)<830))continue;
     if(foes.some(z=>Math.hypot(z.x-x,z.y-y)<185))continue;
     const pack={x,y,members:[]};
     for(let i=0;i<size;i++){
       const a=i*2*Math.PI/size,r=72+Math.random()*23;
       const z=makeEnemy('normal',x+Math.cos(a)*r,y+Math.sin(a)*r);
       z.home={x,y};pack.members.push(z);foes.push(z);
     }
     packs.push(pack);
     pending.normal-=size;
     break;
   }
 }
}
