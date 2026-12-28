import test from 'node:test';
import assert from 'node:assert/strict';
import { Effects } from '../src/render/Effects.js';
import { Rooms } from '../server/Rooms.js';
import { command,PROTOCOL } from '../src/network/protocol.js';
import { Delta } from '../src/network/Delta.js';
import { FrameDecoder } from '../src/network/Frame.js';
import { REGION } from '../src/config/rules.js';

function setup(){
  const rooms=new Rooms();
  const act=data=>rooms.handle({version:PROTOCOL,...data},20);
  const a=act({action:'region',profile:'a'.repeat(48)});
  const room=rooms.list.get(a.code);
  return {a,room,peer:room.peers.get(a.token),g:room.game,act:data=>act({...data,code:a.code})};
}
test('one 8 km region, 100 distinct spawns, full room, rejoin and host departure',()=>{
  const {a,room,act,g,peer}=setup();
  assert.equal(g.arena.width,8000*REGION.metre);
  for(let i=2;i<=100;i++)act({action:'join',name:'test'});
  assert.equal(new Set(g.players.map(p=>p.x+','+p.y)).size,100);
  assert.throws(()=>act({action:'join'}),/заполнена/);
  const again=act({action:'join',profile:'a'.repeat(48)});
  assert.equal(again.id,peer.player.id);
  assert.notEqual(a.token,again.token);
  assert.throws(()=>act({action:'poll',token:a.token,input:command(1)}),/завершено/);
  act({action:'poll',token:again.token,input:command(1)});
  assert.throws(()=>act({action:'poll',token:again.token,input:command(1)}),/Устаревшая/);
  act({action:'leave',token:again.token});
  room.step(40);
  assert.equal(g.players.length,99);
  assert.equal(act({action:'join'}).packet.frame.roster.length,100);
});
test('band cadence, immutable unit deltas, re-entry and local effects',()=>{
  const {room,act,g,peer,a}=setup();
  for(let i=0;i<4;i++)act({action:'join'});
  const [p,...others]=g.players;
  for(const [i,d] of [15,45,75,120].entries())Object.assign(others[i],{x:p.x+d*REGION.metre,y:p.y});
  const far=others[3];
  const location={x:far.x,y:far.y};
  g.loot=[{...location,gun:3,ammo:2}];g.acid=[location];g.fx=[{points:[location]}];
  g.foes=[g.horde.create('normal',far.x,far.y)];
  assert(!room.interest.visible(p,location));
  assert(room.interest.visible(p,{...location,owner:p.serial}));
  const encoder=new Delta(),decoder=new Delta(),view=new FrameDecoder(a.layout);
  function frame(t){
    // Move beyond the admission samples before measuring all three bands.
    g.tick=t+12;
    const packet=room.state(peer).packet;
    const data=decoder.decode(JSON.parse(JSON.stringify(encoder.encode(packet,true))));
    return view.accept(data,a.id);
  }
  const first=frame(0);
  assert.equal(first.roster.length,5);assert.equal(first.players.length,4);
  for(const k of ['loot','acid','fx','foes'])assert.equal(first[k].length,0);
  for(const q of others)q.x+=5;
  for(const t of [1,2,4,12]){
    const f=frame(t);
    for(const [i,step] of [2,4,12].entries()){
      assert.equal(f.players[i+1].x,first.players[i+1].x+(t>=step?5:0));
    }
  }
  others[0].x=far.x;far.x=p.x;
  assert.deepEqual(frame(13).players.map(q=>q.id),[1,3,4,5]);
  assert.equal(first.players[1].x,p.x+15*REGION.metre);
  const z=g.foes[0];
  Object.assign(z,{x:p.x+300,y:p.y});
  const old=frame(16);
  z.x+=12;z.hit=.1;z.hp-=1;z.target={x:7,y:8};p.hp-=6;
  g.fx=[{x:p.x,y:p.y,dx:310,dy:20,total:.09,time:.07,laser:true}];
  peer.events.push({kind:'sound',key:0,owner:p.serial,x:p.x,y:p.y,angle:0,tick:g.tick});
  const next=frame(18);
  assert.equal(next.p.hp,first.p.hp-6);
  assert.equal(next.foes[0].x,old.foes[0].x+12);
  assert.equal(next.foes[0].hp,old.foes[0].hp-1);
  assert.equal(next.foes[0].target.x,7);
  assert.equal(next.fx[0].dx,310);assert(next.fx[0].laser);
  assert.equal(decoder.last.events[0].kind,'sound');
  assert.equal(decoder.last.events[0].owner,p.serial);
  z.target=null;z.hit=0;
  assert(!frame(20).foes[0].target);
});

test('crowd keeps hit callouts for the local victim and shooter only',()=>{
  const effects=new Effects({g:{roster:[],p:{serial:7}}},{arena:{width:100,height:100}});
  const hit={kind:'wound',friendly:true,x:10,y:15,owner:1,serial:3};
  effects.flag(hit);assert.equal(effects.popups.length,0);
  effects.flag({...hit,owner:7});effects.flag({...hit,serial:7});
  assert.equal(effects.popups.length,2);
});
