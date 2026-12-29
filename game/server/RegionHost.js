import { highlands } from '../src/world/Region.js';
import { LIFE } from '../src/config/survival.js';
import { Rooms,Room,timeoutFor } from './Rooms.js';
import { channel } from './Channel.js';
import { GAME } from '../src/config/rules.js';
import { NET,REGION_NET } from '../src/config/coop.js';

// A regional room never crosses a storage lease. HTTP fallback and WS enter
// the same synchronous simulation in the same Durable Object.
export class RegionHost {
  constructor(code,clock,ctx=null){
    this.code=code;
    this.clock=clock;
    this.rooms=new Rooms();
    this.lag=0;
    this.ctx=ctx;
    if(ctx)this.loaded=this.restore();
  }
  async restore(){
    const rows=await this.ctx.storage.list({prefix:'life:'});
    if(!rows.has('life:count'))return;
    const chunks=[];
    for(let i=0;i<rows.get('life:count');i++)chunks.push(rows.get('life:'+i));
    const data=JSON.parse(chunks.join(''));
    this.rooms.list.set(this.code,new Room(this.code,highlands(LIFE.size),1,data));
    this.last=Date.now();
  }
  save(room){
    if(!this.ctx||!room?.characters)return;
    const json=JSON.stringify(room.saveWorld()),size=24000;
    const rows={'life:count':Math.ceil(json.length/size)};
    for(let i=0;i<rows['life:count'];i++)rows['life:'+i]=json.slice(i*size,(i+1)*size);
    const tick=this.saved=room.game.tick;
    // One atomic put. No live socket, token or raw profile is serialized.
    const pending=this.ctx.storage.put(rows).then(()=>{
      room.savedTick=Math.max(room.savedTick??0,tick);
    }).catch(e=>{this.saved=-Infinity;throw e});
    this.ctx.waitUntil(pending);return pending;
  }
  advance(now){
    const room=this.rooms.list.get(this.code);
    if(!room||!room.peers.size){this.last=now;this.lag=0;return room}
    const elapsed=Math.max(0,now-this.last);
    this.last=Math.max(now,this.last);
    if(elapsed>timeoutFor(this.code)){
      if(room.characters){
        for(const peer of room.peers.values())room.leave(peer,now,'timeout');
        this.save(room);this.lag=0;return room;
      }
      this.rooms.list.clear();this.lag=0;return;
    }
    this.lag+=Math.min(NET.catchupMs,elapsed)*GAME.hz;
    const active=room.peers.size;
    while(this.lag>=1000){this.lag-=1000;this.rooms.tick(now)}
    if(room.characters&&(active!==room.peers.size||room.game.tick-this.saved>=GAME.hz*LIFE.saveSeconds))this.save(room);
    return this.rooms.list.get(this.code);
  }
  async api(data){
    const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
    try{
      const now=Date.now();
      this.advance(now);
      if(data.code!==this.code||!['region','survival','join','poll','leave'].includes(data.action))throw Error('Неверная комната');
      const create=data.action==='region'||data.action==='survival';
      if(create&&this.code.startsWith('S')!==(data.action==='survival'))throw Error('Неверный режим');
      const result=create?this.rooms.region(this.code,data,now):this.rooms.handle(data,now);
      if(this.ctx&&(result.token||data.action==='leave'))await this.save(this.rooms.list.get(this.code));
      if(result.token)Object.assign(result,{stream:1,period:NET.cloudPollMs,region:1});
      return Response.json(result,{headers});
    }catch(error){
      if(data.action==='poll'&&error.message==='Устаревшая команда')return Response.json({stale:true},{headers});
      return Response.json({error:error.message},{status:400,headers});
    }
  }
  open(){
    if(!this.rooms.list.has(this.code))return new Response('Room unavailable',{status:404});
    const [client,socket]=Object.values(new WebSocketPair());
    socket.accept();
    let next=0;
    const frame=(room,peer)=>{
      const state=room.state(peer);
      if(state.packet){
        const every=state.packet.units.length>=REGION_NET.crowdAt?REGION_NET.crowdTicks:REGION_NET.ticks[0];
        // Coalesce a backed-up burst into one update. No input or hit is skipped.
        next=(Math.floor(state.packet.tick/every)+1)*every;
      }
      return state;
    };
    const lookup=(data,now)=>{
      const room=this.advance(now);
      const peer=data.code===this.code&&room?.peers.get(data.token);
      if(!peer)throw Error('Подключение завершено');
      return {room,peer};
    };
    channel(socket,{
      actor:true,paced:true,
      handle:(data,now,timer,pushing)=>{
        const {room,peer}=lookup(data,now);
        peer.accept(data.input,now);
        if(!pushing||room.game.over||room.game.tick>=next)
          return {...frame(room,peer),memory:true};
        return {memory:true};
      },
      subscribe:fn=>this.clock.subscribe(fn),
      push:(seat,now)=>{
        const {room,peer}=lookup(seat,now);
        if(room.game.tick<next&&!room.game.over)return false;
        return frame(room,peer).packet;
      }
    });
    return new Response(null,{status:101,webSocket:client,headers:{'Sec-WebSocket-Protocol':'region.'+this.code}});
  }
}
