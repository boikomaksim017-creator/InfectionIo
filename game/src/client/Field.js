import { blueprints,packPanel,hotbar } from './PackPanel.js';
import { buildError } from '../simulation/Outpost.js';
import { LIFE,LAND,DESTINATIONS,ITEMS,STRUCTURES,RECIPES,GUIDES,loadout,amount,affordable,plan } from '../config/survival.js';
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
function interact(w){
  if(w.gate)return ['passage',w.gate];
  if(STRUCTURES[w.block?.kind]?.gate)return ['service',w.block.open?'Закрыть':'Открыть'];
  if(w.block?.store)return ['bag','Открыть · '+label(w.block.kind)];
  if(w.take)return ['take',label(w.take)];
  if(w.tree)return ['harvest',(w.tree.kind==='wood'?'Рубить':'Добыть камень')+' '+w.tree.hits+'/'+LAND.hitCount];
  return ['service',w.block?label(w.block.kind):'Сбор'];
}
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
  reset(keepTab=false){
    this.queue=[];this.kind=this.preview=null;this.turn=0;
    if(!keepTab)this.tab=null;
    this.signature=null;
    if(this.root)this.root.hidden=true;
    if($('#lifePanel'))$('#lifePanel').hidden=true;
  }
  select(op){
    const a=this.app,g=a.session.frame();
    if(!g.survival||!g.p.hp)return;
    if(op==='action'&&!this.kind&&interact(g.survival)[0]==='bag')op='bag';
    if(op==='sight'){this.sight=!this.sight;this.signature=null}
    else if(op==='quantity'){this.single=!this.single;this.signature=null}
    else if(['bag','build','make','route','close'].includes(op)){
      this.tab=op==='close'||op===this.tab?null:op;
      this.kind=this.preview=null;this.signature=null;
      $('#lifePanel').scrollTop=0;
      a.mouse.down=a.tap=false;
    }else if(op.startsWith('choose.')){
      this.kind=op.slice(7);this.tab=null;this.turn=0;
    }else if(op==='turn')this.turn=1-this.turn;
    else if(op==='cancel'){this.kind=this.preview=null}
    else{
      if(op==='action')op=this.kind?'build.'+this.kind+'.'+this.turn:interact(g.survival)[0];
      if(op==='salvage'&&!confirm('Разобрать постройку? Вернётся часть материалов.'))return;
      if(this.queue.length<5){
        if(op.startsWith('build.')){
          const {x,y}=a.scene.aim();
          this.queue.push({task:op,angle:Math.atan2(y,x),distance:Math.hypot(x,y)});
        }else this.queue.push({task:op});
      }
      if(op.startsWith('track.')||op.startsWith('build.')&&!STRUCTURES[this.kind]?.wall)this.kind=this.preview=this.tab=null;
    }
    this.draw(g);
  }
  key(e){
    if($('#lifeStart')?.open)return true;
    if(this.app.mode!=='play'||!this.app.scene.g?.survival)return false;
    if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&/^(Digit|Numpad)[1-5]$/.test(e.code)){
      e.preventDefault();
      const i=Number(e.code.at(-1)),a=loadout(this.app.scene.g.p)[i-2];
      if(!e.repeat&&!this.kind&&(i===1||a))this.select('equip.'+(a?.uid||0));
      return true;
    }
    const op=({KeyI:'bag',KeyB:'build',KeyG:'action',KeyC:'make',KeyL:'route',KeyV:'sight'})[e.code]||
      (this.kind&&e.code==='KeyT'?'turn':this.kind&&e.code==='Space'?'action':
      e.code==='Escape'&&(this.tab||this.kind)?'close':null);
    if(!op||op==='sight'&&(e.altKey||e.ctrlKey||e.metaKey))return false;
    e.preventDefault();
    if(!e.repeat)this.select(op);
    else if(e.code==='KeyG'&&!this.kind&&interact(this.app.scene.g.survival)[0]==='harvest'&&!this.queue.length)this.select('harvest');
    return true;
  }
  input(input,p){
    if(!p.bag)return;
    if(this.tab||this.kind)input.trigger=false;
    if(this.kind){
      const g=this.app.scene.g,w=g.survival;
      const b=this.preview=plan(p,this.kind,input.angle,this.turn,w.blocks,input.distance);
      b.problem=!affordable(p.bag,STRUCTURES[this.kind].cost)?'Нет материалов':
        buildError(g,p,b,w.blocks,w.nodes);
    }
    if(this.queue.length&&(!this.app.session.remote||!this.app.session.pending.task))Object.assign(input,this.queue.shift());
  }
  draw(g){
    if(!this.root)return;
    const {p,survival:w}=g,s=this.app.session;
    if(!w||this.app.mode!=='play'){this.root.hidden=true;return}
    if(s.match&&s.match.tick-s.lastSave>=GAME.hz*LIFE.saveSeconds)this.save(s);
    this.root.hidden=false;
    if(!p.hp){this.tab=this.kind=this.preview=null;this.queue=[]}
    hotbar(this,$('#lifeBelt'),p);
    const b=w.block,ceil=Math.ceil;
    $('#lifeStats').textContent='Еда '+ceil(p.food)+'  ·  Вода '+ceil(p.water)+'  ·  Вирус '+ceil(p.virus)+'%'+
      (p.blocked>0?'  ◷ '+ceil(p.blocked)+' с':'')+'  ·  '+amount(p.bag)+'/'+LIFE.pack;
    const target=w.to;
    const angle=target?this.app.scene.displayAngle(Math.atan2(target.y-p.y,target.x-p.x)):0;
    const dir=arrows[(Math.round(angle*4/Math.PI)+8)%8];
    const marker=p.guide==='nearest'||p.guide==='depot'?target?.kind:p.guide;
    $('#lifeRoute').textContent=target?dir+'  '+label(marker)+' · '+ceil(dist(p,target)/REGION.metre)+' м':
      p.guide==='depot'?'Хранилищ нет · B построить':'Нет цели · выбрать маршрут';
    const action=$('#lifeAction');
    action.disabled=!p.hp||!(this.kind||w.gate||w.tree||w.take||b);
    action.textContent=this.kind?'Поставить · G':'G · '+interact(w)[1];
    const site=w.sites.find(q=>dist(p,q)<LAND.alert);
    const siteLabel=$('#lifeSite');
    siteLabel.hidden=!site;
    if(site){
      siteLabel.style.background=site.cleared?'#335f41':DESTINATIONS[site.kind].color;
      siteLabel.textContent=label(site.kind)+(site.cleared?' · зачищено':site.kind==='fort'?' · особая опасность':' · осторожно');
    }
    for(const k of ['turn','cancel'])this.root.querySelector('[data-field='+k+']').hidden=!this.kind;
    $('#lifeNotice').textContent=this.storageError&&!s.remote?'Сохранение недоступно':!p.hp?'Возрождение · '+ceil(p.respawn)+' с':
      this.kind?(this.preview?.problem||(this.preview?.snapped?'Стык':'Место свободно'))+' · G поставить · T поворот · Esc выход':p.noticeTime>0?p.notice:
      p.virus?'Заражение · ищи лекарства':Math.min(p.food,p.water)<20?'Пополни еду и воду':'';
    $('#lifePanel').hidden=!this.tab;
    if(!this.tab)return;
    $('#lifePanel').dataset.tab=this.tab;
    $('#lifePanel').classList.toggle('trade',!!b?.store&&this.tab==='bag');
    const sig=JSON.stringify([this.tab,p.bag,p.slot,p.gun,p.ammo,p.heldId,p.arms,b?.rack,b?.id,b?.hp,b?.store,b?.level,b?.ammo,b?.open,b?.off,p.guide]);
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
      row('sight','Зрение зомби · V','Подсветить сектор обзора ближайших зомби')('sight',this.sight?'Скрыть':'Показать');
      title('Вылазки и ближайшие ресурсы');
      for(const k of [...Object.keys(GUIDES),...Object.keys(ITEMS)])
        row(k,label(k),k==='depot'?'Сундук или склад · построить в меню B':DESTINATIONS[k]?.hint||'')('track.'+k,p.guide===k?'Выбрано':'Вести');
    }else if(this.tab==='build'){
      blueprints(this,box,bag);
    }else if(this.tab==='make'){
      title('Изготовление из содержимого рюкзака');
      for(const [k,cost] of Object.entries(RECIPES))
        row(k,label(k),costText(cost))('make.'+k,'Сделать',affordable(bag,cost));
    }else{
      packPanel(this,box,p,b);
      if(b?.store&&w.take)row('lost','Рядом · '+label(w.take))('take','Подобрать');
      if(b){
        const info=b.kind==='turret'?'Заряды · '+b.ammo:b.kind==='rain'?'Вода · '+b.level:
          STRUCTURES[b.kind].info;
        title(label(b.kind)+' · '+b.hp+' / '+STRUCTURES[b.kind].hp+' HP');
        const act=b.store?null:row(b.kind,info);
        if(b.kind==='turret')act('toggle',b.off?'Включить':'Выключить');
        if(['bed','rain','door','hatch','turret'].includes(b.kind))
          act('service',({bed:'Мой дом',rain:'Набрать',hatch:b.open?'Закрыть':'Открыть',door:b.open?'Закрыть':'Открыть',turret:'Зарядить'})[b.kind]);
        const repair=row(b.kind,'Обслуживание','Ремонт · 1 '+label(Object.keys(STRUCTURES[b.kind].cost)[0]).toLowerCase());
        repair('fix','Чинить',b.hp<STRUCTURES[b.kind].hp);repair('salvage','Разобрать');
      }
    }
    box.parentElement.scrollTop=top;
  }
}
