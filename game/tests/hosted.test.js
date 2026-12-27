import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Checkpoint } from '../server/Checkpoint.js';
import { Rooms } from '../server/Rooms.js';
import { HostedRooms } from '../server/HostedRooms.js';
import { PROTOCOL,command,snapshot } from '../src/network/protocol.js';
import { stockCity } from '../src/world/layout.js';
import { NET } from '../src/config/coop.js';
import { database } from '../ci/database.js';

const create={action:'create',version:PROTOCOL,layout:stockCity,first:10};
const join=code=>({version:PROTOCOL,action:'join',code});
const poll=(player,seq,keys={})=>({action:'poll',version:PROTOCOL,code:player.code,token:player.token,input:command(seq,keys)});

test('server checkpoint preserves boss, live players, PRNG, packs and cooldowns across workers',()=>{
  const rooms=new Rooms();
  const a=rooms.handle(create,0),b=rooms.handle(join(a.code),0);
  rooms.handle(poll(a,1,{dx:-1,trigger:true}),1);
  rooms.handle(poll(b,1,{dy:1}),1);
  for(let n=1;n<5;n++)rooms.tick(n*17);
  const old=rooms.list.get(a.code);
  const {room}=Checkpoint.decode(Checkpoint.encode(old,70));
  assert.equal(room.game.foes.find(z=>z.id===room.game.boss.id),room.game.boss);
  assert.equal(room.game.players[1],room.peers.get(b.token).player);
  for(let n=5;n<15;n++){old.step(n*17);room.step(n*17)}
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot(old.game,1))),JSON.parse(JSON.stringify(snapshot(room.game,1))));
  assert.equal(old.game.random(),room.game.random());
});

const sql={skip:Number(process.versions.node.split('.')[0])<22};
test('D1 concurrent updates keep both inputs, room expires and stale packets cannot write',sql,async()=>{
  const DB=await database();
  try{
    const send=(data,now)=>new HostedRooms(DB).handle(data,now);
    const a=await send(create,1);
    const b=await send(join(a.code),2);
    await Promise.all([send(poll(a,1,{dx:-1}),3),send(poll(b,1,{dy:1}),3)]);
    const {packet}=await send(poll(a,2),85);
    assert(packet.players[0].x<b.packet.players[0].x);
    assert(packet.players[1].y>b.packet.players[1].y);
    assert(!JSON.stringify(packet).includes(a.token));
    await assert.rejects(send(poll(a,2),90),/команда/);
    await assert.rejects(send(poll(b,2),NET.disconnectMs+100),/закрыта/);
  }finally{DB.close()}
});
test('packaged Worker serves the release HTML and runs multiplayer on a fresh DB',sql,async t=>{
  const built=new URL('../dist/server/index.js',import.meta.url);
  const {existsSync}=await import('node:fs');
  if(!existsSync(built))return t.skip('Build first with npm run check');
  const app=(await import(built)).default,DB=await database();
  const url='https://game.example';
  const post=body=>app.fetch(new Request(url+'/api',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify(body)}),{DB});
  try{
    const html=await (await app.fetch(new Request(url),{DB})).text();
    const {version}=JSON.parse(readFileSync(new URL('../package.json',import.meta.url)));
    assert.equal(html,readFileSync(new URL('../dist/InfectionIo-'+version+'.html',import.meta.url),'utf8'));
    const a=await (await post(create)).json();
    assert(a.waiting);
    const b=await (await post(join(a.code))).json();
    assert.equal(b.packet.players.length,2);
    assert.equal((await post(poll(a,1))).status,200);
    assert.equal((await post({...poll(b,1),token:'bad'})).status,400);
  }finally{DB.close()}
});

const quick={version:PROTOCOL,action:'quick'};
test('public arenas start solo, preserve live waves, isolate codes and skip finished runs',()=>{
  const rooms=new Rooms();
  const privateGame=rooms.handle(create,0);
  const a=rooms.handle({...quick,layout:{},first:10,code:privateGame.code},1);
  assert.notEqual(a.code,privateGame.code);
  assert.equal(a.packet.players.length,1);
  assert.equal(a.packet.frame.wave,1);
  assert.equal(a.layout.name,stockCity.name);
  assert.throws(()=>rooms.handle(join(a.code),2),/арены/);
  const room=rooms.list.get(a.code);
  room.game.horde.begin();
  rooms.tick(18);
  const b=rooms.handle(quick,19);
  assert.equal(b.code,a.code);
  assert.equal(b.packet.frame.wave,2);
  assert.equal(b.packet.tick,1);
  assert(rooms.handle(poll(privateGame,1),20).waiting);
  for(const p of room.game.players)p.hp=0;
  assert.notEqual(rooms.handle(quick,21).code,a.code);
});

