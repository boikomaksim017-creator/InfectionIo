// Weights are whole backpack slots. Timers use active world seconds.
export const LIFE=Object.freeze({
  version:1,size:80,pack:48,storage:180,reach:112,grid:84,range:128,vision:1380,
  maxBuild:300,maxBags:150,bagLife:1200,maxProfiles:400,saveSeconds:10,
  day:80,foodSeconds:1680,waterSeconds:1080,virusSeconds:420,illInterval:5,illDamage:6,
  bite:22,acid:12,drugDelay:150,rain:150,collector:4,repair:55,
  turretRange:610,reload:20,clip:80,attack:.48,noise:1280,
  firstPack:18,packDelay:44,packJitter:48,packMin:6,packExtra:8,cap:120,
  packNear:1450,packFar:2400,drift:36,spread:25,retire:155,
  zone:3700,clearance:51,wildStep:6,tracePeriod:30,restockRadius:370,restockDelay:60,
  start:{wood:6,stone:2,cloth:2,food:1,water:2,rounds:1}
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
  timber:{label:'Частокол',cost:{wood:4},hp:85,color:'#b67a43',wall:true,info:'Дешёвая стена'},
  rock:{label:'Каменная стена',cost:{stone:5,wood:1},hp:210,color:'#879599',wall:true,info:'Выдерживает больше ударов'},
  steel:{label:'Бронестена',cost:{scrap:7,stone:2},hp:420,color:'#5b7994',wall:true,info:'Самая прочная стена'},
  door:{label:'Ворота',cost:{wood:4,scrap:2},hp:125,color:'#bd894f',wall:true,info:'Открыть и закрыть рядом'},
  chest:{label:'Склад',cost:{wood:5},hp:95,color:'#cb8d48',info:'Общий ящик на 180 ед.'},
  bed:{label:'Кровать',cost:{wood:4,cloth:3},hp:65,color:'#619e99',info:'Точка возрождения и дом'},
  rain:{label:'Водосборник',cost:{scrap:3,cloth:2},hp:90,color:'#529bc4',info:'1 вода за 150 с, до 4'},
  turret:{label:'Турель',cost:{scrap:6,wire:2,chip:1},hp:130,color:'#80944d',info:'Нужны патроны. Привлекает орду'}
});
export const USE=Object.freeze({
  food:'Сытость +42',water:'Вода +46',rounds:'Боезапас оружия',bandage:'Здоровье +28',
  meds:'−35% инфекции, пауза 150 с',serum:'Полное излечение'
});
export const GUIDES=Object.freeze({nearest:'Ближайшие припасы',home:'Дом',lost:'Потерянный рюкзак'});
export function taskAllowed(s){
  if(typeof s!=='string'||s.length>32)return false;
  if(['take','service','fix','empty','salvage','toggle'].includes(s))return true;
  const [op,key,turn,...rest]=s.split('.');
  if(!key||rest.length)return false;
  if(op==='build')return Object.hasOwn(STRUCTURES,key)&&(turn==='0'||turn==='1');
  if(turn!=null)return false;
  if(op==='track')return Object.hasOwn(GUIDES,key)||Object.hasOwn(ITEMS,key);
  if(op==='make')return Object.hasOwn(RECIPES,key);
  if(op==='use')return Object.hasOwn(USE,key);
  return (op==='put'||op==='get')&&Object.hasOwn(ITEMS,key);
}
export function amount(bag){return Object.values(bag).reduce((a,b)=>a+b,0)}
export function affordable(bag,cost){return Object.entries(cost).every(([k,n])=>(bag[k]||0)>=n)}
export function plan(p,kind,angle,turn){
  const k=LIFE.grid,a=STRUCTURES[kind];
  const x=k*Math.round((p.x+LIFE.range*Math.cos(angle))/k),y=k*Math.round((p.y+LIFE.range*Math.sin(angle))/k);
  const w=a.wall?82:31,h=a.wall?17:31;
  return {x,y,w:turn?h:w,h:turn?w:h,kind,turn};
}
