import { fieldWalls } from '../world/Frontier.js';
import { setWalls } from '../simulation/Outpost.js';
import { skinId } from '../config/skins.js';
import { Layout,isWall } from '../world/layout.js';
import { hasPosition } from '../core/math.js';
import { Arena } from '../world/Arena.js';
import { GAME } from '../config/rules.js';
import { PROTOCOL } from './protocol.js';

// The renderer consumes this view only. In-process references are borrowed until the next tick.
export function localFrame(g){
  const p=g.players[0];
  const {arena,players,over,view,clock,foes,drums,loot,supplies,acid,grenades,fx,boss,cargo,rules,score,
    wave,cycle,resting,left,waveNotice,flash,bonusTimer,combo,finalResult,receipt,receiptTime}=g;
  const packs=g.packs.filter(q=>q.members.filter(z=>z.hp>0&&z.home).length>=4).map(({x,y})=>({x,y}));
  return {arena:{width:arena.width,height:arena.height,layout:arena.layout,objects:arena.objects,walls:arena.walls},
    p,players,over,view,clock,foes,drums,loot,supplies,acid,grenades,fx,boss,cargo,rules,score,packs,
    survival:g.survival?.view(p),
    wave,cycle,resting,left,waveNotice,flash,bonusTimer,combo,finalResult,receipt,receiptTime,
    activeGun:g.combat.active(p),nearItem:p.hp?g.combat.near(GAME.itemPreview,p):null,coverId:p.hp?arena.coverAt(p)?.id:null};
}

// One decoder per observed stream. Snapshots carry dynamic data, not the static city.
export class FrameDecoder {
  constructor(map){
    this.arena=new Arena(Layout.read(map));
    this.tick=-1;
  }
  accept(packet,playerId=1){
    if(packet.version!==PROTOCOL||!Number.isSafeInteger(packet.tick)||packet.tick<=this.tick)return null;
    const p=packet.players.find(a=>a.id===playerId);
    if(!p)throw Error('Missing local player');
    let players=packet.players;
    if(packet.units){
      const byId=new Map(packet.frame.roster.map(a=>[a.id,a]));
      players=[p];
      for(const [id,x,y,angle,hp,gun,flags,reload=0,spin=0,rotor=0,wind=0,hand=0,wait=0] of packet.units){
        const entry=byId.get(id);
        if(!entry)throw Error('Неизвестный участник');
        players.push({...entry,x,y,angle:angle/100,hp,gun,walk:!!(flags&1),hurt:flags&2,ammo:flags&4,
          energy:flags&8,reload,spin,rotor,wind,hand,wait});
      }
    }
    if(!players.every(hasPosition)){
      if(this.tick<0)throw Error('Арена прислала неверную позицию игрока');
      return null;
    }
    for(const player of players)player.skin=skinId(player.skin);
    this.tick=packet.tick;
    let dirty=false;
    for(const [id,hp] of packet.cover){
      const o=this.arena.objects[id];
      if(o.hp!==hp){o.hp=hp;dirty=true}
    }
    if(dirty)this.arena.walls=this.arena.objects.filter(o=>isWall(o)&&o.hp!==0);
    if(packet.frame.survival){
      const pin=p.basePin;
      if(pin&&(!hasPosition(pin)||pin.x<0||pin.y<0||pin.x>=this.arena.width||pin.y>=this.arena.height))
        p.basePin=null;
      const blocks=packet.frame.survival.blocks;
      const signature=blocks.map(b=>b.id+'/'+(b.open?1:0)).join(',');
      const f=packet.frame.survival;
      const key=signature+'|'+f.nature.map(a=>a[0]+'/'+a[5]).join(',')+'|'+f.sites.map(s=>s.id+'/'+(+s.open)).join(',');
      if(dirty||this.signature!==key){fieldWalls(this.arena,f);setWalls(this.arena,blocks);this.signature=key}
    }
    return {...packet.frame,arena:this.arena,rules:this.arena.layout.settings,p,score:p.score,players,
      view:p.view,activeGun:p.activeGun,nearItem:p.nearItem,coverId:p.coverId,
      clock:packet.tick/GAME.hz,foes:packet.foes,boss:packet.foes.find(z=>z.id===packet.bossId)||null};
  }
}
