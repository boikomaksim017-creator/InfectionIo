import { clamp } from '../core/math.js';
import { WORLD,GAME } from '../config/rules.js';

import { taskAllowed } from '../config/survival.js';

export const PROTOCOL=16;
const maxAim=WORLD.districtW*4;
const finite=value=>Number.isFinite(value)?value:0;
export function command(seq,input={}){
  if(!Number.isSafeInteger(seq)||seq<1)throw new Error('Bad command sequence');
  return {
    version:PROTOCOL,seq,dx:clamp(finite(input.dx),-1,1),dy:clamp(finite(input.dy),-1,1),
    angle:finite(input.angle),distance:clamp(finite(input.distance),0,maxAim),
    trigger:input.trigger===true,swap:input.swap===true,
    ...(taskAllowed(input.task)?{task:input.task}:{})
  };
}
// Detached presentation record. The layout travels once at join. The seed remains on the server.
// Internal pathfinding, references to AI targets and browser state stay private.
export function foeView({id,type,x,y,hp,maxHp,heading,step,hit,windup,flight,aim,burn,target}){
  return {id,type,x:Math.round(x),y:Math.round(y),hp,maxHp,heading:Math.round(heading*100)/100,
      step:Math.round(step*100)/100,hit:hit>0?1:undefined,windup:windup||undefined,flight:flight||undefined,
      aim,burn:burn||undefined,target:target?{x:Math.round(target.x)}:undefined};
}
export function snapshot(g,ack){
  const foes=g.foes.map(foeView);
  const {view,wave,cycle,left,resting,cargo,loot,supplies,drums,grenades,acid,fx,flash,bonusTimer,
    combo,finalResult,receipt,receiptTime,waveNotice}=g;
  const packs=g.packs.filter(q=>q.members.filter(z=>z.hp>0&&z.home).length>=4).map(({x,y})=>({x,y}));
  return structuredClone({
    version:PROTOCOL,tick:g.tick,ack,players:g.players.map(p=>({
      ...p,score:g.score,view:g.shared?g.view:g.viewFor(p.hp?p:g.p),activeGun:g.combat.active(p),
      nearItem:p.hp?g.combat.near(GAME.itemPreview,p):null,coverId:p.hp?g.arena.coverAt(p)?.id:null
    })),foes,bossId:g.boss?.id??null,
    cover:g.arena.objects.filter(o=>o.hp!==undefined).map(o=>[o.id,o.hp]),events:g.events,
    frame:{view,wave,cycle,left,resting,cargo,loot,supplies,drums,grenades,acid,fx,flash,bonusTimer,
      combo,finalResult,receipt,receiptTime,waveNotice,packs,over:g.over}
  });
}
