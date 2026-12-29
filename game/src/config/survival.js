// Weights are whole backpack slots. Timers use active world seconds.
export const LIFE=Object.freeze({
  version:1,size:80,pack:48,storage:180,weaponSlots:4,drawTime:.22,reach:112,grid:84,range:128,buildReach:280,snap:105,wallDepth:16,vision:1380,
  maxBuild:300,maxBags:150,bagLife:1200,maxProfiles:400,saveSeconds:10,
  day:80,foodSeconds:1680,waterSeconds:1080,virusSeconds:420,illInterval:5,illDamage:6,
  bite:22,acid:12,drugDelay:150,rain:150,collector:4,repair:55,
  turretRange:610,reload:20,clip:80,attack:.48,noise:1280,
  firstPack:18,packDelay:44,packJitter:48,packMin:6,packExtra:8,cap:120,
  packNear:1450,packFar:2400,drift:36,spread:25,retire:155,
  zone:3700,clearance:51,wildStep:6,tracePeriod:30,restockRadius:370,restockDelay:60,
  start:{wood:6,stone:2,cloth:2,food:1,water:2,rounds:1}
});
// The half angle is measured from the zombie's facing direction in world space.
export const SIGHT=Object.freeze({
  halfAngle:Math.PI/3,range:360,eyeForward:4,eyeSide:5,arrival:14
});
export const ITEMS=Object.freeze({
  wood:['Дерево','#cc9450',5,540],stone:['Камень','#98abb9',4,720],
  scrap:['Металл','#819caa',4,960],cloth:['Ткань','#dfb0d7',3,780],
  wire:['Провод','#ff9255',2,1080],chip:['Микросхема','#52d5bf',1,1800],
  powder:['Порох','#9890d8',2,1200],herb:['Травы','#8cd963',2,720],
  food:['Консервы','#ffbd4e',2,900],water:['Вода','#64c8ff',2,780],
  rounds:['Патроны','#ffcf59',2,1200],bandage:['Бинт','#f3eabd',1,1080],
  meds:['Лекарство','#ff8490',1,1800],serum:['Сыворотка','#b89aff',1,2400]
});
export const RECIPES=Object.freeze({
  bandage:{cloth:1,herb:1},meds:{herb:2,cloth:2},serum:{meds:2,herb:2},
  rounds:{powder:1,scrap:1},wire:{scrap:2},chip:{wire:3,scrap:4,powder:1}
});
export const STRUCTURES=Object.freeze({
  timber:{label:'Деревянная стена',cost:{wood:4},hp:140,color:'#b5763a',wall:true,info:'Высокая, блокирует выстрелы'},
  box:{label:'Сундук',cost:{wood:3},hp:65,color:'#dca152',capacity:60,rack:4,info:'60 припасов · 4 оружейных слота'},
  chest:{label:'Склад',cost:{wood:5},hp:95,color:'#668a82',capacity:LIFE.storage,rack:12,info:'180 припасов · 12 оружейных слотов'},
  low:{label:'Низкая баррикада',cost:{wood:2},hp:48,color:'#a57a55',wall:true,info:'Вблизи можно стрелять поверх'},
  rock:{label:'Каменная стена',cost:{stone:5,wood:1},hp:210,color:'#879599',wall:true,info:'Выдерживает больше ударов'},
  steel:{label:'Бронестена',cost:{scrap:7,stone:2},hp:420,color:'#5b7994',wall:true,info:'Самая прочная стена'},
  hatch:{label:'Деревянная дверь',cost:{wood:3},hp:78,color:'#b67943',wall:true,gate:true,info:'G · открыть или закрыть'},
  door:{gate:true,label:'Ворота',cost:{wood:4,scrap:2},hp:125,color:'#bd894f',wall:true,info:'Открыть и закрыть рядом'},
  bed:{label:'Кровать',cost:{wood:4,cloth:3},hp:65,color:'#619e99',info:'Точка возрождения и дом'},
  rain:{label:'Водосборник',cost:{scrap:3,cloth:2},hp:90,color:'#529bc4',info:'1 вода за 150 с, до 4'},
  turret:{label:'Турель',cost:{scrap:6,wire:2,chip:1},hp:130,color:'#80944d',info:'Нужны патроны. Привлекает орду'}
});
export const USE=Object.freeze({
  food:'Сытость +42',water:'Вода +46',rounds:'Боезапас оружия',bandage:'Здоровье +28',
  meds:'−35% инфекции, пауза 150 с',serum:'Полное излечение'
});
export const GUIDES=Object.freeze({base:'Моя база',nearest:'Ближайшие припасы',camp:'Поляна для базы',depot:'Ближайшее хранилище',fort:'Военная база',clinic:'Медпункт',mill:'Лесопилка',pit:'Карьер',home:'Дом',lost:'Потерянный рюкзак'});
export function taskAllowed(s){
  if(typeof s!=='string'||s.length>32)return false;
  if(/^move\.[1-9]\d{0,11}\.[1-9]\d?$/.test(s))return Number(s.split('.')[2])<=LIFE.weaponSlots;
  if(/^(?:equip|discard)\.(?:0|[1-9]\d{0,11})$/.test(s))return true;
  if(/^(?:stash|draw)\.[1-9]\d{0,11}\.-[1-9]\d{0,9}$/.test(s))return true;
  if(/^pin\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(s))return true;
  if(['pin','unpin','take','service','fix','empty','salvage','toggle','harvest','passage'].includes(s))return true;
  const [op,key,turn,...rest]=s.split('.');
  if(!key||rest.length)return false;
  if(op==='build')return Object.hasOwn(STRUCTURES,key)&&(turn==='0'||turn==='1');
  if(turn!=null)return false;
  if(op==='track')return Object.hasOwn(GUIDES,key)||Object.hasOwn(ITEMS,key);
  if(op==='make')return Object.hasOwn(RECIPES,key);
  if(op==='use')return Object.hasOwn(USE,key);
  return ['put','get','putOne','getOne'].includes(op)&&Object.hasOwn(ITEMS,key);
}
// The selected gun lives on the actor, with precisely one reserved slot.
export function loadout(p){
  const slots=p.arms?.slice()||Array(LIFE.weaponSlots).fill(null);
  if(p.slot&&p.gun)slots[p.slot-1]={uid:p.heldId,gun:p.gun,ammo:p.ammo,load:p.load||0};
  return slots;
}
export function amount(bag){return Object.values(bag).reduce((a,b)=>a+b,0)}
export function affordable(bag,cost){return Object.entries(cost).every(([k,n])=>(bag[k]||0)>=n)}

