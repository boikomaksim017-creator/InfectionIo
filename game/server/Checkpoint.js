import { MatchLog } from './MatchLog.js';
import { Room,Peer } from './Rooms.js';
import { Arena } from '../src/world/Arena.js';
import { Match } from '../src/simulation/Match.js';
import { Combat } from '../src/simulation/Combat.js';
import { Supplies } from '../src/simulation/Supplies.js';
import { Horde } from '../src/simulation/Horde.js';
import { variation,hasPosition } from '../src/core/math.js';

// Private storage format. Never include a checkpoint in a client response.
export class Checkpoint {
  static encode(room,at){
    const {arena,random,combat,horde,drops,boss,packs,events,rules,...game}=room.game;
    const {g,...ai}=horde;
    const groups=packs.map(({x,y,members})=>({x,y,ids:members.filter(z=>z.hp>0).map(z=>z.id)}));
    const peers=Array.from(room.peers.values(),({player,...peer})=>({...peer,id:player.id}));
    const cover=arena.objects.filter(o=>o.hp!==undefined).map(o=>[o.id,o.hp]);
    // Several barrels in one chain must share the same kill counter after loading.
    const chains=[...new Set(game.drums.map(b=>b.chain).filter(Boolean))];
    game.drums=game.drums.map(({chain,...b})=>({...b,link:chains.indexOf(chain)}));
    const foes=game.foes.map(({point,...z})=>({...z,point:point&&{x:point.x,y:point.y}}));
    return JSON.stringify({code:room.code,log:room.log.data,started:room.started,at,layout:arena.layout,cover,peers,
      seed:random.state(),game:{...game,foes},ai,groups,chains,drop:drops.untilDrop,bossId:boss?.id});
  }
  static decode(raw,geometry){
    const s=JSON.parse(raw);
    const arena=new Arena(s.layout,geometry);
    for(const [id,hp] of s.cover){
      const o=arena.objects[id];
      if(o.hp!==hp)arena.damage(o,o.hp-hp);
    }
    if(arena.dirty)arena.rebuild();
    const g=Object.create(Match.prototype);
    g.combat=new Combat(g);g.drops=new Supplies(g);g.horde=Object.assign(new Horde(g),s.ai);
    g.drops.untilDrop=s.drop;
    Object.assign(g,s.game,{arena,rules:s.layout.settings,random:variation(s.seed),events:[]});
    const foes=new Map(g.foes.map(z=>[z.id,z]));
    g.boss=foes.get(s.bossId)||null;
    g.packs=s.groups.map(({x,y,ids})=>({x,y,members:ids.map(id=>foes.get(id)).filter(Boolean)}));
    for(const drum of g.drums){
      if(drum.link>=0)drum.chain=s.chains[drum.link];
      delete drum.link;
    }
    const room=Object.assign(Object.create(Room.prototype),{code:s.code,started:s.started,game:g,peers:new Map(),log:new MatchLog(s.log)});
    // JSON stored old NaN coordinates as null. Recover only the affected
    // player at the validated map start, without respawning or changing gear.
    for(const p of g.players)if(!hasPosition(p)){
      p.x=arena.start.x;p.y=arena.start.y;
      room.log.add(g,'position_recovered',p);
      g.follow();
    }
    for(const {id,...item} of s.peers){
      const player=g.players.find(p=>p.id===id);
      room.peers.set(item.token,Object.assign(Object.create(Peer.prototype),item,{player}));
    }
    return {room,at:s.at,queue:s.queue||[]};
  }
}
