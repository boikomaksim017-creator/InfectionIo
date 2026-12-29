import { LIFE,STRUCTURES,ITEMS,USE,amount,loadout,affordable,plan } from '../config/survival.js';
import { juggernaut } from '../config/classes.js';
import { arsenal } from '../config/weapons.js';
import { baseArt } from '../render/OutpostArt.js';
import { tiers } from '../render/Hud.js';

function part(parent,tag,cls,text=''){
  const n=document.createElement(tag);n.className=cls;n.textContent=text;parent.append(n);return n;
}
function button(parent,task,text,cls='',ok=true){
  const n=part(parent,'button',cls,text);
  n.type='button';n.disabled=!ok;n.dataset.field=task;return n;
}
function gunArt(scene,parent,weapon){
  const def=arsenal[weapon.gun],c=part(parent,'canvas','armPic');
  c.width=152;c.height=76;
  scene.sprite(def.icon,76,38,116,false,0,c.getContext('2d'));
  c.setAttribute('aria-hidden','true');
}
export function hotbar(field,el,p){
  const disabled=!p.hp||!!field.tab||!!field.kind||juggernaut(p);
  el.hidden=disabled;
  if(disabled)return;
  const slots=[{uid:0,gun:0,ammo:'∞'},...loadout(p)];
  const key=slots.map(a=>a?a.uid+':'+a.gun:'-').join('/');
  if(key!==field.barKey){
    field.barKey=key;el.replaceChildren();
    slots.forEach((a,i)=>{
      const b=button(el,a?'equip.'+a.uid:'','','beltSlot',!!a);
      const label=a?arsenal[a.gun].name:'Свободно';
      b.title=(i+1)+' · '+label;b.setAttribute('aria-label',b.title);
      part(b,'span','beltNum',String(i+1));
      if(a)gunArt(field.app.scene,b,a);
      part(b,'span','ammoNum',a?'':'—');
    });
  }
  slots.forEach((a,i)=>{
    const b=el.children[i];
    b.classList.toggle('picked',p.slot===i);
    if(a&&b.lastChild.textContent!==String(a.ammo))b.lastChild.textContent=a.ammo;
  });
}
export function blueprints(field,box,bag){
  part(box,'div','kitHelp',field.touch?'Выбери постройку, коснись места на земле и нажми «Поставить».':'G поставить  ·  T повернуть  ·  Esc закончить');
  const grid=part(box,'div','plans');
  for(const k of ['timber','hatch','box','chest','low','door','rock','steel','bed','rain','turret']){
    const v=STRUCTURES[k],enough=affordable(bag,v.cost);
    const choice=button(grid,'choose.'+k,'','blueprint',enough);
    const img=part(choice,'canvas','planPic');img.width=248;img.height=194;
    const c=img.getContext('2d'),s=Object.create(field.app.scene);
    s.c=c;s.cam={};
    const scale=v.wall?1.06:1.55;
    c.translate(123,v.wall?104:107);c.scale(scale,scale);
    const b=plan({x:0,y:0},k,0,0);b.x=b.y=0;
    baseArt(s,b,false,true);
    const body=part(choice,'span','');
    part(body,'strong','',v.label);
    part(body,'span','kitHint',v.info);
    const cost=part(body,'span','matCost');
    for(const [item,n] of Object.entries(v.cost))
      part(cost,'span',(bag[item]||0)<n?'missing':'',ITEMS[item][0]+' ×'+n);
    choice.title=v.hp+' HP · '+v.info;
  }
}
function movable(el,zone,action,uid=0){
  el.draggable=true;
  el.addEventListener('dragstart',e=>{
    zone.moving=action;zone.uid=uid;e.dataTransfer.effectAllowed='move';
    e.dataTransfer.setData('text/plain',el.title||'Перенос');
  });
  el.addEventListener('dragend',()=>{zone.moving=null;zone.uid=0});
}
function slotTarget(cell,zone,field,index){
  cell.ondragover=e=>{
    if(!zone.uid)return;
    e.preventDefault();e.dataTransfer.dropEffect='move';
    cell.classList.add('receiving');
  };
  cell.ondragleave=e=>{
    if(!cell.contains(e.relatedTarget))cell.classList.remove('receiving');
  };
  cell.ondrop=e=>{
    if(!zone.uid)return;
    e.preventDefault();e.stopPropagation();cell.classList.remove('receiving');
    const task='move.'+zone.uid+'.'+index;
    zone.moving=null;zone.uid=0;field.select(task);
  };
}
function target(el,zone,field,receiving){
  const valid=()=>zone.moving&&(receiving?/^(put|stash)/:/^(get|draw)/).test(zone.moving);
  el.ondragover=e=>{if(valid()){e.preventDefault();e.dataTransfer.dropEffect='move'}};
  el.ondrop=e=>{
    if(!valid())return;
    e.preventDefault();const task=zone.moving;zone.moving=null;field.select(task);
  };
}
function weapons(field,p,b,side,zone,storage){
  const rack=storage?b.rack:loadout(p),n=storage?STRUCTURES[b.kind].rack:LIFE.weaponSlots;
  const full=storage?!loadout(p).includes(null):b?.rack?.length>=STRUCTURES[b?.kind]?.rack;
  const count=rack.filter(Boolean).length;
  const bar=part(side,'div','carryHead');
  part(bar,'strong','','Оружие  '+count+' / '+n);
  if(!storage&&!juggernaut(p))button(bar,'equip.0','1 · Пистолет','muted',!!p.slot);
  if(!storage&&juggernaut(p)){
    part(side,'div','kitHelp','Джаггернаут сражается только секирой.');return;
  }
  const grid=part(side,'div','gearGrid');
  const visible=storage?Math.min(n,Math.max(4,Math.ceil(rack.length/4)*4)):n;
  for(let i=0;i<visible;i++){
    const a=rack[i],cell=part(grid,'div','gearCell');
    if(!storage)slotTarget(cell,zone,field,i+1);
    if(!storage&&field.touch&&field.reorder){
      button(cell,'move.'+field.reorder+'.'+(i+1),'Слот '+(i+2),'armSlot sortTo');
      part(cell,'span','armName',a?arsenal[a.gun].short||arsenal[a.gun].name:'Свободно');
      continue;
    }
    if(!a){
      cell.classList.add('vacant');cell.textContent=storage?'+':String(i+2);
      continue;
    }
    const def=arsenal[a.gun],active=!storage&&p.slot===i+1;
    const task=(storage?'draw.':'stash.')+a.uid+'.'+b?.id;
    const canMove=!!b?.store&&!full&&!juggernaut(p);
    const icon=button(cell,storage?task:'equip.'+a.uid,'','armSlot',!storage||canMove);
    icon.title=def.name+' · '+a.ammo+'/'+def.cap+(storage?' · взять':' · в руки');
    icon.setAttribute('aria-label',icon.title);
    icon.style.background=active?'#cefa66':tiers[def.tier][1];
    if(!storage)part(icon,'span','beltNum',String(i+2));
    gunArt(field.app.scene,icon,a);
    part(icon,'span','ammoNum',String(a.ammo));
    part(cell,'span','armName',def.short||def.name);
    if(b?.store)button(cell,task,full?'Нет места':storage?'Взять':'Убрать','moveArm',canMove);
    else button(cell,'discard.'+a.uid,'Бросить','dropArm');
    if(field.touch){
      if(!storage)button(cell,'sort.'+a.uid,'Слот','sortArm');
    }else if(!storage)movable(icon,zone,canMove?task:null,a.uid);
    else if(canMove)movable(icon,zone,task);
  }
  if(!storage&&field.touch){
    if(field.reorder)button(side,'sort.'+field.reorder,'Отмена перестановки','muted');
    else part(side,'div','kitHint',count?'Коснись оружия, чтобы взять его в руки. «Слот» меняет порядок.':'Подойди к оружию и нажми «В руки».');
  }else if(!storage)part(side,'div','kitHint',count?'Перетащи оружие, чтобы поменять клавишу.':'E подбирает оружие. Слоты 2–5 доступны и в бою.');
}
function resources(field,p,b,side,zone,storage){
  const bag=storage?b.store:p.bag,limit=storage?STRUCTURES[b.kind].capacity:LIFE.pack;
  const bar=part(side,'div','carryHead');
  part(bar,'strong','','Припасы  '+amount(bag)+' / '+limit);
  if(!storage&&b?.store)button(bar,'empty','Все припасы →','muted',amount(bag)>0&&amount(b.store)<STRUCTURES[b.kind].capacity);
  const items=part(side,'div','resources');
  for(const [k,[name,color]] of Object.entries(ITEMS)){
    if(!bag[k])continue;
    const line=part(items,'div','supplyRow');
    part(line,'i','').style.background=color;
    const label=part(line,'span','supplyName',name+' ×'+bag[k]);
    if(USE[k]&&!storage){
      const use=button(line,'use.'+k,({water:'Пить',food:'Есть',rounds:'Зарядить'})[k]||'Применить','useItem');
      use.title=USE[k];label.title=USE[k];
      if(!b?.store)part(label,'span','kitHint',USE[k]);
    }
    if(!b?.store)continue;
    const task=(storage?'get':'put')+(field.single?'One':'')+'.'+k;
    const ok=storage?amount(p.bag)<LIFE.pack:amount(b.store)<STRUCTURES[b.kind].capacity;
    const move=button(line,task,storage?'← Взять':'Убрать →','moveItem',ok);
    move.title=(field.single?'По одному · ':'Вся стопка · ')+name;
    if(ok&&!field.touch)movable(label,zone,task);
  }
  if(!amount(bag))part(items,'div','kitHint',storage?'Можно складывать припасы и оружие.':'В рюкзаке нет припасов.');
}
export function packPanel(field,box,p,b){
  const sharing=!!b?.store,zone={moving:null};
  if(sharing){
    const tools=part(box,'div','packTools');
    part(tools,'span','',field.touch?'Перенос припасов':'Переноси кнопкой или перетаскивай');
    button(tools,'quantity',field.single?'По одному':'Вся стопка','quantity');
  }
  const columns=part(box,'div',sharing?'carry sharing':'carry');
  for(const storage of sharing?[false,true]:[false]){
    const side=part(columns,'div','packPane');
    side.dataset.side=storage?'store':'player';
    part(side,'div','carryTitle',storage?STRUCTURES[b.kind].label+' · общий доступ':'Мой рюкзак');
    if(sharing)target(side,zone,field,storage);
    weapons(field,p,b,side,zone,storage);
    resources(field,p,b,side,zone,storage);
  }
}
