import { Channel } from './Channel.js';
import { command,PROTOCOL } from './protocol.js';
import { FrameDecoder } from './Frame.js';
import { Motion } from './Motion.js';
import { NET,REGION_NET } from '../config/coop.js';

export class RemoteSession {
  constructor(endpoint='/api'){
    this.remote=true;
    this.endpoint=endpoint;
    this.seq=this.elapsed=this.failures=this.inFlight=0;
    this.limit=1;
    this.retryAt=0;
    this.retryDelay=NET.reconnectMs;
    this.motion=new Motion();
    this.pending={};
    this.events=[];
    this.requests=new Set();
  }
  async request(data){
    const control=new AbortController();
    if(data.action==='poll')this.requests.add(control);
    const timer=setTimeout(()=>control.abort(),NET.timeoutMs);
    try{
      const body=JSON.stringify({version:PROTOCOL,code:this.code,token:this.token,...data});
      const stats=data.action==='poll'&&this.metrics;
      if(stats)stats.traffic(true,body);
      const response=await fetch(this.endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
        body,
        signal:control.signal,keepalive:data.action==='leave'});
      let result;
      if(stats){
        const text=await response.text(),start=performance.now();
        result=JSON.parse(text);
        result.parseMs=performance.now()-start;
        stats.traffic(false,text);
      }else result=await response.json();
      if(!response.ok){
        const err=Error(result.error||'Ошибка сервера');
        if(result.retry)err.transient=true;
        throw err;
      }
      return result;
    }catch(error){
      if(error instanceof TypeError||error.name==='AbortError'||error instanceof SyntaxError)
        throw Object.assign(Error('Сервер недоступен. Проверьте подключение и адрес игры'),{transient:true});
      throw error;
    }finally{clearTimeout(timer);this.requests.delete(control)}
  }
  async connect(options){
    this.publicMatch=options.action==='quick';
    const data=await this.request(options);
    if(/^[0-9A-F]{12}$/.test(data.reportId))this.reportId=data.reportId;
    this.region=data.region===1;
    this.actor=!!this.reportId&&data.actor===1;
    this.stream=data.stream===1&&typeof WebSocket==='function';
    this.period=data.period||NET.pollMs;
    if(data.period)this.limit=NET.inFlight;
    this.code=data.code;this.token=data.token;this.id=data.id;
    if(this.closed){this.close();return}
    this.decoder=new FrameDecoder(data.layout);
    this.receive(data);
  }
  receive({packet}){
    if(!packet||this.closed)return;
    const previous=this.decoder.tick;
    const frame=this.decoder.accept(packet,this.id);
    if(frame){
      this.current=frame;
      if(this.animating)this.motion.accept(frame,packet.ack);
    }
    if(packet.tick===this.decoder.tick&&packet.frame.over&&this.current)this.current.over=true;
    if(frame)for(const e of packet.events)if(e.tick>previous)this.events.push(e);
  }
  retryLater(now){
    this.channel=null;
    this.retryAt=now+this.retryDelay;
    this.retryDelay=Math.min(NET.reconnectMaxMs,this.retryDelay*2);
  }
  // HTTP keeps the same seat alive during backoff and the new socket handshake.
  // Wait for outstanding HTTP commands before asking the Worker for its first lease.
  prepareStream(now){
    if(!this.stream||this.closed||this.current.over)return;
    if(this.channel?.closed)this.retryLater(now);
    if(!this.channel&&now>=this.retryAt){
      try{this.channel=new Channel(this)}
      catch{this.retryLater(now)}
    }
    if(!this.channel)return;
    if(!this.channel.ready)return !this.retryAt;
    return !!this.channel.seat&&this.inFlight>0;
  }
  get transport(){
    if(this.channel?.ready&&this.channel.updates)return 'WS';
    return this.stream&&!this.retryAt&&!this.channel?.closed?'…':'HTTP';
  }
  async poll(){
    if(this.inFlight>=this.limit||this.closed)return;
    this.inFlight++;
    const input=this.sent=command(++this.seq,this.pending);
    this.pending={};
    let start=performance.now(),fallback=false;
    const channel=this.channel?.ready?this.channel:null;
    const stats=this.metrics,perf=this.reportId?stats?.take():undefined;
    let accepted=false;
    try{
      let data;
      if(channel){
        try{data=await channel.send(input,this.decoder.tick,perf)}
        catch(error){
          if(!error.fallback)throw error;
          if(!this.closed)stats?.slow?.(performance.now()-start,input.seq,3);
          if(this.closed||input.seq<this.seq)return;
          if(stats?.active)stats.errors++;
          fallback=true;
          start=performance.now();
        }
      }
      if(!data)data=await this.request({action:'poll',input,since:this.decoder.tick,perf});
      if(data.stale){
        if(stats?.active){
          stats.stale++;
          stats.slow?.(performance.now()-start,input.seq,channel&&!fallback?5:6,data);
        }
        return;
      }
      if(this.closed)return;
      accepted=true;
      const viaSocket=!!channel&&!fallback;
      if(viaSocket&&channel.updates>=NET.stableReplies){
        this.retryDelay=NET.reconnectMs;
        this.retryAt=0;
      }
      const ms=performance.now()-start;
      this.rtt=this.rtt===undefined||this.wasSocket!==viaSocket?ms:this.rtt*.75+ms*.25;
      this.wasSocket=viaSocket;
      this.failures=0;
      const began=performance.now(),tick=this.decoder.tick;
      this.receive(data);
      const end=performance.now();
      stats?.reply(ms,viaSocket,data.memory,data.serverMs,(data.parseMs||0)+end-began,this.decoder.tick>tick,end,data.reason,data.actor,input.seq,data);
    }catch(error){
      if(stats?.active)stats.errors++;
      if(!this.closed&&!accepted&&(!channel||fallback))stats?.slow?.(performance.now()-start,input.seq,4);
      // The final WS command may already be committed when its acknowledgement is lost.
      if(this.closed||error.message==='Устаревшая команда'&&(fallback||input.seq<this.seq))return;
      if(!error.transient||!this.current||++this.failures>2)throw error;
    }
    finally{stats?.done(perf,accepted);this.inFlight--}
  }
  clearPending(){this.pending={}}
  cancelFire(){this.pending.trigger=false}
  advance(elapsed,readInput,onEvents){
    const raw=readInput();
    if(!this.animating){
      this.animating=true;
      this.motion.accept(this.current,0);
    }
    this.motion.step(elapsed,raw,this.seq+1);
    const prev=this.sent;
    const urgent=raw.task||!prev||raw.dx!==prev.dx||raw.dy!==prev.dy||raw.swap||!!raw.trigger!==prev.trigger;
    const placement=this.pending.task?.startsWith('build.')?{angle:this.pending.angle,distance:this.pending.distance}:null;
    this.pending={...raw,...placement,task:this.pending.task||raw.task,swap:raw.swap||this.pending.swap,trigger:raw.trigger||(!prev?.trigger&&this.pending.trigger)};
    onEvents(this.events,this.current.clock);
    this.events=[];
    this.elapsed+=elapsed*1000;
    if(this.prepareStream(performance.now()))return;
    // Bound traffic and overlap round trips only on the hosted transport.
    const companions=!this.region&&this.limit>1?this.current.players.filter(p=>!p.away&&p.id!==this.id).length:0;
    const streaming=this.channel?.ready;
    const fast=streaming&&this.channel.memory;
    this.limit=streaming?(this.region?REGION_NET.socketWindow:NET.socketWindow):this.period===NET.cloudPollMs?NET.inFlight:1;
    const pushing=fast&&performance.now()-this.channel.lastPush<NET.heartbeatMs;
    const idle=pushing&&!raw.trigger&&!raw.dx&&!raw.dy&&prev&&Math.abs(raw.angle-prev.angle)<.015;
    const period=fast?(idle?NET.heartbeatMs:NET.streamMs):this.period+companions*NET.extraPlayerMs;
    const interval=Math.max(period,(this.rtt||0)/this.limit);
    if(this.inFlight<this.limit&&(this.elapsed>=interval||urgent)&&!this.closed&&!this.current.over){
      this.elapsed=0;
      this.poll().catch(e=>{this.error=e.message});
    }
  }
  frame(){return this.current}
  rendered(){
    this.shownHp=this.current.p.hp;
    this.shownTick=this.decoder.tick;
  }
  close(gameOver=false){
    const g=this.current;
    const observation=this.reportId&&g?{gameOver,over:g.over,hp:g.p.hp,tick:this.decoder.tick,
      alive:g.players.filter(p=>p.hp).length,shownHp:this.shownHp,shownTick:this.shownTick,
      channel:this.transport,rtt:Math.round(this.rtt)}:undefined;
    this.closed=true;
    this.channel?.close();
    this.retryAt=0;
    for(const request of this.requests)request.abort();
    this.requests.clear();
    if(!this.token)return;
    this.metrics?.suspend();
    const perf=this.reportId?this.metrics?.queue.at(-1):undefined;
    const leave=this.request({action:'leave',observation,perf}).catch(()=>{});
    this.token=null;
    return leave;
  }
}
