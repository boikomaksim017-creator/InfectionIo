// Opt-in diagnostics on an isolated branch. Never join public arenas. No player or room identifiers in output.
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {Layout,stockCity} from '../src/world/layout.js';
import {Match} from '../src/simulation/Match.js';
import {snapshot} from '../src/network/protocol.js';
import {Delta} from '../src/network/Delta.js';
import {Channel} from '../src/network/Channel.js';
import {RemoteSession} from '../src/network/RemoteSession.js';

const enabled=process.env.GITHUB_EVENT_NAME==='push'&&process.env.GITHUB_REF==='refs/heads/analysis/ping-object-count'&&
  JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')).head_commit?.message?.includes('[ping-study]');
const now=()=>performance.now();
const q=(xs,f=.5)=>xs.length?[...xs].sort((a,b)=>a-b)[Math.ceil(f*xs.length)-1]:null;
const summary=xs=>[q(xs),q(xs,.95)];
const print=(kind,info)=>console.log('PING_'+kind+' '+JSON.stringify(info));
function map(count,variant='city'){
  const layout=variant==='empty'?Layout.empty():structuredClone(stockCity);
  if(variant==='decor')layout.items=layout.items.filter(o=>!o.t.startsWith('prop'));
  layout.settings.count=count;
  return layout;
}

// Independent CPU cost, without network, browser paint or D1. Identical seed across conditions.
function cpu(players,count,first,seed){
  const g=new Match(map(count),seed,first);
  for(let i=2;i<=players;i++)g.addPlayer(i);
  const clients=g.players.map(()=>new Delta()),inputs={};
  for(let i=1;i<=players;i++)inputs[i]={dx:0,dy:0,trigger:false,angle:0};
  const sim=[],wire=[],size=[];
  for(let i=0;i<180;i++){
    const t=now();
    g.stepTeam(inputs);
    if(i>=30)sim.push((now()-t)*1000);
    if(i%4===0){
      const start=now();
      for(const delta of clients){
        const msg=JSON.stringify(delta.encode(snapshot(g,i)));
        if(i>=30)size.push(msg.length);
      }
      if(i>=30)wire.push((now()-start)*1000);
    }
  }
  return [q(sim),q(wire),q(size)];
}
async function run(block,spec){
  const [players,count,first=1,variant='city']=spec;
  const layout=map(count,variant),sessions=[],samples=[],gaps=[],last=new Map();
  let errors=0,stale=0,missing=0;
  let warm=Infinity,until=Infinity;
  const make=()=>{const s=new RemoteSession('https://infection-io-coop.alikemeerkat256.chatgpt.site/api');sessions.push(s);return s};
  const original=Channel.prototype.send;
  Channel.prototype.send=async function(...args){
    if(!this.watched){
      this.watched=true;
      this.socket.addEventListener('message',e=>{this.payload=Buffer.byteLength(e.data)});
    }
    const start=now(),res=await original.apply(this,args),t=now();
    if(start>=warm&&t<until){
      if(res.stale)stale++;
      else if(res.packet&&res.packet.players.length===players){
        const p=res.packet;
        if(last.has(this))gaps.push(Math.round(t-last.get(this)));
        last.set(this,t);
        samples.push([Math.round(t-start),this.payload,p.foes.length,+!!this.memory,p.players.filter(a=>a.hp).length]);
      }else missing++;
    }
    return res;
  };
  try{
    const host=make();
    await host.connect({action:'create',layout,first,name:'Benchmark'});
    for(let i=1;i<Math.max(2,players);i++)await make().connect({action:'join',code:host.code});
    if(players===1)await sessions.pop().close();
    await host.poll();
    const start=now();
    warm=start+1050;until=warm+2550;
    let prev=start;
    while(now()<until){
      const t=now(),dt=(t-prev)/1000;prev=t;
      for(const s of sessions)s.advance(dt,()=>({dx:0,dy:0,trigger:false,angle:0}),()=>{});
      if(sessions.some(s=>s.error||s.current.over)){errors++;break}
      await wait(16);
    }
  }catch{errors++}
  finally{
    until=-1;Channel.prototype.send=original;
    for(const s of sessions.reverse())await s.close().catch(()=>{});
  }
  const col=i=>samples.map(s=>s[i]),rtt=col(0);
  print('CASE',{block,players,count,first,variant,items:layout.items.length,n:samples.length,errors,stale,missing,
    enemies:[Math.min(...col(2)),Math.max(...col(2))],minAlive:Math.min(...col(4)),
    ram:col(3).reduce((a,b)=>a+b,0),rtt:summary(rtt),gap:summary(gaps),bytes:q(col(1)),
    ms:rtt,gaps});
}
if(enabled)test('Private arena timing study', {timeout:360000},async()=>{
  cpu(2,50,1,7);
  for(const [players,count,first] of [[2,10,1],[2,50,1],[2,84,1],[2,84,7],[2,100,1],[2,100,10],[4,50,1],[6,50,1],[6,100,1]]){
    const runs=[1,2,3,4,5].map(seed=>cpu(players,count,first,seed));
    print('CPU',{players,count,first,simUs:Math.round(q(runs.map(r=>r[0]))),wireUs:Math.round(q(runs.map(r=>r[1]))),bytes:q(runs.map(r=>r[2]))});
  }
  const cases=[[2,50],[1,100],[3,50],[2,10],[2,84,7],[1,50],[2,50,1,'empty'],[4,50],
    [2,100],[1,10],[2,84],[2,50,1,'decor'],[4,100]];
  for(const spec of cases)await run(1,spec);
  for(const spec of cases.reverse())await run(2,spec);
});