import { COOP } from './coop.js';

// Normal costumes stay cosmetic. Reserved IDs do not change the preset or custom-suit codec.
export const juggernauts=[
  {id:1001,name:'Кузня',tint:'#ffd496',accent:'#ff6729',rim:'#ffdf77',steel:'#485065',shade:'#252c3e',glow:'#ffed79'},
  {id:1002,name:'Полюс',tint:'#bde8ff',accent:'#13b3d4',rim:'#eeffff',steel:'#9bb8d1',shade:'#334563',glow:'#72fffd'}
];
export function heavySkin(id){return id===1001?juggernauts[0]:id===1002?juggernauts[1]:null}
export const skins=[
  ['Классика','#e6e9df','#fffefa'],
  ['Курьер','#ffe0aa','#ff9236'],
  ['Медик','#ffd8cf','#fff9e3'],
  ['Дозор','#c0e0ff','#5095e8'],
  ['Химзащита','#ffef95','#ffcc1a'],
  ['Разведчик','#cae7bc','#7ab268'],
  ['Механик','#ffcdac','#dc5943'],
  ['Призрак','#dad5fa','#7668c7'],
  ['Пожарный','#ffd4c7','#fa4930'],
  ['Пилот','#beeae8','#3abdbb'],
  ['Киберпанк','#f5ccec','#e451a9'],
  ['Север','#cde7f7','#ecf6ff']
];
export function skinId(value){
  return Number.isSafeInteger(value)&&(heavySkin(value)||(value>=0&&value<skins.length)||(value>=base&&value<base+limit))?value:0;
}
export function nickname(value){
  return (typeof value==='string'?value:'').slice(0,64).normalize('NFKC').replace(/[^\p{L}\p{N} _-]/gu,'')
    .trim().replace(/ +/g,' ').slice(0,COOP.nickLength).trim();
}

// Mixed-radix encoding stays exact in SQLite, JSON and the guest save.
// Field order and radices are the wardrobe v1 wire format.
export const palette=['#34495a','#629358','#ef593c','#ffbe27','#54c1c9','#497fe1','#865ac3','#ff76ad','#f7f2db','#33303b','#9c643f','#aaca32'];
export const complexions=['#ffc484','#d98952','#934c34','#5c3229','#ffdbb9','#edac81'];
export const dyes=['#39252a','#bd572b','#ffca50','#f3eee1','#637483','#cc3574','#2a8b8b','#171a25'];
export const choices=[
 ['face','Лицо','Квадрат,Овал,Скулы'],
 ['tone','Кожа',complexions],
 ['eyes','Глаза','Ясные,Прищур,Удивление,Шрам'],
 ['brow','Брови','Хмурые,Прямые,Домиком,С вызовом'],
 ['mouth','Рот','Ухмылка,Оскал,Серьёзный,Крик'],
 ['hair','Причёска','Наголо,Ёжик,Чёлка,Ирокез,Кудри,Узел,Пробор,Дреды'],
 ['dye','Волосы',dyes],
 ['beard','Борода','Нет,Щетина,Усы,Борода,Бакенбарды,Эспаньолка'],
 ['hat','Головной убор','Нет,Каска,Кепка,Берет,Капюшон,Повязка,Шапка,Шлем'],
 ['gear','Аксессуар','Нет,Очки,Визор,Респиратор,Маска,Повязка,Сигара,Череп'],
 ['shirt','Одежда','Майка,Куртка,Броня,Разгрузка,Медик,Комбинезон'],
 ['cloth','Верх',palette],
 ['pants','Низ','Карго,Шорты,Наколенники,Камуфляж'],
 ['trousers','Брюки',palette],
 ['boots','Обувь','Берцы,Кеды,Ботинки'],
 ['accent','Снаряжение',palette]
].map(([key,title,values])=>({key,title,values:typeof values==='string'?values.split(','):values,colors:Array.isArray(values)}));
const base=2**44,limit=choices.reduce((n,opt)=>n*opt.values.length,1);
const builds=[
 [0,0,0,0,0,1,0,1,5,0,0,1,0,0,0,2],
 [1,1,0,3,0,2,7,0,2,0,1,2,1,9,1,3],
 [1,4,0,1,2,5,0,0,3,4,4,8,0,4,1,2],
 [0,2,1,0,2,0,0,2,1,2,2,5,2,0,0,5],
 [2,0,2,1,3,0,0,0,4,3,5,3,2,3,2,3],
 [0,3,1,3,2,7,7,4,3,0,3,1,3,1,0,1],
 [0,1,3,0,1,1,1,3,6,0,1,2,0,0,2,9],
 [2,4,0,0,3,0,7,0,4,7,2,6,2,9,0,9],
 [0,2,1,0,0,4,0,2,1,3,5,2,2,9,2,3],
 [1,5,1,2,1,6,2,0,7,2,1,4,0,0,2,8],
 [2,1,0,0,1,3,5,5,0,1,3,9,1,6,1,7],
 [0,4,0,1,0,2,3,3,6,1,1,8,3,0,0,4]
];
export function encodeSuit(parts){
  let n=0;
  for(let i=choices.length-1;i>=0;i--){
    const {key,values}=choices[i],v=parts[key];
    if(!Number.isInteger(v)||v<0||v>=values.length)throw Error('Недоступная деталь');
    n=n*values.length+v;
  }
  return base+n;
}
export function outfit(id){
  const k=skinId(id),preset=builds[heavySkin(k)?3:k],p={};
  let n=k-base;
  choices.forEach(({key,values},i)=>{
    p[key]=preset?preset[i]:n%values.length;
    n=Math.floor(n/values.length);
  });
  return p;
}
