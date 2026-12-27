import { PROTOCOL } from './protocol.js';
import { Delta } from './Delta.js';
import { NET } from '../config/coop.js';

export class Channel {
  constructor(session){
    this.pending=new Map();
    this.delta=new Delta();
    this.updates=this.incremental=this.fast=0;
    const url=new URL(session.endpoint,globalThis.location?.href);
    url.protocol=url.protocol==='https:'?'wss:':'ws:';
    url.pathname='/stream';
    url.search=url.hash='';
    const socket=this.socket=new WebSocket(url);
    this.seat={stream:1,version:PROTOCOL,code:session.code,token:session.token};
    const fail=()=>this.close();
    this.timer=setTimeout(fail,NET.openMs);
    socket.onopen=()=>{clearTimeout(this.timer);this.ready=true};
    socket.onclose=socket.onerror=fail;
    socket.onmessage=event=>{
      try{
        const data=JSON.parse(event.data),request=this.pending.get(data.seq);
        if(!request)throw Error('Неизвестная команда');
        const packet=data.packet||data.changes?this.delta.decode(data):null;
        if(!data.stale){
          this.memory=!!data.memory;
          this.updates++;
          if(data.incremental)this.incremental++;
          if(data.memory)this.fast++;
        }
        clearTimeout(request.timer);
        this.pending.delete(data.seq);
        request.resolve({packet,stale:data.stale});
      }catch{fail()}
    };
  }
  send(input,since){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>this.close(),NET.streamTimeoutMs);
      this.pending.set(input.seq,{resolve,reject,timer});
      try{
        this.socket.send(JSON.stringify({...this.seat,input,since}));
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
