import { expedition } from '../src/world/expedition.js';
import { recordPerformance } from './PerformanceLog.js';
import { archive } from './MatchLog.js';
import { Rooms,freeArena,publicArena,timeoutFor,profileKey } from './Rooms.js';
import { Checkpoint } from './Checkpoint.js';
import { GAME } from '../src/config/rules.js';
import { NET,COOP } from '../src/config/coop.js';
import { PROTOCOL,command } from '../src/network/protocol.js';

// A Worker may be evicted between any two requests. All authoritative state lives in D1.
export class HostedRooms {
  constructor(db,geometry,ctx){this.db=db;this.geometry=geometry;this.ctx=ctx}
  // Deliver only a committed snapshot over the private Worker → object binding.
  prepare(room,key,state){
    if(!this.onAdmission||!room.started||room.game.over)return;
    const job=Promise.resolve().then(()=>this.onAdmission(room.log.data.id,{key,state}))
      .catch(()=>console.warn('Arena preparation unavailable'));
    try{this.ctx?.waitUntil(job)}catch{}
  }
  performance(room,peer,now,perf,final=false){
    if(!perf)return;
    const task=recordPerformance(this.db,room,peer,now,perf,final)
      .catch(()=>console.error('Performance log unavailable'));
    try{this.ctx?.waitUntil(task)}catch{}
  }
  async report(row){
    if(!row)return;
    const task=archive(this.db,row).catch(()=>console.error('Match report unavailable'));
    if(this.ctx?.waitUntil)this.ctx.waitUntil(task);
    else await task;
  }
  async insert(room,now){
    const generation=crypto.randomUUID(),state=Checkpoint.encode(room,now);
    const changed=(await this.db.prepare(
      'INSERT OR IGNORE INTO rooms (code,generation,revision,expires,state) SELECT ?,?,0,?,? WHERE (SELECT COUNT(*) FROM rooms) < ?'
    ).bind(room.code,generation,now+timeoutFor(room.code),state,NET.rooms).run()).meta.changes;
    if(changed)this.prepare(room,[room.code,generation,0],state);
    return changed;
  }
  async create(data,now){
    const rooms=new Rooms();
    const result=rooms.handle(data,now);
    if(!await this.insert(rooms.list.get(result.code),now))throw Error('Нет свободной комнаты. Повтори попытку позже');
    return {...result,period:NET.cloudPollMs,reportId:rooms.list.get(result.code).log.data.id};
  }
  advance(room,at,now,entry){
    const apply=()=>{
      if(!entry)return;
      const peer=room.peers.get(entry.token);
      if(!peer||peer.seq>=entry.input.seq)return;
      peer.accept(entry.input,Math.max(now,peer.lastSeen));
      peer.events=peer.events.filter(e=>e.tick>entry.since);
    };
    if(!room.started){apply();return now}
    const dt=1000/GAME.hz;
    const steps=Math.min(Math.floor((now-at)/dt),Math.floor(NET.catchupMs/dt));
    const start=Math.max(at,now-NET.catchupMs);
    if(!steps)apply();
    for(let i=1;i<=steps;i++){
      if(i===steps)apply();
      room.step(start+i*dt);
    }
    return start+steps*dt;
  }
  async handoff(code,until){
    const clock=Date.now();
    if(until<=clock)return;
    await this.db.prepare("UPDATE rooms SET state=json_set(state,'$.stop',1) WHERE code=? AND json_extract(state,'$.lease')>?").bind(code,clock).run();
    for(let i=0;i<=Math.ceil(NET.leaseMs/NET.waitMs)&&Date.now()<until;i++){
      await new Promise(resolve=>setTimeout(resolve,NET.waitMs));
      const row=await this.db.prepare("SELECT json_extract(state,'$.lease') AS lease FROM rooms WHERE code=?").bind(code).first();
      if(!row?.lease||row.lease<=Date.now())return;
      until=row.lease;
    }
  }
  async read(code,now,interrupt=true){
    const row=await this.db.prepare('SELECT generation,revision,state FROM rooms WHERE code=? AND expires>?')
      .bind(code,now).first();
    if(!row)return null;
    const lease=JSON.parse(row.state).lease;
    if(lease>Date.now()){
      if(!interrupt)return null;
      await this.handoff(code,lease);
      return this.read(code,Math.max(now,Date.now()),false);
    }
    return this.restore(code,now,row);
  }
  restore(code,now,row,cache=null){
    const {room,at,queue}=cache?
      {room:cache.room,at:cache.tickAt,queue:JSON.parse(row.tail)}:Checkpoint.decode(row.state,this.geometry);
    let tickAt=at,time=cache?cache.time:at;
    // Replay the durable log in database order, even after eviction or a failed checkpoint.
    for(const entry of cache?queue.slice(cache.consumed):queue){
      time=Math.max(time,entry.at);
      tickAt=this.advance(room,tickAt,time,entry);
    }
    time=Math.max(time,now);
    for(const peer of room.peers.values())if(time-peer.lastSeen>timeoutFor(code))room.leave(peer,time,'timeout');
    if(!room.peers.size)return null;
    tickAt=this.advance(room,tickAt,time);
    return {room,time,tickAt,consumed:queue.length,key:[code,row.generation,row.revision]};
  }
  async save({room,time,tickAt,key,consumed},admit=false){
    const report=room.log.capture(room,time,key[2]+1);
    if(!room.peers.size){
      const op=this.db.prepare('DELETE FROM rooms WHERE code=? AND generation=? AND revision=?').bind(...key);
      const changed=(await op.run()).meta.changes;
      if(changed)await this.report(report);
      return changed;
    }
    const state=Checkpoint.encode(room,tickAt);
    // Trim only this checkpoint's prefix. Later commands must survive a slow writer.
    const op=this.db.prepare(`UPDATE rooms SET state=json_set(?, '$.queue',
      json((SELECT json_group_array(json(value)) FROM json_each(rooms.state,'$.queue') WHERE key>=?))),
      expires=max(expires,?),revision=revision+1 WHERE code=? AND generation=? AND revision=?`)
      .bind(state,consumed,time+timeoutFor(room.code),...key);
    const changed=(await op.run()).meta.changes;
    if(changed){
      if(admit)this.prepare(room,[key[0],key[1],key[2]+1],state);
      await this.report(report);
    }
    return changed;
  }
  async quick(now,name,key,skin,zone){
    const layout=expedition(zone);
    // Scan only on admission. Keep private maps and tokens out of matchmaking.
    for(let attempt=0;attempt<NET.storageRetries;attempt++){
      const row=await this.db.prepare(
        "SELECT json_group_array(json_object('code',code,'map',json_extract(rooms.state,'$.layout.name'),'resume',EXISTS(SELECT 1 FROM json_each(rooms.state,'$.peers') WHERE json_extract(value,'$.profile')=?),'size',(SELECT COUNT(*) FROM json_each(rooms.state,'$.peers') WHERE json_extract(value,'$.lastSeen')>=?))) AS arenas FROM rooms WHERE code GLOB 'Q*'"
      ).bind(key,now-NET.publicDisconnectMs).first();
      const arenas=JSON.parse(row.arenas).sort((a,b)=>b.resume-a.resume||b.size-a.size||a.code.localeCompare(b.code));
      let conflict=false;
      for(const {code,size,resume,map} of arenas){
        if(map!==layout.name)continue;
        if(!resume&&size>=COOP.capacity)continue;
        const live=await this.read(code,now);
        if(!live||live.room.game.over||(live.room.peers.size>=COOP.capacity&&!live.room.previous(key)))continue;
        const result=live.room.join(live.time,name,key,skin);
        if(await this.save(live,true))return {...result,period:NET.cloudPollMs,reportId:live.room.log.data.id};
        conflict=true;
        break;
      }
      if(conflict)continue;
      // Concurrent first arrivals pick the same free key. Only one INSERT wins.
      const room=publicArena(freeArena(new Set(arenas.map(a=>a.code))),layout);
      const result=room.join(now,name,key,skin);
      if(await this.insert(room,now))return {...result,period:NET.cloudPollMs,reportId:room.log.data.id};
      const count=await this.db.prepare('SELECT COUNT(*) AS n FROM rooms WHERE expires>?').bind(now).first();
      if(count.n>=NET.rooms&&attempt>0)break;
    }
    throw Error('Арены заняты. Попробуй подключиться ещё раз');
  }
  // The input is committed before the response. Full snapshot writes are not on the critical path.
  async poll({code,token,input,since,perf},now,retry=true){
    if(typeof token!=='string'||token.length!==NET.tokenBytes*2||!/^[a-f0-9]+$/.test(token))
      throw Error('Подключение завершено');
    if(input?.version!==PROTOCOL||!Number.isSafeInteger(input.seq)||input.seq<1)
      throw Error('Устаревшая команда');
    const ttl=timeoutFor(code);
    const clean=command(input.seq,input);
    const entry={token,input:clean,at:now,since:Number.isSafeInteger(since)?since:-1};
    // A socket owns one private replica. Same generation + revision guarantees
    // an append-only queue. A join, leave, handoff or checkpoint changes revision.
    const cache=this.replica;
    const row=await this.db.prepare(`
      UPDATE rooms SET state=json_set(state,'$.queue',
        json_insert(coalesce(json_extract(state,'$.queue'),'[]'),'$[#]',json(?))),
        expires=max(expires,?)
      WHERE code=? AND expires>? AND coalesce(json_extract(state,'$.lease'),0)<=? AND EXISTS (
        SELECT 1 FROM json_each(rooms.state,'$.peers')
        WHERE json_extract(value,'$.token')=? AND json_extract(value,'$.lastSeen')>=?
          AND json_extract(value,'$.seq')<?
      ) AND NOT EXISTS (
        SELECT 1 FROM json_each(rooms.state,'$.queue')
        WHERE json_extract(value,'$.token')=? AND json_extract(value,'$.input.seq')>=?
      ) AND coalesce(json_array_length(state,'$.queue'),0)<?
      RETURNING generation,revision,
        CASE WHEN generation=? AND revision=? THEN NULL ELSE state END AS state,
        CASE WHEN generation=? AND revision=? THEN json_extract(state,'$.queue') END AS tail`).bind(
        JSON.stringify(entry),now+ttl,code,now,now,token,now-ttl,
        clean.seq,token,clean.seq,NET.journalLimit,
        cache?.key[1]??'',cache?.key[2]??-1,cache?.key[1]??'',cache?.key[2]??-1
      ).first();
    if(!row){
      // Reordered requests need no physics replay or full checkpoint transfer.
      const status=await this.db.prepare(`SELECT json_extract(state,'$.lease') AS lease,
        coalesce(json_array_length(state,'$.queue'),0) AS pending,
        (SELECT json_extract(value,'$.seq') FROM json_each(rooms.state,'$.peers')
          WHERE json_extract(value,'$.token')=? AND json_extract(value,'$.lastSeen')>=?) AS applied,
        EXISTS(SELECT 1 FROM json_each(rooms.state,'$.queue')
          WHERE json_extract(value,'$.token')=? AND json_extract(value,'$.input.seq')>=?) AS queued
        FROM rooms WHERE code=? AND expires>?`
      ).bind(token,now-ttl,token,clean.seq,code,now).first();
      if(!status)throw Error('Комната закрыта');
      if(status.applied==null)throw Error('Подключение завершено');
      if(status.queued||status.applied>=clean.seq)throw Error('Устаревшая команда');
      // The socket may release its lease between our rejected UPDATE and this SELECT.
      // Retry the same sequence once, retaining all atomic admission checks.
      if(retry&&status.pending<NET.journalLimit){
        if(status.lease)await this.handoff(code,status.lease);
        return this.poll({code,token,input,since,perf},Math.max(Date.now(),now),false);
      }
      if(status.pending>=NET.journalLimit){
        const live=await this.read(code,now);
        if(live)await this.save(live);
        throw Error('Очередь заполнена. Войди снова');
      }
      throw Object.assign(Error('Передача комнаты ещё не завершена'),{transient:true});
    }
    const latest=this.replica;
    if(latest&&latest.key[1]===row.generation&&latest.key[2]>row.revision)return {stale:true};
    const same=latest&&latest.key[1]===row.generation&&latest.key[2]===row.revision;
    if(same&&row.tail&&latest.consumed>=JSON.parse(row.tail).length)return {stale:true};
    // Full replies may race while the first command is loading. Keep the longest prefix.
    if(same&&!row.tail&&latest.consumed>=(JSON.parse(row.state).queue?.length||0))return {stale:true};
    const live=this.restore(code,now,row,row.tail?(same?latest:cache):null);
    if(!live)throw Error('Комната закрыта');
    const {room}=live;
    if(this.streaming)this.replica=live;
    if(this.ctx?.waitUntil){
      const checkpoint=this.streaming?live.consumed%NET.streamCheckpoint===0:
        live.consumed===1||live.consumed%NET.checkpointEvery===0;
      if(checkpoint||room.log.dirty)
        this.ctx.waitUntil(this.save(live).catch(()=>console.error('Checkpoint deferred')));
    }else await this.save(live);
    const peer=room.peers.get(token);
    if(!peer)throw Error('Подключение завершено');
    this.performance(room,peer,now,perf);
    const pending=peer.events;
    const result=room.state(peer);
    if(this.streaming){
      peer.events=pending;
      result.incremental=!!row.tail;
    }
    if(result.packet&&Number.isSafeInteger(since))
      result.packet.events=result.packet.events.filter(e=>e.tick>since);
    return result;
  }
  async handle(data,now){
    if(data?.version!==PROTOCOL)throw Error('Обновите страницу игры');
    if(data.action==='create'||data.action==='quick'){
      await this.db.prepare('DELETE FROM rooms WHERE expires <= ?').bind(now).run();
      return data.action==='quick'?this.quick(now,data.name,profileKey(data.profile),data.skin,data.zone):this.create(data,now);
    }
    if(typeof data.code!=='string'||data.code.length!==NET.codeLength)throw Error('Проверь код комнаты');
    if(data.action==='poll')return this.poll(data,now);
    for(let attempt=0;attempt<NET.storageRetries;attempt++){
      const live=await this.read(data.code,now);
      if(!live)throw Error('Комната закрыта или код неверен');
      const rooms=new Rooms();
      rooms.list.set(data.code,live.room);
      const leaving=data.action==='leave'&&live.room.peers.get(data.token);
      const result=rooms.handle(data,live.time);
      if(leaving){
        if(!await this.save(live))continue;
        this.performance(live.room,leaving,live.time,data.perf,true);
        return result;
      }
      if(await this.save(live,data.action==='join'))return data.action==='join'?{...result,period:NET.cloudPollMs,reportId:live.room.log.data.id}:result;
    }
    throw Error('Комната перегружена. Войди снова');
  }
}
