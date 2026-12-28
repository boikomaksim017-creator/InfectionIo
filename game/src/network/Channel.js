import { PROTOCOL } from './protocol.js';
import { Delta } from './Delta.js';
import { NET } from '../config/coop.js';

export class Channel {
  constructor(session){
    this.session=session;
    this.pending=new Map();
    this.delta=new Delta();
    this.updates=this.incremental=this.fast=0;
    const url=new URL(session.endpoint,globalThis.location?.href);
    url.protocol=url.protocol==='https:'?'wss:':'ws:';
    url.pathname='/stream';
    url.search=url.hash='';
    const socket=this.socket=session.region?new WebSocket(url,'region.'+session.code):session.actor?new WebSocket(url,'arena.'+session.reportId):new WebSocket(url);
    this.seat={stream:1,compact:1,push:session.actor||session.region?1:undefined,version:PROTOCOL,code:session.code,token:session.token};
    const fail=()=>this.close();
    this.timer=setTimeout(fail,NET.openMs);
    socket.onopen=()=>{clearTimeout(this.timer);this.ready=true};
    socket.onclose=socket.onerror=fail;
    socket.onmessage=event=>{
      try{
        const begin=performance.now();
        const data=JSON.parse(event.data),request=this.pending.get(data.seq);
        if(data.push===1){
          if(!this.delta.last||!data.memory||data.seq!==undefined)throw Error('Неверный кадр');
          const packet=this.delta.decode(data);
          const tick=session.decoder.tick;
          session.receive({packet});
          const now=performance.now();
          this.lastPush=now;
          session.metrics?.traffic(false,event.data);
          if(session.decoder.tick>tick)session.metrics?.pushed(now,now-begin);
          return;
        }
        if(!request)throw Error('Неизвестная команда');
        const packet=data.packet||data.changes?this.delta.decode(data):null;
        if(!data.stale){
          this.memory=!!data.memory;
          if(!this.memory)this.lastPush=undefined;
          this.actor=!!data.actor;
          this.reason=data.reason;
          this.updates++;
          if(data.incremental)this.incremental++;
          if(data.memory)this.fast++;
        }
        clearTimeout(request.timer);
        this.pending.delete(data.seq);
        const parseMs=performance.now()-begin;
        session.metrics?.traffic(false,event.data);
        request.resolve({packet,stale:data.stale,parseMs,serverMs:data.serverMs,timing:data.timing,memory:data.memory,reason:data.reason,actor:data.actor});
      }catch{fail()}
    };
  }
  send(input,since,perf){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>this.close(),NET.streamTimeoutMs);
      this.pending.set(input.seq,{resolve,reject,timer});
      try{
        const body=JSON.stringify({...this.seat,input,since,perf});
        if(this.socket.readyState>1){this.close();return}
        this.socket.send(body);
        this.session.metrics?.traffic(true,body);
        this.seat=null;
      }catch{this.close()}
    });
  }
  close(){
    if(this.closed)return;
    this.ready=false;this.closed=true;
    clearTimeout(this.timer);
    this.socket.onopen=this.socket.onmessage=this.socket.onerror=this.socket.onclose=null;
    try{this.socket.close()}catch{}
    for(const entry of this.pending.values()){
      clearTimeout(entry.timer);
      entry.reject(Object.assign(Error('Канал закрыт'),{fallback:true}));
    }
    this.pending.clear();
  }
}
