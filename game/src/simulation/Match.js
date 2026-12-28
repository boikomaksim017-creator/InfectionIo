import { startKit } from '../config/classes.js';
import { COOP,REGION_NET } from '../config/coop.js';
import { Arena } from '../world/Arena.js';
import { Layout,catalog } from '../world/layout.js';
import { enemies } from '../config/enemies.js';
import { guns } from '../config/weapons.js';
import { GAME,SCREEN } from '../config/rules.js';
import { clamp,variation,dist } from '../core/math.js';
import { movementFactor } from './movement.js';
import { Combat } from './Combat.js';
import { Horde } from './Horde.js';
import { Supplies } from './Supplies.js';

// Match is the sole owner of mutable gameplay state. No browser APIs or wall clock.
export class Match {
  constructor(layout,seed=1,first=1){
    this.arena=new Arena(Layout.read(layout));
    this.rules=this.arena.layout.settings;
    this.random=variation(seed);
    this.view={x:0,y:0,w:SCREEN.width,h:SCREEN.viewport};
    this.players=[];this.serialPlayer=0;
    this.addPlayer(1);
    this.loot=[];this.supplies=[];
    for(const o of this.arena.objects){
      const gun=catalog[o.t].gun;
      if(gun)this.loot.push({x:o.x,y:o.y,gun,ammo:guns[gun].cap});
      if(['med','ammo','armor','energy'].includes(o.t))this.supplies.push({x:o.x,y:o.y,kind:o.t,cool:0});
    }
    this.clock=this.tick=this.score=this.flash=this.bonusTimer=this.combo=0;
    this.events=[];this.fx=[];this.grenades=[];
    this.combat=new Combat(this);
    this.horde=new Horde(this);
    this.drops=new Supplies(this);
    this.drops.scatter();
    this.wave=clamp(Math.trunc(first)||1,1,this.rules.waves)-1;
    this.cycle=this.wave?1:0;
    this.follow();this.horde.begin();
  }
  get p(){return this.players.find(a=>a.hp)||this.players[0]}
  get over(){return !this.survival&&!this.players.some(a=>a.hp)}
  addPlayer(id){
    if(!Number.isInteger(id)||id<1||id>(this.arena.large?REGION_NET.capacity:COOP.capacity)||this.players.some(a=>a.id===id))throw Error('Нет свободного места');
    const p={id,serial:++this.serialPlayer,name:'И'+id,points:0,kills:0};
    this.spawnPlayer(p);
    this.players.push(p);
    return p;
  }
  spawnPlayer(p){
    const base=this.p||this.arena.start;
    const pos={x:base.x,y:base.y};
    if(this.p&&this.arena.large){
      // Search expanding square rings, keeping player spacing even at a full start.
      search: for(let r=1;r<=REGION_NET.spawnRings;r++){
        for(let i=-r;i<r;i++)for(const [dx,dy] of [[r,i],[-i,r],[-r,-i],[i,-r]]){
          const x=base.x+dx*COOP.spacing,y=base.y+dy*COOP.spacing;
          if(x<COOP.spacing||y<COOP.spacing||x>this.arena.width-COOP.spacing||y>this.arena.height-COOP.spacing)continue;
          if(this.arena.solid(x,y)||this.players.some(a=>a.hp&&(a.x-x)**2+(a.y-y)**2<COOP.spacing**2))continue;
          pos.x=x;pos.y=y;break search;
        }
      }
    }else if(this.p){
      for(const [x,y] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1]]){
        const q={x:base.x,y:base.y};
        this.arena.move(q,x*COOP.spacing,y*COOP.spacing);
        if(this.arena.clear(base,q)&&!this.players.some(a=>a.hp&&dist(a,q)<COOP.spacing)){
          Object.assign(pos,q);break;
        }
      }
    }
    startKit(p);
    Object.assign(p,pos,{armor:0,energy:0,wait:0,allyUntil:0,hurt:this.p?COOP.protection:0,
      load:0,reload:0,spin:0,kick:0,slow:0,lastShot:0,rotor:0,angle:0,respawn:0,walk:false,shieldHit:false});
  }
  nearest(point){
    let best,distance=Infinity;
    for(const a of this.players)if(a.hp){
      const d=(a.x-point.x)**2+(a.y-point.y)**2;
      if(d<distance){best=a;distance=d}
    }
    return best||this.p;
  }
  viewFor(p){
    const {arena,view:{w,h}}=this;
    return {w,h,x:clamp(p.x-w/2,-55,arena.width-w+55),y:clamp(p.y-h/2,-52,arena.height-h+52)};
  }
  follow(){
    const a=this.p,b=this.shared&&this.players.find(p=>p.hp&&p!==a);
    if(a)this.view=this.viewFor(b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2}:a);
  }
  emit(kind,data){this.events.push({kind,tick:this.tick,...data})}
  sound(key,{x,y}){this.emit('sound',{key,x,y})}
  effect(icon,{x,y},size,time){this.fx.push({icon,x,y,size,time,total:time})}
  ring({x,y},size){this.fx.push({ring:true,x,y,size,time:.34,total:.34})}
  notify(label){this.receipt=label;this.receiptTime=1.8}
  step(input){return this.stepTeam({1:input})}
  stepTeam(inputs){
    if(this.over||!this.players.length)return [];
    const dt=1/GAME.hz;
    this.events=[];
    this.clock=++this.tick/GAME.hz;
    this.left-=dt;this.flash-=dt;this.bonusTimer-=dt;this.waveNotice-=dt;
    if(!this.survival&&this.left<1e-8){
      if(this.resting)this.horde.begin();
      else this.finish(false);
    }
    this.fx=this.fx.filter(a=>(a.time-=dt)>0);
    for(const p of this.players){
      if(!p.hp){
        if(!this.over&&(p.respawn-=dt)<=1e-8){this.spawnPlayer(p);this.survival?.revive(p)}
        continue;
      }
      p.hurt-=dt;
      this.act(p,inputs[p.id]||{dx:0,dy:0,angle:p.angle},dt);
    }
    this.combat.world(dt);
    this.follow();
    if(!this.over&&!this.survival)this.drops.step(dt);
    this.horde.step(dt);
    this.survival?.step(dt);
    if(this.arena.dirty)this.arena.rebuild();
    if(!this.resting&&this.boss&&this.boss.hp<=0&&!this.over)this.finish(true);
    return this.events;
  }
  act(p,input,dt){
    if(input.task)this.survival?.action(p,input);
    if(input.swap)this.combat.exchange(p);
    this.combat.step(dt,input,p);
    const k=movementFactor(p,input,dt);
    let dx=k*input.dx,dy=k*input.dy;
    const other=this.shared&&this.players.find(a=>a!==p&&a.hp);
    if(other){
      if(Math.abs(p.x+dx-other.x)>this.view.w-2*COOP.screenPadding)dx=0;
      if(Math.abs(p.y+dy-other.y)>this.view.h-2*COOP.screenPadding)dy=0;
    }
    this.arena.move(p,dx,dy);
    p.walk=Boolean(input.dx||input.dy);p.angle=input.angle;
  }
  finish(victory){
    if(this.boss)this.finalResult=victory?'Босс повержен  +'+enemies.boss.reward:'Ты пережил атаку босса';
    // A timed-out boss retreats. Ordinary survivors can still fight between waves.
    this.foes=this.foes.filter(z=>z.hp>0&&z!==this.boss);
    this.resting=true;this.packs=[];this.boss=null;this.left=GAME.rest;
  }
}
