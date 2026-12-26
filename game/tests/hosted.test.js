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
