import { juggernaut,startKit } from '../src/config/classes.js';
import { nickname,skinId } from '../src/config/skins.js';
import { MatchLog } from './MatchLog.js';
import { highlands } from '../src/world/Region.js';
import { Interest } from './Interest.js';
import { COOP,NET,REGION_NET,regionCode } from '../src/config/coop.js';
import { command,PROTOCOL,snapshot } from '../src/network/protocol.js';
import { expedition } from '../src/world/expedition.js';
import { Survival } from '../src/simulation/Survival.js';
import { LIFE } from '../src/config/survival.js';
import { Match } from '../src/simulation/Match.js';

function randomHex(bytes){
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}

export function newRegionCode(long=false){return (long?'S':'R')+randomHex(3).slice(0,5).toUpperCase()}
// Private codes are hexadecimal. Public identifiers never appear in the code lobby.
export function isPublic(code){return typeof code==='string'&&code.startsWith('Q')}
export function timeoutFor(code){return isPublic(code)?NET.publicDisconnectMs:NET.disconnectMs}
export function profileKey(value){
  if(typeof value==='string'&&value.length===NET.tokenBytes*2&&/^[0-9a-f]+$/.test(value))return value;
  return null;
}
export function freeArena(taken){
  for(let n=1;n<=NET.rooms;n++){
    const code='Q'+String(n).padStart(NET.codeLength-1,'0');
    if(!taken.has(code))return code;
  }
  throw Error('Все арены заняты. Попробуй чуть позже');
}
export function publicArena(code,layout=expedition()){
  const room=new Room(code,layout,1);
  room.started=true;
  return room;
}

function playerName(value,id,others){
  const base=nickname(value)||'Игрок '+id;
  const taken=new Set(others.map(p=>p.name.toLowerCase()));
  let name=base;
  for(let n=2;taken.has(name.toLowerCase());n++)name=base.slice(0,COOP.nickLength-1-String(n).length)+' '+n;
  return name;
}

export class Peer {
  constructor(player,now){
    this.player=player;
    this.token=randomHex(NET.tokenBytes);
    this.events=[];
    this.lastSeen=now;
    this.seq=this.ack=0;
  }
  accept(input,now){
    if(input?.version!==PROTOCOL||!Number.isSafeInteger(input.seq)||input.seq<=this.seq)
      throw Error('Устаревшая команда');
    const next=command(input.seq,input);
    this.seq=next.seq;
    this.swap ||= next.swap;
    this.tap ||= next.trigger;
    if(next.task&&!this.task){
      this.task=next.task;
      if(next.task.startsWith('build.'))this.placement={angle:next.angle,distance:next.distance};
    }
    this.input=next;
    this.lastSeen=now;
  }
  consume(now){
    if(!this.input||now-this.lastSeen>NET.idleMs){
      this.task=this.placement=undefined;
      this.swap=this.tap=false;
      return;
    }
    const input={...this.input,...this.placement,task:this.task,swap:this.swap,trigger:this.tap||this.input.trigger};
    this.swap=this.tap=false;
    this.task=this.placement=undefined;
    this.ack=input.seq;
    return input;
  }
}

