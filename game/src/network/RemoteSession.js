import { Channel } from './Channel.js';
import { command,PROTOCOL } from './protocol.js';
import { FrameDecoder } from './Frame.js';
import { Motion } from './Motion.js';
import { NET } from '../config/coop.js';

export class RemoteSession {
  constructor(endpoint='/api'){
    this.remote=true;
    this.endpoint=endpoint;
    this.seq=this.elapsed=this.failures=this.inFlight=0;
    this.limit=1;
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
      const response=await fetch(this.endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({version:PROTOCOL,code:this.code,token:this.token,...data}),
        signal:control.signal,keepalive:data.action==='leave'});
      const result=await response.json();
      if(!response.ok)throw Error(result.error||'Ошибка сервера');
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
  async poll(){
    if(this.inFlight>=this.limit||this.closed)return;
    this.inFlight++;
    const input=this.sent=command(++this.seq,this.pending);
    this.pending={};
    const start=performance.now();
    try{
      let data;
      if(this.channel?.ready){
        try{data=await this.channel.send(input,this.decoder.tick)}
        catch(error){
          if(!error.fallback)throw error;
          if(this.closed||input.seq<this.seq)return;
        }
      }
      if(!data)data=await this.request({action:'poll',input,since:this.decoder.tick});
      if(data.stale)return;
      const ms=performance.now()-start;
      this.rtt=this.rtt===undefined?ms:this.rtt*.75+ms*.25;
      this.failures=0;
      this.receive(data);
    }catch(error){
      if(this.closed||error.message==='Устаревшая команда'&&input.seq<this.seq)return;
      if(!error.transient||!this.current||++this.failures>2)throw error;
    }
    finally{this.inFlight--}
  }
  clearPending(){this.pending={}}
  cancelFire(){this.pending.trigger=false}
  advance(elapsed,readInput,onEvents){
    const raw=readInput();
    if(!this.animating){
      this.animating=true;
      if(this.stream){
        try{this.channel=new Channel(this)}catch{this.stream=false}
      }
      this.motion.accept(this.current,0);
    }
    this.motion.step(elapsed,raw,this.seq+1);
    const prev=this.sent;
    const urgent=!prev||raw.dx!==prev.dx||raw.dy!==prev.dy||raw.swap||!!raw.trigger!==prev.trigger;
    this.pending={...raw,swap:raw.swap||this.pending.swap,trigger:raw.trigger||(!prev?.trigger&&this.pending.trigger)};
    onEvents(this.events,this.current.clock);
    this.events=[];
    this.elapsed+=elapsed*1000;
    // Bound traffic and overlap round trips only on the hosted transport.
    const companions=this.limit>1?this.current.players.filter(p=>!p.away&&p.id!==this.id).length:0;
    const streaming=this.channel?.ready;
    const fast=streaming&&this.channel.memory;
    this.limit=streaming?NET.socketWindow:this.period===NET.cloudPollMs?NET.inFlight:1;
    const period=fast?NET.streamMs:this.period+companions*NET.extraPlayerMs;
    const interval=Math.max(period,(this.rtt||0)/this.limit);
    // Never race the first socket lease against HTTP from the same player.
    if(this.channel&&!streaming&&!this.channel.closed)return;
    if(this.inFlight<this.limit&&(this.elapsed>=interval||urgent)&&!this.closed&&!this.current.over){
      this.elapsed=0;
      this.poll().catch(e=>{this.error=e.message});
    }
  }
  frame(){return this.current}
  close(){
    this.closed=true;
    this.channel?.close();
    for(const request of this.requests)request.abort();
    this.requests.clear();
    if(!this.token)return;
    const leave=this.request({action:'leave'}).catch(()=>{});
    this.token=null;
    return leave;
  }
}
