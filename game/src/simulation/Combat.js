import { juggernaut,extraRadius } from '../config/classes.js';
import { HEAVY } from '../config/rules.js';
import { COOP } from '../config/coop.js';
import { arsenal,aimedShot } from '../config/weapons.js';
import { enemies } from '../config/enemies.js';
import { GAME,AI,COMBAT } from '../config/rules.js';
import { clamp,dist,TAU } from '../core/math.js';

export class Combat {
  constructor(game){ this.g=game }
  active(p=this.g.p){return juggernaut(p)?HEAVY.axe:p.ammo>0?p.gun:0}
  near(radius=GAME.exchange,p=this.g.p){
    if(!p.hp||juggernaut(p))return;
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
    if(this.g.survival)return this.g.survival.collect(p,item);
    const {loot}=this.g;
    const old={x:item.x,y:item.y,gun:p.gun,ammo:p.ammo};
    p.gun=item.gun;p.ammo=item.ammo;
    if(p.reload)p.wait=0;
    p.spin=p.kick=p.slow=p.load=p.reload=0;
    loot.splice(loot.indexOf(item),1);
    if(old.gun)loot.push(old);
  }
  dropWeapon(p){
    if(!p.gun||juggernaut(p))return;
    const {x,y,gun,ammo}=p;
    this.g.loot.push({x,y,gun,ammo,...(this.g.survival?{load:p.load||0}:{})});
    if(this.g.survival)p.slot=p.heldId=0;
    p.gun=p.ammo=p.load=p.reload=p.spin=p.slow=0;
  }
  hurt(n,p=this.g.p,cause='contact',source=null,impact={}){
    if(!p.hp||p.hurt>0)return;
    const allied=impact.owner!=null&&impact.owner!==p.serial;
    if(cause==='friendly'&&(!allied||p.allyUntil>this.g.tick))return;
    const melee=(cause==='contact'||cause==='heavy')&&source?.id!=null;
    const head=impact.head||(melee&&this.g.random()<COMBAT.meleeHeadChance);
    if(head)n*=COMBAT.headMultiplier;
    const shield=Math.min(p.armor,n),loss=Math.min(p.hp,n-shield);
    const dir=impact.dir??(source?(cause==='acid'?Math.atan2(source.dy,source.dx):
      Math.atan2(p.y-source.y,p.x-source.x)):0);
    p.armor-=shield;
    p.hp=Math.max(0,p.hp-(n-shield));
    // Teammates cannot grant immunity to the horde by shooting each other.
    if(cause==='friendly')p.allyUntil=this.g.tick+Math.ceil(COMBAT.allyCooldown*GAME.hz);
    else p.hurt=GAME.immunity;
    p.shieldHit=shield>0;
    if(!p.hp)p.respawn=COOP.respawn;
    this.g.emit('wound',{x:p.x,y:p.y,serial:p.serial,loss,shield,cause,dir,dead:!p.hp,
      ...(head?{head:true}:{}),
      ...(allied?{friendly:true,owner:impact.owner}:{}),
      ...(impact.weapon!=null?{weapon:impact.weapon}:{}),
      ...(!p.hp?{skin:p.skin||0,weapon:impact.weapon??(cause==='blast'?this.blastSource(source):cause),held:this.active(p)}:{})});
    // Record the held weapon for the animation before transferring ownership.
    if(!p.hp)this.dropWeapon(p);
  }
  hit(z,damage,dx=1,dy=0,force=GAME.knockback,explosive=false,extra=0,owner=this.owner,weapon=this.weapon,head=false){
    if(z.hp<=0)return false;
    const g=this.g;
    z.hp-=damage*(head?COMBAT.headMultiplier:1);z.hit=.1;
    // Match the JSON checkpoint even when a hit has no scatter or owner.
    const impact={x:z.x,y:z.y,type:z.type,id:z.id,dx,dy,lethal:z.hp<=0,explosive};
    if(head)impact.head=true;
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
    return arsenal[origin?.type]?.radius?origin.type:'barrel';
  }
  blast(origin,radius,power,chain={kills:0,owner:this.owner}){
    const g=this.g;
    g.sound('boom',origin);
    g.effect(45,origin,radius*2.15,.46);
    if(dist(g.p,origin)<COMBAT.shakeRange)g.flash=COMBAT.shakeDuration;
    g.horde.noise(origin,COMBAT.noiseRadius);
    for(const p of g.players)if(dist(p,origin)<radius+extraRadius(p)&&(origin.type!=='bomber'||g.arena.clear(origin,p)))this.hurt(GAME.blastDamage,p,'blast',origin,{owner:origin.type==='bomber'?undefined:chain.owner,weapon:this.blastSource(origin)});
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
  // A shotgun shares one roll across all pellets that strike the same target.
  strike(target,gun,dx,dy,force,owner=this.owner,weapon=this.weapon){
    const ally=target.serial!=null;
    if(ally&&(target.hurt>0||target.allyUntil>this.g.tick||target.serial===owner))return;
    let head=false;
    if(aimedShot(gun)){
      head=this.pelletRolls?.get(target)??(this.g.random()<COMBAT.headChance);
      this.pelletRolls?.set(target,head);
    }
    if(ally){
      this.hurt(COMBAT.allyDamage[weapon],target,'friendly',null,{owner,weapon,head,dir:Math.atan2(dy,dx)});
    }else this.hit(target,gun.power,dx,dy,force,false,0,owner,weapon,head);
  }
  trace(origin,dx,dy,length,passId=origin.passId,owner=origin.owner??this.owner){
    const {limit,wall}=this.g.arena.trace(origin,dx,dy,length,0,passId),hits=[];
    function test(target,r){
      const x=target.x-origin.x,y=target.y-origin.y;
      const along=x*dx+y*dy,offset=x*dy-y*dx;
      if(along<0||Math.abs(offset)>r)return;
      const t=Math.max(0,along-Math.sqrt(r*r-offset*offset));
      if(t<=limit&&(!wall||along<limit))hits.push({target,t});
    }
    for(const z of this.g.foes)if(z.hp>0)test(z,enemies[z.type].hitbox);
    for(const p of this.g.players)if(p.hp&&p.serial!==owner)test(p,COMBAT.allyRadius+extraRadius(p));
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
      this.strike(target,gun,dx,dy,gun.pellets?COMBAT.pelletForce:gun.pierce?COMBAT.sniperForce:
        gun.spin?COMBAT.rapidForce:gun.power===1?COMBAT.lightForce:GAME.knockback);
      if(--budget===0){end=t;break}
    }
    if(budget)this.damageCover(wall,gun.power);
    this.g.fx.push({x:origin.x,y:origin.y,dx:dx*end,dy:dy*end,laser:gun.icon==='laser',sniper:!!gun.pierce,time:.09,total:.09});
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
    if(gun.pulse){
      for(const b of this.g.grenades){
        const d=dist(b,p);
        if(b.age!=null&&arsenal[b.type].arm&&d<=gun.range&&(b.x-p.x)*Math.cos(angle)+(b.y-p.y)*Math.sin(angle)>=d*Math.cos(gun.cone)&&arena.clear(p,b))b.left=0;
      }
    }
    for(const z of [...foes,...drums,...this.g.players]){
      if(z===p)continue;
      const d=dist(z,p)||1,dx=(z.x-p.x)/d,dy=(z.y-p.y)/d;
      if(d>gun.range+extraRadius(z)||dx*Math.cos(angle)+dy*Math.sin(angle)<Math.cos(gun.cone+Math.asin(Math.min(1,extraRadius(z)/d)))||arena.trace(p,dx,dy,d,0,passId).wall)continue;
      if(z.live){this.explode(z);continue}
      if(!(z.hp>0))continue;
      this.strike(z,gun,dx,dy,gun.force||(gun.pulse?AI.maxPush:gun.burn?COMBAT.flameForce:COMBAT.sawForce));
      if(gun.burn&&z.serial==null){z.burnOwner=p.serial;z.burn=gun.burn;z.burnWait??=gun.interval;z.interval=gun.interval}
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
      this.strike(z,gun,(z.x-from.x)/len,(z.y-from.y)/len);
      const last=z;
      z=[...foes,...this.g.players].filter(a=>a!==p&&a.hp>0&&!used.has(a)&&dist(last,a)<=gun.jump&&arena.clear(last,a))
        .sort((a,b)=>dist(last,a)-dist(last,b))[0];
    }
    fx.push({kind:'arc',points,time:.19,total:.19});
  }
  fire(angle,distance,p=this.g.p){
    this.owner=p.serial;this.weapon=this.active(p);this.scatter=!!arsenal[this.weapon].pellets;
    this.pelletRolls=this.scatter?new Map():null;
    try{return this.shoot(angle,distance,p)}
    finally{this.owner=this.weapon=undefined;this.scatter=false;this.pelletRolls=null}
  }
  shoot(angle,distance,p){
    const g=this.g,type=this.active(p),gun=arsenal[type],dx=Math.cos(angle),dy=Math.sin(angle);
    p.wait=gun.windup?gun.delay-gun.windup:Math.max(-1/GAME.hz,p.wait)+gun.delay;
    p.kick=gun.kick;p.lastShot=type;
    // The last heavy round can still be slowing the player when the pistol fires.
    p.slow=gun.mobility?Math.min(COMBAT.slowLimit,gun.delay+COMBAT.slowTail):0;
    if(type&&!gun.windup)p.ammo--;
    if(gun.mag){
      p.load=(p.load||0)+1;
      if(p.load>=gun.mag||!p.ammo){
        p.load=0;
        if(p.ammo)p.wait=p.reload=gun.reload;
      }
    }
    g.emit('sound',{key:type,x:p.x,y:p.y,angle,owner:p.serial,spin:p.spin});
    g.horde.noise(p,gun.noise,gun.shot!==false);
    if(gun.cone)return this.sweep(gun,angle,p);
    if(gun.links)return this.arc(gun,dx,dy,p);
    if(gun.offset)p.hand=-(p.hand||1);
    const shift=(gun.offset||0)*(p.hand||1);
    let origin={x:p.x-dy*shift,y:p.y+dx*shift};
    if(!g.arena.clear(p,origin))origin={x:p.x,y:p.y};
    origin.passId=g.arena.coverAt(p)?.id;
    if(gun.radius||gun.icon==='bow'||gun.disc){
      const left=gun.icon==='rocket'||gun.pierce?gun.range:Math.min(distance,gun.range);
      g.grenades.push({...origin,dx,dy,left,type,owner:p.serial,hit:[]});
    }else{
      const half=((gun.pellets||1)-1)/2;
      const offset=gun.spread?(g.random()*2-1)*gun.spread:0;
      for(let i=-half;i<=half;i++)this.bullet(gun,angle+offset+i*GAME.pelletSpread,origin);
    }
  }
  field(b,gun,dt){
    const g=this.g;
    b.age+=dt;
    if(gun.cloud){
      if(b.age>=gun.cloud){b.left=0;return}
      b.next-=dt;
      if(b.next>0)return;
      b.next+=gun.interval;
      for(const z of [...g.foes,...g.players]){
        if(!z.hp||z.serial===b.owner||dist(b,z)>gun.radius+extraRadius(z)||!g.arena.clear(b,z))continue;
        const d=dist(b,z)||1;
        this.strike(z,gun,(z.x-b.x)/d,(z.y-b.y)/d,0,b.owner,b.type);
      }
      return;
    }
    if(gun.arm){
      if(b.age>=gun.lifetime){b.left=0;return}
      if(b.age<gun.arm||![...g.foes,...g.players].some(z=>z.hp>0&&z.serial!==b.owner&&dist(z,b)<gun.trigger+extraRadius(z)&&g.arena.clear(b,z)))return;
    }else if(b.age<gun.fuse)return;
    this.blast(b,gun.radius,gun.power,{kills:0,owner:b.owner});
    b.left=0;
  }
  projectile(b,dt){
    if(b.age!=null)return this.field(b,arsenal[b.type],dt);

    const gun=arsenal[b.type],speed=gun.speed|| (gun.pierce?GAME.boltSpeed:gun.icon==='rocket'?GAME.rocketSpeed:GAME.projectileSpeed);
    const step=Math.min(speed*dt,b.left);
    const {hits,limit,wall}=this.trace(b,b.dx,b.dy,step);
    let travel=limit,contact=false;
    const placed=gun.arm||gun.cloud||gun.fuse;
    for(const {target,t} of hits){
      if(placed)break;
      if(gun.pierce&&!target.live){
        const key=target.serial!=null?'p'+target.serial:target.id;
        if(b.hit.includes(key))continue;
        b.hit.push(key);
        this.strike(target,gun,b.dx,b.dy,GAME.knockback,b.owner,b.type);
        if(b.hit.length<gun.pierce)continue;
      }else if(target.live&&gun.pierce)this.explode(target,b.owner);
      contact=true;travel=t;break;
    }
    b.x+=b.dx*travel;b.y+=b.dy*travel;b.left-=travel;
    if(contact||wall||b.left<=1e-8){
      if(placed){
        b.age=0;b.next=0;b.left=1;
        if(wall){b.x-=b.dx*.1;b.y-=b.dy*.1}
        return;
      }
      if(gun.radius)this.blast(b,gun.radius,gun.power,{kills:0,owner:b.owner});
      else if(!contact)this.damageCover(wall,gun.power);
      b.left=0;
    }
  }
  step(dt,input,p=this.g.p){
    p.reload=Math.max(0,(p.reload||0)-dt);
    p.wait-=dt;p.slow-=dt;p.kick=Math.max(0,p.kick-dt*GAME.recoilDecay);
    const gun=arsenal[this.active(p)];
    if(gun.windup){
      // A tap commits a swing. Aim follows the player until the server resolves impact.
      if(p.wind>0){
        p.wind=Math.max(0,p.wind-dt);
        if(p.wind<1e-8){p.wind=0;this.fire(input.angle,input.distance,p)}
      }else if(input.trigger&&p.wait<=1e-8)p.wind=gun.windup;
      p.wait=Math.max(0,p.wait);
      return;
    }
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
    for(const b of g.grenades)if(b.left>0||b.age==null)this.projectile(b,dt);
    g.grenades=g.grenades.filter(b=>b.left>0);
    for(const z of g.foes)if(z.hp>0&&z.burn>0){
      z.burn-=dt;z.burnWait-=dt;
      if(z.burnWait<=0){z.burnWait=z.interval;this.hit(z,1,0,0,0,false,0,z.burnOwner,8)}
    }
  }
}