export class Room {
  constructor(code,layout,first,saved){
    this.code=code;
    this.game=new Match(layout,crypto.getRandomValues(new Uint32Array(1))[0],first);
    this.log=new MatchLog();
    this.peers=new Map();
    this.started=false;
    if(regionCode(code)&&code.startsWith('S')){
      new Survival(this.game,saved?.world);
      this.characters=new Map(saved?.characters||[]);
      this.started=true;
      if(saved)this.game.players=[];
    }
    if(regionCode(code))this.interest=new Interest(this);
  }
  saveWorld(){
    const characters=new Map(this.characters);
    for(const peer of this.peers.values())characters.set(peer.profile,peer.player);
    return {world:this.game.survival.save(),characters:[...characters]};
  }
  previous(key){
    return key&&[...this.peers.values()].find(peer=>peer.profile===key);
  }
  join(now,name,key=null,skin){
    if(this.game.over)throw Error('Матч окончен');
    if(this.characters&&!key)throw Error('Для сохранения нужен профиль устройства');
    if(this.characters&&!this.characters.has(key)&&this.characters.size>=LIFE.maxProfiles)throw Error('Мир заполнен');
    const previous=this.previous(key);
    if(!previous&&!this.interest&&!isPublic(this.code)&&this.peers.size>=COOP.privateCapacity)throw Error('В комнате уже четыре игрока');
    if(!previous&&this.peers.size>=(this.interest?REGION_NET.capacity:COOP.capacity))throw Error('Арена заполнена');
    let id=1;
    while(this.game.players.some(p=>p.id===id))id++;
    // Rotate the connection token. Delayed leave/poll from the old page cannot touch this player.
    const p=previous?previous.player:this.peers.size||!this.game.p?this.game.addPlayer(id):this.game.p;
    if(previous)this.peers.delete(previous.token);
    id=p.id;
    const next=skinId(skin??(previous?p.skin:0));
    // Rejoining can change a colour but never reset HP or switch class.
    if(!previous||juggernaut(p)===juggernaut({skin:next}))p.skin=next;
    if(!previous&&juggernaut(p))startKit(p);
    if(this.characters&&!previous){
      this.game.survival.enter(p,this.characters.get(key));
      this.game.follow();
      this.characters.set(key,p);
    }
    p.name=playerName(name,id,this.game.players.filter(a=>a!==p));
    const peer=new Peer(p,now);
    if(key)peer.profile=key;
    this.peers.set(peer.token,peer);
    this.interest?.invalidate();
    this.log.add(this.game,previous?'resume':'join',p,{id,hp:p.hp});
    if(this.peers.size>=2)this.started=true;
    return {code:this.code,token:peer.token,id:p.id,layout:this.game.arena.layout,...this.state(peer)};
  }
  state(peer){
    if(!this.started)return {waiting:true};
    if(this.interest)return {packet:this.interest.packet(peer)};
    const packet=snapshot(this.game,peer.ack);
    for(const member of this.peers.values()){
      if(peer.lastSeen-member.lastSeen>NET.awayMs)
        packet.players.find(p=>p.id===member.player.id).away=true;
    }
    packet.events=peer.events;
    peer.events=[];
    return {packet};
  }
  leave(peer,now=peer.lastSeen,why='leave',client){
    this.log.departure(this,peer,now,why,client);
    this.peers.delete(peer.token);
    this.interest?.invalidate();
    this.game.players=this.game.players.filter(a=>a!==peer.player);
    this.game.follow();
    if(this.game.over)this.log.finish(this,now,this.peers.size?'last_alive_'+why:'empty_'+why);
  }
  step(now){
    const inputs={};
    for(const peer of this.peers.values()){
      if(now-peer.lastSeen>timeoutFor(this.code))this.leave(peer,now,'timeout');
      else inputs[peer.player.id]=peer.consume(now);
    }
    if(!this.started||this.game.over||!this.peers.size)return;
    const down=this.game.players.some(p=>!p.hp)?this.game.players.filter(p=>!p.hp):null;
    const events=this.game.stepTeam(inputs);
    this.log.step(this,now,events,down);
    for(const peer of this.peers.values()){
      if(now-peer.lastSeen>NET.awayMs){peer.events=[];continue}
      if(this.interest){
        for(const e of events)if(this.interest.visible(peer.player,e))peer.events.push(e);
      }else peer.events.push(...events);
      if(peer.events.length>NET.eventLimit)peer.events.splice(0,peer.events.length-NET.eventLimit);
    }
  }
}

export class Rooms {
  constructor(){this.list=new Map()}
  quick(now,name,key,skin,zone){
    const layout=expedition(zone);
    if(key)for(const room of this.list.values()){
      if(isPublic(room.code)&&room.game.arena.layout.name===layout.name&&!room.game.over&&room.previous(key))return room.join(now,name,key,skin);
    }
    for(const room of this.list.values()){
      if(isPublic(room.code)&&room.game.arena.layout.name===layout.name&&!room.game.over&&room.peers.size<COOP.capacity)return room.join(now,name,key,skin);
    }
    if(this.list.size>=NET.rooms)throw Error('Все арены заняты. Попробуй чуть позже');
    const room=publicArena(freeArena(this.list),layout);
    this.list.set(room.code,room);
    return room.join(now,name,key,skin);
  }
  region(code,data,now){
    if(data?.version!==PROTOCOL)throw Error('Обновите страницу игры');
    if(!regionCode(code)||this.list.has(code))throw Error('Код уже занят. Создайте комнату ещё раз');
    if(this.list.size>=NET.rooms)throw Error('Сервер заполнен');
    const room=new Room(code,highlands(REGION_NET.size),1);
    const seat=room.join(now,data.name,profileKey(data.profile),data.skin);
    this.list.set(code,room);
    return seat;
  }
  handle(data,now){
    if(data?.version!==PROTOCOL)throw Error('Обновите страницу игры');
    const {action,layout,first,token,input,name,skin}=data;
    const key=profileKey(data.profile);
    if(action==='region'||action==='survival')return this.region(newRegionCode(action==='survival'),data,now);
    if(action==='quick')return this.quick(now,name,key,skin,data.zone);
    if(action==='create'){
      if(this.list.size>=NET.rooms)throw Error('Сервер заполнен');
      let code;
      do{code=randomHex(NET.codeLength).slice(0,NET.codeLength).toUpperCase()}while(this.list.has(code));
      const room=new Room(code,layout,Number.isInteger(first)?first:1);
      this.list.set(code,room);
      return room.join(now,name,key,skin);
    }
    const room=this.list.get(data.code);
    if(!room)throw Error('Комната не найдена. Проверьте код и адрес сервера');
    if(action==='join'){
      if(isPublic(room.code))throw Error('Для общей арены нажми «Играть онлайн»');
      return room.join(now,name,key,skin);
    }
    const peer=room.peers.get(token);
    if(!peer)throw Error('Подключение завершено');
    if(action==='leave'){
      room.leave(peer,now,'leave',data.observation);
      if(!room.peers.size&&!room.characters)this.list.delete(room.code);
      return {};
    }
    if(action!=='poll')throw Error('Неизвестный запрос');
    peer.accept(input,now);
    return room.state(peer);
  }
  tick(now){
    for(const room of this.list.values()){
      room.step(now);
      if(!room.peers.size&&!room.characters)this.list.delete(room.code);
    }
  }
}
