import { MONITOR,COOP } from '../src/config/coop.js';

// Only bounded numbers cross from the optional envelope into the private log.
const bounds={
  wave:10000,cycle:100000,light:1,clientTick:2147483647,frames:MONITOR.maxFrames,ms:120000,
  fps:2000,avg:2000,min:2000,low:2000,frame:120000,frame95:120000,worst:120000,
  stalls:MONITOR.maxFrames,draw:120000,draw95:120000,up:1e9,down:1e9,
  spikeCount:10000,warm:10000,rejected:10000,split:10000,conflict:10000,handoff:10000,pushes:10000,actor:10000,
  ws:10000,http:10000,ram:10000,errors:10000,stale:10000,updates:10000,
  rtt:120000,rttMax:120000,jitter:120000,gap:120000,gapMax:120000,
  decode:120000,decodeMax:120000,server:120000,serverMax:120000
};
for(const name of ['players','objects','total','zombies','foes','particles','stains','fx']){
  bounds[name]=bounds[name+'Max']=name==='players'?COOP.capacity:100000;
}

export const recordPerformance=async(db,room,peer,now,raw,final=false)=>{
  if(!peer||!raw||typeof raw!=='object'||Array.isArray(raw))return;
  const m={};
  for(const [key,max] of Object.entries(bounds)){
    const n=raw[key];
    if(Number.isFinite(n)&&n>=0&&n<=max)m[key]=Math.round(n*100)/100;
  }
  if(!(m.ms>0&&m.avg>0&&m.frames>0&&Number.isInteger(m.frames)))return;
  // Fixed schema only. No raw objects, player names or arbitrary strings.
  if(Array.isArray(raw.spikes)){
    const max=[Number.MAX_SAFE_INTEGER,120000,6,120000,120000,120000,120000,120000,120000,2,3,120000,120000,120000,120000,1];
    const points=[];
    for(const s of raw.spikes.slice(0,MONITOR.spikeLimit)){
      if(!Array.isArray(s)||s.length!==max.length||!max.every((cap,i)=>
        Number.isFinite(s[i])&&s[i]<=cap&&(cap===120000?s[i]>=-1:Number.isInteger(s[i])&&s[i]>=0))
        ||s[0]<1||s[1]<MONITOR.spikeMs)continue;
      points.push(s.map((v,i)=>max[i]===120000?Math.round(v*100)/100:v));
    }
    if(points.length)m.spikes=points;
  }
  const g=room.game,p=peer.player;
  const bucket=final?-1:Math.floor(now/MONITOR.bucketMs);
  // A tab may send leave before the last poll acknowledgement. Deduplicate
  // identical windows inside the same atomic INSERT, in either arrival order.
  const metrics=JSON.stringify(m);
  const write=db.prepare(`INSERT OR IGNORE INTO match_performance
    (match_id,serial,player,bucket,updated_ms,build,wave,cycle,tick,players,zombies,metrics)
    SELECT ?,?,?,?, ?,?,?,?, ?,?,?,?
    WHERE ?=0 OR NOT EXISTS (
      SELECT 1 FROM match_performance WHERE match_id=? AND serial=?
        AND updated_ms>=? AND metrics=?
    )`).bind(room.log.data.id,p.serial,p.id,bucket,Math.round(now),
      '{{BUILD}}',g.wave,g.cycle,g.tick,g.players.length+Number(final),g.foes.length,metrics,
      Number(m.clientTick!==undefined),room.log.data.id,p.serial,now-MONITOR.windowMs*2,metrics);
  const expired=db.prepare('DELETE FROM match_performance WHERE updated_ms<?').bind(now-MONITOR.keepMs);
  const excess=db.prepare('DELETE FROM match_performance WHERE id<=(SELECT max(id) FROM match_performance)-?').bind(MONITOR.maxRows);
  await db.batch([write,expired,excess]);
};
