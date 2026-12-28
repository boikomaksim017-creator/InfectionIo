import { Timing,slowLog } from './Timing.js';
import { Delta } from '../src/network/Delta.js';
import { NET } from '../src/config/coop.js';
import { PROTOCOL } from '../src/network/protocol.js';

// Admission and leave use HTTP. A socket is bound to exactly one existing seat.
export function channel(socket,service){
  const delta=new Delta(),logSlow=slowLog(service.route);
  let seat,seq=0,busy=0,ended=false,compact=false,wantsPush=false,unsubscribe,lastInput=0,lastSent=0;
  const stop=()=>{unsubscribe?.();unsubscribe=null};
  const finish=()=>{
    if(ended)return;
    ended=true;stop();
    if(seat)service.disconnect?.(seat);
  };
  const close=()=>{
    finish();
    try{socket.close(4001,'Stream closed')}catch{}
  };
  function update(packet){
    if(!packet||delta.last&&packet.tick<=delta.last.tick&&!packet.frame.over)return {};
    if(compact&&delta.last)packet={...packet,events:packet.events.filter(e=>e.tick>delta.last.tick)};
    lastSent=Date.now();
    return delta.encode(packet,compact);
  }
  function push(now){
    if(ended||now-lastInput>NET.pushIdleMs)return stop();
    // Active regional clients already receive updates on their input replies.
    // The shared timer fills gaps for idle clients and slower input streams.
    if(busy||(service.paced?now-lastInput<NET.streamMs+4:now-lastSent<NET.streamMs-3))return;
    try{
      const packet=service.push(seat,now);
      if(packet===false)return;
      if(!packet)return stop();
      if(packet.tick>delta.last.tick||packet.frame.over)
        socket.send(JSON.stringify({push:1,memory:true,...update(packet)}));
      if(packet.frame.over)stop();
    }catch{close()}
  }
  socket.addEventListener('close',finish);
  socket.addEventListener('error',close);
  socket.addEventListener('message',async event=>{
    if(ended)return;
    if(typeof event.data!=='string'||event.data.length>NET.telemetryBytes||busy>=NET.socketWindow)return close();
    let number;busy++;
    try{
      const data=JSON.parse(event.data),{input,since}=data;
      if(event.data.length>NET.bodyExtra&&!Array.isArray(data.perf?.spikes))return close();
      if(!seat){
        if(data.stream!==1||data.version!==PROTOCOL||typeof data.token!=='string'||typeof data.code!=='string')return close();
        seat={version:PROTOCOL,action:'poll',code:data.code,token:data.token};
        compact=data.compact===1;
        wantsPush=data.push===1&&!!service.subscribe;
      }
      if(!Number.isSafeInteger(input?.seq)||input.seq<=seq)return close();
      number=seq=input.seq;
      const timer=new Timing();
      lastInput=timer.start;
      const reply=await service.handle({...seat,input,since,perf:data.perf},timer.start,timer,wantsPush);
      if(ended)return;
      const body=update(reply.packet);
      if(!reply.stale){
        if(wantsPush&&reply.memory&&delta.last&&!delta.last.frame.over){
          if(!unsubscribe)unsubscribe=service.subscribe(push);
        }else stop();
      }
      const elapsed=timer.finish();
      if(service.actor)logSlow(elapsed,input.seq,reply.memory?'ram':'journal',reply.reason);
      socket.send(JSON.stringify({seq:input.seq,...elapsed,memory:!!reply.memory,
        actor:service.actor||undefined,reason:reply.reason,incremental:!!reply.incremental,stale:reply.stale,...body}));
    }catch(error){
      if(!ended&&error.message==='Устаревшая команда')socket.send(JSON.stringify({seq:number,stale:true}));
      else close();
    }finally{busy--}
  });
}
