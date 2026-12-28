import { skins,skinId,nickname } from '../config/skins.js';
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
    this.dialog.oncancel=e=>{if(this.saving)e.preventDefault()};
    $('#login').hidden=mode!=='guest';
    $('#logout').hidden=!this.member;
    $('#passState').textContent=this.member?'Вход через ChatGPT':'Гостевой режим';
    this.label();
    if(this.member)this.ready=this.load();
    if(new URLSearchParams(globalThis.location?.search).has('wardrobe')){
      history.replaceState(null,'',location.pathname);
      this.open();
    }
  }
  async load(){
    this.loading=true;
    try{
      const data=await profile();
      this.name=nickname(data.name);this.skin=skinId(data.skin);
      this.field.value=this.name;
      if(this.dialog.open){
        this.draft[0]=this.skin;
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
    $('#suitLabel').textContent='Скины · '+skins[this.skin][0];
    $('#accountLabel').textContent=this.member?'Профиль':$('#login').hidden?'Гость':'Гость · Войти';
    portrait($('#badgeSkin'),this.skin);
  }
  rememberGuest(name){
    if(!this.member)save('infectionName',nickname(name));
  }
  equip(session){
    const heroes=session.match?.players;
    if(!heroes?.length)return;
    heroes[0].skin=this.skin;
    if(heroes[1])heroes[1].skin=this.partner;
  }
  refresh(){
    this.label();
    if(this.app.session&&!this.app.session.remote&&this.app.mode!=='editor'){
      this.equip(this.app.session);
      if(this.app.mode==='menu')this.app.scene.draw(this.app.session.frame());
    }
  }
  open(){
    if(this.app.mode!=='menu'||this.dialog.open)return;
    this.draft=[this.skin,this.partner];
    $('#skinNick').value=this.field.value;
    if(!this.cards){
      this.cards=skins.map(([label,tint],i)=>{
        const card=document.createElement('button'),icon=document.createElement('canvas'),title=document.createElement('span');
        icon.width=icon.height=180;portrait(icon,i);
        title.textContent=label;card.append(icon,title);card.style.backgroundColor=tint;
        card.onclick=()=>{this.draft[this.slot]=i;this.select(this.slot)};
        $('#suits').append(card);return card;
      });
    }
    this.select(0);this.dialog.showModal();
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
    $('#heroCard').style.backgroundColor=skins[current][1];
    $('#skinName').textContent=skins[current][0];
    portrait($('#previewSkin'),current);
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
    const buttons=this.dialog.querySelectorAll('button,input');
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
