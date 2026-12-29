import { FieldMap } from './FieldMap.js';
import { readProgress,writeProgress,progressSummary,savedTime } from './SaveSlot.js';
import { blueprints,packPanel,hotbar } from './PackPanel.js';
import { buildError } from '../simulation/Outpost.js';
import { LIFE,LAND,DESTINATIONS,ITEMS,STRUCTURES,RECIPES,GUIDES,loadout,amount,affordable,plan } from '../config/survival.js';
import { GAME,REGION,SCREEN } from '../config/rules.js';
import { highlands } from '../world/Region.js';
import { Survival } from '../simulation/Survival.js';
import { LocalSession } from '../network/LocalSession.js';
import { dist } from '../core/math.js';
import { $ } from '../editor/Palette.js';
import { FrameMonitor } from './Performance.js';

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
    this.atlas=new FieldMap(this);
    this.help=$('#lifeHelp').textContent;
    this.bindTouch();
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
  bindTouch(){
    const btn=$('#touchAction');
    btn.onpointerdown=e=>{
      if(e.button!==0||this.hold)return;
      this.harvestClick=false;
      const g=this.app.session.frame(),w=g.survival;
      if(!w||this.tab||this.kind||interact(w)[0]!=='harvest')return;
      btn.setPointerCapture(e.pointerId);
      this.harvestClick=true;this.hold={id:e.pointerId,x:w.tree.x,y:w.tree.y,next:g.clock+LAND.hitDelay+.03};
      this.select('harvest');
    };
    btn.onpointercancel=btn.onpointerup=btn.onlostpointercapture=e=>{
      if(this.hold?.id===e.pointerId)this.hold=null;
    };
    btn.oncontextmenu=e=>e.preventDefault();
    btn.onclick=()=>{if(!this.tab&&!this.harvestClick)this.select('action');this.harvestClick=false};
  }
  startMenu(){
    const online=this.app.lobby.online&&!$('#regionHost').hidden;
    $('#lifeHost').hidden=$('#lifeReturn').hidden=!online;
    let exists=false,summary;
    try{const data=readProgress();exists=!!data;summary=progressSummary(data)}
    catch{summary='Проверь доступ к сохранению в браузере.'}
    $('#lifeHelp').textContent=this.app.controls.touch?
      'Левый стик — движение, правый — огонь. Удерживай жёлтую кнопку у дерева или камня. На карте можно отметить базу и сохранить прогресс.':this.help;
    $('#lifeSolo').textContent=exists?'Продолжить соло':'Начать соло';
    $('#lifeHint').textContent=summary+(online?' Для возврата в общий мир запиши код.':' Совместная игра доступна на сервере.');
    $('#lifeStart').showModal();
  }
  solo(){
    let saved;
    this.storageError=false;
    try{saved=readProgress()}
    catch(e){
      if(e.name!=='SecurityError'){$('#lifeHint').textContent=e.message;return}
      this.storageError=true;
    }
    try{
      const a=this.app,s=new LocalSession(highlands(LIFE.size),Math.floor(Math.random()*2**32),1);
      a.wardrobe.equip(s);
      const g=s.match,w=new Survival(g,saved?.world);
      w.enter(g.p,saved?.hero);g.follow();
      s.metrics=new FrameMonitor();s.close=()=>this.save(s);s.lastSave=g.tick;
      s.savedAt=saved?.at;s.lastPin=g.p.basePin;
      a.clearInput();a.session=s;a.practice=true;a.custom=false;
      a.scene.bind(s.frame(),a);a.audio.audioStart();
      $('#lifeStart').close();if(!saved)this.save(s);a.resume();
    }catch(e){$('#lifeHint').textContent='Мир не открыт. '+e.message}
  }
  save(s=this.app.session){
    const g=s?.match;
    if(!g?.survival)return false;
    s.lastSave=g.tick;s.lastPin=g.p.basePin;
    try{writeProgress(s);this.storageError=false;return true}
    catch{this.storageError=true;return false}
  }
  savedLabel(){
    return this.storageError?'Не удалось сохранить':'Сохранено в '+savedTime(this.app.session.savedAt);
  }
  reset(keepTab=false){
    this.queue=[];this.kind=this.preview=this.hold=null;this.turn=0;
    this.reorder=null;
    if(this.atlas)this.atlas.gesture=null;
    if(!keepTab)this.tab=null;
    this.signature=null;
    if(this.root)this.root.hidden=true;
    if($('#touchAction'))$('#touchAction').hidden=true;
    if($('#fireLabel'))$('#fireLabel').textContent='ОГОНЬ';
    if($('#lifePanel'))$('#lifePanel').hidden=true;
  }
  select(op){
    const a=this.app,g=a.session.frame();
    if(!g.survival||!g.p.hp)return;
    if(op==='action'&&!this.kind&&interact(g.survival)[0]==='bag')op='bag';
    if(op.startsWith('sort.')){
      const id=Number(op.slice(5));
      this.reorder=this.reorder===id?null:id;this.signature=null;
      this.draw(g);return;
    }
    if(this.reorder){this.reorder=null;this.signature=null}
    if(op==='sight'){this.sight=!this.sight;this.signature=null}
    else if(op==='quantity'){this.single=!this.single;this.signature=null}
    else if(['bag','build','make','route','map','close'].includes(op)){
      this.tab=op==='close'||op===this.tab?null:op;
      if(this.tab==='map')this.atlas.open(g);
      this.hold=null;
      if(a.controls.touch)a.controls.releasePads();
      this.kind=this.preview=null;this.signature=null;
      $('#lifePanel').scrollTop=0;
      a.mouse.down=a.tap=false;
    }else if(op.startsWith('choose.')){
      this.kind=op.slice(7);this.tab=null;this.turn=0;
      if(a.controls.touch){
        a.controls.releasePads();
        a.controls.direction=-Math.PI/4;
        a.controls.reach=LIFE.range;
        a.controls.project(g.p,a.scene.view);
      }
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
    const op=({KeyI:'bag',KeyB:'build',KeyG:'action',KeyC:'make',KeyL:'route',KeyV:'sight',KeyN:'map'})[e.code]||
      (this.kind&&e.code==='KeyT'?'turn':this.kind&&e.code==='Space'?'action':
      e.code==='Escape'&&(this.tab||this.kind)?'close':null);
    if(!op||e.altKey||e.ctrlKey||e.metaKey)return false;
    e.preventDefault();
    if(!e.repeat)this.select(op);
    else if(e.code==='KeyG'&&!this.kind&&interact(this.app.scene.g.survival)[0]==='harvest'&&!this.queue.length)this.select('harvest');
    return true;
  }
  input(input,p){
    if(!p.bag)return;
    if(this.tab||this.kind)input.trigger=input.swap=false;
    if(this.tab&&this.app.controls.touch)input.dx=input.dy=0;
    if(this.hold){
      const g=this.app.scene.g,w=g.survival,t=w.tree,h=this.hold;
      if(!p.hp||this.tab||this.kind||!t||t.x!==h.x||t.y!==h.y||interact(w)[0]!=='harvest'||amount(p.bag)>=LIFE.pack)
        this.hold=null;
      else if(g.clock>=h.next&&!this.queue.length){
        this.queue.push({task:'harvest'});h.next=g.clock+LAND.hitDelay+.03;
      }
    }
    if(this.kind){
      const g=this.app.scene.g,w=g.survival;
      const b=this.preview=plan(p,this.kind,input.angle,this.turn,w.blocks,input.distance);
      b.problem=!affordable(p.bag,STRUCTURES[this.kind].cost)?'Нет материалов':
        buildError(g,p,b,w.blocks,w.nodes);
    }
    if(this.queue.length&&(!this.app.session.remote||!this.app.session.pending.task))Object.assign(input,this.queue.shift());
  }
  radar(touch){
    const c=this.app.canvas,r=this.app.scene.radarBox;
    if(!r)return;
    const k=touch?1:c.clientWidth/SCREEN.width;
    const key=[r.x,r.y,r.w,r.h,k,c.offsetTop,c.offsetLeft,c.clientHeight,touch].join('/');
    if(this.radarKey===key)return;
    this.radarKey=key;
    const top=c.offsetTop+r.y*k;
    Object.assign($('#lifeRadar').style,{left:c.offsetLeft+r.x*k+'px',top:top+'px',width:r.w*k+'px',height:r.h*k+'px'});
    this.root.style.setProperty('--life-y',top+'px');
    this.root.style.setProperty('--life-foot',c.offsetTop+c.clientHeight+'px');
  }
  draw(g){
    if(!this.root)return;
    const {p,survival:w}=g,s=this.app.session;
    if(!w||this.app.mode!=='play'){this.root.hidden=true;return}
    if(s.match&&(s.match.tick-s.lastSave>=GAME.hz*LIFE.saveSeconds||s.lastPin!==p.basePin))this.save(s);
    const touch=this.app.controls.touch;
    this.radar(touch);
    this.root.hidden=false;
    if(!p.hp){this.tab=this.kind=this.preview=this.hold=null;this.queue=[]}
    if(this.touch!==touch){
      this.touch=touch;this.root.classList.toggle('touch',touch);
      this.root.querySelector('#lifeBtns [data-field=bag]').textContent=touch?'Рюкзак':'I · Рюкзак';
      this.root.querySelector('#lifeBtns [data-field=build]').textContent=touch?'Строить':'B · База';
    }
    this.root.classList.toggle('placing',!!this.kind);
    this.root.classList.toggle('reading',!!this.tab);
    $('#fireLabel').textContent=this.kind&&touch?'ПРИЦЕЛ':'ОГОНЬ';
    hotbar(this,$('#lifeBelt'),p);
    const b=w.block,ceil=Math.ceil;
    $('#lifeStats').textContent='Еда '+ceil(p.food)+'  ·  Вода '+ceil(p.water)+'  ·  Вирус '+ceil(p.virus)+'%'+
      (p.blocked>0?'  ◷ '+ceil(p.blocked)+' с':'')+'  ·  '+amount(p.bag)+'/'+LIFE.pack;
    const target=w.to;
    const angle=target?this.app.scene.displayAngle(Math.atan2(target.y-p.y,target.x-p.x)):0;
    const dir=arrows[(Math.round(angle*4/Math.PI)+8)%8];
    const marker=p.guide==='nearest'||p.guide==='depot'?target?.kind:p.guide;
    const atBase=marker==='base'&&target&&dist(p,target)<REGION.metre;
    $('#lifeRoute').textContent=atBase?'Моя база · ты здесь':target?dir+'  '+label(marker)+' · '+ceil(dist(p,target)/REGION.metre)+' м':
      p.guide==='depot'?(touch?'Хранилищ нет · Строить':'Хранилищ нет · B построить'):'Нет цели · выбрать маршрут';
    const action=$('#lifeAction');
    action.disabled=!p.hp||!(this.kind||w.gate||w.tree||w.take||b);
    action.textContent=this.kind?'Поставить · G':'G · '+interact(w)[1];
    const pad=$('#touchAction');
    pad.hidden=!touch;
    if(touch){
      pad.disabled=action.disabled||!!this.tab||!!(this.kind&&this.preview?.problem);
      const note=this.kind?'Поставить':action.disabled?'Действие':interact(w)[1];
      if(pad.textContent!==note)pad.textContent=note;
    }
    const site=w.sites.find(q=>dist(p,q)<LAND.alert);
    const siteLabel=$('#lifeSite');
    siteLabel.hidden=!site;
    if(site){
      siteLabel.style.background=site.cleared?'#335f41':DESTINATIONS[site.kind].color;
      siteLabel.textContent=label(site.kind)+(site.cleared?' · зачищено':site.kind==='fort'?' · особая опасность':' · осторожно');
    }
    for(const k of ['turn','cancel'])this.root.querySelector('[data-field='+k+']').hidden=!this.kind;
    $('#lifeNotice').textContent=this.storageError&&!s.remote?'Сохранение недоступно':!p.hp?'Возрождение · '+ceil(p.respawn)+' с':
      this.kind?(this.preview?.problem||(this.preview?.snapped?'Стык':'Место свободно'))+(touch?' · Выбери место касанием':' · G поставить · T поворот · Esc выход'):p.noticeTime>0?
        (touch&&p.notice?.startsWith('E ·')?'У дерева или камня удерживай жёлтую кнопку':p.notice):
      p.virus?'Заражение · ищи лекарства':Math.min(p.food,p.water)<20?'Пополни еду и воду':'';
    $('#lifePanel').hidden=!this.tab;
    if(!this.tab)return;
    $('#lifePanel').dataset.tab=this.tab;
    $('#lifeContent').hidden=this.tab==='map';
    $('#lifeAtlas').hidden=this.tab!=='map';
    if(this.tab==='map'){
      for(const button of $('#lifeTabs').children)button.classList.toggle('active',button.dataset.field==='map');
      $('#lifePanel').classList.remove('trade');this.atlas.paint(g);return;
    }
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
      row('sight',this.touch?'Зрение зомби':'Зрение зомби · V','Подсветить сектор обзора ближайших зомби')('sight',this.sight?'Скрыть':'Показать');
      title('Вылазки и ближайшие ресурсы');
      for(const k of [...Object.keys(GUIDES),...Object.keys(ITEMS)]){
        if(k==='base'&&!p.basePin){row(k,label(k),'Отметь место на карте')('map','Карта');continue}
        row(k,label(k),k==='depot'?'Сундук или склад · меню строительства':DESTINATIONS[k]?.hint||'')('track.'+k,p.guide===k?'Выбрано':'Вести');
      }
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
