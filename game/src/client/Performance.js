import { offset } from '../render/iso/Projection.js';
import { GAME } from '../config/rules.js';
import { enemies } from '../config/enemies.js';
import { MONITOR } from '../config/coop.js';
import { isWall,catalog } from '../world/layout.js';

const round=n=>Math.round(n*100)/100;
const sum=list=>list.reduce((a,b)=>a+b,0);
const mean=list=>list.length?round(sum(list)/list.length):undefined;
const sorted=list=>list.slice().sort((a,b)=>a-b);
const p95=list=>sorted(list)[Math.ceil(list.length*.95)-1];
const peak=list=>list.length?round(Math.max(...list)):undefined;

function onScreen(cam,o,w,h){
  const q=offset(cam,o);
  return q.x>=-w&&q.x<=cam.w+w&&q.y>=-h&&q.y<=cam.h+h;
}

// Count intersecting bounds, not the renderer's generous offscreen padding.
// Spawn markers and the map definitions for dynamic pickups are not sprites.
export function sceneLoad({g,view:v,effects,cam}){
  const visible=(o,w,h=w)=>cam?onScreen(cam,o,w,h):o.x+w>=v.x&&o.y+h>=v.y&&o.x-w<=v.x+v.w&&o.y-h<=v.y+v.h;
  let objects=0,zombies=0,total=0;
  for(const o of g.arena.objects){
    if(o.hp===0||!(isWall(o)||o.t==='lamp'||catalog[o.t].prop!==undefined))continue;
    total++;
    const r=catalog[o.t].size/2||40;
    if(visible(o,o.w||r,o.h||r))objects++;
  }
  for(const group of [g.loot,g.supplies,g.drums,g.acid,g.grenades]){
    for(const o of group){
      if(o.live===false||o.cool>0)continue;
      total++;
      if(visible(o,40))objects++;
    }
  }
  if(g.cargo){total++;if(visible(g.cargo,70))objects++}
  for(const z of g.foes)if(visible(z,(enemies[z.type]?.size||92)/2))zombies++;
  return {objects,total,zombies,foes:g.foes.length,players:g.players.length,
    particles:effects.parts.length+effects.spray.length,stains:effects.pools.length,fx:g.fx.length};
}

