import { COOP } from '../config/coop.js';
import { guns } from '../config/weapons.js';
import { enemies } from '../config/enemies.js';
import { GAME,AI,COMBAT } from '../config/rules.js';
import { clamp,dist,TAU } from '../core/math.js';

export class Combat {
  constructor(game){ this.g=game }
  active(p=this.g.p){return p.ammo>0?p.gun:0}
  near(radius=GAME.exchange,p=this.g.p){
    const {arena,loot}=this.g;
    let item;
    for(const a of loot){
      const d=dist(p,a);
      if(d<radius&&arena.clear(p,a)){item=a;radius=d}
    }
    return item;
  }
  exchange(p=this.g.p){
    const item=this.near(GAME.exchange,p);
    if(!item)return;
    const {loot}=this.g;
    const old={x:item.x,y:item.y,gun:p.gun,ammo:p.ammo};
    p.gun=item.gun;p.ammo=item.ammo;
    p.spin=p.kick=p.slow=0;
    loot.splice(loot.indexOf(item),1);
    if(old.gun)loot.push(old);
  }
  hurt(n,p=this.g.p,cause='contact',source=null){
    if(!p.hp||p.hurt>0)return;
    const shield=Math.min(p.armor,n),loss=Math.min(p.hp,n-shield);
    const dir=source?(cause==='acid'?Math.atan2(source.dy,source.dx):
      Math.atan2(p.y-source.y,p.x-source.x)):0;
    p.armor-=shield;
    p.hp=Math.max(0,p.hp-(n-shield));
    p.hurt=GAME.immunity;p.shieldHit=shield>0;
    if(!p.hp)p.respawn=COOP.respawn;
    this.g.emit('wound',{x:p.x,y:p.y,serial:p.serial,loss,shield,cause,dir,dead:!p.hp,
      ...(!p.hp?{skin:p.skin||0,weapon:cause==='blast'?this.blastSource(source):cause,held:this.active(p)}:{})});
  }
  hit(z,damage,dx=1,dy=0,force=GAME.knockback,explosive=false,extra=0,owner=this.owner,weapon=this.weapon){
    if(z.hp<=0)return false;
    const g=this.g;
    z.hp-=damage;z.hit=.1;
    // Match the JSON checkpoint even when a hit has no scatter or owner.
    const impact={x:z.x,y:z.y,type:z.type,id:z.id,dx,dy,lethal:z.hp<=0,explosive};
    if(impact.lethal){
      impact.weapon=weapon??(explosive?'barrel':this.scatter?2:0);
      if(z.flight)impact.air=Math.sin(Math.PI*z.flight/enemies[z.type].duration)*75;
    }
    if(owner!==undefined)impact.owner=owner;
    if(this.scatter)impact.scatter=true;
    g.emit('blood',impact);
    if(z.hp>0){
      if(!z.windup&&!z.flight&&z!==g.boss){
        const speed=force*(z.type==='tank'?AI.tankResistance:1);
        const vx=(z.pushX||0)+dx*speed,vy=(z.pushY||0)+dy*speed;
        const limit=Math.max(1,Math.hypot(vx,vy)/AI.maxPush);
        z.pushX=vx/limit;z.pushY=vy/limit;
      }
      return false;
    }
    const value=enemies[z.type].reward+extra;
    g.score+=value;
    const player=g.players.find(p=>p.serial===owner);
    if(player){player.points+=value;player.kills++}
    g.emit('reward',{x:z.x,y:z.y,value});
    g.horde.onDeath(z);
    return true;
  }
  damageCover(wall,damage){
    if(this.g.arena.damage(wall,damage)){
      this.g.effect(46,wall,115,.34);
      this.g.sound('hurt',wall);
    }
  }
  blastSource(origin){
    if(origin?.type==='bomber')return 'bomber';
    return guns[origin?.type]?.radius?origin.type:'barrel';
  }
  blast(origin,radius,power,chain={kills:0,owner:this.owner}){
    const g=this.g;
    g.sound('boom',origin);
    g.effect(45,origin,radius*2.15,.46);
    if(dist(g.p,origin)<COMBAT.shakeRange)g.flash=COMBAT.shakeDuration;
    g.horde.noise(origin,COMBAT.noiseRadius);
    for(const p of g.players)if(dist(p,origin)<radius&&(origin.type!=='bomber'||g.arena.clear(origin,p)))this.hurt(GAME.blastDamage,p,'blast',origin);
    for(const z of g.foes){
      const d=dist(z,origin);
      if(d>=radius||z.hp<=0)continue;
      const dx=d?(z.x-origin.x)/d:1,dy=d?(z.y-origin.y)/d:0;
      if(!this.hit(z,power,dx,dy,COMBAT.explosionForce,true,chain.kills?GAME.comboBonus:0,chain.owner,this.blastSource(origin)))continue;
      if(++chain.kills>=2){g.combo=chain.kills;g.bonusTimer=COMBAT.bonusDuration}
    }
    for(const w of [...g.arena.walls]){
      const nearest={x:clamp(origin.x,w.x-w.w,w.x+w.w),y:clamp(origin.y,w.y-w.h,w.y+w.h)};
      if(w.hp&&dist(origin,nearest)<radius)this.damageCover(w,power);
    }
    for(const other of g.drums)if(other.live&&!other.fuse&&dist(origin,other)<radius){
      other.fuse=GAME.chainDelay;other.chain=chain;
    }
  }
  explode(b,owner=this.owner){
    if(!b.live)return;
    b.live=false;
    this.blast(b,GAME.barrelRadius,GAME.barrelPower,b.chain||{kills:0,owner});
  }
  trace(origin,dx,dy,length,passId=origin.passId){
    const {limit,wall}=this.g.arena.trace(origin,dx,dy,length,0,passId),hits=[];
    function test(target,r){
      const x=target.x-origin.x,y=target.y-origin.y;
      const along=x*dx+y*dy,offset=x*dy-y*dx;
      if(along<0||Math.abs(offset)>r)return;
      const t=Math.max(0,along-Math.sqrt(r*r-offset*offset));
      if(t<=limit&&(!wall||along<limit))hits.push({target,t});
    }
    for(const z of this.g.foes)if(z.hp>0)test(z,enemies[z.type].hitbox);
    for(const drum of this.g.drums)if(drum.live)test(drum,COMBAT.barrelHitbox);
    hits.sort((a,b)=>a.t-b.t);
    return {hits,limit,wall};
  }
  bullet(gun,angle,origin){
    const dx=Math.cos(angle),dy=Math.sin(angle);
    const {hits,limit,wall}=this.trace(origin,dx,dy,gun.range);
    let end=limit,budget=gun.pierce||1;
    for(const {target,t} of hits){
      if(target.live){this.explode(target);end=t;budget=0;break}
      this.hit(target,gun.power,dx,dy,gun.pellets?COMBAT.pelletForce:gun.pierce?COMBAT.sniperForce:
        gun.spin?COMBAT.rapidForce:gun.power===1?COMBAT.lightForce:GAME.knockback);
      if(--budget===0){end=t;break}
    }
    if(budget)this.damageCover(wall,gun.power);
    this.g.fx.push({x:origin.x,y:origin.y,dx:dx*end,dy:dy*end,sniper:!!gun.pierce,time:.09,total:.09});
  }
  sweep(gun,angle,p=this.g.p){
    const {arena,foes,drums,fx}=this.g;
    const passId=gun.burn?arena.coverAt(p)?.id:null;
    const rays=COMBAT.coneSamples,points=[],walls=new Set();
    for(let i=0;i<rays;i++){
      const a=angle+gun.cone*(2*i/(rays-1)-1),dx=Math.cos(a),dy=Math.sin(a);
      const {wall,limit}=arena.trace(p,dx,dy,gun.range,0,passId);
      points.push({x:p.x+dx*limit,y:p.y+dy*limit});
      if(wall)walls.add(wall);
    }
    for(const z of [...foes,...drums]){
      const d=dist(z,p)||1,dx=(z.x-p.x)/d,dy=(z.y-p.y)/d;
      if(d>gun.range||dx*Math.cos(angle)+dy*Math.sin(angle)<Math.cos(gun.cone)||arena.trace(p,dx,dy,d,0,passId).wall)continue;
      if(z.live){this.explode(z);continue}
      if(!(z.hp>0))continue;
      this.hit(z,gun.power,dx,dy,gun.burn?COMBAT.flameForce:COMBAT.sawForce);
      if(gun.burn){z.burnOwner=p.serial;z.burn=gun.burn;z.burnWait??=gun.interval;z.interval=gun.interval}
    }
    for(const w of walls)this.damageCover(w,gun.power);
    fx.push({kind:gun.icon,x:p.x,y:p.y,points,time:.13,total:.13});
  }
  arc(gun,dx,dy,p=this.g.p){
    const {foes,arena,fx}=this.g;
    const {hits,wall,limit}=this.trace(p,dx,dy,gun.range,arena.coverAt(p)?.id);
    const points=[{x:p.x,y:p.y}],used=new Set();
    let z=hits[0]?.target;
    if(!z){
      points.push({x:p.x+limit*dx,y:p.y+limit*dy});
      this.damageCover(wall,gun.power);
    }
    while(z&&used.size<gun.links){
      points.push({x:z.x,y:z.y});
      if(z.live){this.explode(z);break}
      used.add(z);
      const from=points.at(-2),len=dist(z,from)||1;
      this.hit(z,gun.power,(z.x-from.x)/len,(z.y-from.y)/len);
      const last=z;
      z=foes.filter(a=>a.hp>0&&!used.has(a)&&dist(last,a)<=gun.jump&&arena.clear(last,a))
        .sort((a,b)=>dist(last,a)-dist(last,b))[0];
    }
    fx.push({kind:'arc',points,time:.19,total:.19});
  }
  fire(angle,distance,p=this.g.p){
    this.owner=p.serial;this.weapon=this.active(p);this.scatter=!!guns[this.weapon].pellets;
    try{return this.shoot(angle,distance,p)}
    finally{this.owner=this.weapon=undefined;this.scatter=false}
  }
  shoot(angle,distance,p){
    const g=this.g,type=this.active(p),gun=guns[type],dx=Math.cos(angle),dy=Math.sin(angle);
    p.wait=Math.max(-1/GAME.hz,p.wait)+gun.delay;
    p.kick=gun.kick;p.lastShot=type;
    // The last heavy round can still be slowing the player when the pistol fires.
    p.slow=gun.mobility?Math.min(COMBAT.slowLimit,gun.delay+COMBAT.slowTail):0;
    if(type)p.ammo--;
    g.emit('sound',{key:type,x:p.x,y:p.y,angle,owner:p.serial,spin:p.spin});
    g.horde.noise(p,gun.noise);
    if(gun.cone)return this.sweep(gun,angle,p);
    if(gun.links)return this.arc(gun,dx,dy,p);
    if(gun.offset)p.hand=-(p.hand||1);
    const shift=(gun.offset||0)*(p.hand||1);
    let origin={x:p.x-dy*shift,y:p.y+dx*shift};
    if(!g.arena.clear(p,origin))origin={x:p.x,y:p.y};
    origin.passId=g.arena.coverAt(p)?.id;
    if(gun.radius||gun.icon==='bow'){
      const left=gun.icon==='rocket'||gun.pierce?gun.range:Math.min(distance,gun.range);
      g.grenades.push({...origin,dx,dy,left,type,owner:p.serial,hit:[]});
    }else{
      const half=((gun.pellets||1)-1)/2;
      const offset=gun.spread?(g.random()*2-1)*gun.spread:0;
      for(let i=-half;i<=half;i++)this.bullet(gun,angle+offset+i*GAME.pelletSpread,origin);
    }
  }
  projectile(b,dt){
    const gun=guns[b.type],speed=gun.pierce?GAME.boltSpeed:gun.icon==='rocket'?GAME.rocketSpeed:GAME.projectileSpeed;
    const step=Math.min(speed*dt,b.left);
    const {hits,limit,wall}=this.trace(b,b.dx,b.dy,step);
    let travel=limit,contact=false;
    for(const {target,t} of hits){
      if(gun.pierce&&!target.live){
        if(b.hit.includes(target.id))continue;
        b.hit.push(target.id);
        this.hit(target,gun.power,b.dx,b.dy,GAME.knockback,false,0,b.owner,b.type);
        if(b.hit.length<gun.pierce)continue;
      }else if(target.live&&gun.pierce)this.explode(target,b.owner);
      contact=true;travel=t;break;
    }
    b.x+=b.dx*travel;b.y+=b.dy*travel;b.left-=travel;
    if(contact||wall||b.left<=1e-8){
      if(gun.radius)this.blast(b,gun.radius,gun.power,{kills:0,owner:b.owner});
      else if(!contact)this.damageCover(wall,gun.power);
      b.left=0;
    }
  }
  step(dt,input,p=this.g.p){
    p.wait-=dt;p.slow-=dt;p.kick=Math.max(0,p.kick-dt*GAME.recoilDecay);
    const gun=guns[this.active(p)];
    if(gun.spin){
      p.spin=clamp(p.spin+(input.trigger?dt/gun.spin:-dt*GAME.spinDecay),0,1);
      p.rotor=(p.rotor+dt*p.spin*23)%TAU;
    }else p.spin=0;
    if(input.trigger&&p.wait<=1e-8&&(!gun.spin||p.spin>=1-1e-8))this.fire(input.angle,input.distance,p);
    else if(!input.trigger)p.wait=Math.max(0,p.wait);
  }
  world(dt){
    const g=this.g;
    for(const b of g.drums)if(b.live&&b.fuse&&(b.fuse-=dt)<=0)this.explode(b);
    for(const b of g.grenades)this.projectile(b,dt);
    g.grenades=g.grenades.filter(b=>b.left>0);
    for(const z of g.foes)if(z.hp>0&&z.burn>0){
      z.burn-=dt;z.burnWait-=dt;
      if(z.burnWait<=0){z.burnWait=z.interval;this.hit(z,1,0,0,0,false,0,z.burnOwner,8)}
    }
  }
}
