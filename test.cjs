// Run with node test.cjs. Exercise simulation and input without a browser or external packages.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const elements={};
const sandbox={document:{querySelector:q=>elements[q]??={getContext:()=>({})}},Image:class{},
 localStorage:{},onblur:null,onkeydown:null,onkeyup:null,onpointercancel:null,onpointerup:null,assert,console};
vm.createContext(sandbox);
vm.runInContext('let seed=1; Math.random=()=> (seed=seed*16807%2147483647)/2147483647;',sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([\w.]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
const step=(n)=>{for(let i=0;i<n;i++)advance(1/60)};
reset();resume();
assert.equal(foes.length,50);
assert.equal(cars.length,24);
assert.equal(drums.length,42);
assert(!routes.some(row=>row.includes(Infinity)));
for(const b of [...supplies,...drums,...loot])assert(!solid(b.x,b.y,35),JSON.stringify(b));
keys.add('KeyA');step(39);keys.clear();
assert(view.x<1300);onkeydown({code:'KeyE'});step(1);assert.equal(p.gun,1);
mouse.down=true;step(1);mouse.down=false;assert.equal(p.ammo,119);
p.ammo=0;assert.equal(active(),0);
p.x=2090;p.y=1025;step(1);assert.equal(p.ammo,45);
assert(!clear({x:1500,y:1064},{x:1850,y:1064}));
assert(!clear({x:115,y:248},{x:475,y:248}));
assert(clear({x:610,y:1260},{x:990,y:1260}));
// Chase around the parked car from its far side.
const z=foes[0];
Object.assign(z,{x:1480,y:1064,target:{x:1870,y:1064},alert:9,speed:94});
p.x=1870;p.y=1064;
for(let i=0;i<460;i++){chase(z,1/60);assert(!solid(z.x,z.y))}
assert(dist(z,p)<35);
p.x=2680;p.y=1100;
for(let i=0;i<270;i++)chase(z,1/60);
assert(!z.target);
noise({x:z.x+190,y:z.y},200);assert(z.target);
reset();foes=[{...foes[0],x:1820,y:1140},{...foes[1],x:2060,y:1130}];
mouse.x=1830-view.x;mouse.y=1135-view.y+80;
fire(angleToCursor(),500);assert(!drums.find(b=>b.x===1830).live);
step(13);assert(!drums.find(b=>b.x===1960).live);
assert.equal(combo,2);assert.equal(score,30);assert.equal(p.hp,100);
p.x=3460;p.y=170;explode(drums[6]);step(25);
assert.equal(p.hp,60);assert(drums.slice(6,9).every(b=>!b.live));
reset();
for(let i=1;i<=10;i++){
 assert.equal(wave,i);assert.equal(foes.length,waves[i-1][0]);
 left=1/60;step(1);assert(resting);assert.equal(foes.length,0);
 step(599);assert(resting);step(1);assert(!resting);
}
assert.equal(cycle,2);assert.equal(wave,1);assert(drums.every(b=>b.live));
p.hp=0;step(1);assert.equal(mode,'dead');resume();assert.equal(score,0);
assert.equal(p.hp,100);stop();assert.equal(mode,'pause');
// Fixed-input range in the east-west avenue. No barrel or zombie from a wave interferes.
const input={dx:0,dy:0,angle:0,distance:370,trigger:false};
function range(id){
 reset();foes=[];drums=[];supplies=[];resting=true;left=10;
 Object.assign(p,{x:1600,y:840,gun:id,ammo:id?guns[id].cap:0});
}
function target(x,y=840){
 const z={x,y,hp:4,hit:0};
 foes.push(z);return z;
}
function shoot(n=1,params={}){
 for(let i=0;i<n;i++)tick(1/60,{...input,trigger:true,...params});
}
reset();
assert.deepEqual(guns.map(g=>g.cap),[Infinity,120,32,120,20,200,10,300]);
assert.deepEqual(guns.map((g,id)=>loot.filter(a=>a.gun===id).length),[0,4,5,6,2,2,2,1]);
for(const a of loot)assert.equal(a.ammo,guns[a.gun].cap);
for(const a of loot)for(const b of [...supplies,...drums,...loot]){
 if(a!==b)assert(dist(a,b)>68,'overlapping pickups');
}
for(let id=1;id<=7;id++){
 const item=loot.find(a=>a.gun===id);
 p.x=item.x;p.y=item.y;exchange();
 assert.equal(p.gun,id);assert.equal(loot.length,21);
}
p.ammo=41;const other=loot[0];p.x=other.x;p.y=other.y;exchange();
assert.equal(loot.filter(a=>a.gun===7).length,1);
assert.equal(loot.find(a=>a.gun===7).ammo,41);
for(let id=0;id<=7;id++){
 range(id);
 shoot(id===7?36:1);
 assert.equal(p.ammo,id?guns[id].cap-1:0);
 assert(fx.some(f=>f.casing));assert(p.kick>0);
 if(!id)continue;
 p.ammo=0;assert.equal(active(),0);
 supplies=[{x:p.x,y:p.y,cool:0}];collect(.01);
 assert.equal(active(),id);assert.equal(p.ammo,Math.ceil(guns[id].cap*.375));
}
range(4);
const line=[500,400,300,200,100,600].map(x=>target(1600+x));
shoot();assert.equal(score,50);assert.equal(line[5].hp,4);
assert.equal(fx.filter(f=>f.part).length,30);
range(4);p.x=1460;p.y=1064;
const front=target(1540,1064),back=target(1840,1064);
shoot();assert(front.hp<=0);assert.equal(back.hp,4);
range(6);
const close=target(1970,925),far=target(1970,1040);
shoot();assert.equal(grenades.length,1);assert.equal(close.hp,4);
for(let i=0;i<32;i++)tick(1/60,input);
assert.equal(grenades.length,0);assert(close.hp<=0);assert.equal(far.hp,4);assert.equal(p.hp,100);
range(6);drums=[{x:1700,y:840,live:true},{x:1830,y:840,live:true}];
shoot();for(let i=0;i<28;i++)tick(1/60,input);
assert(drums.every(d=>!d.live));assert.equal(p.hp,60);
range(7);shoot(35);assert.equal(p.ammo,300);assert(p.spin>.9);
shoot(1,{dx:1});assert.equal(p.ammo,299);assert(p.x-1600<2.1);
shoot(59);assert.equal(p.ammo,275);
for(let i=0;i<22;i++)tick(1/60,input);
assert.equal(p.spin,0);
for(const id of [1,5,6,7]){
 range(id);if(id===7)shoot(35);
 shoot(1,{dx:1});
 assert(Math.abs(p.x-1600-230*(guns[id].mobility||1)/60)<1e-6);
}
// Special types, including wave populations and a single end-of-cycle boss.
for(let id=1;id<=10;id++){
 reset(id);
 const counts=['runner','tank','bomber'].map(k=>foes.filter(z=>z.type===k).length);
 assert.deepEqual(counts,waves[id-1].slice(1));
 assert.equal(foes.filter(z=>z.type==='boss').length,Number(id===10));
 assert.equal(left,id===10?60:30);
 assert(foes.every(z=>dist(z,p)>=255&&!solid(z.x,z.y)));
}
assert.equal(timer(60),'1:00');assert.equal(timer(59.3),'1:00');assert.equal(timer(58.8),'0:59');
for(const [x,y] of [[35,48],[4165,2475],[35,2475],[4165,48],[825,1260],[2550,2050]]){
 Object.assign(p,{x,y});follow();wave=9;newWave();
 assert(boss&&!solid(boss.x,boss.y)&&dist(boss,p)>=255);
}
function encounter(type,d){
 reset(type==='boss'?10:6);
 p.x=1600;p.y=840;follow();drums=[];supplies=[];loot=[];nextSpawn=9;
 const z=makeEnemy(type,p.x+d,p.y);foes=[z];
 if(type==='boss')boss=z;
 return z;
}
function ticks(n,dx=0){
 for(let i=0;i<n;i++)tick(1/60,{...input,dx});
}
const runner=encounter('runner',200);ticks(30);
assert(dist(p,runner)<100);shoot();assert.equal(score,15);
const tank=encounter('tank',250);
kill(tank,10);assert.equal(tank.hp,12);kill(tank,12);assert.equal(score,40);
const bomb=encounter('bomber',70);ticks(1);
assert(bomb.windup>0);ticks(49);assert.equal(p.hp,100);
ticks(3);assert.equal(p.hp,60);assert(!foes.includes(bomb));
encounter('bomber',70);ticks(1);ticks(55,-1);assert.equal(p.hp,100);
encounter('bomber',70);ticks(1);shoot(18);ticks(45);assert.equal(p.hp,100);assert.equal(score,25);
encounter('bomber',70);drums=[{x:1760,y:840,live:true}];ticks(65);assert(!drums[0].live);
const king=encounter('boss',100);ticks(1);assert(king.windup>0);ticks(58);
assert.equal(p.hp,65);assert(king.cooldown>0);
encounter('boss',100);ticks(1);ticks(58,-1);assert.equal(p.hp,100);
encounter('boss',425);ticks(20);const normalTravel=2025-boss.x;
boss.hp=90;const x0=boss.x;ticks(20);assert(x0-boss.x>normalTravel*1.2);
kill(boss,90);ticks(1);
assert(resting&&!boss&&foes.length===0);assert.equal(score,500);assert(finalResult.includes('500'));
ticks(600);assert.equal(cycle,2);assert.equal(wave,1);assert.equal(score,500);
encounter('boss',445);left=.01;ticks(1);assert(resting&&!boss);
assert.equal(score,0);assert(!finalResult.includes('500'));
// A practice run can't set the record. Test with persistent DOM stubs.
mode='menu';$('#startWave').value=10;resume();
assert(practice&&wave===10);const previous=best;score=best+500;step(1);
assert.equal(best,previous);
stop(true);$('#startWave').value=1;resume();assert(!practice&&wave===1);
// Gear only activates when useful. Damage overflows from armor to health.
reset();
assert.equal(supplies.filter(b=>b.kind==='armor').length,9);
assert.equal(supplies.filter(b=>b.kind==='energy').length,9);
const vest=supplies.find(b=>b.kind==='armor');
Object.assign(p,{x:vest.x,y:vest.y});collect(0);
assert.equal(p.armor,50);assert.equal(vest.cool,30);
hurt(40);assert.equal(p.hp,100);assert.equal(p.armor,10);
hurt(16);assert.equal(p.armor,10);
p.hurt=0;hurt(16);assert.equal(p.hp,94);assert.equal(p.armor,0);
collect(30);assert.equal(p.armor,50);collect(30);assert.equal(vest.cool,0);
const can=supplies.find(b=>b.kind==='energy');
Object.assign(p,{x:can.x,y:can.y});collect(0);assert.equal(p.energy,8);
assert.equal(can.cool,30);assert.equal(takeGear(can),false);
Object.assign(p,{x:1630,y:840});resting=true;foes=[];supplies=[];left=50;untilDrop=100;
ticks(1,1);assert(Math.abs(p.x-1630-230*1.3/60)<1e-6);
ticks(479);assert.equal(p.energy,0);
ticks(1);const beforeWalk=p.x;ticks(1,1);assert(Math.abs(p.x-beforeWalk-230/60)<1e-6);
reset();assert.equal(p.armor,0);assert.equal(p.energy,0);
assert.equal(barricades.length,12);
for(const [x,y] of barricades)assert(solid(x,y)&&!clearLanding(x,y));
for(const [x,y] of [[35,48],[4165,2475],[35,2475],[4165,48],[2100,1260],[1550,840]]){
 Object.assign(p,{x,y});follow();
 for(let i=0;i<10;i++){
   const drop=dispatch();assert(drop&&clearLanding(drop.x,drop.y));
   assert(dist(p,drop)>=319&&dist(p,drop)<900);
 }
}
reset();foes=[];
for(let i=0;i<359;i++)updateEvents(1/60);
assert(!cargo);updateEvents(1/60);assert.equal(cargo.flight,6);
const guard=makeEnemy('normal',cargo.x+150,cargo.y);foes=[guard];
Object.assign(p,{x:cargo.x,y:cargo.y,hp:50,gun:4,ammo:2});
const count=loot.length;
for(let i=0;i<359;i++)updateEvents(1/60);
assert(cargo&&cargo.flight>0);assert.equal(p.armor,0);
updateEvents(1/60);
assert(!cargo);assert.equal(p.hp,85);assert.equal(p.ammo,20);assert.equal(p.armor,50);
assert.equal(loot.length,count);assert(guard.target);
for(let i=0;i<34*60;i++)updateEvents(1/60);
assert(cargo);assert.equal(cargo.flight,6);
for(let i=0;i<32*60;i++)updateEvents(1/60);
assert(!cargo);
for(const [t,name] of [[0,'День'],[25,'Закат'],[46,'Ночь'],[64,'Рассвет'],[80,'День']]){
 assert.equal(daylight(t).name,name);assert.deepEqual(daylight(t),daylight(t+80));
}
for(let n=1;n<=10;n++){
 reset(n);
 assert.equal(foes.length,waves[n-1][0]);
 assert.equal(packs.length,n<5?2:3);
 for(const pack of packs){
   assert(!quiet(pack.x,pack.y));assert(pack.members.length>=6);
   for(const z of pack.members)assert(foes.includes(z)&&z.home&&!solid(z.x,z.y));
   noise(pack,150);
   assert(pack.members.every(z=>!z.home&&z.target));
 }
}
reset();assert(!cargo&&untilDrop===6&&receipt===''&&p.armor===0&&p.energy===0);
console.log('0.1.4 OK');
`,sandbox);