export class FrameMonitor {
  constructor(remote=false){
    this.remote=remote;
    this.queue=[];this.history=[];
    this.reset();
  }
  reset(){
    this.times=[];this.draw=[];this.scenes=[];
    this.spikes=[];this.spikeCount=this.warm=this.rejected=0;
    this.rtts=[];this.variation=[];this.gaps=[];this.decode=[];this.server=[];
    this.up=this.down=this.ws=this.http=this.ram=this.errors=this.stale=0;
    this.duration=this.second=this.count=0;
    this.nextScene=this.updates=0;
    this.split=this.conflict=this.handoff=this.pushes=this.actor=0;
    this.fps=undefined;
  }
  traffic(out,text){
    if(!this.active)return;
    const bytes=/[^\x00-\x7f]/.test(text)?new TextEncoder().encode(text).length:text.length;
    if(out)this.up+=bytes;
    else this.down+=bytes;
  }
  updateGap(now){
    this.updates++;
    if(this.lastUpdate!==undefined)this.gaps.push(now-this.lastUpdate);
    this.lastUpdate=now;
  }
  pushed(now,work){
    if(!this.active||this.pushes>=MONITOR.maxFrames)return;
    this.pushes++;
    this.decode.push(work);
    this.updateGap(now);
  }
  // Pair network and server costs on the same sequence, even across a WS retry.
  slow(ms,seq,mode,data={},apply=0,gap=-1){
    if(!this.active||!this.remote||!Number.isFinite(ms)||ms<=MONITOR.spikeMs)return;
    const t=data.timing||{};
    const duration=x=>Number.isFinite(x)?round(Math.min(120000,Math.max(-1,x))):-1;
    const point=[seq,duration(ms),mode,duration(data.serverMs),
      ...['verify','wait','read','claim','journal'].map(k=>duration(t[k])),
      t.warm||0,data.reason||0,duration(data.parseMs),duration(apply),duration(gap),
      duration(this.duration),Number(!!data.actor)];
    this.lastSpike=point;
    this.spikeCount++;
    if(this.spikes.length<MONITOR.spikeLimit)this.spikes.push(point);
  }
  reply(ms,socket,memory,serverMs,work,updated,now,reason,actor,seq,detail){
    if(!this.active||this.rtts.length>=MONITOR.maxFrames)return;
    if(detail?.timing?.warm===1&&memory)this.warm++;
    if(detail?.timing?.warm===2)this.rejected++;
    const gap=updated&&this.lastUpdate!==undefined?now-this.lastUpdate:-1;
    this.slow(ms,seq??0,socket?(memory?2:1):0,detail??{serverMs,reason,actor},work-(detail?.parseMs||0),gap);
    if(this.lastPing!==undefined)this.variation.push(Math.abs(ms-this.lastPing));
    this.lastPing=ms;
    this.rtts.push(ms);
    if(socket)this.ws++;
    else this.http++;
    if(memory)this.ram++;
    if(actor)this.actor++;
    if(reason===1)this.split++;
    if(reason===2)this.conflict++;
    if(reason===3)this.handoff++;
    if(Number.isFinite(serverMs))this.server.push(serverMs);
    this.decode.push(work);
    if(updated)this.updateGap(now);
  }
  frame(now,drawMs,scene,light){
    const g=scene.g;
    const dt=now-(this.last??now);
    this.last=now;this.active=true;
    if(dt<=0)return;
    if(this.times.length&&(this.wave!==g.wave||this.cycle!==g.cycle))this.flush();
    this.clientTick=Math.round(g.clock*GAME.hz);
    this.wave=g.wave;this.cycle=g.cycle;this.light=Number(light);
    this.times.push(dt);this.draw.push(drawMs);
    this.duration+=dt;this.second+=dt;this.count++;
    if(this.duration>=this.nextScene){
      this.scenes.push(sceneLoad(scene));
      this.nextScene=this.duration+MONITOR.sceneMs;
    }
    const refresh=this.second>=1000;
    if(refresh){
      this.fps=round(this.count*1000/this.second);
      this.second=this.count=0;
    }
    if(this.duration>=MONITOR.windowMs||this.times.length>=MONITOR.maxFrames)this.flush();
    else if(refresh&&this.show)this.latest=this.snapshot();
    return refresh;
  }
  snapshot(){
    const t=sorted(this.times),n=t.length;
    if(!n)return;
    const slow=t.slice(-Math.ceil(n/100)),avg=round(n*1000/this.duration);
    const m={clientTick:this.clientTick,wave:this.wave,cycle:this.cycle,light:this.light,frames:n,ms:round(this.duration),
      fps:this.fps??avg,avg,min:round(1000/t[n-1]),low:round(1000*slow.length/sum(slow)),
      frame:mean(t),frame95:round(t[Math.ceil(n*.95)-1]),worst:round(t[n-1]),
      stalls:t.filter(x=>x>=50).length,draw:mean(this.draw),draw95:round(p95(this.draw))};
    for(const k of Object.keys(this.scenes[0])){
      const values=this.scenes.map(s=>s[k]);
      m[k]=mean(values);m[k+'Max']=peak(values);
    }
    if(this.remote)Object.assign(m,{spikeCount:this.spikeCount,spikes:this.spikes.length?this.spikes:undefined,
      warm:this.warm,rejected:this.rejected,up:this.up,down:this.down,ws:this.ws,http:this.http,ram:this.ram,
      split:this.split,conflict:this.conflict,handoff:this.handoff,pushes:this.pushes,actor:this.actor,
      errors:this.errors,stale:this.stale,rtt:mean(this.rtts),rttMax:peak(this.rtts),jitter:mean(this.variation),
      gap:mean(this.gaps),gapMax:peak(this.gaps),updates:this.updates,
      decode:mean(this.decode),decodeMax:peak(this.decode),server:mean(this.server),serverMax:peak(this.server)});
    return m;
  }
  flush(){
    const m=this.snapshot();
    if(!m)return;
    this.latest=m;
    if(this.remote){
      this.queue.push(m);
      if(this.queue.length>MONITOR.maxPending)this.queue.shift();
    }else{
      this.history.push(m);
      if(this.history.length>MONITOR.localRows)this.history.shift();
      try{localStorage.setItem('infection-performance',JSON.stringify(this.history))}catch{}
    }
    this.reset();
  }
  suspend(){
    this.flush();this.reset();this.active=false;
    this.last=this.lastPing=this.lastUpdate=this.fps=undefined;
  }
  take(){
    if(!this.queue.length||this.sending)return;
    return this.sending=this.queue[0];
  }
  done(m,ok){
    if(!m||m!==this.sending)return;
    if(ok&&this.queue[0]===m)this.queue.shift();
    this.sending=null;
  }
  label(){
    const m=this.latest;
    if(!m)return 'FPS · замер…';
    const num=x=>x===undefined?'—':Math.round(x);
    const lines=['FPS '+num(m.fps)+'  ср '+num(m.avg)+'  мин '+num(m.min)+'  1% '+num(m.low),
      'Кадр '+m.frame+'  рис. '+m.draw+' мс',
      'Зомби '+num(m.zombies)+'/'+num(m.foes)+'  объекты '+num(m.objects)+'/'+num(m.total),
      'Частицы '+num(m.particles)+'  пятна '+num(m.stains)];
    if(this.remote)lines.push('Пинг '+num(m.rtt)+'  джиттер '+num(m.jitter)+' мс',
      '↓'+num(m.down/m.ms)+'  ↑'+num(m.up/m.ms)+' КБ/с  разбор '+(m.decode??'—')+' мс');
    if(this.remote)lines.push((m.actor?'Арена · ':'')+'RAM '+num(m.ram)+'  D1 '+num(m.ws-m.ram)+'  HTTP '+num(m.http));
    if(this.remote){
      lines.push('Пик '+num(m.rttMax)+' мс  >'+MONITOR.spikeMs+' мс × '+num(m.spikeCount));
      const s=this.lastSpike;
      if(s){
        const mode=['HTTP','D1','RAM','Обрыв WS','Сбой HTTP','Поздний WS','Поздний HTTP'][s[2]];
        lines.push('Последний №'+s[0]+' · '+mode+' '+num(s[1])+' мс',
          'Сервер '+(s[3]<0?'—':num(s[3]))+'  очередь '+(s[5]<0?'—':num(s[5]))+' мс');
        if(s[6]>=0||s[7]>=0||s[8]>=0){
          const cost=i=>s[i]<0?'—':num(s[i]);
          lines.push('Чтение '+cost(6)+'  захват '+cost(7)+'  журнал '+cost(8)+' мс');
        }
      }
    }
    return lines.join('\n');
  }
}
