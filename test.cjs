// Run with node test.cjs. Exercise simulation and input without a browser or external packages.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const sandbox={document:{querySelector:()=>({getContext:()=>({})})},Image:class{},
 localStorage:{},onblur:null,onkeydown:null,onkeyup:null,onpointercancel:null,onpointerup:null,assert,console};
vm.createContext(sandbox);
vm.runInContext('let seed=1; Math.random=()=> (seed=seed*16807%2147483647)/2147483647;',sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([\w.]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
const step=(n)=>{for(let i=0;i<n;i++)tick(1/60)};
reset();resume();
assert.equal(foes.length,50);
assert.equal(cars.length,24);
assert.equal(drums.length,42);
assert(!routes.some(row=>row.includes(Infinity)));
for(const b of [...supplies,...drums,...loot])assert(!solid(b.x,b.y,35),JSON.stringify(b));
keys.add('KeyA');step(39);keys.clear();
assert(view.x<1300);onkeydown({code:'KeyE'});assert.equal(p.gun,1);
mouse.down=true;step(1);mouse.down=false;assert.equal(p.ammo,89);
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
fire();assert(!drums.find(b=>b.x===1830).live);
step(13);assert(!drums.find(b=>b.x===1960).live);
assert.equal(combo,2);assert.equal(score,30);assert.equal(p.hp,100);
p.x=3460;p.y=170;explode(drums[6]);step(25);
assert.equal(p.hp,60);assert(drums.slice(6,9).every(b=>!b.live));
reset();
for(let i=1;i<=5;i++){
 assert.equal(wave,i);assert.equal(foes.length,population[i-1]);
 left=1/60;step(1);assert(resting);assert.equal(foes.length,0);
 step(599);assert(resting);step(1);assert(!resting);
}
assert.equal(cycle,2);assert.equal(wave,1);assert(drums.every(b=>b.live));
p.hp=0;step(1);assert.equal(mode,'dead');resume();assert.equal(score,0);
assert.equal(p.hp,100);stop();assert.equal(mode,'pause');
console.log('0.1.1 OK');
`,sandbox);