test('D1 concurrent public arrivals share one arena, spill over, refill and expire',sql,async()=>{
  const DB=await database();
  try{
    const send=(data,now)=>new HostedRooms(DB).handle(data,now);
    const privateGame=await send(create,1);
    const arrivals=await Promise.all(Array.from({length:6},()=>send(quick,2)));
    const [a,b]=arrivals;
    assert.equal(new Set(arrivals.map(p=>p.code)).size,1);
    assert.equal(new Set(arrivals.map(p=>p.id)).size,6);
    assert.equal(new Set(arrivals.map(p=>p.token)).size,6);
    assert.notEqual(a.code,privateGame.code);
    assert.equal(a.period,NET.cloudPollMs);
    assert((await send(poll(privateGame,1),3)).waiting);
    await assert.rejects(send(join(a.code),4),/арены/);
    const seventh=await send(quick,5);
    assert.notEqual(seventh.code,a.code);
    assert.equal(seventh.packet.players.length,1);
    await send({version:PROTOCOL,action:'leave',code:a.code,token:a.token},7);
    const replacement=await send(quick,52);
    assert.equal(replacement.code,b.code);
    assert.equal(replacement.packet.players.length,6);
    assert(replacement.packet.tick>0);
    await assert.rejects(send(poll(a,1),53),/завершено/);
    const fresh=await send(quick,NET.disconnectMs+100);
    assert.equal(fresh.packet.players.length,1);
    assert.equal(fresh.packet.tick,0);
    await assert.rejects(send(poll(b,1),NET.disconnectMs+101));
    await assert.rejects(send({...quick,version:PROTOCOL-1},NET.disconnectMs+102),/Обновите/);
  }finally{DB.close()}
});

test('six concurrent shooters on one arena: bounded round trips and advancing simulation',sql,async()=>{
  const db=await database(),geometry={};
  const peers=[],durations=[];
  let calls=0;
  // Simulate 30 ms per database round trip. All six clients contend for the same revision.
  const delayed={prepare(query){
    const stmt=db.prepare(query);
    return {bind(...args){
      const bound=stmt.bind(...args);
      const wait=async method=>{
        calls++;
        await new Promise(resolve=>setTimeout(resolve,30));
        return bound[method]();
      };
      return {first:()=>wait('first'),run:()=>wait('run')};
    }};
  }};
  try{
    for(let i=0;i<6;i++)peers.push(await new HostedRooms(db).handle({...quick,name:'Тест '+i},1));
    const rounds=24;
    let last=0;
    for(let seq=1;seq<=rounds;seq++){
      const frames=await Promise.all(peers.map(async (p,i)=>{
        const before=performance.now();
        const {packet}=await new HostedRooms(delayed,geometry).handle({...poll(p,seq,{
          dx:i%2?1:-1,trigger:true,angle:i
        }),since:last},1+seq*120);
        durations.push(performance.now()-before);
        assert.equal(packet.players.length,6);
        assert(packet.tick>last);
        return packet;
      }));
      last=frames[0].tick;
      assert(frames.every(frame=>frame.tick===last));
      assert(frames.every(frame=>frame.ack>=seq-1));
    }
    durations.sort((a,b)=>a-b);
    const p95=durations[Math.floor(durations.length*.95)];
    console.log('LOAD clients=6 requests='+durations.length+' ticks='+last+' dbCalls='+calls+
      ' p50='+Math.round(durations[durations.length/2])+'ms p95='+Math.round(p95)+'ms');
    assert(calls<=rounds*6*2);
    assert(last>=rounds*.12*59);
    assert(p95<300);
  }finally{db.close()}
});

