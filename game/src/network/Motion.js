import { NET } from '../config/coop.js';
import { GAME } from '../config/rules.js';
import { arsenal } from '../config/weapons.js';
import { movementFactor } from '../simulation/movement.js';
import { clamp,dist } from '../core/math.js';

// Only presentation coordinates are predicted. Combat, drops and score stay authoritative.
export class Motion {
  constructor(){
    this.history=[];
    this.authority=new WeakMap();
    this.age=0;
    this.correction={x:0,y:0};
    this.blends=[];
    this.flash=this.cooldown=0;
  }
  move(arena,p,keys,dt){
    const k=movementFactor(p,keys,dt);
    const steps=Math.max(1,Math.ceil(dt*GAME.hz));
    for(let i=0;i<steps;i++)arena.move(p,keys.dx*k/steps,keys.dy*k/steps);
  }
  accept(frame,ack){
    const old=this.frame,p=frame.p;
    this.blends=[];
    const interval=frame.clock-this.baseClock;
    this.correctionMs=this.age*1000>NET.blendMs?NET.lateCorrectionMs:NET.correctionMs;
    this.span=clamp(this.age,1/GAME.hz,NET.blendMs/1000);
    // Keep originals outside both the render frame and the delta baseline.
    if(p.hp&&!frame.over){
      for(const z of frame.foes)this.authority.set(z,{x:z.x,y:z.y});
      for(const a of frame.players)if(a!==p)this.authority.set(a,{x:a.x,y:a.y});
    }
    this.age=0;
    this.frame=frame;
    // A newer server tick can still trail our predicted display time.
    // Keep the original baseline so corrections never accumulate as drift.
    this.baseClock=frame.clock;
    frame.clock=Math.max(old?.clock??0,this.baseClock);
    this.correction={x:0,y:0};
    if(!old||frame.over||!p.hp||!old.p.hp||p.serial!==old.p.serial||dist(old.p,p)>NET.snapDistance){
      this.history=[];this.flash=this.cooldown=0;
      return;
    }
    const blend=(next,prev)=>{
      if(!prev||next.away||prev.away||next.flight||prev.flight||dist(next,prev)>NET.snapDistance)return;
      const base=this.authority.get(prev);
      let vx=0,vy=0;
      if(base&&interval>0&&interval<=NET.blendMs/1000&&dist(next,base)<=NET.coastSpeed*interval){
        vx=(next.x-base.x)/interval;
        vy=(next.y-base.y)/interval;
      }
      this.blends.push({next,x:prev.x,y:prev.y,dx:next.x-prev.x,dy:next.y-prev.y,vx,vy});
      next.x=prev.x;next.y=prev.y;
    };
    const enemies=new Map(old.foes.map(z=>[z.id,z]));
    for(const z of frame.foes)blend(z,enemies.get(z.id));
    const allies=new Map(old.players.filter(b=>b.hp).map(b=>[b.serial,b]));
    for(const a of frame.players)if(a!==p&&a.hp)blend(a,allies.get(a.serial));
    this.history=this.history.filter(sample=>sample.seq>ack);
    let seconds=0;
    for(let i=this.history.length-1;i>=0;i--){
      seconds+=this.history[i].dt;
      if(seconds>NET.predictMs/1000){this.history.splice(0,i+1);break}
    }
    for(const sample of this.history)this.move(frame.arena,p,sample,sample.dt);
    if(dist(p,old.p)<NET.snapDistance&&!frame.arena.solid(old.p.x,old.p.y)){
      this.correction={x:p.x-old.p.x,y:p.y-old.p.y};
      p.x=old.p.x;p.y=old.p.y;
    }
    this.camera();
  }
  camera(){
    const {arena,p,view}=this.frame;
    view.x=clamp(p.x-view.w/2,-55,arena.width-view.w+55);
    view.y=clamp(p.y-view.h/2,-52,arena.height-view.h+52);
  }
  step(seconds,raw,seq){
    this.shot=null;
    const frame=this.frame;
    if(!frame||frame.over)return;
    const dt=Math.max(0,Math.min(seconds,.05,NET.predictMs/1000-this.age));
    this.age+=dt;
    if(!dt)return;
    frame.clock=Math.max(frame.clock,this.baseClock+this.age);
    const t=Math.min(1,this.age/this.span);
    const {p,arena}=frame;
    // Integrate a linearly decaying velocity after interpolation runs out.
    // After 90 ms the result stays put regardless of how late the next packet is.
    const limit=NET.coastMs/1000;
    const tail=age=>{const s=clamp(age-this.span,0,limit);return s*(1-s/(2*limit))};
    const extra=tail(this.age)-tail(this.age-dt);
    for(const {next,x,y,dx,dy,vx,vy} of this.blends){
      if(this.age-dt<this.span){next.x=x+dx*t;next.y=y+dy*t}
      if(extra>0&&(vx||vy)){
        const n=Math.ceil(Math.hypot(vx,vy)*extra/NET.coastStep);
        for(let i=0;i<n;i++)arena.move(next,vx*extra/n,vy*extra/n);
      }
    }
    if(!p.hp)return;
    const keys={dx:raw.dx||0,dy:raw.dy||0,seq,dt};
    this.history.push(keys);
    if(this.history.length>120)this.history.shift();
    const k=1-Math.exp(-dt*1000/this.correctionMs),c=this.correction;
    arena.move(p,c.x*k,c.y*k);c.x*=1-k;c.y*=1-k;
    this.move(arena,p,keys,dt);
    p.walk=!!(keys.dx||keys.dy);
    this.camera();
    this.flash=Math.max(0,this.flash-dt);
    this.cooldown=Math.max(0,this.cooldown-dt);
    const gun=arsenal[frame.activeGun];
    if(this.weapon!==frame.activeGun){this.weapon=frame.activeGun;this.cooldown=Math.max(0,p.wait||0)}
    if(!gun.windup&&raw.trigger&&!p.reload&&!this.cooldown&&(!gun.spin||p.spin>=.99)){
      this.shot={key:frame.activeGun,angle:raw.angle,x:p.x,y:p.y,owner:p.serial,spin:p.spin};
      this.flash=.046;
      this.cooldown=gun.mag&&p.load===gun.mag-1&&p.ammo>1?gun.reload:gun.delay;
    }
  }
}
