import { place } from '../config/places.js';
import { RemoteSession } from '../network/RemoteSession.js';
import { NET } from '../config/coop.js';
import { $ } from '../editor/Palette.js';

// A public arena has one seat per browser profile. A private room can be played
// from separate tabs. No identifier is sent until the user chooses online play.
function seatKey(shared,long=false){
  const fresh=()=>Array.from(crypto.getRandomValues(new Uint8Array(NET.tokenBytes)),
    byte=>byte.toString(16).padStart(2,'0')).join('');
  for(const scope of shared?['localStorage','sessionStorage']:['sessionStorage']){
    try{
      const storage=globalThis[scope],key=long?'infectionSurvivorSeat':shared?'infectionArenaSeat':'infectionRoomSeat';
      let saved;
      try{saved=JSON.parse(storage.getItem(key))}catch{}
      if(!saved||(!long&&!(saved.until>Date.now()))||typeof saved.value!=='string'){
        saved={value:fresh(),until:Date.now()+NET.profileLifetime};
        storage.setItem(key,JSON.stringify(saved));
      }
      return saved.value;
    }catch{}
  }
  return fresh();
}

export class Lobby {
  constructor(app){
    this.app=app;
    this.online=['http:','https:'].includes(globalThis.location?.protocol);
    $('#quick').onclick=()=>this.quick();
    $('#coopOpen').onclick=()=>this.open();
    $('#coopBack').onclick=()=>this.cancel();
    $('#couch').onclick=()=>this.app.start(undefined,undefined,true);
    const region=$('#regionHost');
    if(region)region.onclick=()=>{
      $('#coopMap').textContent='Северный рубеж · 8 × 8 км · до 100 игроков';
      this.connect({action:'region'});
    };
    $('#host').onclick=()=>this.connect({action:'create',layout:this.map,first:this.wave});
    $('#join').onclick=()=>{
      const code=$('#roomCode').value.trim().toUpperCase();
      if(code.length!==NET.codeLength){this.status('Введите код из шести знаков');return}
      this.connect({action:'join',code});
    };
  }
  status(text){$('#coopStatus').textContent=text}
  quick(){
    if(!this.online||this.pending)return;
    this.open();
    $('#coopTitle').textContent='ОБЩАЯ АРЕНА';
    const zone=place($('#mapSelect').value);
    $('#coopMap').textContent=(zone?.name||'Stick City')+' · до 6 игроков';
    return this.connect({action:'quick',zone:zone?.id});
  }
  open(){
    $('#coopTitle').textContent='КООПЕРАТИВ';
    this.app.mode='lobby';this.app.clearInput();
    this.map=this.app.store.get($('#mapSelect').value);
    this.wave=Number($('#startWave').value);
    $('section').hidden=true;$('#coop').hidden=false;
    const online=this.online;
    $('#roomControls').hidden=!online;
    $('#offlineHelp').hidden=online;
    $('#coopChoices').hidden=false;
    $('#coopMap').textContent=this.map.name+'   ·   Волна '+this.wave;
    this.status('');
  }
  cancel(){
    if(this.app.mode!=='lobby')return;
    clearTimeout(this.timer);
    this.pending?.close();this.pending=null;
    this.app.mode='menu';
    $('#coop').hidden=true;$('section').hidden=false;
  }
  async connect(options){
    if(this.pending)return;
    this.app.audio.audioStart();
    const session=this.pending=new RemoteSession();
    $('#coopChoices').hidden=true;
    this.status(options.action==='quick'?'Ищем свободное место…':'Подключение…');
    try{
      if(this.app.wardrobe.ready)await this.app.wardrobe.ready;
      if(this.pending!==session)return;
      const name=$('#nickname').value.trim();
      this.app.wardrobe.rememberGuest(name);
      const long=options.action==='survival'||options.code?.startsWith('S');
      const shared=options.action==='quick'||long;
      const profile=shared&&globalThis.navigator?.locks?
        await navigator.locks.request('infection-arena-seat',()=>seatKey(true,long)):seatKey(shared,long);
      if(this.pending!==session)return;
      await session.connect({...options,name,profile,skin:this.app.wardrobe.skin});
      if(this.pending!==session)return;
      if(long)try{localStorage.setItem('infectionLastWorld',session.code)}catch{}
      this.watch(session);
    }catch(error){this.failed(session,error)}
  }
  failed(session,error){
    if(this.pending!==session)return;
    session.close();this.pending=null;
    if(session.publicMatch)this.cancel();
    else $('#coopChoices').hidden=false;
    if(session.publicMatch)$('#result').textContent=error.message;
    else this.status(error.message);
  }
  watch(session){
    if(this.pending!==session)return;
    if(session.frame()){
      this.pending=null;
      this.app.online(session);return;
    }
    this.status('Код комнаты  '+session.code+'\nОтправьте другу адрес сервера и код.\nМатч начнётся, когда друг войдёт.');
    this.timer=setTimeout(async()=>{
      try{await session.poll();this.watch(session)}
      catch(error){this.failed(session,error)}
    },NET.lobbyMs);
  }
}