test('background checkpoints preserve concurrent shots and personal scores after eviction',sql,async()=>{
  const db=await database();
  try{
    const a=await new HostedRooms(db).handle(quick,0);
    const b=await new HostedRooms(db).handle(quick,1);
    const service=new HostedRooms(db);
    const live=await service.read(a.code,1),g=live.room.game;
    const target=g.horde.create('normal',g.p.x+48,g.p.y);
    target.hp=1;g.foes=[target];g.drums=[];g.horde.nextSpawn=60;
    await service.save(live);
    const writes=[],tasks=[];
    const deferred={prepare(query){
      const stmt=db.prepare(query);
      return {bind(...args){
        const bound=stmt.bind(...args);
        return {first:bound.first,run:()=>new Promise(resolve=>writes.push(()=>resolve(bound.run())))};
      }};
    }};
    const send=(data,now)=>new HostedRooms(deferred,{}, {waitUntil:p=>tasks.push(p)}).handle(data,now);
    const first=await send(poll(a,1,{trigger:true,angle:0}),50);
    assert.equal(first.packet.players[0].kills,1);
    assert.equal(writes.length,1);
    await send(poll(b,1,{dy:1}),72);
    await send(poll(a,2),101);
    await assert.rejects(send(poll(a,2),102),/команда/);
    const before=await service.read(a.code,112);
    writes.shift()();await Promise.all(tasks);
    const after=await new HostedRooms(db).read(a.code,112);
    assert.equal(after.consumed,2);
    assert.equal(after.room.game.players[0].kills,1);
    assert.equal(after.room.game.players[0].points,first.packet.players[0].points);
    assert.deepEqual(snapshot(before.room.game,0),snapshot(after.room.game,0));
    assert(after.room.game.players[1].y>b.packet.players[1].y);
  }finally{db.close()}
});

test('three quick retries for one profile keep one avatar, score and inventory, even in a full arena',sql,async()=>{
  const db=await database();
  try{
    const send=(data,now)=>new HostedRooms(db).handle(data,now);
    const profile='b'.repeat(NET.tokenBytes*2);
    const request={...quick,name:'Max',profile};
    const replies=await Promise.all([send(request,1),send(request,1),send(request,1)]);
    assert(replies.every(r=>r.packet.players.length===1&&r.code===replies[0].code));
    const service=new HostedRooms(db);
    const live=await service.read(replies[0].code,2);
    const player=live.room.game.p;
    player.points=150;player.gun=1;player.ammo=50;
    await service.save(live);
    for(let i=0;i<5;i++)await send({...quick,name:'Max'},5+i);
    const overflow=await send(quick,10);
    assert.notEqual(overflow.code,replies[0].code);
    const back=await send(request,20);
    assert.equal(back.code,replies[0].code);
    assert.equal(back.packet.players.length,6);
    assert.equal(back.packet.players.find(p=>p.id===back.id).points,150);
    assert.equal(back.packet.players.find(p=>p.id===back.id).ammo,50);
    assert(!JSON.stringify(back.packet).includes(profile));
    for(const old of replies){
      assert.notEqual(back.token,old.token);
      await assert.rejects(send(poll(old,1),22),/завершено/);
      await assert.rejects(send({version:PROTOCOL,action:'leave',code:old.code,token:old.token},23),/завершено/);
    }
    assert.equal((await send(poll(back,1),100)).packet.players.length,6);
  }finally{db.close()}
});

test('missing clients appear offline before public slots expire, active player stays in game',sql,async()=>{
  const db=await database();
  try{
    const send=(data,now)=>new HostedRooms(db).handle(data,now);
    const a=await send(quick,1),b=await send(quick,2),c=await send(quick,3);
    const first=await send(poll(a,1),NET.awayMs+10);
    assert.deepEqual(first.packet.players.filter(p=>p.away).map(p=>p.id),[b.id,c.id]);
    const second=await send(poll(a,2),NET.publicDisconnectMs+20);
    assert.equal(second.packet.players.length,1);
    assert.equal(second.packet.players[0].id,a.id);
    await assert.rejects(send(poll(b,1),NET.publicDisconnectMs+21),/завершено/);
    const later=await send(quick,NET.publicDisconnectMs+22);
    assert.equal(later.code,a.code);
    assert.equal(later.packet.players.length,2);
  }finally{db.close()}
});
