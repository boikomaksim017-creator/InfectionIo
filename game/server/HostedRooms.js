import { Rooms,freeArena,publicArena } from './Rooms.js';
import { Checkpoint } from './Checkpoint.js';
import { GAME } from '../src/config/rules.js';
import { NET,COOP } from '../src/config/coop.js';
import { PROTOCOL,command } from '../src/network/protocol.js';

// A Worker may be evicted between any two requests. All authoritative state lives in D1.
export class HostedRooms {
  constructor(db,geometry){this.db=db;this.geometry=geometry}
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
  advance(room,at,now,inbox={}){
    const apply=time=>{
      for(const peer of room.peers.values()){
        const next=inbox[peer.token];
        if(!next||next.input.seq<=peer.seq||next.at>time)continue;
        const previous=peer.seq;
        peer.accept(next.input,Math.max(next.at,peer.lastSeen));
        peer.swap ||= next.swap>previous;
        peer.tap ||= next.tap>previous;
        peer.events=peer.events.filter(e=>e.tick>next.since);
      }
    };
    if(!room.started){apply(now);return now}
    const dt=1000/GAME.hz;
    const steps=Math.min(Math.floor((now-at)/dt),Math.floor(NET.catchupMs/dt));
    const start=Math.max(at,now-NET.catchupMs);
    for(let i=1;i<=steps;i++){
      const time=start+i*dt;
      // Use the newest sample on the last tick, without replaying it for the whole gap.
      apply(i===steps?now:time);
      room.step(time);
    }
    apply(now);
    return start+steps*dt;
  }
  async read(code,now){
    const row=await this.db.prepare('SELECT generation,revision,state FROM rooms WHERE code=? AND expires>?')
      .bind(code,now).first();
    return row?this.restore(code,now,row):null;
  }
  restore(code,now,row){
    const {room,at,inbox}=Checkpoint.decode(row.state,this.geometry);
    const time=Math.max(at,now);
    for(const peer of room.peers.values())if(time-peer.lastSeen>NET.disconnectMs)room.leave(peer);
    if(!room.peers.size)return null;
    return {room,time,tickAt:this.advance(room,at,time,inbox),key:[code,row.generation,row.revision]};
  }
  async save({room,time,tickAt,key},returnState=false){
    const [code,generation,revision]=key;
    if(!room.peers.size){
      const op=this.db.prepare('DELETE FROM rooms WHERE code=? AND generation=? AND revision=?').bind(...key);
      return (await op.run()).meta.changes;
    }
    // A competing poll may have advanced the room. Get its state in the same round trip.
    const sql=`UPDATE rooms SET
      state=CASE WHEN revision=? THEN
        json_set(?, '$.inbox', json((SELECT json_group_object(key,json(value))
          FROM json_each(rooms.state,'$.inbox') WHERE key IN
          (SELECT 'p'||value FROM json_each(?)))))
        ELSE state END,
      expires=max(expires,?),revision=revision+(revision=?)
      WHERE code=? AND generation=?`;
    const args=[revision,Checkpoint.encode(room,tickAt),JSON.stringify([...room.peers.keys()]),
      time+NET.disconnectMs,revision,code,generation];
    if(returnState)return this.db.prepare(sql+' RETURNING state').bind(...args).first();
    const op=this.db.prepare(sql+' AND revision=?').bind(...args,revision);
    return (await op.run()).meta.changes;
  }
  async quick(now,name){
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
        const result=live.room.join(live.time,name);
        if(await this.save(live))return {...result,period:NET.cloudPollMs};
        conflict=true;
        break;
      }
      if(conflict)continue;
      // Concurrent first arrivals pick the same free key. Only one INSERT wins.
      const room=publicArena(freeArena(new Set(arenas.map(a=>a.code))));
      const result=room.join(now,name);
      if(await this.insert(room,now))return {...result,period:NET.cloudPollMs};
      const count=await this.db.prepare('SELECT COUNT(*) AS n FROM rooms WHERE expires>?').bind(now).first();
      if(count.n>=NET.rooms&&attempt>0)break;
    }
    throw Error('Арены заняты. Попробуй подключиться ещё раз');
  }
  // Store each player's newest command atomically, independently of the simulation revision.
  // Concurrent writers share one committed tick. Contending clients receive the winner in the commit response.
  async poll({code,token,input,since},now){
    if(typeof token!=='string'||token.length!==NET.tokenBytes*2||!/^[a-f0-9]+$/.test(token))
      throw Error('Подключение завершено');
    if(input?.version!==PROTOCOL||!Number.isSafeInteger(input.seq)||input.seq<1)
      throw Error('Устаревшая команда');
    const clean=command(input.seq,input);
    const path='$.inbox.p'+token;
    const row=await this.db.prepare(`
      UPDATE rooms SET state=json_set(state,?,json_object(
        'input',json(?),'at',?,'since',?,
        'swap',coalesce(?,json_extract(state,?)),
        'tap',coalesce(?,json_extract(state,?))
      )),expires=max(expires,?)
      WHERE code=? AND expires>? AND EXISTS (
        SELECT 1 FROM json_each(rooms.state,'$.peers')
        WHERE json_extract(value,'$.token')=? AND json_extract(value,'$.lastSeen')>=?
          AND json_extract(value,'$.seq')<?
      ) AND coalesce(json_extract(state,?),0)<?
      RETURNING state,generation,revision`).bind(
        path,JSON.stringify(clean),now,Number.isSafeInteger(since)?since:-1,
        clean.swap?clean.seq:null,path+'.swap',clean.trigger?clean.seq:null,path+'.tap',
        now+NET.disconnectMs,code,now,token,now-NET.disconnectMs,clean.seq,path+'.input.seq',clean.seq
      ).first();
    if(!row){
      const live=await this.read(code,now);
      if(!live)throw Error('Комната закрыта');
      if(!live.room.peers.has(token))throw Error('Подключение завершено');
      throw Error('Устаревшая команда');
    }
    const live=this.restore(code,now,row);
    if(!live)throw Error('Комната закрыта');
    const committed=await this.save(live,true);
    if(!committed)throw Error('Комната закрыта');
    const {room}=Checkpoint.decode(committed.state,this.geometry);
    const peer=room.peers.get(token);
    if(!peer)throw Error('Подключение завершено');
    const result=room.state(peer);
    if(result.packet&&Number.isSafeInteger(since))
      result.packet.events=result.packet.events.filter(e=>e.tick>since);
    return result;
  }
  async handle(data,now){
    if(data?.version!==PROTOCOL)throw Error('Обновите страницу игры');
    if(data.action==='create'||data.action==='quick'){
      await this.db.prepare('DELETE FROM rooms WHERE expires <= ?').bind(now).run();
      return data.action==='quick'?this.quick(now,data.name):this.create(data,now);
    }
    if(typeof data.code!=='string'||data.code.length!==NET.codeLength)throw Error('Проверь код комнаты');
    if(data.action==='poll')return this.poll(data,now);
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
