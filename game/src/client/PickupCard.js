import { loadout } from '../config/survival.js';
import { $ } from '../editor/Palette.js';
import { GAME,SCREEN } from '../config/rules.js';
import { dist,clamp } from '../core/math.js';
import { guns } from '../config/weapons.js';
import { tiers } from '../render/Hud.js';

export function pickupState(g){
  const item=g?.nearItem;
  if(!item||!g.p.hp||g.over)return null;
  const ready=dist(item,g.p)<GAME.exchange;
  if(g.survival&&ready){
    if(!loadout(g.p).includes(null))return {item,ready:false,label:'Нет места'};
    return {item,ready,label:g.p.slot?'В рюкзак':'В руки'};
  }
  return {item,ready,label:ready?(g.p.gun?'Сменить':'Взять'):'Подойди ближе'};
}

// This panel is a sibling of the arena, so tapping it never becomes a shot.
export class PickupCard {
  constructor(app){
    this.app=app;
    this.card=$('#pickupCard');
    this.take=$('#takeGun');
    this.pad=$('#touchSwap');
    this.take.onclick=()=>{
      const current=pickupState(app.scene.g);
      if(this.card.hidden||app.mode!=='play'||!current?.ready||this.take.disabled)return;
      app.swap=true;
      this.take.blur();
    };
  }
  hide(){
    this.padTask=null;
    if(!this.card.hidden)this.card.hidden=true;
    if(this.pad.textContent!=='Оружие')this.pad.textContent='Оружие';
    this.last=null;
  }
  // The belt occupies the popup area in survival. Use the same thumb button
  // for the offer and its action, without covering the character or the belt.
  fieldButton(g,state){
    const {app,pad}=this;
    if(!this.card.hidden)this.card.hidden=true;
    this.last=null;
    const gun=state&&guns[state.item.gun];
    let task='make',text='Крафт';
    if(app.field.kind){task='turn';text='Повернуть'}
    else if(state?.ready){
      task='pickup';
      text=(gun.short||gun.name)+'\n'+state.label+' · '+state.item.ammo;
    }else if(state&&dist(g.p,state.item)<GAME.exchange){task='bag';text='Нет места\nРюкзак'}
    this.padTask=task;
    if(pad.textContent!==text)pad.textContent=text;
  }
  useFieldButton(){
    const a=this.app;
    if(a.field.tab||!this.padTask)return;
    if(this.padTask==='pickup'){
      if(!a.field.kind&&pickupState(a.scene.g)?.ready)a.swap=true;
    }else a.field.select(this.padTask);
  }
  update(scene){
    const {app,card}=this,{g,view,mobile}=scene;
    const state=pickupState(g);
    if(g.survival&&mobile&&app.mode==='play')return this.fieldButton(g,state);
    if(!state||g.survival&&(app.field?.tab||app.field?.kind)||app.mode!=='play'||app.showBoard||app.mouse.down||
       g.foes.some(z=>(z.windup||z.flight)&&dist(g.p,z)<200)){
      this.hide();return;
    }
    const {item,ready,label}=state;
    const gun=guns[item.gun],tier=tiers[gun.tier];
    const key=[item.gun,item.ammo,label,!!mobile].join('/');
    if(this.last!==key){
      this.last=key;
      const icon=$('#pickupIcon'),c=icon.getContext('2d');
      c.clearRect(0,0,100,100);
      scene.sprite(gun.icon,50,50,98,false,0,c);
      icon.style.background=tier[1];
      $('#pickupTitle').textContent=gun.short||gun.name;
      $('#pickupAmmo').textContent=tier[0]+' · '+item.ammo+'/'+gun.cap;
      $('#pickupAmmo').style.color=tier[2];
      $('#pickupPerk').textContent=gun.perk;
      $('#pickupStats').textContent='Урон '+gun.power+(gun.pellets?' × '+gun.pellets:'')+
        '  ·  '+(1/gun.delay).toFixed(1).replace('.',',')+' выстр./с';
      this.take.disabled=!ready;
      this.take.textContent=(!mobile&&ready?'E · ':'')+label;
      this.take.setAttribute('aria-label',ready?label+' — '+gun.name:label);
      this.pad.textContent=ready?label:'Оружие';
      card.hidden=false;
    }
    const canvas=app.canvas,w=canvas.clientWidth,h=canvas.clientHeight;
    const scale=mobile?w/view.w:w/SCREEN.width;
    const anchor=scene.screen(g.p);
    const px=anchor.x*scale,py=(anchor.y+(mobile?0:SCREEN.top))*scale;
    // In landscape the sticks share the field. Reserve their actual size, including large pads.
    const landscape=mobile&&matchMedia('(orientation:landscape)').matches;
    const inset=landscape?Math.ceil(app.controls.fire.offsetWidth+w*.035+9):6;
    const gap=w-2*inset,tight=landscape&&gap<226;
    // Very short embedded windows leave only a strip between the two HUD panels.
    const mini=tight&&w/mobile.ui<580&&h<470;
    if(card.classList.contains('mini')!==mini)card.classList.toggle('mini',mini);
    const maxWidth=mini?Math.floor(w-237*mobile.ui)+'px':landscape&&!tight?gap+'px':'';
    if(card.style.maxWidth!==maxWidth)card.style.maxWidth=maxWidth;
    const cw=card.offsetWidth,ch=card.offsetHeight;
    const margin=Math.max(43,scale*85,scene.danger?45*scale+39:0);
    const bar=mobile?Math.ceil(56*mobile.ui):SCREEN.top*scale;
    const below=py+Math.max(31,scale*58),above=py-margin-ch;
    const limit=landscape?h-64:h-7;
    const clearTop=mobile&&!landscape?Math.ceil(121*mobile.ui):bar+4;
    const useBelow=!tight&&below+ch<=limit&&(above<clearTop||landscape&&h<470);
    const side=landscape&&!tight?inset:6;
    const x=mini?(w-cw)/2+19*mobile.ui:clamp(px-cw/2,side,w-cw-side);
    const y=mini?bar+3:clamp(useBelow?below:above,bar+4,limit-ch);
    const pos='translate('+Math.round(canvas.offsetLeft+x)+'px,'+Math.round(canvas.offsetTop+y)+'px)';
    if(card.style.transform!==pos)card.style.transform=pos;
  }
}
