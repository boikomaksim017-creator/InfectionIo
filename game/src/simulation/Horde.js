import { visibleSurvivor } from './Vision.js';
import { LIFE,SIGHT } from '../config/survival.js';
import { extraRadius } from '../config/classes.js';
import { COVER } from '../config/coop.js';
import { enemies,wavePlan } from '../config/enemies.js';
import { guns,rareDrops } from '../config/weapons.js';
import { deployment } from './Front.js';
import { GAME,WORLD,AI,REGION,FRONT } from '../config/rules.js';
import { dist,TAU } from '../core/math.js';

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
    this.children=[];g.acid??=[];g.packs=[];g.resting=false;g.foes??=[];g.boss=null;
    g.finalResult='';g.waveNotice=2.8;
    this.plan=wavePlan(g.wave,g.rules);
    g.left=this.plan.seconds;
    const {total,final,counts}=this.plan;
    // Keep every survivor. Limit fresh arrivals before creating any new enemies.
    // The boss keeps its reserved place even if the previous wave filled the map.
    const adults=g.foes.filter(z=>z.type!=='small').length;
    const slots=Math.min(total,Math.min(GAME.maxCount,total+FRONT.carry)-adults);
    const types=final?['boss']:[];
    const pending={...counts};
    while(types.length<slots){
      for(const type of Object.keys(pending)){
        if(types.length===slots)break;
        if(pending[type]>0){types.push(type);pending[type]--}
      }
    }
    for(const {type,x,y,target,existing} of deployment(g,types,total)){
      const z=existing||this.create(type,x,y);
      if(type==='boss')g.boss=z;
      if(z.type!=='gold'){
        z.target=target;z.alert=FRONT.approach;z.marching=true;
        // Spread the first route searches across frames when the front is behind cover.
        z.point=null;z.route=(z.id%GAME.hz)/GAME.hz*FRONT.stagger;
      }
      if(!existing)g.foes.push(z);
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
      // Held guns have a reserved slot on the ground, even with an empty magazine.
      if(g.loot.length+g.players.filter(p=>p.gun&&guns[p.gun]).length>=GAME.limitLoot)return;
      g.loot.push({x:z.x,y:z.y,gun,ammo:guns[gun].cap});
      g.notify('Добыча  ·  '+guns[gun].name);
    }
  }
  noise(source,radius,shot=false){
    const g=this.g;
    if(g.survival&&!shot)return;
    for(const z of g.foes){
      if(dist(z,source)>radius||(!g.survival&&z.sees)||z===g.boss||z.type==='gold')continue;
      if(g.survival){z.cue='shot';z.point=null}
      z.marching=false;z.home=null;z.target={x:source.x,y:source.y};z.alert=AI.soundMemory;z.route=0;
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
  strikeCover(z,point){
    const g=this.g,d=dist(z,point);
    if(!d)return false;
    const {wall}=g.arena.trace(z,(point.x-z.x)/d,(point.y-z.y)/d,Math.min(d,COVER.attackRange));
    if(wall?.t!=='barricade')return false;
    z.heading=Math.atan2(point.y-z.y,point.x-z.x);
    if((z.nextStrike||0)<=g.clock){
      z.nextStrike=g.clock+COVER.attackDelay;
      g.combat.damageCover(wall,z===g.boss?COVER.bossDamage:COVER.damage);
      g.effect(46,z,40,.16);
    }
    return true;
  }
  chase(z,dt){
    const g=this.g,{arena,random}=g,def=enemies[z.type];
    if(z.pushX||z.pushY){
      const attenuation=Math.exp(-dt*AI.recoilDecay),factor=(1-attenuation)/AI.recoilDecay;
      arena.move(z,z.pushX*factor,z.pushY*factor);
      z.pushX*=attenuation;z.pushY*=attenuation;
      if(Math.abs(z.pushX)+Math.abs(z.pushY)<AI.minPush)z.pushX=z.pushY=0;
    }
    const p=g.survival?visibleSurvivor(g,z):g.nearest(z);
    const d=p?dist(z,p):Infinity;
    z.hit-=dt;z.alert-=dt;z.route-=dt;
    z.sees=g.survival?!!p:
      d<Math.max(z.sees?AI.track:AI.detect+g.wave*AI.detectPerWave,def.range||0)&&arena.clear(z,p);
    if(g.survival){
      if(p){
        z.heading=Math.atan2(p.y-z.y,p.x-z.x);
        if(z.type!=='gold'){
          z.cue='sight';z.home=null;z.target={x:p.x,y:p.y};z.alert=AI.alertSeconds;
        }
      }else{
        // Lose the live reference immediately. A sighting permits a search
        // only. A shot permits striking the obstacle on the line to that shot.
        if(z.windup&&!z.flight){z.windup=0;z.aim=null}
        if(z.target&&(z.alert<=0||dist(z,z.target)<SIGHT.arrival)){
          z.target=z.cue=z.point=null;z.route=z.roam=0;
        }
      }
    }
    if(this.special(z,d,dt,p))return;
    if(g.survival){
      if(!p&&z.target&&z.cue==='shot'&&this.strikeCover(z,z.target))return;
      if(z.drift&&z.drift<=g.clock&&!z.target){z.drift=0;z.roam=0;z.heading+=random()*TAU}
    }else{
      if(!z.sees&&d<AI.track&&z.type!=='gold'&&this.strikeCover(z,p))return;
      if((z.sees||z===g.boss)&&z.type!=='gold'){
        if(z.marching)z.route=0;
        z.marching=false;z.home=null;z.target={x:p.x,y:p.y};z.alert=AI.alertSeconds;
      }
      if(z!==g.boss&&z.target&&!z.sees&&(z.alert<=0||(!z.marching&&d>AI.forgetDistance)||dist(z,z.target)<14)){
        z.marching=false;z.target=null;z.route=0;z.roam=0;
      }
    }
    let dx,dy,speed;
    if(z.target){
      if(arena.clear(z,z.target,WORLD.clearance))z.point=z.target;
      else if(z.marching&&!z.point&&z.route>0)return;
      else if(!z.point||z.route<=0||dist(z,z.point)<2){
        z.point=arena.waypoint(z,z.target);
        z.route=z.marching?FRONT.approach:AI.pathRefresh;
      }
      dx=z.point.x-z.x;dy=z.point.y-z.y;
      if(g.survival&&!z.sees&&(dx||dy))z.heading=Math.atan2(dy,dx);
      speed=z.speed*(z===g.boss&&z.hp<=z.maxHp/2?AI.rageSpeed:1);
      if(z.sees&&!def.windup&&def.damage&&d<def.space+AI.contactPadding+extraRadius(p)&&
        (!g.survival||arena.clear(z,p)))g.combat.hurt(def.damage,p,z.type==='tank'||z.type==='brute'?'heavy':'contact',z);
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
    // A roaming direction has unit length. Migration is actual world motion.
    if(g.survival&&!z.target){
      const stride=z.drift>g.clock?LIFE.drift:AI.wanderSpeed;
      dx*=stride*dt;dy*=stride*dt;speed=stride;
    }
    const s=Math.min(1,speed*dt/(Math.hypot(dx,dy)||1)),x=z.x,y=z.y;
    arena.move(z,dx*s,dy*s);
    if(x===z.x&&y===z.y){z.roam=0;z.route=0}
    z.step+=Math.hypot(x-z.x,y-z.y)/15;
  }
  step(dt){
    const g=this.g;
    g.foes=g.foes.filter(z=>z.hp>0);
    if(g.arena.large&&g.tick%GAME.hz===0){
      g.foes=g.foes.filter(z=>z===g.boss||(g.survival&&(z.post||g.clock-z.born<LIFE.retire))||g.players.some(p=>p.hp&&dist(z,p)<REGION.retireRadius));
      for(const pack of g.packs)pack.members=pack.members.filter(z=>g.foes.includes(z));
    }
    for(let i=0;i<g.foes.length;i++){
      const z=g.foes[i];
      if(z.hp<=0)continue;
      // Only distant, non-attacking walkers can skip a decision. Stagger by id.
      if(g.arena.large&&z!==g.boss&&!z.flight&&!z.windup&&!(z.burn>0)&&z.hit<=0&&!z.pushX&&!z.pushY&&
        !g.players.some(p=>p.hp&&(z.x-p.x)**2+(z.y-p.y)**2<=REGION.coarseRadius**2)){
        if((g.tick+z.id)%REGION.coarseStep)continue;
        this.chase(z,dt*REGION.coarseStep);
      }else this.chase(z,dt);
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
