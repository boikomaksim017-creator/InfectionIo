import { Field } from './Field.js';
import { place,places } from '../config/places.js';
import { browse } from './Routes.js';
import { finaleDuration } from '../config/finishes.js';
import { Wardrobe } from './Wardrobe.js';
import { worldControls } from '../render/iso/Projection.js';
import { FrameMonitor } from './Performance.js';
import { Preferences } from './Preferences.js';
import { Display } from './Display.js';
import { Controls } from './Controls.js';
import { Lobby } from './Lobby.js';
import { CouchSession } from '../network/CouchSession.js';
import { Scene } from '../render/Scene.js';
import { LocalSession } from '../network/LocalSession.js';
import { MapStore } from '../editor/Storage.js';
import { Editor } from '../editor/Editor.js';
import { $ } from '../editor/Palette.js';
import { Sound } from '../audio/Sound.js';
import { clamp } from '../core/math.js';

export class GameApp {
  constructor(canvas,sheet,createSession=(...args)=>new LocalSession(...args)){
    this.createSession=createSession;
    this.canvas=canvas;
    this.finale=null;this.mode='menu';this.best=0;this.last=null;
    this.keys=new Set();this.mouse={x:930,y:420,down:false};
    this.store=new MapStore();
    this.audio=new Sound();
    this.editor=new Editor(this,sheet,this.store);
    this.scene=new Scene(canvas,sheet);
    this.panel=$('#perfPanel');
    this.intro=$('#result').innerHTML;
    this.waveNames=Array.from($('#startWave').options,o=>o.textContent);
    this.wardrobe=new Wardrobe(this);
    this.prefs=new Preferences();
    this.controls=new Controls(this);
    $('#iso').addEventListener?.('change',()=>{
      this.clearInput();
      if(this.session&&this.mode!=='editor')this.scene.draw(this.session.frame());
    });
    this.display=new Display(this);
    this.lobby=new Lobby(this);
    this.field=new Field(this);
    const params=new URLSearchParams(globalThis.location?.search);
    this.bind();this.menu(place(params.get('map'))?.id||'');this.soundLabel();
    $('#browse').onclick=()=>browse(this);
    if(params.has('maps'))browse(this);
    if(params.has('region'))this.editor.openRegion(80,true);
    $('#openSkins').disabled=$('#launch').disabled=$('#editMap').disabled=false;
    requestAnimationFrame(now=>this.frame(now));
  }
  clearInput({keepTab=false}={}){
    this.field?.reset(keepTab);
    this.controls.reset();
    this.session?.clearPending?.();
    this.keys.clear();this.showBoard=false;this.mouse.down=this.swap=this.tap=this.swap2=false;
    this.editor.space=false;
  }
  selectMap(id,first=1){
    const select=$('#mapSelect');
    select.replaceChildren(new Option('Stick City',''));
    for(const p of places)select.add(new Option(p.name,p.id));
    for(const [key,map] of this.store.maps)select.add(new Option(map.name,key));
    select.value=place(id)||this.store.maps.has(id)?id:'';
    const zone=place(select.value);
    $('#quickMap').textContent=(zone?.name||'Stick City')+' · до 6 игроков';
    const custom=this.store.maps.has(select.value),rules=this.store.get(select.value).settings;
    if(this.mode==='menu'){
      if(zone)$('#result').textContent=zone.tip;
      else if(custom)$('#result').textContent=this.store.get(select.value).name+'  ·  Волн в цикле — '+rules.waves;
      else $('#result').innerHTML=this.intro;
    }
    $('#deleteMap').hidden=!custom;
    select.style.gridColumn=custom?'2':'2 / 4';
    $('#rules').textContent=custom?'Своя карта · тренировка без рекорда':'Старт со второй волны и дальше — тренировка без рекорда';
    const wave=$('#startWave');
    wave.replaceChildren();
    for(let i=1;i<=rules.waves;i++){
      const label=custom?'Волна '+i+(rules.bossEvery&&i%rules.bossEvery===0?' · Босс':''):this.waveNames[i-1];
      wave.add(new Option(label,String(i)));
    }
    wave.value=String(clamp(Math.trunc(first),1,rules.waves));
  }
  load(id,first,couch=false){
    this.id=id;this.custom=Boolean(id);this.practice=couch||this.store.maps.has(id)||first>1;
    this.recordKey=place(id)?'infectionBest-'+id:'infectionBest';
    try{this.best=Number(localStorage.getItem(this.recordKey))||0}catch{this.best=0}
    const args=[this.store.get(id),Math.floor(Math.random()*2**32),first];
    this.session=couch?new CouchSession(...args):this.createSession(...args);
    this.wardrobe.equip(this.session);
    this.session.metrics=new FrameMonitor();
    this.scene.bind(this.session.frame(),this);
    this.scene.draw();
  }
  online(session){
    this.clearInput();
    this.session=session;this.practice=true;this.custom=true;
    session.metrics=new FrameMonitor(true);
    this.scene.bind(session.frame(),this);
    this.resume();
  }
  menu(id){
    if($('#longPlay'))$('#longPlay').hidden=false;
    this.finale=null;
    this.suspendMonitor();
    this.session?.close?.();
    $('#openSkins').hidden=false;
    $('#onlineBar').hidden=!this.lobby.online;
    $('#coopOpen').hidden=false;$('#coop').hidden=true;
    this.mode='menu';this.clearInput();
    $('#editor').hidden=true;$('section').hidden=false;
    $('#setup').hidden=false;$('#mainMenu').hidden=true;
    $('#result').innerHTML=this.intro;
    $('h1').textContent='INFECTION.IO';$('#launch').textContent=this.lobby.online?'Соло':'Играть';
    $('#editMap').hidden=false;$('#editMap').textContent='Редактор карт';
    this.selectMap(id);this.load($('#mapSelect').value,1);
  }
  start(id=$('#mapSelect').value,first=Number($('#startWave').value),couch=false){
    this.clearInput();
    this.selectMap(id,first);this.audio.audioStart();
    this.load($('#mapSelect').value,Number($('#startWave').value),couch);
    $('#editor').hidden=true;this.resume();
  }
  resume(){
    this.finale=null;
    this.audio.audioStart();this.mode='play';this.last=null;
    $('#touchSettings').open=false;
    this.controls.show();
    $('#launch').blur();$('#coop').hidden=true;$('section').hidden=true;
  }
  suspendMonitor(){
    this.panel.hidden=true;
    this.session?.metrics?.suspend();
  }
  stop(dead=false){
    this.suspendMonitor();
    this.mode=dead?'dead':'pause';this.clearInput();
    const g=this.session.frame();
    this.field?.save();
    if($('#longPlay'))$('#longPlay').hidden=true;
    const {remote,couch}=this.session;
    if(remote&&dead)this.session.close(true);
    $('h1').textContent=dead?'ИГРА ОКОНЧЕНА':remote?'МАТЧ ИДЁТ':'ПАУЗА';
    const extra=remote?'Лично '+g.p.points+' · Убито '+g.p.kills:couch?'Команда':'Рекорд '+this.best;
    $('#result').textContent='Волна '+g.wave+' из '+g.rules.waves+'　·　Очки '+g.score+'　·　'+extra;
    if(g.survival)$('#result').textContent='Выживание · День '+g.cycle+' · Убито '+g.p.kills+(remote?' · Код '+this.session.code:this.field.storageError?' · Ошибка сохранения':' · Мир сохранён');
    if(remote&&this.session.reportId)$('#result').textContent+=' · Матч № '+this.session.reportId+' · Игрок '+g.p.id;
    $('#setup').hidden=!dead||!!remote;
    $('#mainMenu').hidden=!!remote&&dead&&!this.session.publicMatch;
    $('#openSkins').hidden=true;
    $('#onlineBar').hidden=$('#coopOpen').hidden=true;
    $('#editMap').hidden=!!g.survival||!!remote||!dead&&!this.custom;
    $('#editMap').textContent=this.custom?'К редактору':'Редактор карт';
    $('#launch').textContent=dead?(remote&&!this.session.publicMatch?'В меню':'Ещё раз · R'):'Продолжить';
    $('section').hidden=false;
  }
  restart(){
    if(this.session.frame().survival)return this.resume();
    if(this.session.remote){
      const quick=this.session.publicMatch;
      this.menu($('#mapSelect').value);
      if(quick)this.lobby.quick();
      return;
    }
    this.start(undefined,undefined,this.session.couch);
  }
  soundLabel(){
    this.muted=this.audio.muted;
    $('#sound').textContent=this.muted?'Звук выкл.':'Звук вкл.';
    $('#sound').setAttribute('aria-pressed',String(!this.muted));
  }
  readInput(){
    const held=(a,b)=>Number(this.keys.has(a)||(!this.session.couch&&this.keys.has(b)));
    const {view,g:{p}}=this.scene;
    const controls=this.controls;
    controls.project(p,view);
    const aim=this.scene.aim();
    const input={dx:controls.dx||held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),
      dy:controls.dy||held('KeyS','ArrowDown')-held('KeyW','ArrowUp'),
      swap:this.swap,trigger:this.mouse.down||this.tap,angle:Math.atan2(aim.y,aim.x),
      distance:Math.hypot(aim.x,aim.y)};
    if(this.session.couch)input.second={
      dx:held('ArrowRight')-held('ArrowLeft'),dy:held('ArrowDown')-held('ArrowUp'),swap:this.swap2
    };
    if(this.scene.cam){
      worldControls(input);
      if(input.second)worldControls(input.second);
    }
    this.field?.input(input,p);
    this.tap=this.swap=this.swap2=false;
    return input;
  }
  // Finish the final impact after the room has closed. Only advance the
  // presentation. The match, acknowledgements and reported score stay frozen.
  finishFrame(dt){
    const roll=this.finale,scene=this.scene;
    roll.age+=Math.max(0,dt);
    const age=roll.age,g=roll.frame;
    scene.effects.step([],roll.start+age);
    scene.feedback.clock=scene.effects.clock;
    const players=g.players.map(p=>({...p,hurt:p.hurt-age}));
    const fx=g.fx.map(f=>({...f,time:f.time-age})).filter(f=>f.time>0);
    scene.draw({...g,clock:g.clock+age,flash:g.flash-age,players,fx,p:players.find(p=>p.id===g.p.id)||g.p});
    if(age>=finaleDuration)this.revealScore();
  }
  revealScore(){
    this.finale=null;$('section').hidden=false;
  }
  frame(now){
    const dt=(now-(this.last??now))/1000;
    this.last=now;
    if(this.finale)this.finishFrame(dt);
    else if(this.mode==='play'||this.mode==='pause'&&this.session.remote){
      if(this.session.error){
        const reason=this.session.error+(this.session.reportId?' · Матч № '+this.session.reportId:'');
        this.menu($('#mapSelect').value);
        $('#result').textContent=reason;
        requestAnimationFrame(t=>this.frame(t));return;
      }
      this.prefs.sample(dt);
      this.session.advance(dt,()=>this.readInput(),(events,clock)=>{
        this.scene.effects.step(events,clock,this.session.remote?dt:undefined);
        this.scene.feedback.step(events,this.session.frame(),this.session.motion?.shot);
      });
      const g=this.session.frame();
      if(!this.practice&&g.score>this.best){
        this.best=g.score;
        try{localStorage.setItem(this.recordKey,String(this.best))}catch{}
      }
      if(g.over){
        const fx=this.scene.effects;
        const show=this.mode==='play'&&fx.bodies.some(b=>b.human&&fx.finishClock-b.born<.2);
        this.stop(true);
        if(show){
          this.finale={frame:g,start:fx.clock,age:0};
          $('section').hidden=true;
        }
      }
      const begin=performance.now();
      this.scene.draw(g);
      this.field?.draw(g);
      const metrics=this.session.metrics;
      if(this.mode==='play'&&!document.hidden&&metrics){
        metrics.show=this.prefs.showPerf;
        const fresh=metrics.frame(now,performance.now()-begin,this.scene,this.prefs.light);
        if(metrics.show&&(fresh||this.panel.hidden))this.panel.textContent=metrics.label();
        this.panel.hidden=!metrics.show;
      }
      if(!g.over&&this.mode==='play')this.session.rendered?.();
      this.controls.pickup.update(this.scene);
    }
    requestAnimationFrame(t=>this.frame(t));
  }
  bind(){
    $('#mapSelect').onchange=e=>{
      this.selectMap(e.target.value);
      if(this.mode==='menu')this.load(e.target.value,1);
    };
    $('#deleteMap').onclick=()=>{
      const id=$('#mapSelect').value;
      if(!this.store.maps.has(id)||!confirm('Удалить карту «'+this.store.get(id).name+'»?'))return;
      this.store.remove(id);this.menu('');
    };
    $('#launch').onclick=()=>this.mode==='pause'?this.resume():this.mode==='dead'?this.restart():this.start();
    $('#editMap').onclick=()=>this.editor.open($('#mapSelect').value);
    $('#mainMenu').onclick=()=>{
      if(this.mode==='pause'&&!confirm('Завершить текущую игру и выйти в меню?'))return;
      this.menu($('#mapSelect').value);
    };
    $('#sound').onclick=()=>{this.audio.toggleSound();this.soundLabel();$('#sound').blur()};
    const interrupt=()=>{
      if(this.mode==='play'&&!this.session.remote)this.stop();
      else{this.clearInput();this.controls.show()}
    };
    window.onblur=interrupt;
    document.onvisibilitychange=()=>{if(document.hidden){this.suspendMonitor();interrupt()}};
    window.onpageshow=e=>{
      if(e.persisted&&this.session?.remote&&this.session.closed)this.menu($('#mapSelect').value);
    };
    window.onpagehide=()=>{this.suspendMonitor();this.lobby.pending?.close();this.session?.close?.()};
    this.canvas.addEventListener?.('pointerdown',()=>{if(this.finale)this.revealScore()});
    window.onkeydown=e=>{
      if(this.finale&&e.code!=='KeyR'){this.revealScore();e.preventDefault();return}
      if(this.field?.key(e))return;
      if($('#closet').open||$('#routes').open)return;
      if(this.mode==='editor')return this.editor.key(e);
      if(e.code==='F3'&&!e.repeat){
        e.preventDefault();
        const option=$('#showPerf');
        option.checked=!option.checked;option.onchange();return;
      }
      if(e.code==='KeyF'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)){
        e.preventDefault();this.display.toggle();return;
      }
      if(e.target===$('#nickname')){
        if(e.code==='Enter'&&!e.isComposing){e.preventDefault();this.lobby.quick()}
        return;
      }
      if(this.mode==='lobby'){
        if(e.code==='Escape')this.lobby.cancel();
        if(e.code==='Enter'&&e.target===$('#roomCode'))$('#join').click();
        return;
      }
      if(['SUMMARY','INPUT'].includes(e.target.tagName))return;
      if(e.repeat||e.ctrlKey||e.metaKey||e.target.tagName==='SELECT'||e.target.tagName==='BUTTON'&&e.code==='Enter')return;
      if(this.mode==='play')this.controls.syncSize();
      if(e.code==='Tab'&&this.mode==='play'&&this.session.remote){
        e.preventDefault();this.showBoard=true;return;
      }
      if(e.code==='KeyM')return $('#sound').click();
      if(e.code==='KeyR'&&(this.mode==='dead'||this.mode==='pause'&&!this.session.remote))return this.restart();
      if(e.code==='Escape'&&this.mode==='play')return this.stop();
      if(this.mode!=='play'){
        if(e.code==='Enter'||this.mode==='pause'&&e.code==='Escape')$('#launch').click();
        return;
      }
      if(this.session.couch&&['Enter','NumpadEnter'].includes(e.code))this.swap2=true;
      this.keys.add(e.code);if(e.code==='KeyE')this.swap=true;
    };
    window.onkeyup=e=>{if(e.code==='Tab')this.showBoard=false;this.keys.delete(e.code);if(e.code==='Space')this.editor.space=false};
  }
}
