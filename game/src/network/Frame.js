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
    if(!packet.players.every(hasPosition)){
      if(this.tick<0)throw Error('Арена прислала неверную позицию игрока');
      return null;
    }
    for(const player of packet.players)player.skin=skinId(player.skin);
    this.tick=packet.tick;
    for(const [id,hp] of packet.cover)this.arena.objects[id].hp=hp;
    this.arena.walls=this.arena.objects.filter(o=>isWall(o)&&o.hp!==0);
    return {...packet.frame,arena:this.arena,rules:this.arena.layout.settings,p,score:p.score,players:packet.players,
      view:p.view,activeGun:p.activeGun,nearItem:p.nearItem,coverId:p.coverId,
      clock:packet.tick/GAME.hz,foes:packet.foes,boss:packet.foes.find(z=>z.id===packet.bossId)||null};
  }
}
