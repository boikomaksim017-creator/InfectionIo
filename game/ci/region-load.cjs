// GitHub runner only. One real workerd object, 100 independent loopback WebSockets.
// The in-memory fixture changes spawn coordinates only. Nothing here enters dist/arena.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const r=n=>Math.round(n*100)/100;
function percentile(values,q){
  const a=values.slice().sort((x,y)=>x-y);
  return r(a[Math.max(0,Math.ceil(q*a.length)-1)]||0);
}
function placement(){
  const {Room}=modules['server/Rooms.js'];
  const original=Room.prototype.join,step=Room.prototype.step;
  function arrange(g,tight){
    const c=g.arena.start;
    g.players.forEach((p,i)=>{
      const x=i%10,y=Math.floor(i/10);
      p.x=tight?c.x+(x-4.5)*36:i?g.arena.width*(x+.5)/10:c.x;
      p.y=tight?c.y+(y-4.5)*36:i?g.arena.height*(y+.5)/10:c.y;
      while(g.arena.solid(p.x,p.y))p.x+=42;
    });
  }
  Room.prototype.join=function(...args){
    const res=original.apply(this,args);
    if(this.peers.size===100&&this.startTick==null){
      this.startTick=this.game.tick;
      arrange(this.game,false);
    }
    return res;
  };
  Room.prototype.step=function(now){
    if(this.game.tick===this.startTick+600)arrange(this.game,true);
    if(this.game.tick===this.startTick+1540){
      const {x,y}=this.game.arena.start;
      for(const p of this.game.players)Object.assign(p,{x,y});
    }
    step.call(this,now);
  };
}
module.exports=async function regionLoad(){
  const {Miniflare}=require(process.env.RUNNER_TEMP+'/arena-runtime/node_modules/miniflare');
  const {PROTOCOL,command}=await import('../src/network/protocol.js');
  const {REGION_NET}=await import('../src/config/coop.js');
  const {Delta}=await import('../src/network/Delta.js');
  const {FrameDecoder}=await import('../src/network/Frame.js');
  const source=fs.readFileSync('dist/arena/index.js','utf8');
  const mf=new Miniflare({modules:true,script:source+'\n('+placement.toString()+')();',compatibilityDate:'2025-10-01',
    d1Databases:['DB'],durableObjects:{ARENAS:{className:'MatchActor',useSQLite:true}}});
  const clients=[],errors=[];
  let timer,finished=false;
  try{
    const address=await mf.ready;
    const post=async data=>{
      const response=await fetch(new URL('/api',address),{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({version:PROTOCOL,...data})});
      return response.json();
    };
    const host=await post({action:'region',name:'P1'});
    assert(host.region&&host.waiting&&host.layout.size===80,host.error);
    const code=host.code,decoder=new FrameDecoder(host.layout),delta=new Delta();
    const add=({id,token,error,region,packet})=>{
      assert(token&&region,error);
      clients.push({id,token,seq:0,pending:new Map(),tick:packet?.tick||0});
    };
    add(host);
    for(let i=2;i<=100;i+=6){
      const seats=await Promise.all(Array.from({length:Math.min(6,101-i)},(_,k)=>post({action:'join',name:'P'+(i+k),code})));
      seats.forEach(add);
    }
    assert.equal(new Set(clients.map(s=>s.id)).size,100);
    const start=Math.max(...clients.map(s=>s.tick));
    const full=await post({action:'join',code});
    assert.match(full.error,/заполнена/);
    const stages=[['spread',120,570],['packed',660,960],['packedFire',1020,1500],['stacked',1560,1860]].map(([name,from,to])=>({
      name,from,to,bytes:0,acks:[],applied:[],gaps:[],counts:new Map(),visible:[],alive:[],foes:[],shots:0,
      first:Infinity,last:0,low:Infinity,high:0
    }));
    const stage=t=>stages.find(a=>t>=a.from&&t<a.to);
    console.log('REGION accepted 100 players in one 8000 m room, rejected seat 101, start tick '+start);
    await Promise.all(clients.map(s=>new Promise((resolve,reject)=>{
      const ws=s.ws=new WebSocket(new URL('/stream',address).href.replace(/^http/,'ws'),'region.'+code);
      ws.onopen=resolve;
      ws.onclose=()=>{if(!finished)errors.push('closed '+s.id)};
      ws.onerror=()=>{errors.push('WS '+s.id);reject(Error('WebSocket '+s.id))};
      ws.onmessage=e=>{
        try{
          const now=performance.now(),d=JSON.parse(e.data);
          if(d.stale)throw Error('stale input');
          const tick=d.packet?.tick??d.changes?.tick;
          if(tick!==undefined){
            if(s.lastTick!=null&&d.base!==s.lastTick)throw Error('delta mismatch');
            s.tick=s.lastTick=tick;
          }
          const a=stage(s.tick-start);
          if(a)a.bytes+=Buffer.byteLength(e.data);
          if(d.seq){
            const sent=s.pending.get(d.seq);
            if(a&&sent)a.acks.push(now-sent);
            s.pending.delete(d.seq);
          }
          if(tick===undefined)return;
          if(s.id===1){
            const packet=delta.decode(d),frame=decoder.accept(packet,1);
            if(!frame||frame.roster.length!==100)throw Error('roster mismatch');
            if(a){
              a.foes.push(frame.totalFoes);
              a.alive.push(frame.roster.filter(p=>p.hp).length);
              a.shots+=packet.events.filter(e=>e.kind==='sound'&&typeof e.key==='number').length;
            }
          }
          s.count=d.packet?.units?.length??d.changes?.units?.length??s.count;
          if(a){
            a.first=Math.min(a.first,now);a.last=Math.max(a.last,now);
            a.low=Math.min(a.low,tick);a.high=Math.max(a.high,tick);
            a.counts.set(s.id,(a.counts.get(s.id)||0)+1);
            if(s.prev===a)a.gaps.push(now-s.time);
            a.visible.push(s.count);
            const ack=d.packet?.ack??d.changes?.ack;
            const input=s.times?.[ack%128];
            if(ack&&input?.seq===ack&&s.ack!==ack){a.applied.push(now-input.at);s.ack=ack}
          }
          s.prev=a;s.time=now;
        }catch(error){if(errors.length<10)errors.push(error.message)}
      };
    })));
    const began=performance.now();
    timer=setInterval(()=>{
      for(const s of clients){
        if(s.ws.readyState!==1||s.pending.size>=REGION_NET.socketWindow)continue;
        const t=s.tick-start,i=s.id-1;
        const angle=Math.atan2(Math.floor(i/10)-4.5,i%10-4.5)+.1*Math.sin(t/15);
        const dir=(Math.floor(t/18)+i)%2?1:-1;
        const input=command(++s.seq,{dx:t>=1500?0:dir,dy:0,angle,distance:700,trigger:t<600||t>=960});
        const data={input,since:s.tick};
        if(s.seq===1)Object.assign(data,{stream:1,compact:1,push:1,version:PROTOCOL,code,token:s.token});
        const now=performance.now();
        s.pending.set(s.seq,now);s.times??=[];s.times[s.seq%128]={seq:s.seq,at:now};
        s.ws.send(JSON.stringify(data));
      }
    },33);
    while(Math.min(...clients.map(s=>s.tick))<start+1866){
      await wait(250);
      assert.equal(errors.length,0,JSON.stringify(errors.slice(0,4)));
      if(performance.now()-began>65000)throw Error('regional timeout at tick '+clients[0].tick);
    }
    const report={players:100,metres:8000,commandWindow:REGION_NET.socketWindow,transport:'workerd / loopback / JSON WS',errors:errors.length,phases:[]};
    for(const a of stages){
      const sec=(a.last-a.first)/1000,counts=[...a.counts.values()],frames=a.visible.length;
      const row={scenario:a.name,seconds:r(sec),connected:a.counts.size,ticksPerSec:r((a.high-a.low)/sec),
        framesPerSec:r(frames/100/sec),slowestFramesPerSec:r(Math.min(...counts)/sec),
        inputRepliesPerSec:r(a.acks.length/100/sec),p50ReplyMs:percentile(a.acks,.5),p95ReplyMs:percentile(a.acks,.95),
        p95AppliedMs:percentile(a.applied,.95),p95FrameGapMs:percentile(a.gaps,.95),p99FrameGapMs:percentile(a.gaps,.99),
        kBpsPerPlayer:r(a.bytes/100/sec/1000),totalMbps:r(a.bytes*8/sec/1e6),
        othersMedian:percentile(a.visible,.5),othersMax:Math.max(...a.visible),
        livingMin:Math.min(...a.alive),foesMin:Math.min(...a.foes),foesMax:Math.max(...a.foes),shotsSeenByFirst:a.shots};
      console.log('REGION '+JSON.stringify(row));report.phases.push(row);
      assert.equal(row.connected,100);
      assert.equal(row.othersMedian,a.name==='spread'?0:99);
      assert(row.p95AppliedMs>0);
    }
    assert(report.phases[2].shotsSeenByFirst>100);
    fs.writeFileSync('dist/region-load.json',JSON.stringify(report,null,2));
  }finally{
    finished=true;clearInterval(timer);
    for(const s of clients)s.ws?.close();
    await mf.dispose();
  }
};
