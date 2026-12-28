import { startKit } from '../config/classes.js';
import { HEAVY } from '../config/rules.js';
import { juggernauts,heavySkin } from '../config/skins.js';
import { guns,arsenal } from '../config/weapons.js';
import { choices,outfit,encodeSuit,skins,skinId,nickname } from '../config/skins.js';
import { portrait } from '../render/Survivor.js';
import { $ } from '../editor/Palette.js';

function local(key){
  try{return localStorage.getItem(key)||''}catch{return ''}
}
function save(key,value){
  try{localStorage.setItem(key,String(value));return true}catch{return false}
}
async function profile(values){
  const init={credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(6000)};
  if(values)Object.assign(init,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(values)});
  const reply=await fetch('/profile',init);
  if(!reply.ok)throw Error('profile');
  return reply.json();
}

const sections=['Образы','Лицо','Волосы','Экипировка','Одежда','Мои'];
const ranges=[[0,0],[0,5],[5,8],[8,10],[10,16],[0,0]];
function title(id){return heavySkin(id)?.name||skins[id]?.[0]||'Свой образ'}
function shelfKey(member){return 'infectionCloset.v1.'+(member?'member':'guest')}
function savedSuits(member){
  try{return JSON.parse(local(shelfKey(member))).filter(id=>skinId(id)===id).slice(0,8)}catch{return []}
}
function button(label,click){
  const b=document.createElement('button');b.textContent=label;b.onclick=click;return b;
}
export class Wardrobe {
  constructor(app){
    this.app=app;
    const mode=$('#identity').content;
    this.member=mode==='member';
    this.skin=this.member?0:skinId(Number(local('infectionSkin')));
    this.partner=skinId(Number(local('infectionPartner')));
    this.name=this.member?'':nickname(local('infectionName'));
    this.dialog=$('#closet');
    this.field=$('#nickname');
    this.field.value=this.name;
    this.field.readOnly=this.member;
    this.field.onclick=()=>{if(this.field.readOnly)this.open()};
    $('#openSkins').onclick=()=>this.open();
    $('#closeSkins').onclick=()=>this.dialog.close();
    $('#firstSuit').onclick=()=>this.select(0);
    $('#secondSuit').onclick=()=>this.select(1);
    $('#saveSuit').onclick=()=>this.commit();
    this.section=0;this.angle=.28;this.weapon=-1;this.shelf=savedSuits(this.member);
    this.tabs=sections.map((label,i)=>{
      const tab=button(label,()=>{this.section=i;this.select(this.slot)});
      $('#lookTabs').append(tab);return tab;
    });
    $('#heavyMode').onclick=()=>{
      const i=this.slot,id=this.draft[i];
      if(!heavySkin(id))this.regular[i]=id;
      this.draft[i]=heavySkin(id)?this.regular[i]:juggernauts[0].id;
      this.section=0;this.select(i);
    };
    this.dialog.onclose=()=>{this.turn(false);this.angle=.28};
    $('#turnSuit').onclick=()=>this.turn(!this.rotating);
    const weapons=$('#demoWeapon');
    weapons.add(new Option('Без оружия',-1));
    guns.forEach((g,i)=>weapons.add(new Option(g.short||g.name,i)));
    weapons.value='-1';
    weapons.onchange=()=>{this.weapon=Number(weapons.value);this.draw()};
    $('#shuffleSuit').onclick=()=>{
      const look={};
      for(const {key,values} of choices)look[key]=Math.floor(Math.random()*values.length);
      this.draft[this.slot]=encodeSuit(look);this.select(this.slot);
    };
    $('#keepSuit').onclick=()=>{
      const id=this.draft[this.slot];
      if(this.shelf.length===8&&!this.shelf.includes(id)){
        $('#profileNote').textContent='В коллекции 8 образов. Освободи место в разделе «Мои».';return;
      }
      this.shelf=[id,...this.shelf.filter(q=>q!==id)];
      this.section=5;this.select(this.slot);this.storeShelf();
    };
    this.dialog.oncancel=e=>{if(this.saving)e.preventDefault()};
    $('#login').hidden=mode!=='guest';
    $('#logout').hidden=!this.member;
    $('#passState').textContent=this.member?'Вход через ChatGPT':'Гостевой режим';
    this.label();
    if(this.member)this.ready=this.load();
    const params=new URLSearchParams(globalThis.location?.search);
    if(params.has('wardrobe')||params.has('juggernaut')){
      history.replaceState(null,'',location.pathname);
      this.open(params.has('juggernaut'));
    }
  }
  async load(){
    this.loading=true;
    try{
      const data=await profile();
      this.name=nickname(data.name);this.skin=skinId(data.skin);
      this.field.value=this.name;
      if(this.dialog.open){
        this.regular[0]=heavySkin(this.skin)?0:this.skin;
        if(!this.previewClass)this.draft[0]=this.skin;
        $('#skinNick').value=this.name;
      }
      this.refresh();
    }catch{
      this.failed=true;this.field.readOnly=false;
    }finally{
      this.loading=false;
      if(this.dialog.open)this.select(this.slot);
    }
  }
  label(){
    $('#suitLabel').textContent='Скины · '+title(this.skin);
    $('#accountLabel').textContent=this.member?'Профиль':$('#login').hidden?'Гость':'Гость · Войти';
    portrait($('#badgeSkin'),this.skin);
  }
  rememberGuest(name){
    if(!this.member)save('infectionName',nickname(name));
  }
  equip(session){
    const heroes=session.match?.players;
    if(!heroes?.length||session.match.tick)return;
    heroes.forEach((p,i)=>{p.skin=i?this.partner:this.skin;startKit(p)});
  }
  refresh(){
    this.label();
    if(this.app.session&&!this.app.session.remote&&this.app.mode!=='editor'){
      this.equip(this.app.session);
      if(this.app.mode==='menu')this.app.scene.draw(this.app.session.frame());
    }
  }
  open(previewClass=false){
    if(this.app.mode!=='menu'||this.dialog.open)return;
    this.previewClass=previewClass;
    this.draft=[this.skin,this.partner];this.section=0;
    this.regular=this.draft.map(id=>heavySkin(id)?0:id);
    if(previewClass&&!heavySkin(this.skin))this.draft[0]=juggernauts[0].id;
    $('#skinNick').value=this.field.value;
    if(!this.cards){
      this.heavyCards=juggernauts.map(style=>{
        const card=button('',()=>{this.draft[this.slot]=style.id;this.select(this.slot)});
        const icon=document.createElement('canvas'),name=document.createElement('span');
        icon.width=icon.height=360;portrait(icon,style.id,.12);
        name.textContent=style.name;card.append(icon,name);card.style.backgroundColor=style.tint;
        $('#heavyLooks').append(card);return card;
      });
      const axe=arsenal[HEAVY.axe];
      for(const value of ['♥ '+HEAVY.hp,'Урон '+axe.power,'Удар раз в '+axe.delay.toLocaleString('ru')+' с']){
        const stat=document.createElement('b');stat.textContent=value;$('#heavyStats').append(stat);
      }
      this.cards=skins.map(([label,tint],i)=>{
        const card=document.createElement('button'),icon=document.createElement('canvas'),title=document.createElement('span');
        icon.width=icon.height=180;portrait(icon,i,.24,[1,26,0,22,8,4,9,18,14,15,16,10][i]);
        title.textContent=label;card.append(icon,title);card.style.backgroundColor=tint;
        card.onclick=()=>{this.draft[this.slot]=i;this.select(this.slot)};
        $('#suits').append(card);return card;
      });
    }
    this.select(0);this.dialog.showModal();
  }
  draw(time=0){
    portrait($('#previewSkin'),this.draft[this.slot],this.angle,this.weapon,this.rotating?Math.sin(time*8)*.72:0,time);
  }
  turn(run){
    this.rotating=run;
    $('#turnSuit').setAttribute('aria-pressed',String(run));
    $('#turnSuit').textContent=run?'Ⅱ Стоп':'↻ Вращать';
    if(this.raf)cancelAnimationFrame(this.raf);
    if(!run){if(this.dialog.open)this.draw();return}
    let last=performance.now();
    const frame=t=>{
      if(!this.rotating||!this.dialog.open)return;
      if(t-last>32){
        this.angle=(this.angle+Math.min(t-last,70)*.00145)%(2*Math.PI);
        this.draw(t*.001);last=t;
      }
      this.raf=requestAnimationFrame(frame);
    };
    this.raf=requestAnimationFrame(frame);
  }
  storeShelf(){
    $('#profileNote').textContent=save(shelfKey(this.member),JSON.stringify(this.shelf))?
      'Коллекция сохранена в браузере. Нажми «Сохранить», чтобы играть в выбранном образе.':
      'Память браузера недоступна. Коллекция сохранится только до обновления страницы.';
  }
  controls(id){
    const target=$('#parts'),shelf=$('#lockerShelf'),look=outfit(id);
    this.tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(this.section===i)));
    $('#suits').hidden=this.section!==0||!!heavySkin(id);target.hidden=this.section===0||this.section===5;shelf.hidden=this.section!==5;
    target.replaceChildren();shelf.replaceChildren();
    if(!shelf.hidden){
      if(!this.shelf.length)shelf.textContent='Здесь появятся твои образы. Нажми «В коллекцию», чтобы запомнить текущий.';
      this.shelf.forEach((value,i)=>{
        const cell=document.createElement('div'),pic=document.createElement('canvas');
        pic.width=pic.height=200;portrait(pic,value);
        const use=button('',()=>{this.draft[this.slot]=value;this.select(this.slot)});
        use.append(pic,'Образ '+(i+1));use.setAttribute('aria-pressed',String(value===id));
        const remove=button('×',()=>{
          if(!confirm('Убрать образ из коллекции?'))return;
          this.shelf.splice(i,1);this.select(this.slot);this.storeShelf();
        });
        remove.setAttribute('aria-label','Убрать образ '+(i+1));cell.append(use,remove);shelf.append(cell);
      });
    }
    for(const {key,title,values,colors} of choices.slice(...ranges[this.section])){
      const row=document.createElement('div'),label=document.createElement('label');
      label.textContent=title;row.append(label);
      const change=i=>{
        look[key]=i;
        if(key==='hair'&&look.hat!==5)look.hat=0;
        if((['eyes','brow'].includes(key)&&[1,2,5,7].includes(look.gear))||
          (['mouth','beard'].includes(key)&&[3,4,7].includes(look.gear)))look.gear=0;
        this.draft[this.slot]=encodeSuit(look);this.select(this.slot);
      };
      if(colors){
        const swatches=document.createElement('div');swatches.className='swatches';
        values.forEach((v,i)=>{
          const b=button(i===look[key]?'✓':'',()=>change(i));
          b.setAttribute('aria-label',title+' '+(i+1));b.style.backgroundColor=v;
          b.setAttribute('aria-pressed',String(i===look[key]));swatches.append(b);
        });
        row.append(swatches);
      }else{
        const control=document.createElement('select');
        values.forEach((v,i)=>control.add(new Option(v,i)));
        control.id='look-'+key;label.htmlFor=control.id;control.value=String(look[key]);
        control.onchange=()=>{change(Number(control.value));$('#look-'+key).focus()};
        const prev=button('‹',()=>change((look[key]+values.length-1)%values.length));
        const next=button('›',()=>change((look[key]+1)%values.length));
        prev.setAttribute('aria-label',title+' назад');next.setAttribute('aria-label',title+' дальше');
        row.append(prev,control,next);
      }
      target.append(row);
    }
    for(const q of ['#parts button','#parts select','#lockerShelf button','#shuffleSuit','#keepSuit']){
      for(const b of document.querySelectorAll(q))b.disabled=!!this.loading;
    }
  }
  select(slot){
    this.slot=slot;
    const current=this.draft[slot];
    $('#firstSuit').setAttribute('aria-pressed',String(slot===0));
    $('#secondSuit').setAttribute('aria-pressed',String(slot===1));
    $('#nameField').hidden=slot===1;
    $('#skinNick').disabled=!!this.loading;
    this.cards.forEach((card,i)=>{
      card.setAttribute('aria-pressed',String(i===current));
      card.disabled=!!this.loading;
    });
    const style=heavySkin(current);
    if(style&&this.section!==5)this.section=0;
    this.tabs.forEach((b,i)=>b.disabled=!!style&&i!==0&&i!==5);
    $('#heavyPanel').hidden=!style||this.section!==0;
    $('#heavyMode').textContent=style?'← Обычные':'Джаггернаут';
    $('#heavyMode').disabled=!!this.loading;
    $('#demoWeapon').hidden=!!style;$('#axeLabel').hidden=!style;
    $('#shuffleSuit').hidden=!!style;
    this.heavyCards.forEach((b,i)=>{
      b.disabled=!!this.loading;b.setAttribute('aria-pressed',String(juggernauts[i].id===current));
    });
    this.controls(current);
    $('#heroCard').style.backgroundColor=style?.tint||skins[current]?.[1]||'#cdf49f';
    $('#skinName').textContent=title(current);
    this.draw();
    $('#saveSuit').disabled=!!this.loading;
    $('#profileNote').textContent=this.loading?'Загружаем профиль…':this.failed?'Профиль недоступен. Выбор действует до обновления страницы.':
      slot?'Костюм напарника для игры вдвоём на одном экране. Хранится на устройстве.':
      this.member?'Ник и скин сохраняются в профиле. Их увидят другие игроки.':
      'Все костюмы доступны. Выбор сохранится в этом браузере.';
  }
  async commit(){
    if(this.saving||this.loading)return;
    const [skin,partner]=this.draft,name=nickname($('#skinNick').value);
    const note=$('#profileNote');
    if(!name&&$('#skinNick').value.trim()){
      note.textContent='Для ника используй буквы, цифры, пробел, дефис или подчёркивание.';return;
    }
    this.saving=true;
    const buttons=this.dialog.querySelectorAll('button,input,select');
    for(const button of buttons)button.disabled=true;
    try{
      if(this.member&&!this.failed){
        note.textContent='Сохраняем…';
        await profile({name,skin});
      }
      const guestSaved=this.member||(save('infectionSkin',skin)&&save('infectionName',name));
      const saved=save('infectionPartner',partner)&&guestSaved;
      this.skin=skin;this.partner=partner;this.name=name;this.field.value=name;
      this.refresh();this.dialog.close();
      if(!saved)$('#result').textContent='Память браузера недоступна. Локальный выбор действует до перезагрузки.';
    }catch{
      note.textContent='Не удалось сохранить профиль. Проверь подключение и повтори попытку.';
    }finally{
      this.saving=false;
      for(const button of buttons)button.disabled=false;
    }
  }
}
