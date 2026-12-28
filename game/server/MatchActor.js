import { RegionHost } from './RegionHost.js';
import { regionCode } from '../src/config/coop.js';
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
    const regional=request.method==='POST'&&request.url==='https://arena.internal/region';
    const data=regional?await request.json():null;
    const code=regional?data.code:request.headers.get('Sec-WebSocket-Protocol')?.match(/^region\.([RS][A-F0-9]{5})$/)?.[1];
    if(regionCode(code)){
      if(!this.ctx.id.equals(this.env.ARENAS.idFromName('region.'+code)))return new Response('Forbidden',{status:403});
      this.region??=new RegionHost(code,this.clock,code.startsWith('S')?this.ctx:null);
      if(this.region.loaded)await this.region.loaded;
      if(regional)return this.region.api(data);
      if(request.headers.get('Upgrade')?.toLowerCase()==='websocket')return this.region.open();
    }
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
