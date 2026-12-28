import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from '../ci/database.js';
import { worker } from '../server/Worker.js';
import { skins,skinId,outfit,encodeSuit } from '../src/config/skins.js';
import { Rooms } from '../server/Rooms.js';
import { PROTOCOL } from '../src/network/protocol.js';
import { Layout } from '../src/world/layout.js';
import { HostedRooms } from '../server/HostedRooms.js';
import { Checkpoint } from '../server/Checkpoint.js';

const site='https://infection-io-coop.alikemeerkat256.chatgpt.site';
test('site profile is optional, account-bound and never returns identity fields',async()=>{
  const DB=await database(),app=worker('<meta id="identity" content="off">');
  const req=(user,body,origin=site,host=site,path='/profile')=>{
    const headers={'Content-Type':'application/json',Origin:origin};
    if(user){
      headers['oai-authenticated-user-id']=user;
      headers['oai-authenticated-user-email']=user+'@example.invalid';
    }
    return app.fetch(new Request(host+path,{headers,method:body?'PUT':'GET',body:JSON.stringify(body)}),{DB});
  };
  try{
    assert.match(await (await req(null,undefined,site,site,'/')).text(),/content="guest"/);
    assert.match(await (await req('a',undefined,site,site,'/')).text(),/content="member"/);
    assert.equal((await req(null)).status,401);
    const value={name:'  Док!  2 ',skin:2,owner_id:'b'};
    assert.equal((await req(null,value)).status,401);
    assert.equal((await req('a',value,'https://example.invalid')).status,403);
    assert.equal((await req('a',value,site,'https://other.invalid')).status,404);
    assert.equal((await req('a',{...value,skin:99})).status,400);
    assert.equal((await req('a',value)).status,200);
    assert.deepEqual(await (await req('b')).json(),{name:'',skin:0});
    const result=await req('a');
    assert.match(result.headers.get('cache-control'),/no-store/);
    assert.deepEqual(await result.json(),{name:'Док 2',skin:2});
    const update={name:'Эхо',skin:10};
    await req('a',update);
    assert.deepEqual(await (await req('a')).json(),update);
    const custom={...update,skin:encodeSuit({...outfit(4),hair:7,hat:2,accent:11})};
    assert.equal((await req('a',custom)).status,200);
    assert.deepEqual(await (await req('a')).json(),custom);
  }finally{DB.close()}
});
test('costumes persist across respawn and checkpoint, with validated seat changes',()=>{
  for(const id of [null,-1,2.1,{},'5',skins.length])assert.equal(skinId(id),0);
  const rooms=new Rooms(),profile='b'.repeat(48);
  const a=rooms.handle({version:PROTOCOL,action:'create',layout:Layout.empty(),profile,skin:9},0);
  const b=rooms.handle({version:PROTOCOL,action:'join',code:a.code,skin:'9'},0);
  assert.deepEqual(b.packet.players.map(p=>p.skin),[9,0]);
  const room=rooms.list.get(a.code);
  room.game.spawnPlayer(room.game.players[0]);
  const copy=Checkpoint.decode(Checkpoint.encode(room,0),{}).room;
  assert.equal(copy.game.players[0].skin,9);
  const fresh=copy.join(1,'Max',profile,5);
  assert.equal(fresh.id,a.id);assert.equal(fresh.packet.players[0].skin,5);
  assert.equal(fresh.packet.players.length,2);
});
test('two guests in a hosted public arena see the selected costumes',async()=>{
  const db=await database();
  try{
    const service=new HostedRooms(db,{}),t=Date.now();
    const a=await service.handle({version:PROTOCOL,action:'quick',skin:7},t);
    const b=await service.handle({version:PROTOCOL,action:'quick',skin:11},t+20);
    assert.equal(a.code,b.code);
    assert.deepEqual(b.packet.players.map(p=>p.skin),[7,11]);
  }finally{db.close()}
});
