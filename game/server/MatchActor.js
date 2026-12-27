import { Realtime } from './Realtime.js';
import { MatchClock,openStream } from './Stream.js';

// Optional Cloudflare entry. All upgrades for the same diagnostic reference
// arrive at this one actor. The reference alone never authenticates a seat.
export class MatchActor {
  constructor(ctx,env){
    this.ctx=ctx;this.env=env;this.geometry={};
    this.rt=new Realtime();this.clock=new MatchClock();
  }
  async fetch(request){
    // Worker never forwards public POST requests to this internal route.
    if(request.method==='POST'&&request.url==='https://arena.internal/prepare'){
      const {route,key,state}=await request.json();
      if(!/^[A-F0-9]{12}$/.test(route)||!this.ctx.id.equals(this.env.ARENAS.idFromName(route)))
        return new Response('Forbidden',{status:403});
      this.rt.prepare(route,key,state,this.geometry);
      return new Response(null,{status:204});
    }
    const route=request.headers.get('Sec-WebSocket-Protocol')?.match(/^arena\.([A-F0-9]{12})$/)?.[1];
    if(!route||request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||
      !this.ctx.id.equals(this.env.ARENAS.idFromName(route)))return new Response('Forbidden',{status:403});
    return openStream(this.env,this.ctx,this.geometry,this.rt,this.clock,route);
  }
}
