import { LIFE,ITEMS,STRUCTURES,RECIPES,GUIDES,USE,amount,affordable,plan } from '../config/survival.js';
import { GAME,REGION } from '../config/rules.js';
import { highlands } from '../world/Region.js';
import { Survival } from '../simulation/Survival.js';
import { LocalSession } from '../network/LocalSession.js';
import { dist } from '../core/math.js';
import { $ } from '../editor/Palette.js';
import { FrameMonitor } from './Performance.js';

const slot='infection-long-v1';
const label=k=>ITEMS[k]?.[0]||GUIDES[k]||STRUCTURES[k]?.label||k;
const costText=cost=>Object.entries(cost).map(([k,n])=>label(k)+' ×'+n).join(' · ');
const arrows=['→','↘','↓','↙','←','↖','↑','↗'];

export class Field {
  constructor(app){
    this.app=app;this.root=$('#field');
    if(!this.root||!$('#longPlay'))return;
    $('#longPlay').onclick=()=>this.startMenu();
    $('#lifeBack').onclick=()=>$('#lifeStart').close();
    $('#lifeSolo').onclick=()=>this.solo();
    $('#lifeHost').onclick=()=>{
      $('#lifeStart').close();app.lobby.open();
      $('#coopMap').textContent='Выживание · 8 × 8 км';
      app.lobby.connect({action:'survival'});
    };
    $('#lifeReturn').onclick=()=>{
      $('#lifeStart').close();app.lobby.open();
      try{$('#roomCode').value=localStorage.getItem('infectionLastWorld')||''}catch{}
      $('#roomCode').focus();
    };
    this.root.onclick=e=>{
      const op=e.target.closest('button')?.dataset.field;
      if(op)this.select(op);
    };
  }
  startMenu(){
    const online=this.app.lobby.online&&!$('#regionHost').hidden;
    $('#lifeHost').hidden=$('#lifeReturn').hidden=!online;
    let exists=false;
    try{exists=!!localStorage.getItem(slot)}catch{}
    $('#lifeSolo').textContent=exists?'Продолжить соло':'Начать соло';
    $('#lifeHint').textContent='Соло сохраняется в этом браузере.'+(online?' Для возврата в общий мир запиши код.':' Совместная игра доступна на сервере.');
    $('#lifeStart').showModal();
  }
  solo(){
    let saved;
    try{
      const data=localStorage.getItem(slot);
      if(data)saved=JSON.parse(data);
    }catch{this.storageError=true}
    try{
      const a=this.app,s=new LocalSession(highlands(LIFE.size),Math.floor(Math.random()*2**32),1);
      a.wardrobe.equip(s);
      const g=s.match,w=new Survival(g,saved?.world);
      w.enter(g.p,saved?.hero);g.follow();
      s.metrics=new FrameMonitor();s.close=()=>this.save(s);s.lastSave=g.tick;
      a.clearInput();a.session=s;a.practice=true;a.custom=false;
      a.scene.bind(s.frame(),a);a.audio.audioStart();
      $('#lifeStart').close();this.save(s);a.resume();
    }catch(e){$('#lifeHint').textContent='Мир не открыт. '+e.message}
  }
  save(s=this.app.session){
    const g=s?.match;
    if(!g?.survival||this.storageError)return;
    try{
      localStorage.setItem(slot,JSON.stringify({world:g.survival.save(),hero:g.p}));
      s.lastSave=g.tick;
    }catch{this.storageError=true}
  }
  reset(){
    this.queue=[];this.tab=this.kind=this.preview=null;this.turn=0;
    this.signature=null;
    if(this.root)this.root.hidden=true;
    if($('#lifePanel'))$('#lifePanel').hidden=true;
  }
  select(op){
    const a=this.app,g=a.session.frame();
    if(!g.survival||!g.p.hp)return;
    if(['bag','build','make','route','close'].includes(op)){
      this.tab=op==='close'||op===this.tab?null:op;
      this.kind=this.preview=null;this.signature=null;
      a.mouse.down=a.tap=false;
    }else if(op.startsWith('choose.')){
      this.kind=op.slice(7);this.tab=null;this.turn=0;
    }else if(op==='turn')this.turn=1-this.turn;
    else if(op==='cancel'){this.kind=this.preview=null}
    else{
      if(op==='action')op=this.kind?'build.'+this.kind+'.'+this.turn:g.survival.take?'take':'service';
      if(op==='salvage'&&!confirm('Разобрать постройку? Вернётся часть материалов.'))return;
      if(this.queue.length<5)this.queue.push(op);
      if(op.startsWith('track.')||op.startsWith('build.'))this.kind=this.preview=this.tab=null;
    }
    this.draw(g);
  }
  key(e){
    if($('#lifeStart')?.open)return true;
    if(this.app.mode!=='play'||!this.app.scene.g?.survival)return false;
    const op=({KeyI:'bag',KeyB:'build',KeyG:'action',KeyC:'make',KeyL:'route'})[e.code]||
      (this.kind&&e.code==='KeyT'?'turn':this.kind&&e.code==='Space'?'action':
      e.code==='Escape'&&(this.tab||this.kind)?'close':null);
    if(!op)return false;
    e.preventDefault();if(!e.repeat)this.select(op);return true;
  }
  input(input,p){
    if(!p.bag)return;
    if(this.tab||this.kind)input.trigger=false;
    if(this.kind)this.preview=plan(p,this.kind,input.angle,this.turn);
    if(this.queue.length&&(!this.app.session.remote||!this.app.session.pending.task))input.task=this.queue.shift();
  }
  draw(g){
    if(!this.root)return;
    const {p,survival:w}=g,s=this.app.session;
    if(!w||this.app.mode!=='play'){this.root.hidden=true;return}
    if(s.match&&s.match.tick-s.lastSave>=GAME.hz*LIFE.saveSeconds)this.save(s);
    this.root.hidden=false;
    if(!p.hp){this.tab=this.kind=this.preview=null;this.queue=[]}
    const b=w.block,ceil=Math.ceil;
    $('#lifeStats').textContent='Еда '+ceil(p.food)+'  ·  Вода '+ceil(p.water)+'  ·  Вирус '+ceil(p.virus)+'%'+
      (p.blocked>0?'  ◷ '+ceil(p.blocked)+' с':'')+'  ·  '+amount(p.bag)+'/'+LIFE.pack;
    const target=w.to;
    const angle=target?this.app.scene.displayAngle(Math.atan2(target.y-p.y,target.x-p.x)):0;
    const dir=arrows[(Math.round(angle*4/Math.PI)+8)%8];
    $('#lifeRoute').textContent=target?dir+'  '+label(p.guide==='nearest'?target.kind:p.guide)+' · '+ceil(dist(p,target)/REGION.metre)+' м':'Нет цели · выбрать маршрут';
    const action=$('#lifeAction');
    action.disabled=!p.hp||!(this.kind||w.take||b);
    action.textContent=this.kind?'Поставить · G':w.take?'G · '+label(w.take):b?'G · '+label(b.kind):'G · Сбор';
    for(const k of ['turn','cancel'])this.root.querySelector('[data-field='+k+']').hidden=!this.kind;
    $('#lifeNotice').textContent=this.storageError&&!s.remote?'Сохранение недоступно':!p.hp?'Возрождение · '+ceil(p.respawn)+' с':
      this.kind?label(this.kind)+' · наведи и нажми G, T — поворот':p.noticeTime>0?p.notice:
      p.virus?'Заражение · ищи лекарства':Math.min(p.food,p.water)<20?'Пополни еду и воду':'';
    $('#lifePanel').hidden=!this.tab;
    if(!this.tab)return;
    const sig=JSON.stringify([this.tab,p.bag,b?.id,b?.hp,b?.store,b?.level,b?.ammo,b?.open,b?.off,p.guide]);
    if(sig!==this.signature){this.signature=sig;this.panel(p,w)}
  }
  panel(p,w){
    const box=$('#lifeContent'),b=w.block,bag=p.bag;
    const top=box.parentElement.scrollTop;
    box.replaceChildren();
    for(const button of $('#lifeTabs').children)button.classList.toggle('active',button.dataset.field===this.tab);
    const add=(parent,tag,text)=>{
      const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
    };
    const title=text=>add(box,'b',text);
    const row=(k,name,hint='')=>{
      const item=add(box,'div','');item.className='entry';
      add(item,'i','').style.background=ITEMS[k]?.[1]||STRUCTURES[k]?.color||'#94c972';
      const span=add(item,'span',name);
      if(hint)add(span,'em',hint);
      return (task,text,ok=true)=>{
        const btn=add(item,'button',text);btn.disabled=!ok;btn.dataset.field=task;
      };
    };
    if(this.tab==='route'){
      title('Компас ведёт к ближайшему доступному запасу');
      for(const k of [...Object.keys(GUIDES),...Object.keys(ITEMS)])
        row(k,label(k))('track.'+k,p.guide===k?'Выбрано':'Вести');
    }else if(this.tab==='build'){
      title('Выбери проект и наведи на место. G — строить');
      for(const [k,v] of Object.entries(STRUCTURES))
        row(k,v.label+' · '+v.hp+' HP',v.info+' · '+costText(v.cost))('choose.'+k,'Выбрать',affordable(bag,v.cost));
    }else if(this.tab==='make'){
      title('Изготовление из содержимого рюкзака');
      for(const [k,cost] of Object.entries(RECIPES))
        row(k,label(k),costText(cost))('make.'+k,'Сделать',affordable(bag,cost));
    }else{
      if(b){
        const info=b.kind==='turret'?'Заряды · '+b.ammo:b.kind==='rain'?'Вода · '+b.level:
          b.store?'Запас · '+b.stock+'/'+LIFE.storage:STRUCTURES[b.kind].info;
        title(label(b.kind)+' · '+b.hp+' / '+STRUCTURES[b.kind].hp+' HP');
        const act=row(b.kind,info);
        if(b.kind==='turret')act('toggle',b.off?'Включить':'Выключить');
        if(b.store)act('empty','Сложить всё');
        else if(['bed','rain','door','turret'].includes(b.kind))
          act('service',({bed:'Мой дом',rain:'Набрать',door:b.open?'Закрыть':'Открыть',turret:'Зарядить'})[b.kind]);
        const repair=row(b.kind,'Обслуживание','Ремонт · 1 '+label(Object.keys(STRUCTURES[b.kind].cost)[0]).toLowerCase());
        repair('fix','Чинить',b.hp<STRUCTURES[b.kind].hp);repair('salvage','Разобрать');
      }
      title('Рюкзак · '+amount(bag)+' / '+LIFE.pack+(b?.store?'   ↔   Склад':''));
      for(const k of Object.keys(ITEMS)){
        if(!bag[k]&&!b?.store?.[k])continue;
        const act=row(k,label(k)+' ×'+(bag[k]||0)+(b?.store?'  /  '+(b.store[k]||0):''),USE[k]);
        if(USE[k]&&bag[k])act('use.'+k,({water:'Пить',food:'Есть',rounds:'Зарядить'})[k]||'Применить');
        if(b?.store){
          if(bag[k])act('put.'+k,'Убрать');
          if(b.store[k])act('get.'+k,'Взять');
        }
      }
      if(!amount(bag))title('Пусто. Открой «Поиск» для вылазки.');
    }
    box.parentElement.scrollTop=top;
  }
}