export const LAND=Object.freeze({
  patch:1400,recheck:12,hitDelay:.42,hitCount:3,wood:4,stone:3,regen:540,noise:530,
  siteStep:3,activate:2550,retire:3250,alert:1900,avoid:1050,reset:1500,defenders:190,
  footprint:660,clearing:840,access:100,radar:3300
});
export const DESTINATIONS=Object.freeze({
  fort:{color:'#b74134',hint:'Оружие, патроны и электроника · особо опасно',count:24,items:['rounds','powder','chip','rounds','wire']},
  clinic:{color:'#278575',hint:'Лекарства, травы и бинты · опасно',count:9,items:['meds','bandage','herb','cloth','water']},
  mill:{color:'#ad642b',hint:'Дерево и металл · небольшая группа',count:5,items:['wood','wood','wood','scrap','food']},
  pit:{color:'#5d7087',hint:'Камень, металл и порох · опасно',count:8,items:['stone','stone','scrap','scrap','powder']}
});

// The raw cursor is clamped before snapping. Only the server pays and builds.
export function plan(p,kind,angle,turn,blocks=[],distance=0){
  const k=LIFE.grid,a=STRUCTURES[kind];
  const r=a.wall&&distance?Math.min(LIFE.buildReach,Math.max(58,distance)):LIFE.range;
  const x=p.x+r*Math.cos(angle),y=p.y+r*Math.sin(angle);
  const w=a.wall?k:31,h=a.wall?LIFE.wallDepth:31;
  const b={x:k*Math.round(x/k),y:k*Math.round(y/k),w:turn?h:w,h:turn?w:h,kind,turn};
  if(!a.wall)return b;
  let best=LIFE.snap;
  const tryAt=(u,v)=>{
    const d=Math.hypot(u-x,v-y);
    if(d>=best||Math.hypot(u-p.x,v-p.y)>LIFE.buildReach+45)return;
    if(blocks.some(q=>Math.abs(q.x-u)<q.w+b.w&&Math.abs(q.y-v)<q.h+b.h))return;
    b.x=u;b.y=v;b.snapped=true;best=d;
  };
  for(const q of blocks){
    if(!STRUCTURES[q.kind]?.wall||Math.hypot(x-q.x,y-q.y)>k*2+LIFE.snap)continue;
    for(const s of [-1,1]){
      if(turn===q.turn){
        if(!turn)tryAt(q.x+s*(q.w+b.w),q.y);
        else tryAt(q.x,q.y+s*(q.h+b.h));
      }else for(const v of [-1,1]){
        // Put the end grain against the other face, flush on the outside.
        if(turn)tryAt(q.x+s*(q.w-b.w),q.y+v*(q.h+b.h));
        else tryAt(q.x+s*(b.w-q.w),q.y+v*(q.h+b.h));
      }
    }
  }
  return b;
}
