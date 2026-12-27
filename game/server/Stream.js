import { NET } from '../src/config/coop.js';
import { HostedRooms } from './HostedRooms.js';
import { channel } from './Channel.js';

// Share a timer only inside a single Durable Object. A plain Worker gets a
// separate scheduler per upgrade, never another request's socket or callback.
export class MatchClock {
  constructor(){this.listeners=new Set()}
  subscribe(fn){
    this.listeners.add(fn);
    if(this.timer===undefined)this.timer=setInterval(()=>{
      const now=Date.now();
      for(const listener of this.listeners)listener(now);
    },NET.streamMs);
    return ()=>{
      this.listeners.delete(fn);
      if(!this.listeners.size){clearInterval(this.timer);this.timer=undefined}
    };
  }
}

export function openStream(env,ctx,geometry,realtime,clock=new MatchClock(),route=null){
  const [client,socket]=Object.values(new WebSocketPair());
  socket.accept();
  const service=new HostedRooms(env.DB,geometry,ctx);
  let verified;
  async function check(code){
    const row=await env.DB.prepare("SELECT json_extract(state,'$.log.id') AS id FROM rooms WHERE code=?").bind(code).first();
    if(row?.id!==route)throw Error('Матч недоступен');
  }
  channel(socket,{
    actor:!!route,
    handle:async(data,now)=>{
      if(route)await (verified??=check(data.code));
      return realtime.handle(service,data,now);
    },
    subscribe:fn=>clock.subscribe(fn),
    push:(seat,now)=>realtime.push(service,seat,now),
    disconnect:seat=>realtime.disconnect(service,seat)
  });
  const headers=route?{'Sec-WebSocket-Protocol':'arena.'+route}:{};
  return new Response(null,{status:101,webSocket:client,headers});
}
