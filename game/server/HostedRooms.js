import { Rooms,freeArena,publicArena } from './Rooms.js';
import { Checkpoint } from './Checkpoint.js';
import { GAME } from '../src/config/rules.js';
import { NET,COOP } from '../src/config/coop.js';
import { PROTOCOL } from '../src/network/protocol.js';

// A Worker may be evicted between any two requests. All authoritative state lives in D1.
export class HostedRooms {
  constructor(db){this.db=db}
  async insert(room,now){
    return (await this.db.prepare(
      'INSERT OR IGNORE INTO rooms (code,generation,revision,expires,state) SELECT ?,?,0,?,? WHERE (SELECT COUNT(*) FROM rooms) < ?'
    ).bind(room.code,crypto.randomUUID(),now+NET.disconnectMs,Checkpoint.encode(room,now),NET.rooms).run()).meta.changes;
  }
  async create(data,now){
    const rooms=new Rooms();
    const result=rooms.handle(data,now);
    if(!await this.insert(rooms.list.get(result.code),now))throw Error('Нет свободной комнаты. Повтори попытку позже');
    return {...result,period:NET.cloudPollMs};
  }
  advance(room,at,now){
    if(!room.started)return now;
    const dt=1000/GAME.hz;
    const steps=Math.min(Math.floor((now-at)/dt),Math.round(GAME.maxFrame*GAME.hz));
    const start=Math.max(at,now-GAME.maxFrame*1000);
    for(let i=1;i<=steps;i++)room.step(start+i*dt);
    return start+steps*dt;
  }
  async read(code,now){
    const row=await this.db.prepare('SELECT generation,revision,state FROM rooms WHERE code=? AND expires>?')
      .bind(code,now).first();
    if(!row)return null;
    const {room,at}=Checkpoint.decode(row.state);
    const time=Math.max(at,now);
    for(const peer of room.peers.values())if(time-peer.lastSeen>NET.disconnectMs)room.leave(peer);
    if(!room.peers.size)return null;
    return {room,time,tickAt:this.advance(room,at,time),key:[code,row.generation,row.revision]};
  }
  async save({room,time,tickAt,key}){
    const op=room.peers.size?
      this.db.prepare('UPDATE rooms SET state=?,revision=revision+1,expires=? WHERE code=? AND generation=? AND revision=?')
        .bind(Checkpoint.encode(room,tickAt),time+NET.disconnectMs,...key):
      this.db.prepare('DELETE FROM rooms WHERE code=? AND generation=? AND revision=?').bind(...key);
    return (await op.run()).meta.changes;
  }
  async quick(now){
    // Scan only on admission. Keep private maps and tokens out of matchmaking.
    for(let attempt=0;attempt<NET.storageRetries;attempt++){
      const row=await this.db.prepare(
        "SELECT json_group_array(json_object('code',code,'size',(SELECT COUNT(*) FROM json_each(rooms.state,'$.peers') WHERE json_extract(value,'$.lastSeen')>=?))) AS arenas FROM rooms WHERE code GLOB 'Q*'"
      ).bind(now-NET.disconnectMs).first();
      const arenas=JSON.parse(row.arenas).sort((a,b)=>b.size-a.size||a.code.localeCompare(b.code));
      let conflict=false;
      for(const {code,size} of arenas){
        if(size>=COOP.capacity)continue;
        const live=await this.read(code,now);
        if(!live||live.room.game.over||live.room.peers.size>=COOP.capacity)continue;
        const result=live.room.join(live.time);
        if(await this.save(live))return {...result,period:NET.cloudPollMs};
        conflict=true;
        break;
      }
      if(conflict)continue;
      // Concurrent first arrivals pick the same free key. Only one INSERT wins.
      const room=publicArena(freeArena(new Set(arenas.map(a=>a.code))));
      const result=room.join(now);
      if(await this.insert(room,now))return {...result,period:NET.cloudPollMs};
      const count=await this.db.prepare('SELECT COUNT(*) AS n FROM rooms WHERE expires>?').bind(now).first();
      if(count.n>=NET.rooms&&attempt>0)break;
    }
    throw Error('Арены заняты. Попробуй подключиться ещё раз');
  }
  async handle(data,now){
    if(data?.version!==PROTOCOL)throw Error('Обновите страницу игры');
    if(data.action==='create'||data.action==='quick'){
      await this.db.prepare('DELETE FROM rooms WHERE expires <= ?').bind(now).run();
      return data.action==='quick'?this.quick(now):this.create(data,now);
    }
    if(typeof data.code!=='string'||data.code.length!==NET.codeLength)throw Error('Проверь код комнаты');
    for(let attempt=0;attempt<NET.storageRetries;attempt++){
      const live=await this.read(data.code,now);
      if(!live)throw Error('Комната закрыта или код неверен');
      const rooms=new Rooms();
      rooms.list.set(data.code,live.room);
      const result=rooms.handle(data,live.time);
      if(await this.save(live))return data.action==='join'?{...result,period:NET.cloudPollMs}:result;
    }
    throw Error('Комната перегружена. Войди снова');
  }
}
