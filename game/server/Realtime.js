import { Checkpoint } from './Checkpoint.js';
import { timeoutFor,profileKey } from './Rooms.js';
import { PROTOCOL } from '../src/network/protocol.js';
import { NET } from '../src/config/coop.js';

// Per Worker instance. Only ordinary simulation data lives here, never sockets or
// request promises. D1 fences every handoff by room generation and revision.
export class Realtime {
  constructor(){
    this.active=new Map();
    this.contacts=new Map();
    this.claims=new Set();
    this.pending=new Map();
    this.retry=new Map();
  }
  async handle(service,data,now){
    const {code,token,input,since}=data;
    if(typeof code!=='string'||code.length!==NET.codeLength||!profileKey(token)||
       input?.version!==PROTOCOL||!Number.isSafeInteger(input.seq)||input.seq<1)throw Error('Недопустимый ввод');
    for(const [key,state] of this.active)if(now>=state.until)this.active.delete(key);
    service.streaming=true;
    const contacts=this.contacts;
    for(const [key,last] of contacts)if(now-last>NET.contactMs)contacts.delete(key);
    if(contacts.size<NET.rooms*NET.socketWindow||contacts.has(token))contacts.set(token,now);
    for(const [key,until] of this.retry)if(until<=now)this.retry.delete(key);
    // Another message can be acquiring the lease. Never await another request's IO.
    for(let n=0;this.claims.has(code)&&n<NET.claimWait;n++)await new Promise(r=>setTimeout(r,NET.waitMs));
    let live=this.active.get(code);
    if(live&&Date.now()>=live.until){this.active.delete(code);live=null}
    const known=service.replica?.room;
    const colocated=!known||[...known.peers.keys()].every(t=>contacts.has(t));
    let reason=!colocated?1:this.retry.has(code)?2:3;
    if(!live&&colocated&&!this.claims.has(code)&&!this.retry.has(code)&&this.claims.size<NET.rooms){
      this.claims.add(code);
      try{
        // Drain already admitted journal operations before attempting CAS.
        // Never await an IO object owned by another request.
        for(let i=0;this.pending.has(code)&&i<NET.claimWait;i++)await new Promise(r=>setTimeout(r,NET.waitMs));
        const candidate=await service.read(code,now,false);
        if(candidate?.room.started&&candidate.room.peers.has(token)&&
            [...candidate.room.peers.keys()].every(t=>contacts.has(t))){
          candidate.until=Date.now()+NET.leaseMs;
          if(await this.persist(service,candidate,true)){
            live=candidate;
            service.replica=null;
            this.active.set(code,live);
          }else{
            reason=2;
            this.retry.set(code,Date.now()+NET.retryMs);
          }
        }else if(candidate)reason=1;
      }finally{this.claims.delete(code)}
    }
    if(!live||!live.room.peers.has(token)||live.stopping||Date.now()>=live.until){
      this.pending.set(code,(this.pending.get(code)||0)+1);
      try{
        const result=await service.handle(data,now);
        return {...result,reason:live?3:reason};
      }finally{
        const left=this.pending.get(code)-1;
        if(left)this.pending.set(code,left);
        else this.pending.delete(code);
      }
    }
    service.replica=null;
    const {room}=live,peer=room.peers.get(token);
    if(input.seq<=peer.seq)throw Error('Устаревшая команда');
    live.time=Math.max(live.time,now);
    live.tickAt=service.advance(room,live.tickAt,live.time,{token,input,since:Number.isSafeInteger(since)?since:-1});
    if(!room.peers.has(token))throw Error('Подключение завершено');
    if(data.perf)service.performance(room,peer,now,data.perf);
    // Keep unacknowledged events for recovery across a broken socket.
    const pending=peer.events;
    const result=room.state(peer);
    peer.events=pending;
    if(Date.now()>=live.nextWrite||room.game.over)this.flush(service,live,room.game.over);
    return {...result,memory:true};
  }
  push(service,{code,token},now){
    const live=this.active.get(code);
    if(!live||live.stopping||now>=live.until)return;
    const {room}=live,peer=room.peers.get(token);
    if(!peer||now-peer.lastSeen>NET.pushIdleMs)return;
    if(!room.game.over&&now>live.time){
      live.time=now;
      live.tickAt=service.advance(room,live.tickAt,now);
    }
    if(!room.peers.has(token))return;
    const pending=peer.events;
    const result=room.state(peer);
    peer.events=pending;
    if(now>=live.nextWrite||room.game.over)this.flush(service,live,room.game.over);
    return result.packet;
  }
  async persist(service,live,claim){
    const {room,key}=live;
    const now=Date.now(),until=now+NET.leaseMs;
    const query=service.db.prepare(`UPDATE rooms SET state=json_set(?, '$.lease', ?),
      expires=max(expires,?),revision=revision+1
      WHERE code=? AND generation=? AND revision=?
      AND coalesce(json_array_length(state,'$.queue'),0)=?
      AND coalesce(json_extract(state,'$.stop'),0)=0
      AND (coalesce(json_extract(state,'$.lease'),0)<=? OR ?=0)`);
    const report=room.log.capture(room,live.time,key[2]+1);
    const changed=(await query.bind(Checkpoint.encode(room,live.tickAt),until,
      live.time+timeoutFor(room.code),...key,live.consumed,now,Number(claim)).run()).meta.changes;
    if(!changed)return false;
    live.consumed=0;
    key[2]++;
    live.until=until;live.nextWrite=now+NET.saveMs;
    if(report)await service.report(report);
    return true;
  }
  flush(service,live,stop=false){
    live.stopping ||= stop;
    if(live.writing)return;
    const code=live.room.code;
    live.writing=true;
    const run=async()=>{
      try{
        if(!live.stopping&&!await this.persist(service,live,false))live.stopping=true;
        if(live.stopping)await service.save(live);
      }catch{live.stopping=true}
      finally{
        live.writing=false;
        if(live.stopping&&this.active.get(code)===live){
          this.active.delete(code);
          this.retry.set(code,Date.now()+NET.retryMs);
        }
      }
    };
    const work=run();
    try{service.ctx?.waitUntil(work)}catch{}
    return work;
  }
  disconnect(service,{code,token}){
    this.contacts.delete(token);
    const live=this.active.get(code);
    if(live?.room.peers.has(token))return this.flush(service,live,true);
  }
}
