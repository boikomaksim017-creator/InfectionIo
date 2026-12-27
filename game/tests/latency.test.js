import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RemoteSession } from '../src/network/RemoteSession.js';
import { Motion } from '../src/network/Motion.js';
import { FrameMonitor } from '../src/client/Performance.js';
import { MONITOR,NET } from '../src/config/coop.js';
import { PROTOCOL,command } from '../src/network/protocol.js';
import { Timing,slowLog } from '../server/Timing.js';
import { Realtime } from '../server/Realtime.js';
import { HostedRooms } from '../server/HostedRooms.js';
import { configFor,reportQuery } from '../tools/cloudflare.mjs';
import { database } from '../ci/database.js';

test('updater only targets the existing matching D1 and leaves the original config intact',()=>{
  const model=JSON.parse(readFileSync(new URL('../wrangler.arena.example.jsonc',import.meta.url)));
  const uuid='00000000-0000-0000-0000-000000000001';
  const db={name:'infection-io',uuid};
  const conf=configFor(model,[db]);
  assert.equal(conf.d1_databases[0].database_id,uuid);
  assert.notEqual(model.d1_databases[0].database_id,uuid);
  assert.throws(()=>configFor(model,[]));
  assert.throws(()=>configFor(model,[db,db]));
  assert.throws(()=>configFor(model,[db],model));
  assert.deepEqual(configFor(model,[db],conf),conf);
  assert.throws(()=>reportQuery('untrusted'));
  assert.match(reportQuery('summary'),/^SELECT/);
  assert.match(reportQuery('spikes'),/^WITH/);
});

const sql={skip:Number(process.versions.node.split('.')[0])<22};
const quick={version:PROTOCOL,action:'quick'};
const input=(a,i)=>({version:PROTOCOL,action:'poll',code:a.code,token:a.token,input:command(i),since:0});
function fixture(db){
  const rt=new Realtime(),jobs=[];
  const service=new HostedRooms(db,{}, {waitUntil:p=>jobs.push(p)});
  service.onAdmission=(route,{key,state})=>rt.prepare(route,key,state,{});
  return {rt,service,drain:async()=>Promise.all(jobs.splice(0))};
}

test('dedicated arena can accept first input before second socket with no extra snapshot read',sql,async()=>{
  const db=await database();
  try{
    const {service,rt,drain}=fixture(db),now=Date.now();
    const a=await service.handle(quick,now),b=await service.handle(quick,now+1);
    await drain();
    assert(rt.known(a.reportId,a,now+2));
    assert(!rt.known('OTHER',a,now+2));
    assert(!rt.known(a.reportId,{...a,token:'0'.repeat(48)},now+2));
    assert(!JSON.stringify(a).includes(b.token));
    service.read=()=>assert.fail('preparation was ignored');
    const timer=new Timing();
    const first=await rt.handle(service,input(a,1),now+2,timer,a.reportId);
    assert(first.memory);
    assert.equal(first.packet.players.length,2);
    assert.equal(timer.parts.warm,1);assert(timer.parts.claim>=0);
    const next=new Timing();
    assert((await rt.handle(service,input(b,1),now+25,next,b.reportId)).memory);
    assert.deepEqual(next.parts,{});
    await rt.disconnect(service,b);
    await drain();
    assert(rt.retry.get(a.code)<=Date.now()+NET.actorRetryMs);
  }finally{db.close()}
});

test('outdated preparation cannot overwrite queued commands or a rotating seat',sql,async()=>{
  const db=await database();
  try{
    const {service,rt,drain}=fixture(db),now=Date.now();
    const a=await service.handle({...quick,profile:'a'.repeat(48)},now);
    await drain();
    const saved=rt.warm;
    const http=new HostedRooms(db,{}, {waitUntil(){}});
    await http.handle(input(a,1),now+2);
    const timer=new Timing();
    const r=await rt.handle(service,input(a,2),now+4,timer,a.reportId);
    assert.equal(timer.parts.warm,2);
    assert(timer.parts.journal>=0);
    assert(!r.memory);assert(!rt.active.size);
    await drain();
    const taken=await service.handle({...quick,profile:'a'.repeat(48)},now+25);
    await drain();
    assert.notEqual(taken.token,a.token);
    rt.warm=saved;
    await assert.rejects(rt.handle(service,input(a,3),now+30,new Timing(),a.reportId));
    assert(!rt.active.size);
    assert((await service.read(a.code,now+40)).room.peers.has(taken.token));
  }finally{db.close()}
});

test('a disconnect between failed journal append and status read retries one fresh sequence only',sql,async()=>{
  const db=await database();
  try{
    const service=new HostedRooms(db),now=Date.now(),rt=new Realtime();
    const a=await service.handle(quick,now);
    assert((await rt.handle(service,input(a,1),now+1)).memory);
    let writes=0;
    const wrapped={prepare(query){
      const stmt=db.prepare(query);
      if(!query.includes('RETURNING generation,revision'))return stmt;
      return {bind(...args){
        const op=stmt.bind(...args);
        return {async first(){
          const result=await op.first();
          if(++writes===1){
            assert(!result);
            await rt.disconnect(service,a);
          }
          return result;
        }};
      }};
    }};
    const fallback=new HostedRooms(wrapped);
    assert((await fallback.handle(input(a,2),now+25)).packet);
    assert.equal(writes,2);
    await assert.rejects(fallback.handle(input(a,2),now+35),/Устаревшая команда/);
    assert.equal(writes,3);
    const live=await service.read(a.code,now+50);
    assert.equal(live.room.peers.get(a.token).seq,2);
  }finally{db.close()}
});

