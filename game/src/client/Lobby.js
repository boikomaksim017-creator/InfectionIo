import { RemoteSession } from '../network/RemoteSession.js';
import { NET } from '../config/coop.js';
import { $ } from '../editor/Palette.js';

export class Lobby {
  constructor(app){
    this.app=app;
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
  open(){
    this.app.mode='lobby';this.app.clearInput();
    this.map=this.app.store.get($('#mapSelect').value);
    this.wave=Number($('#startWave').value);
    $('section').hidden=true;$('#coop').hidden=false;
    const online=['http:','https:'].includes(globalThis.location?.protocol);
    $('#roomControls').hidden=!online;
    $('#offlineHelp').hidden=online;
    $('#coopChoices').hidden=false;
    $('#coopMap').textContent=this.map.name+'   ·   Волна '+this.wave;
    this.status('');
  }
  cancel(){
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
    this.status('Подключение…');
    try{
      await session.connect(options);
      if(this.pending!==session)return;
      this.watch(session);
    }catch(error){this.failed(session,error)}
  }
  failed(session,error){
    if(this.pending!==session)return;
    session.close();this.pending=null;
    $('#coopChoices').hidden=false;
    this.status(error.message);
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
