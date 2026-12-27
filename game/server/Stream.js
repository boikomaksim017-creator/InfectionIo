import { NET } from '../src/config/coop.js';
import { HostedRooms } from './HostedRooms.js';
import { channel } from './Channel.js';

// Only a room actor owns a background clock. Keep standard Worker streams
// entirely event-driven, including D1 saves, to avoid long-lived timers.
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

export function openStream(env,ctx,geometry,realtime,clock=null,route=null){
  const [client,socket]=Object.values(new WebSocketPair());
  socket.accept();
  const service=new HostedRooms(env.DB,geometry,ctx);
  let verified;
  async function check(code){
    const row=await env.DB.prepare("SELECT json_extract(state,'$.log.id') AS id FROM rooms WHERE code=?").bind(code).first();
    if(row?.id!==route)throw Error('Матч недоступен');
  }
  channel(socket,{
    actor:!!route,route,
    handle:async(data,now,timer)=>{
      if(route&&!verified){
        if(!realtime.known(route,data,now))await timer.measure('verify',()=>check(data.code));
        verified=true;
      }
      return realtime.handle(service,data,now,timer,route);
    },
    subscribe:clock?fn=>clock.subscribe(fn):null,
    push:(seat,now)=>realtime.push(service,seat,now),
    disconnect:seat=>realtime.disconnect(service,seat)
  });
  const headers=route?{'Sec-WebSocket-Protocol':'arena.'+route}:{};
  return new Response(null,{status:101,webSocket:client,headers});
}
