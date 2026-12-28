import { extraRadius } from '../config/classes.js';
import { COVER } from '../config/coop.js';
import { enemies,wavePlan } from '../config/enemies.js';
import { guns,rareDrops } from '../config/weapons.js';
import { GAME,WORLD,AI,REGION } from '../config/rules.js';
import { dist,visible,TAU } from '../core/math.js';

export class Horde {
  constructor(game){
    this.g=game;
    this.serial=0;
    this.children=[];
  }
  create(type,x,y){
    const g=this.g,def=enemies[type];
    const hp=type==='boss'?g.rules.bossHp:def.hp+Number(type==='normal'&&g.wave>=6);
    const bonus=type==='normal'?g.wave*5+g.random()*18:['runner','tank'].includes(type)?g.wave*2:0;
    return {id:++this.serial,type,x,y,speed:def.speed+bonus,hp,maxHp:hp,step:g.random()*4,
      alert:0,hit:0,roam:0,route:0,heading:g.random()*TAU,windup:0,cooldown:0};
  }
  begin(){
    const g=this.g;
    g.wave=g.wave%g.rules.waves+1;
    if(g.wave===1)g.cycle++;
    if(!g.drums||g.wave===1)g.drums=g.arena.objects.filter(o=>o.t==='barrel').map(({x,y})=>({x,y,live:true}));
    this.children=[];g.acid=[];g.packs=[];g.resting=false;g.foes=[];g.boss=null;
    this.nextSpawn=AI.firstReplacement;g.finalResult='';g.waveNotice=2.8;
    this.plan=wavePlan(g.wave,g.rules);
    g.left=this.plan.seconds;
    if(this.plan.final)this.spawnBoss();
    const pending={...this.plan.counts};
    let local=4+Math.floor(g.wave/2);
    for(const type of Object.keys(pending)){
      if(pending[type]&&this.spawn(type,true)){pending[type]--;local--}
    }
    if(!g.arena.nests.length)this.seedPacks(pending);
    const pool=[];
    for(const type in pending)for(let i=0;i<pending[type];i++)pool.push(type);
    let leader=null;
    while(pool.length){
      const type=pool.splice(Math.floor(g.random()*pool.length),1)[0],nearby=local-- > 0;
      const z=this.spawn(type,nearby,nearby?null:leader);
      leader=nearby||pool.length%3===0?null:z;
    }
  }
  spawnBoss(){
    const g=this.g,{p,arena}=g;
    const valid=q=>q.x>85&&q.x<arena.width-85&&q.y>95&&q.y<arena.height-90&&
      !arena.solid(q.x,q.y,AI.bossClearance)&&dist(q,g.nearest(q))>GAME.safeSpawn;
    let spot=arena.nests.find(q=>(!arena.large||dist(q,p)<=REGION.spawnRadius)&&valid(q));
    const start=g.random()*TAU;
    for(const r of AI.bossRings){
      if(spot)break;
      for(let i=0;i<AI.samplesPerRing;i++){
        const a=start+i*TAU/AI.samplesPerRing;
        const q={x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r};
        if(valid(q)&&visible(g.view,q.x,q.y,-74)&&arena.clear(p,q)){spot=q;break}
      }
    }
    spot??=arena.sitesNear(p).filter(valid).sort((a,b)=>dist(p,a)-dist(p,b))[0];
    if(!spot)return this.spawn('boss');
    g.boss=this.create('boss',spot.x,spot.y);g.foes.push(g.boss);
  }
  spawn(type,local=false,leader=null,hidden=false){
    const g=this.g,{p,arena,random}=g;
    const team=arena.large?g.players.filter(a=>a.hp):null;
    const anchor=arena.large&&!local&&type!=='boss'&&team.length?team[Math.floor(random()*team.length)]:p;
    const space=enemies[type].space,nests=arena.large?arena.nests.filter(q=>dist(q,anchor)<REGION.spawnRadius):arena.nests;
    const offset=Math.floor(random()*nests.length);
    for(let i=0;i<GAME.spawnAttempts;i++){
      let x,y;
      const nest=nests.length&&i<GAME.spawnAttempts*AI.nestAttemptRatio;
      if(nest){
        const q=nests[(i+offset)%nests.length],r=i<nests.length?0:random()*GAME.nestRadius,a=random()*TAU;
        x=q.x+Math.cos(a)*r;y=q.y+Math.sin(a)*r;
      }else if(leader&&i<AI.clusterAttempts&&(!arena.large||dist(leader,anchor)<REGION.spawnRadius)){
        x=leader.x+random()*240-120;y=leader.y+random()*240-120;
      }else if(local&&i<AI.nearAttempts){
        const a=random()*TAU;
        x=p.x+Math.cos(a)*(320+random()*220);y=p.y+Math.sin(a)*(245+random()*80);
      }else{
        if(arena.large){
          const a=random()*TAU,d=720+random()*(REGION.spawnRadius-720);
          x=anchor.x+Math.cos(a)*d;y=anchor.y+Math.sin(a)*d;
          if(x<40||x>arena.width-40||y<55||y>arena.height-55)continue;
        }else x=50+(arena.width-100)*random();if(!arena.large)y=60+(arena.height-120)*random();
      }
      if(x<40||x>arena.width-40||y<55||y>arena.height-55||arena.solid(x,y,space+8))continue;
      if(g.players.some(a=>a.hp&&(Math.hypot(x-a.x,y-a.y)<GAME.safeSpawn||hidden&&visible(g.viewFor(a),x,y,65))))continue;
      if(!nest&&local&&i<AI.nearAttempts&&!visible(g.view,x,y,-30))continue;
      if(!nest&&arena.quiet(x,y)&&random()<(local?.53:.79))continue;
      if(g.foes.some(z=>Math.hypot(x-z.x,y-z.y)<space+enemies[z.type].space+6))continue;
      const z=this.create(type,x,y);
      if(nest&&type!=='gold'){
        z.target={x:anchor.x,y:anchor.y};
        z.alert=AI.soundMemory;
      }
      if(type==='boss')g.boss=z;
      g.foes.push(z);return z;
    }
    return null;
  }
  seedPacks(pending){
    const g=this.g,{arena,p,random}=g,sites=arena.sitesNear(p);
    const count=g.wave<5?2:3;
    for(let group=0;group<count;group++){
      const size=Math.min(AI.packMin+Math.floor(g.wave/3),pending.normal);
      if(size<AI.packMin)break;
      const offset=Math.floor(random()*sites.length);
      for(let i=0;i<sites.length;i++){
        const q=sites[(offset+i)%sites.length],{x,y}=q,d=dist(p,q);
        if(x<160||x>arena.width-160||y<160||y>arena.height-160)continue;
        if(arena.quiet(x,y)||dist(q,g.nearest(q))<AI.packSafety||group===0&&i<sites.length/2&&d>1450||arena.solid(x,y,125))continue;
        if(g.packs.some(a=>dist(q,a)<AI.packSeparation)||g.foes.some(a=>dist(q,a)<185))continue;
        const pack={x,y,members:[]};
        for(let j=0;j<size;j++){
          const a=j*TAU/size,r=GAME.packRadius-random()*23;
          const z=this.create('normal',x+Math.cos(a)*r,y+Math.sin(a)*r);
          z.home={x,y};pack.members.push(z);g.foes.push(z);
        }
        g.packs.push(pack);pending.normal-=size;break;
      }
    }
  }
  onDeath(z){
    const g=this.g;
    if(z.type==='brute'){
      // Queue children until the current explosion and hit lists have finished.
      const count=enemies.brute.children;
      let room=GAME.maxChildren-this.children.length-g.foes.filter(a=>a.type==='small'&&a.hp>0).length;
      for(let i=0;i<count&&room-- > 0;i++){
        const a=i*TAU/count;
        const child=this.create('small',z.x,z.y);
        g.arena.move(child,Math.cos(a)*AI.childOffset,Math.sin(a)*AI.childOffset);
        this.children.push(child);
      }
    }
    if(z.type==='gold'){
      const gun=rareDrops[Math.floor(g.random()*rareDrops.length)];
      if(g.loot.length>=GAME.limitLoot)g.loot.shift();
      g.loot.push({x:z.x,y:z.y,gun,ammo:guns[gun].cap});
      g.notify('Добыча  ·  '+guns[gun].name);
    }
  }
  noise(source,radius){
    for(const z of this.g.foes){
      if(dist(z,source)>radius||z.sees||z===this.g.boss||z.type==='gold')continue;
      z.home=null;z.target={x:source.x,y:source.y};z.alert=AI.soundMemory;z.route=0;
    }
  }
  special(z,d,dt,p){
    const g=this.g,{arena}=g,def=enemies[z.type];
    if(z.type==='gold'){
      if(d<def.flee){
        const away=Math.atan2(z.y-p.y,z.x-p.x);
        for(const offset of [0,1,-1,1.58,-1.58]){
          const a=away+offset,x=z.x,y=z.y;
          arena.move(z,Math.cos(a)*z.speed*dt,Math.sin(a)*z.speed*dt);
          if(x!==z.x||y!==z.y){z.step+=dt*12;z.heading=a;return true}
        }
      }
      return false;
    }
    if(!def.windup)return false;
    if(z.flight){
      const fraction=Math.min(1,dt/z.flight);
      arena.move(z,(z.aim.x-z.x)*fraction,(z.aim.y-z.y)*fraction);
      z.flight=Math.max(0,z.flight-dt);
      if(!z.flight){
        for(const a of g.players)if(a.hp&&dist(a,z)<def.radius+extraRadius(a)&&arena.clear(z,a))g.combat.hurt(def.damage,a,'jump',z);
        g.ring(z,def.radius);
      }
      return true;
    }
    if(z.windup>0){
      z.windup=Math.max(0,z.windup-dt);
      if(z.windup>1e-8)return true;
      z.windup=0;z.cooldown=def.cooldown||0;
      if(z.type==='spitter'){
        const len=dist(z,z.aim)||1;
        g.acid.push({x:z.x,y:z.y,dx:(z.aim.x-z.x)/len,dy:(z.aim.y-z.y)/len,left:def.reach});
      }else if(z.type==='jumper')z.flight=def.duration;
      else if(z.type==='bomber'){
        z.hp=0;g.emit('blood',{x:z.x,y:z.y,type:z.type,id:z.id,weapon:'bomber',dx:0,dy:0,lethal:true,explosive:true});
        g.combat.blast(z,def.radius,def.power);
      }else{
        for(const a of g.players)if(a.hp&&dist(a,z)<def.radius+extraRadius(a)&&arena.clear(z,a))g.combat.hurt(def.damage,a,'slam',z);
        g.ring(z,def.radius);g.sound('boom',z);g.flash=.14;
      }
      return true;
    }
    if(z.cooldown>0){
      z.cooldown-=dt;
      return z.type==='boss'?z.cooldown>def.cooldown-def.recovery:z.type==='spitter'&&z.sees&&d<def.range*.7;
    }
    if(z.sees&&d<(def.range||def.trigger)){
      z.windup=def.windup;z.aim={x:p.x,y:p.y};z.pushX=z.pushY=0;
      return true;
    }
    return false;
  }
  chase(z,dt){
    const g=this.g,{arena,random}=g,p=g.nearest(z),def=enemies[z.type];
    if(z.pushX||z.pushY){
      const attenuation=Math.exp(-dt*AI.recoilDecay),factor=(1-attenuation)/AI.recoilDecay;
      arena.move(z,z.pushX*factor,z.pushY*factor);
      z.pushX*=attenuation;z.pushY*=attenuation;
      if(Math.abs(z.pushX)+Math.abs(z.pushY)<AI.minPush)z.pushX=z.pushY=0;
    }
    const d=dist(z,p);
    z.hit-=dt;z.alert-=dt;z.route-=dt;
    z.sees=d<Math.max(z.sees?AI.track:AI.detect+g.wave*AI.detectPerWave,def.range||0)&&arena.clear(z,p);
    if(this.special(z,d,dt,p))return;
    if(!z.sees&&d<AI.track&&z.type!=='gold'){
      const {wall}=arena.trace(z,(p.x-z.x)/d,(p.y-z.y)/d,Math.min(d,COVER.attackRange));
      if(wall?.t==='barricade'){
        z.heading=Math.atan2(p.y-z.y,p.x-z.x);
        if((z.nextStrike||0)<=g.clock){
          z.nextStrike=g.clock+COVER.attackDelay;
          g.combat.damageCover(wall,z===g.boss?COVER.bossDamage:COVER.damage);
          g.effect(46,z,40,.16);
        }
        return;
      }
    }
    if((z.sees||z===g.boss)&&z.type!=='gold'){
      z.home=null;z.target={x:p.x,y:p.y};z.alert=AI.alertSeconds;
    }
    if(z!==g.boss&&z.target&&!z.sees&&(z.alert<=0||d>AI.forgetDistance||dist(z,z.target)<14)){
      z.target=null;z.route=0;z.roam=0;
    }
    let dx,dy,speed;
    if(z.target){
      if(arena.clear(z,z.target,WORLD.clearance))z.point=z.target;
      else if(!z.point||z.route<=0||dist(z,z.point)<2){
        z.point=arena.waypoint(z,z.target);z.route=AI.pathRefresh;
      }
      dx=z.point.x-z.x;dy=z.point.y-z.y;
      speed=z.speed*(z===g.boss&&z.hp<=z.maxHp/2?AI.rageSpeed:1);
      if(!def.windup&&def.damage&&d<def.space+AI.contactPadding+extraRadius(p)&&z.sees)g.combat.hurt(def.damage,p,z.type==='tank'||z.type==='brute'?'heavy':'contact',z);
      if(d<AI.stopDistance&&z.sees)return;
    }else{
      z.roam-=dt;
      if(z.roam<=0){
        if(z.home&&dist(z,z.home)>104)z.heading=Math.atan2(z.home.y-z.y,z.home.x-z.x);
        else z.heading+=random()*4.6-2.3;
        z.roam=z.home?1+random():1.5+random()*3;
      }
      dx=Math.cos(z.heading);dy=Math.sin(z.heading);speed=AI.wanderSpeed;
    }
    const s=Math.min(1,speed*dt/(Math.hypot(dx,dy)||1)),x=z.x,y=z.y;
    arena.move(z,dx*s,dy*s);
    if(x===z.x&&y===z.y){z.roam=0;z.route=0}
    z.step+=Math.hypot(x-z.x,y-z.y)/15;
  }
  step(dt){
    const g=this.g;
    if(g.resting)return;
    g.foes=g.foes.filter(z=>z.hp>0);
    if(g.arena.large&&g.tick%GAME.hz===0){
      g.foes=g.foes.filter(z=>z===g.boss||g.players.some(p=>p.hp&&dist(z,p)<REGION.retireRadius));
      for(const pack of g.packs)pack.members=pack.members.filter(z=>g.foes.includes(z));
    }
    this.nextSpawn-=dt;
    if(this.nextSpawn<=0&&g.foes.length<this.plan.total){
      const missing={...this.plan.counts};
      for(const z of g.foes)if(z.type in missing)missing[z.type]--;
      const type=Object.keys(missing).find(k=>missing[k]>0);
      if(type)this.spawn(type,false,null,true);
      this.nextSpawn=g.arena.large&&g.foes.length<this.plan.total*.8 ? .12 : GAME.spawnInterval-g.wave*GAME.spawnReduction;
    }
    for(let i=0;i<g.foes.length;i++){
      const z=g.foes[i];
      if(z.hp<=0)continue;
      this.chase(z,dt);
      if(z.hp<=0||z.flight)continue;
      for(let j=0;j<i;j++){
        const b=g.foes[j],dx=z.x-b.x,dy=z.y-b.y;
        if(b.hp<=0||b.flight||Math.abs(dx)>=AI.pairDistance||Math.abs(dy)>=AI.pairDistance)continue;
        const spacing=enemies[z.type].space+enemies[b.type].space,d=Math.hypot(dx,dy);
        if(d&&d<spacing){
          const f=(spacing-d)*dt*AI.separationRate/d;
          if(!z.windup&&z!==g.boss)g.arena.move(z,dx*f,dy*f);
          if(!b.windup&&b!==g.boss)g.arena.move(b,-dx*f,-dy*f);
        }
      }
    }
    g.foes=g.foes.filter(z=>z.hp>0).concat(this.children);this.children=[];
    const def=enemies.spitter;
    g.acid=g.acid.filter(b=>{
      const s=def.acidSpeed*dt;
      if(g.arena.trace(b,b.dx,b.dy,s,AI.acidPadding).wall)return false;
      b.x+=s*b.dx;b.y+=s*b.dy;b.left-=s;
      const victim=g.nearest(b);
      if(dist(victim,b)<AI.acidHit+extraRadius(victim)){g.combat.hurt(def.damage,victim,'acid',b);return false}
      return b.left>0;
    });
  }
}
