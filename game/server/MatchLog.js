import { GAME } from '../src/config/rules.js';
import { COOP } from '../src/config/coop.js';

const limits={events:28,reports:250,age:7*86400000};
const integer=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max?n:null;

// Never copy raw inputs, player objects, room codes, profiles or transport credentials.
function observation(v){
  if(!v||typeof v!=='object')return undefined;
  return {gameOver:v.gameOver===true,over:v.over===true,hp:integer(v.hp,GAME.health),
    tick:integer(v.tick,2147483647),alive:integer(v.alive,COOP.capacity),
    shownHp:integer(v.shownHp,GAME.health),shownTick:integer(v.shownTick,2147483647),
    channel:v.channel==='WS'?'WS':v.channel==='HTTP'?'HTTP':'?',rtt:integer(v.rtt,60000)};
}

function summary(room,now,reason){
  const g=room.game;
  return {reason,tick:g.tick,wave:g.wave,players:Array.from(room.peers.values(),peer=>{
    const {id,serial,hp,armor,respawn}=peer.player;
    return {id,serial,hp,armor,respawnMs:Math.max(0,Math.round(respawn*1000)),
      silentMs:Math.max(0,Math.round(now-peer.lastSeen)),ack:peer.ack};
  })};
}

// This ring travels with the private checkpoint, never with the gameplay packet.
export class MatchLog {
  constructor(saved){
    this.data=saved||{id:crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase(),events:[]};
    this.dirty=false;
  }
  add(g,kind,p,details={}){
    const events=this.data.events;
    events.push({tick:g.tick,wave:g.wave,kind,serial:p?.serial,...details});
    if(events.length>limits.events)events.shift();
    if(kind!=='hit'&&kind!=='join')this.dirty=true;
  }
  finish(room,now,reason){
    if(this.data.end)return;
    this.data.end=summary(room,now,reason);
    this.add(room.game,'end',null,{reason});
  }
  departure(room,peer,now,why,client){
    const p=peer.player;
    this.add(room.game,why,p,{hp:p.hp,silentMs:Math.max(0,Math.round(now-peer.lastSeen)),client:observation(client)});
  }
  step(room,now,events,down){
    const g=room.game;
    if(down)for(const p of down)if(p.hp)this.add(g,'respawn',p,{hp:p.hp});
    for(const e of events)if(e.kind==='wound'){
      const p=g.players.find(a=>a.serial===e.serial);
      if(p)this.add(g,e.dead?'death':'hit',p,{cause:e.cause,loss:e.loss,shield:e.shield,hp:p.hp,armor:p.armor});
    }
    if(g.over)this.finish(room,now,'all_dead');
  }
  // Capture before the first await. A later socket message can mutate the same room.
  capture(room,now,revision){
    if(!this.dirty)return null;
    this.dirty=false;
    const s=this.data.end||summary(room,now,'active');
    return [this.data.id,Math.round(now),revision,'{{BUILD}}',room.code.startsWith('Q')?'public':'private',
      s.reason,s.wave,s.tick,JSON.stringify(s.players),JSON.stringify(this.data.events)];
  }
}

// Only a winning checkpoint may publish a report. A delayed write cannot undo a newer one.
export async function archive(db,row){
  const write=db.prepare(`INSERT INTO match_reports
    (match_id,updated_ms,revision,build,mode,reason,wave,tick,players,events)
    VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(match_id) DO UPDATE SET
    updated_ms=excluded.updated_ms,revision=excluded.revision,build=excluded.build,
    reason=excluded.reason,wave=excluded.wave,tick=excluded.tick,
    players=excluded.players,events=excluded.events
    WHERE excluded.revision>match_reports.revision`).bind(...row);
  const prune=db.prepare(`DELETE FROM match_reports WHERE updated_ms<? OR match_id IN
    (SELECT match_id FROM match_reports ORDER BY updated_ms DESC,match_id DESC LIMIT -1 OFFSET ?)`)
    .bind(row[1]-limits.age,limits.reports);
  await db.batch([write,prune]);
}
