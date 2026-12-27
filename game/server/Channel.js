import { Delta } from '../src/network/Delta.js';
import { NET } from '../src/config/coop.js';
import { PROTOCOL } from '../src/network/protocol.js';

// Admission and leave use HTTP. A socket is bound to exactly one existing seat.
export function channel(socket,service){
  const delta=new Delta();
  let seat,seq=0,busy=0,ended=false;
  const close=()=>{
    if(ended)return;
    ended=true;
    try{socket.close(4001,'Stream closed')}catch{}
  };
  socket.addEventListener('close',()=>{ended=true;if(seat)service.disconnect?.(seat)});
  socket.addEventListener('error',close);
  socket.addEventListener('message',async event=>{
    if(ended)return;
    if(typeof event.data!=='string'||event.data.length>NET.bodyExtra||busy>=NET.socketWindow)return close();
    let number;busy++;
    try{
      const data=JSON.parse(event.data),{input,since}=data;
      if(!seat){
        if(data.stream!==1||data.version!==PROTOCOL||typeof data.token!=='string'||typeof data.code!=='string')return close();
        seat={version:PROTOCOL,action:'poll',code:data.code,token:data.token};
      }
      if(!Number.isSafeInteger(input?.seq)||input.seq<=seq)return close();
      number=seq=input.seq;
      const start=Date.now();
      const reply=await service.handle({...seat,input,since,perf:data.perf},start);
      if(ended)return;
      const packet=reply.packet;
      const update=packet&&(!delta.last||packet.tick>delta.last.tick||packet.frame.over)?
        delta.encode(packet):{};
      socket.send(JSON.stringify({seq:input.seq,serverMs:Date.now()-start,memory:!!reply.memory,incremental:!!reply.incremental,stale:reply.stale,...update}));
    }catch(error){
      if(!ended&&error.message==='Устаревшая команда')socket.send(JSON.stringify({seq:number,stale:true}));
      else close();
    }finally{busy--}
  });
}
