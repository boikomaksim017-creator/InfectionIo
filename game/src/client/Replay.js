import { arsenal,aimedShot } from '../config/weapons.js';
import { enemies } from '../config/enemies.js';
import { finishes } from '../config/finishes.js';
import { Effects } from '../render/Effects.js';
import { Painter } from '../render/Painter.js';
import { survivor,infected } from '../render/Survivor.js';
import { sprite } from '../render/iso/Pack.js';

const hazards=[['barrel','Взрыв бочки'],['bomber','Взрывник']];
const attacks=[['contact','Укус'],['heavy','Удар танка'],['jump','Прыгун'],['slam','Удар босса'],['acid','Кислота'],
  ...arsenal.map((g,i)=>[i,g.short||g.name]),...hazards];
const targets={normal:'Зомби',runner:'Бегун',tank:'Танк',spitter:'Плевун',jumper:'Прыгун',gold:'Золотой',brute:'Толстяк',small:'Малыш',bomber:'Взрывник',boss:'Босс',human:'Выживший'};

// This standalone page uses the actual painter and effect timeline, without
// a game session, a server, real player data or network requests.
export function replay(sheet){
  document.title='Последний удар · Infection.io';
  document.body.className='reel';
  document.body.innerHTML=`<div id="studio">
    <header><a id="backGame">← В игру</a><b>INFECTION.IO　/　04</b></header>
    <h1>Последний удар</h1>
    <div class="deck">
      <div class="monitor">
        <div class="shot"><canvas width="1120" height="620" id="movie"></canvas>
          <strong id="caption"></strong><small id="number"></small></div>
        <div class="transport">
          <button id="pauseFilm" aria-label="Пауза">Ⅱ</button>
          <input type="range" min="0" max="2000" step="1" value="0" id="seek" aria-label="Кадр">
          <output id="timestamp"></output><button id="again" aria-label="Повторить">↻</button>
        </div>
        <div class="takes"><span>Вариант</span>
          <button>1</button><button>2</button><button>3</button>
          <select aria-label="Скорость" id="rate"><option value=".25">× 0,25</option><option value=".5" selected>× 0,5</option><option value="1">× 1</option></select>
        </div>
      </div>
      <div class="picker">
        <label for="subject">Цель</label><select id="subject"></select>
        <button id="headMode" aria-pressed="false">◎　Хедшот ×2</button><div id="choices"></div>
      </div>
    </div></div>`;
  const $=s=>document.querySelector(s),target=$('#subject'),slider=$('#seek'),play=$('#pauseFilm');
  $('#backGame').href=location.pathname;
  for(const [id,title] of Object.entries(targets))target.add(new Option(title,id));
  const canvas=$('#movie'),p=new Painter(canvas,sheet),c=p.c;
  const game={arena:{width:1120,height:620,walls:[]}};
  const tile=sprite('paving',0).img,pattern=c.createPattern(tile,'repeat');
  const stain=sprite('hazard',3).img;
  let time=0,last=0,weapon=2,take=1,playing=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let fx,triggered;
  const x=502,y=316;
  const mode=$('#headMode');
  function headAllowed(){
    return aimedShot(arsenal[weapon])||weapon==='contact'||weapon==='heavy';
  }
  function isHead(){return headAllowed()&&mode.getAttribute('aria-pressed')==='true'}
  const takes=[...document.querySelectorAll('.takes button')];
  function toggle(value){
    playing=value;play.textContent=value?'Ⅱ':'▶';play.setAttribute('aria-label',value?'Пауза':'Воспроизвести');
  }
  function render(){
    const t=time-.32,type=target.value,human=type==='human',spec=finishes[weapon];
    if(!fx||t<0&&triggered||t<fx.clock){
      fx=new Effects(p,game);triggered=false;
    }
    const a=take===1?-.22:take===2?.32:0;
    const dx=Math.cos(a),dy=Math.sin(a);
    if(t>=0&&!triggered){
      const blast=spec.kind==='boom';
      const event={x,y,weapon,head:isHead(),tick:10,serial:1,id:2,dir:a,dx,dy,
        ...(human?{kind:'wound',dead:true,loss:65,cause:blast?'blast':typeof weapon==='number'?'friendly':weapon,skin:3,held:1}:
          {kind:'blood',type,explosive:blast,lethal:true,scatter:weapon===2})};
      if(human)fx.wound(event);else fx.bleed(event);
      fx.finish(event,take);triggered=true;
    }
    if(t>=0){
      while(fx.clock+1/60<t)fx.step([],fx.clock+1/60);
      fx.step([],t);
    }
    c.save();c.translate(560,310);
    const zoom=type==='boss'?1.5:spec.travel>90?1.84:2.45;
    c.scale(zoom,zoom);c.translate(-x-spec.travel*.4,-y+8);
    c.fillStyle=pattern;c.fillRect(0,0,1120,620);
    for(const j of [y-129,y+138]){
      c.fillStyle='#efe1a4';c.fillRect(0,j,1120,3);
      c.fillStyle='#ffffff99';for(let i=0;i<1120;i+=92)c.fillRect(i,j+7,51,5);
    }
    c.drawImage(stain,x-199,y-76,132,132);
    p.oval(x,y+30,52,25,'#ffffff28');c.strokeStyle='#fff9';c.lineWidth=2;c.stroke();
    if(t<0){
      p.oval(x,y+30,23,7,'#16201647');
      if(human){survivor(c,3,x,y,true,0,{weapon:1})}
      else {c.save();c.translate(x,y);const k=(enemies[type].size||92)/100;c.scale(-k,k);infected(c,type,0);c.restore()}
    }else{
      fx.drawStains();fx.drawBodies();fx.drawSpray();
      if(spec.kind==='boom'&&t<.42)fx.drawBlast({x:x-58,y,size:226},1-t/.42);
      if(t<.11&&['drop','burst','rail','buck','pair'].includes(spec.kind)){
        c.save();c.translate(x,y);c.rotate(a);c.globalAlpha=1-t/.11;
        for(let i=0;i<(weapon===2?7:1);i++){
          c.fillStyle='#fff29f';c.fillRect(-380,0,370,2);c.rotate(.029);
        }
        c.restore();
      }
    }
    c.restore();
    slider.value=String(Math.round(time*1000));$('#timestamp').textContent=time.toFixed(2).replace('.',',')+' с';
  }
  function reset(){
    time=0;fx=null;last=0;
    $('#number').textContent='0'+(take+1)+' / 03';mode.disabled=!headAllowed();
    if(mode.disabled)mode.setAttribute('aria-pressed','false');
    $('#caption').textContent=isHead()?'Хедшот ×2':finishes[weapon].title;
    takes.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===take)));
    for(const el of $('#choices').children)el.setAttribute('aria-pressed',String(el.dataset.source===String(weapon)));
    render();
  }
  function select(){
    const human=target.value==='human';
    const list=human?attacks:[...arsenal.map((g,i)=>[i,g.short||g.name]),...hazards];
    if(!list.some(([key])=>key===weapon))weapon=human?'contact':2;
    $('#choices').replaceChildren();
    for(const [key,name] of list){
      const button=document.createElement('button');button.dataset.source=key;
      const icon=document.createElement('canvas');icon.width=100;icon.height=64;
      const brush=new Painter(icon,sheet);
      const enemy={contact:4,heavy:9,jump:'jumper',slam:11,acid:'spitter',bomber:10,barrel:36};
      brush.sprite(arsenal[key]?.icon??enemy[key],50,32,typeof key==='number'?110:78);
      button.append(icon,name);button.onclick=()=>{weapon=key;toggle(true);reset()};
      $('#choices').append(button);
    }
    reset();
  }
  takes.forEach((b,i)=>b.onclick=()=>{take=i;toggle(true);reset()});
  play.onclick=()=>toggle(!playing);canvas.onclick=play.onclick;
  $('#again').onclick=()=>{toggle(true);reset()};
  target.onchange=select;
  mode.onclick=()=>{mode.setAttribute('aria-pressed',String(!isHead()));toggle(true);reset()};
  slider.oninput=()=>{toggle(false);time=Number(slider.value)/1000;fx=null;render()};
  function frame(now){
    if(playing){
      time+=Math.min(.075,(now-(last||now))/1000)*Number($('#rate').value);
      if(time>=2){take=(take+1)%3;reset()}else render();
    }
    last=now;requestAnimationFrame(frame);
  }
  toggle(playing);select();requestAnimationFrame(frame);
}
