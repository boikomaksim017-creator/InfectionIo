import { command,PROTOCOL } from './protocol.js';
import { FrameDecoder } from './Frame.js';
import { NET } from '../config/coop.js';

export class RemoteSession {
  constructor(endpoint='/api'){
    this.remote=true;
    this.endpoint=endpoint;
    this.seq=this.elapsed=0;
    this.pending={};
    this.events=[];
  }
  async request(data){
    const control=new AbortController();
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
        throw Error('Сервер недоступен. Проверьте подключение и адрес игры');
      throw error;
    }finally{clearTimeout(timer)}
  }
  async connect(options){
    this.publicMatch=options.action==='quick';
    const data=await this.request(options);
    this.period=data.period||NET.pollMs;
    this.code=data.code;this.token=data.token;this.id=data.id;
    if(this.closed){this.close();return}
    this.decoder=new FrameDecoder(data.layout);
    this.receive(data);
  }
  receive({packet}){
    if(!packet||this.closed)return;
    const frame=this.decoder.accept(packet,this.id);
    if(frame)this.current=frame;
    if(packet.frame.over&&this.current)this.current.over=true;
    this.events.push(...packet.events);
  }
  async poll(){
    if(this.busy||this.closed)return;
    this.busy=true;
    const input=command(++this.seq,this.pending);
    this.pending={};
    try{this.receive(await this.request({action:'poll',input}))}
    finally{this.busy=false}
  }
  advance(elapsed,readInput,onEvents){
    const raw=readInput();
    this.pending={...raw,swap:raw.swap||this.pending.swap,trigger:raw.trigger||this.pending.trigger};
    onEvents(this.events,this.current.clock);
    this.events=[];
    this.elapsed+=elapsed*1000;
    if(!this.busy&&this.elapsed>=this.period&&!this.closed){
      this.elapsed%=this.period;
      this.poll().catch(e=>{this.error=e.message});
    }
  }
  frame(){return this.current}
  close(){
    this.closed=true;
    if(!this.token)return;
    const leave=this.request({action:'leave'}).catch(()=>{});
    this.token=null;
    return leave;
  }
}