test('an expired or unavailable preparation falls back to authoritative D1',sql,async()=>{
  const db=await database();
  try{
    const {service,rt,drain}=fixture(db),now=Date.now();
    const a=await service.handle(quick,now);await drain();
    rt.warm.expires=0;
    const timer=new Timing();
    const result=await rt.handle(service,input(a,1),now+20,timer,a.reportId);
    assert(result.memory);assert(timer.parts.read>=0);assert.equal(timer.parts.warm,undefined);
    await rt.disconnect(service,a);await drain();
  }finally{db.close()}
});

test('slow reply has only its own server stages, decode time and preceding gap',()=>{
  const m=new FrameMonitor(true);m.active=true;
  m.reply(100,true,true,96,1,true,1,undefined,true,1,{serverMs:96});
  m.reply(410,true,true,0,2,true,371,undefined,true,2,{serverMs:0,parseMs:1,actor:true});
  m.reply(201.3,true,false,167,1,true,555,2,true,3,
    {serverMs:167,parseMs:.5,reason:2,actor:true,timing:{wait:5,read:12,claim:50,journal:100,warm:2}});
  assert.equal(m.spikeCount,2);
  assert.deepEqual(m.spikes[0],[2,410,2,0,-1,-1,-1,-1,-1,0,0,1,1,370,0,1]);
  assert.deepEqual(m.spikes[1],[3,201.3,1,167,-1,5,12,50,100,2,2,.5,.5,184,0,1]);
  m.latest={spikeCount:2,rttMax:410};
  assert.match(m.label(),/Последний №3 · D1 201 мс/);
  assert.match(m.label(),/Сервер 167/);
  for(let i=0;i<500;i++)m.slow(101,i+4,3);
  assert.equal(m.spikes.length,MONITOR.spikeLimit);
  assert.equal(m.spikeCount,502);
  assert(JSON.stringify({...input({code:'ABCDEF',token:'1'.repeat(48)},5),perf:{spikes:m.spikes}}).length<NET.telemetryBytes);
  m.reset();assert.equal(m.spikes.length,0);
});

test('a later HTTP acknowledgement does not inherit timing from a lost socket attempt',async()=>{
  const s=new RemoteSession(),m=s.metrics=new FrameMonitor(true);
  s.decoder={tick:1};m.active=true;
  const calls=[];
  m.slow=(ms,seq,mode)=>calls.push([seq,mode]);
  s.channel={ready:true,send:()=>Promise.reject(Object.assign(Error('closed'),{fallback:true}))};
  s.request=async()=>({serverMs:7});
  await s.poll();
  assert.deepEqual(calls,[[1,3],[1,0]]);
  assert.equal(m.http,1);assert.equal(m.errors,1);
});

test('operator logs omit credentials, rate limit bursts, and retain server timing',()=>{
  const rows=[],log=slowLog('123456780053',x=>rows.push(JSON.parse(x)));
  log({serverMs:100},1,'ram');
  log({serverMs:167,timing:{claim:145}},2,'ram');
  log({serverMs:200},3,'journal');
  assert.deepEqual(rows,[{event:'arena.slow',game:'0053',seq:2,mode:'ram',reason:0,
    serverMs:167,timing:{claim:145},skipped:0}]);
});

test('D1 preserves bounded spike rows without raw fields and the operator query reads them',sql,async()=>{
  const db=await database();
  try{
    const service=new HostedRooms(db),now=Date.now();
    const a=await service.handle(quick,now);await service.handle(quick,now+1);
    const point=[8,201.3,1,167,0,5,12,50,100,2,2,0.5,0.5,184,3700,1];
    await service.handle({...input(a,1),perf:{clientTick:2,frames:300,ms:5000,avg:60,spikeCount:1,
      spikes:[point,[...point,a.token],[...point.slice(0,15),'secret'],null,{},point.map(()=>-1)]}},now+5);
    const row=await db.prepare('SELECT metrics FROM match_performance').bind().first();
    assert.deepEqual(JSON.parse(row.metrics).spikes,[point]);
    const query=reportQuery('spikes');
    const report=await db.prepare(query).bind().first();
    const summary=await db.prepare(reportQuery('summary')).bind().first();
    assert.equal(summary.slow,1);
    assert.equal(report.seq,8);assert.equal(report.ms,201.3);assert.equal(report.srv,167);
    assert.equal(report.path,'D1');assert.equal(report.claim_ms,50);
  }finally{db.close()}
});

test('remote smoothing decays, respects collisions and resets on death or changed identity',()=>{
  const motion=new Motion();
  const arena={width:2000,height:1200,solid:()=>false,move(p,x,y){p.x=Math.min(116,p.x+x);p.y+=y}};
  const frame=(clock,x,serial=2)=>{
    const p={serial:1,x:50,y:50,hp:3};
    return {p,players:[p,{x,y:50,hp:3,serial}],foes:[{id:1,x,y:60}],arena,view:{w:100,h:100},clock,activeGun:0};
  };
  motion.accept(frame(1,100),0);
  motion.step(.05,{},1);
  const a=frame(1.05,110);motion.accept(a,1);
  motion.step(.05,{},2);assert.equal(a.players[1].x,110);
  motion.step(.02,{},2);assert(a.players[1].x>110&&a.foes[0].x>110);
  for(let i=0;i<10;i++)motion.step(.04,{},2);
  assert.equal(a.players[1].x,116);assert.equal(a.foes[0].x,116);
  const b=frame(1.55,180,3);motion.accept(b,2);
  assert.equal(b.players[1].x,180);
  assert.equal(motion.correctionMs,NET.lateCorrectionMs);
  const dead=frame(1.6,200);dead.p.hp=0;motion.accept(dead,3);
  assert.equal(motion.blends.length,0);
});
