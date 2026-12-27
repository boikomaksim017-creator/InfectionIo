import { Realtime } from './Realtime.js';
import { MatchClock,openStream } from './Stream.js';

// Optional Cloudflare entry. All upgrades for the same diagnostic reference
// arrive at this one actor. The reference alone never authenticates a seat.
export class MatchActor {
  constructor(ctx,env){
    this.ctx=ctx;this.env=env;this.geometry={};
    this.rt=new Realtime();this.clock=new MatchClock();
  }
  fetch(request){
    const route=request.headers.get('Sec-WebSocket-Protocol')?.match(/^arena\.([A-F0-9]{12})$/)?.[1];
    if(!route||request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||
      !this.ctx.id.equals(this.env.ARENAS.idFromName(route)))return new Response('Forbidden',{status:403});
    return openStream(this.env,this.ctx,this.geometry,this.rt,this.clock,route);
  }
}
