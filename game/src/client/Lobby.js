import { RemoteSession } from '../network/RemoteSession.js';
import { NET } from '../config/coop.js';
import { $ } from '../editor/Palette.js';

export class Lobby {
  constructor(app){
    this.app=app;
    this.online=['http:','https:'].includes(globalThis.location?.protocol);
    $('#quick').onclick=()=>this.quick();
    $('#coopOpen').onclick=()=>this.open();
    $('#coopBack').onclick=()=>this.cancel();
    $('#couch').onclick=()=>this.app.start(undefined,undefined,true);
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
    $('#coopMap').textContent='Stick City · до 6 игроков';
    return this.connect({action:'quick'});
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
      const name=$('#nickname').value.trim();
      try{localStorage.setItem('infectionName',name)}catch{}
      await session.connect({...options,name});
      if(this.pending!==session)return;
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
