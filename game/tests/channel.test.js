import test from 'node:test';
import assert from 'node:assert/strict';
import { channel } from '../server/Channel.js';
import { Delta } from '../src/network/Delta.js';
import { Rooms } from '../server/Rooms.js';
import { command,PROTOCOL } from '../src/network/protocol.js';

test('ordered deltas preserve the authoritative baseline across prediction and event removal',()=>{
  const send=new Delta(),recv=new Delta();
  const packet={tick:1,players:[{x:2}],events:[{kind:'blood'}],frame:{loot:[1],score:1}};
  const first=recv.decode(send.encode(packet));
  first.players[0].x=100;
  const next={...packet,tick:2,events:[],frame:{...packet.frame,score:2}};
  const encoded=send.encode(next);
  assert(!encoded.changes.players&&!encoded.changes.frame.loot);
  assert.deepEqual(recv.decode(encoded),next);
  assert.throws(()=>new Delta().decode(encoded));
});

test('stream uses the existing seat and only accepts increasing inputs',async()=>{
  const rooms=new Rooms(),a=rooms.handle({version:PROTOCOL,action:'quick'},Date.now());
  const sent=[],events={};
  let closed=false;
  channel({addEventListener:(k,cb)=>events[k]=cb,send:s=>sent.push(JSON.parse(s)),close:()=>closed=true},rooms);
  const post=body=>events.message({data:JSON.stringify(body)});
  await post({code:a.code,token:a.token,version:PROTOCOL,stream:1,input:command(1)});
  rooms.tick(Date.now()+20);
  await post({input:command(2,{dx:1})});
  assert.equal(sent[0].packet.players.length,1);
  assert.equal(sent[1].base,0);
  assert(!JSON.stringify(sent).includes(a.token));
  await post({input:command(2)});
  assert(closed);
});
