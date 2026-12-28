import { infected } from './Survivor.js';
import { arsenal } from '../config/weapons.js';
import { GAME } from '../config/rules.js';
import { FEEL,milestones } from '../config/feedback.js';
import { clamp } from '../core/math.js';

// Timings of kills belong to the simulation. The animation begins on arrival.
export class Streak {
  constructor(){this.count=0;this.last=-Infinity;this.until=0}
  add(tick,now){
    if(tick-this.last>=GAME.hz*FEEL.streakSeconds)this.count=0;
    this.last=tick;
    this.count++;
    const title=milestones[this.count];
    if(!title)return false;
    this.title=title;this.level=this.count;this.until=now+1.12;
    return true;
  }
  clear(){this.count=this.until=0;this.last=-Infinity}
}

export class Feedback {
  constructor(scene){
    this.scene=scene;
    this.streak=new Streak();
    this.hits=new Map();this.shots=new Map();this.masks=new Map();this.horde=new Map();
    this.clock=this.shake=this.markerEnd=this.spinStage=0;
  }
  step(events,frame,predicted){
    const {ui,effects}=this.scene,p=frame.p,now=this.clock=effects.clock;
    for(const [id,h] of this.hits)if(now-h.at>FEEL.tiltSeconds)this.hits.delete(id);
    for(const [id,s] of this.shots)if(now-s.at>.18)this.shots.delete(id);
    const spinStage=p.hp&&arsenal[p.gun]?.spin?Math.floor(p.spin*4):0;
    if(spinStage>this.spinStage&&spinStage<4&&ui.mode==='play'){
      ui.prefs.pulse(2+spinStage*2);
      ui.audio.soundAt('motor',p,p);
    }
    this.spinStage=spinStage;
    if(predicted)this.shoot(predicted,p,true);
    for(const e of events){
      if(e.kind==='sound'){
        if(typeof e.key==='number'){
          // Predicted local effects must not repeat when their echo arrives.
          if(!ui.session.remote||e.owner!==p.serial||arsenal[e.key]?.windup)this.shoot(e,p,e.owner===p.serial);
        }else ui.audio.soundAt(e.key,e,p);
      }else if(e.kind==='wound'){
        if(e.shield)ui.audio.soundAt('shield',e,p);
        if(e.loss)ui.audio.soundAt('hurt',e,p);
        if(e.dead&&e.serial===p.serial)this.streak.clear();
      }else if(e.kind==='blood'){
        ui.audio.soundAt(e.lethal?'splat':'hit',e,p);
        if(!e.lethal)this.hits.set(e.id,{at:now,dx:e.dx,dy:e.dy});
        if(e.owner==null||e.owner!==p.serial)continue;
        if(e.lethal||now>=this.markerEnd||!this.kill){
          this.kill=e.lethal;this.head=!!e.head;
          this.markerEnd=now+(this.kill?FEEL.deathSeconds:FEEL.markerSeconds);
          this.target=e;
        }
        if(e.lethal&&this.streak.add(e.tick,now))ui.audio.soundAt('streak',p,p);
      }
    }
    if(!p.hp)this.streak.clear();
  }
  shoot(e,p,own){
    const {ui,effects}=this.scene,gun=arsenal[e.key];
    const background=!own&&this.scene.crowd;
    if(background&&!this.scene.inView(e.x,e.y,210))return;
    const sound=!background||this.clock>=(this.nextCrowdShot||0);
    if(sound){
      ui.audio.soundAt(e.key,e,p);
      if(background)this.nextCrowdShot=this.clock+FEEL.crowdShotInterval;
    }
    if(!own&&!background&&!this.scene.inView(e.x,e.y,210))return;
    this.shots.set(e.owner,{at:this.clock,key:e.key,angle:e.angle});
    if(!sound)return;
    if(effects.casing(e))ui.audio.soundAt('brass',e,p,.38);
    if(!own||ui.mode!=='play')return;
    if(gun.kick>=10||gun.spin){
      this.shake=this.clock+.105;
      this.strength=gun.spin?1.5:gun.kick*.31;
      this.angle=e.angle;
      ui.prefs.pulse(gun.spin?10:Math.round(gun.kick*1.6));
    }
  }
  camera(){
    const {c,ui,g}=this.scene;
    if(!ui.prefs.shake)return;
    const t=this.clock;
    if(g.flash>0)c.translate(Math.sin(t*120)*5,Math.cos(t*115)*4);
    if(t<this.shake){
      const k=this.strength*(this.shake-t)/.105;
      c.translate(-Math.cos(this.angle)*k,-Math.sin(this.angle)*k+Math.sin(t*113)*k*.5);
    }
  }
  enemy(z,icon,size,y,flip,angle){
    const h=this.hits.get(z.id),scene=this.scene,c=scene.c;
    const k=h?clamp(1-(this.clock-h.at)/FEEL.tiltSeconds,0,1):0;
    const x=z.x+(h?.dx||0)*6*k;
    y+=(h?.dy||0)*5*k;
    angle+=(h?.dx||0)*.24*k;
    let sprite=this.horde.get(icon);
    if(!sprite){
      sprite=document.createElement('canvas');sprite.width=sprite.height=192;
      const ctx=sprite.getContext('2d');ctx.save();ctx.translate(96,102);ctx.scale(1.86,1.86);
      infected(ctx,z.type,Number(icon.split(':')[1])/3);ctx.restore();
      this.horde.set(icon,sprite);
    }
    c.save();c.translate(x,y);c.rotate(angle);if(flip)c.scale(-1,1);
    c.drawImage(sprite,-size/2,-size/2,size,size);c.restore();
    if(k<.24)return;
    // Cache one white silhouette per animation frame instead of filtering the arena.
    if(!this.masks.has(icon)){
      const mask=document.createElement('canvas');
      mask.width=mask.height=144;
      const ctx=mask.getContext('2d');
      ctx.drawImage(sprite,0,0,144,144);
      ctx.globalCompositeOperation='source-in';ctx.fillStyle='#fff';ctx.fillRect(0,0,144,144);
      this.masks.set(icon,mask);
    }
    c.save();c.translate(x,y);c.rotate(angle);if(flip)c.scale(-1,1);
    c.globalAlpha=k*.86;c.drawImage(this.masks.get(icon),-size/2,-size/2,size,size);c.restore();
  }
  kick(p){
    const shot=this.shots.get(p.serial);
    return shot?arsenal[shot.key].kick*Math.max(0,1-(this.clock-shot.at)/.135)**2:0;
  }
  muzzle(p){
    const shot=this.shots.get(p.serial);
    if(!shot)return;
    const gun=arsenal[shot.key],life=1-(this.clock-shot.at)/(gun.spin?.038:.082);
    if(life<=0||gun.cone||gun.disc||gun.arm||gun.cloud||gun.fuse||gun.icon==='bow')return;
    const {c}=this.scene,a=this.scene.displayAngle(shot.angle);
    const reach=gun.offset?46:shot.key?gun.spin?66:shot.key===25||shot.key===21?45:58:42;
    const length=gun.pellets?47:gun.pierce?64:gun.radius?38:gun.spin?36:shot.key?30:22;
    c.save();c.translate(p.x,p.y);c.rotate(a);c.translate(reach-this.kick(p)*.6,gun.offset?(p.hand||1)*gun.offset:0);
    c.scale(.64+life*.36,(gun.pellets?1.42:1)*(.35+life*.65));c.globalAlpha=Math.min(1,life*2);
    c.beginPath();c.moveTo(-5,0);
    for(const [x,y] of [[.33,-13],[.3,-5],[1,0],[.32,5],[.4,13]])c.lineTo(x*length,y);
    c.closePath();c.strokeStyle=gun.links?'#1656a8':'#dd4b0d';c.lineWidth=2;
    c.fillStyle=gun.links?'#5fedff':'#ffce17';c.fill();c.stroke();
    this.scene.oval(length*.24,0,length*.34,4,'#fffde3');c.restore();
  }
  marker(x,y){
    const left=this.markerEnd-this.clock;
    if(left<=0)return;
    const {c}=this.scene;
    c.save();c.translate(x,y);c.globalAlpha=Math.min(1,left*18);c.lineCap='round';
    if(this.scene.mobile)c.scale(1.3,1.3);
    const r=9+left*17;
    c.beginPath();
    for(const dx of [-1,1])for(const dy of [-1,1]){
      c.moveTo(dx*r,dy*r);c.lineTo(dx*(r+8),dy*(r+8));
    }
    c.lineWidth=7;c.strokeStyle='#151914';c.stroke();
    c.lineWidth=4;c.strokeStyle=this.head?'#ffcf35':this.kill?'#ff3e32':'#fff';c.stroke();c.restore();
  }
  ribbon(y){
    const {streak:s,clock}=this,left=s.until-clock;
    if(left<=0)return;
    const scene=this.scene,c=scene.c;
    const pop=1+.09*Math.sin(Math.min(1,(1.12-left)*4.5)*Math.PI);
    const w=170+s.title.length*13;
    c.save();c.translate(700,y+20);c.rotate(-.035);c.scale(pop,pop);
    c.globalAlpha=Math.min(1,left*5);
    scene.rect(-w/2,-20,w,44,12,'#171914');
    scene.rect(-w/2-2,-23,w,42,12,s.level>=20?'#ffcb36':'#c3f539');
    scene.rect(-w/2+3,-19,68,34,8,'#171914');
    scene.text('×'+s.level,-w/2+37,6,23,'#fff');
    scene.text(s.title,34,6,22);
    c.restore();
  }
}
