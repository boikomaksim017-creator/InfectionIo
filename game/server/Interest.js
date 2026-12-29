import { GAME,REGION } from '../src/config/rules.js';
import { NET,REGION_NET } from '../src/config/coop.js';
import { PROTOCOL,foeView } from '../src/network/protocol.js';

const radii=REGION_NET.metres.map(m=>(m*REGION.metre)**2);
const dist2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
const band=d=>d<=radii[0]?0:d<=radii[1]?1:d<=radii[2]?2:-1;
const round=Math.round;
function unit(p){
  const flags=+p.walk|(p.hurt>0?2:0)|(p.ammo?4:0)|(p.energy>0?8:0);
  const a=[p.id,round(p.x),round(p.y),round(p.angle*100),p.hp,p.gun,flags];
  if(p.reload||p.spin||p.wind||p.hand)a.push(p.reload,p.spin,p.rotor,p.wind||0,p.hand||0,p.wait);
  return a;
}
function nearby(q,at){
  if(q.points)return q.points.some(p=>dist2(p,at)<=radii[2]);
  if(dist2(q,at)<=radii[2])return true;
  if(!q.dx&&!q.dy)return false;
  const dx=q.dx||0,dy=q.dy||0;
  const t=Math.max(0,Math.min(1,((at.x-q.x)*dx+(at.y-q.y)*dy)/(dx*dx+dy*dy)));
  return (q.x+t*dx-at.x)**2+(q.y+t*dy-at.y)**2<=radii[2];
}

// Immutable samples are shared within a room only. Membership is checked at current
// coordinates on every delivery, independently of the band's sampling frequency.
export class Interest {
  constructor(room){
    this.room=room;
    this.samples=new WeakMap();
    this.cover=room.game.arena.objects.filter(o=>o.hp!==undefined);
  }
  invalidate(){this.roster=null}
  visible(p,e){
    return e.owner===p.serial||e.serial===p.serial||e.x==null||dist2(p.hp?p:this.room.game.p,e)<=radii[2];
  }
  sample(obj,b,tick,build){
    let slots=this.samples.get(obj);
    if(!slots){slots=[];this.samples.set(obj,slots)}
    const step=Math.floor(tick/REGION_NET.ticks[b]);
    let v=slots[b];
    if(!v||v.step!==step||v.hp!==obj.hp){
      const row=build(obj);
      const same=build===unit&&v&&v.row.length===row.length&&row.every((n,i)=>n===v.row[i]);
      slots[b]=v={step,hp:obj.hp,row:same?v.row:row};
    }
    return v.row;
  }
  packet(peer){
    const room=this.room,g=room.game,p=peer.player,at=p.hp?p:g.p,tick=g.tick;
    if(!this.roster||tick-this.last>=REGION_NET.rosterTicks){
      this.last=tick;
      const cell=REGION.district;
      this.roster=Array.from(room.peers.values(),member=>{
        const {id,serial,name,skin,points,kills,hp,respawn,x,y}=member.player;
        return {id,serial,name,skin,points,kills,hp,respawn:Math.ceil(respawn),
          away:peer.lastSeen-member.lastSeen>NET.awayMs,
          x:(Math.floor(x/cell)+.5)*cell,y:(Math.floor(y/cell)+.5)*cell};
      });
    }
    const units=[],foes=[];
    for(const a of g.players)if(a!==p){
      const b=band(dist2(a,at));
      if(b>=0)units.push(this.sample(a,b,tick,unit));
    }
    for(const z of g.foes){
      const b=band(dist2(z,at));
      if(b>=0)foes.push(this.sample(z,b,tick,foeView));
    }
    const {wave,cycle,left,resting,cargo,flash,bonusTimer,combo,finalResult,receipt,receiptTime,waveNotice}=g;
    const frame={wave,cycle,left,resting,cargo:cargo?{...cargo}:null,flash,bonusTimer,combo,finalResult,receipt,receiptTime,
      waveNotice,over:g.over,roster:this.roster,totalFoes:g.foes.length,
      packs:g.packs.filter(q=>nearby(q,at)&&q.members.filter(z=>z.hp>0&&z.home).length>=4).map(({x,y})=>({x,y}))};
    for(const key of ['loot','supplies','drums','grenades','acid','fx']){
      frame[key]=[];
      for(const q of g[key])if(nearby(q,at)){
        if(key==='supplies'&&q.cool>0)continue;
        frame[key].push({...q});
      }
    }
    if(g.survival){
      frame.survival=g.survival.view(p);
      if(room.savedTick!=null)frame.survival.savedTick=room.savedTick;
    }
    const events=peer.events;
    peer.events=[];
    return {version:PROTOCOL,tick,ack:peer.ack,events,units,foes,frame,bossId:g.boss?.id??null,
      cover:this.cover.filter(o=>nearby(o,at)).map(o=>[o.id,o.hp]),
      players:[{...p,...(g.survival?{bag:{...p.bag},basePin:p.basePin?{...p.basePin}:null,arms:p.arms.map(a=>a&&{...a})}:{}),score:g.score,view:g.viewFor(at),activeGun:g.combat.active(p),
        nearItem:p.hp?g.combat.near(GAME.itemPreview,p):null,coverId:p.hp?g.arena.coverAt(p)?.id:null}]};
  }
}
