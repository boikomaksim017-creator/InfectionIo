import { Rooms } from './Rooms.js';
import { Checkpoint } from './Checkpoint.js';
import { GAME } from '../src/config/rules.js';
import { NET } from '../src/config/coop.js';

// A Worker may be evicted between any two requests. All authoritative state lives in D1.
export class HostedRooms {
  constructor(db){this.db=db}
  async create(data,now){
    await this.db.prepare('DELETE FROM rooms WHERE expires <= ?').bind(now).run();
    const rooms=new Rooms();
    const result=rooms.handle(data,now);
    const state=Checkpoint.encode(rooms.list.get(result.code),now);
    const write=await this.db.prepare(
      'INSERT OR IGNORE INTO rooms (code,generation,revision,expires,state) SELECT ?,?,0,?,? WHERE (SELECT COUNT(*) FROM rooms) < ?'
    ).bind(result.code,crypto.randomUUID(),now+NET.disconnectMs,state,NET.rooms).run();
    if(!write.meta.changes)throw Error('Нет свободной комнаты. Повтори попытку позже');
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
  async handle(data,now){
    if(data?.action==='create')return this.create(data,now);
    if(typeof data?.code!=='string'||data.code.length!==NET.codeLength)throw Error('Проверь код комнаты');
    for(let attempt=0;attempt<NET.storageRetries;attempt++){
      const row=await this.db.prepare('SELECT generation,revision,state FROM rooms WHERE code=? AND expires>?')
        .bind(data.code,now).first();
      if(!row)throw Error('Комната закрыта или код неверен');
      const {room,at}=Checkpoint.decode(row.state);
      const time=Math.max(at,now);
      for(const peer of room.peers.values())if(time-peer.lastSeen>NET.disconnectMs)room.leave(peer);
      if(!room.peers.size)throw Error('Комната закрыта');
      const tickAt=this.advance(room,at,time);
      const rooms=new Rooms();
      rooms.list.set(room.code,room);
      const result=rooms.handle(data,time);
      const key=[room.code,row.generation,row.revision];
      // A conflicting writer won the same tick. Retry from its complete, newer state.
      const op=room.peers.size?
        this.db.prepare('UPDATE rooms SET state=?,revision=revision+1,expires=? WHERE code=? AND generation=? AND revision=?')
          .bind(Checkpoint.encode(room,tickAt),time+NET.disconnectMs,...key):
        this.db.prepare('DELETE FROM rooms WHERE code=? AND generation=? AND revision=?').bind(...key);
      if((await op.run()).meta.changes)return data.action==='join'?{...result,period:NET.cloudPollMs}:result;
    }
    throw Error('Комната перегружена. Войди снова');
  }
}
