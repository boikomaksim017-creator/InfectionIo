import { textureCount } from '../config/textures.js';
import { landmarks } from '../config/places.js';
import { COVER } from '../config/coop.js';
import { REGION,regional,WORLD, EDITOR, STANDARD, GAME, DISTRICTS, SURFACES } from '../config/rules.js';
import { guns } from '../config/weapons.js';
import { CITY } from '../config/city.js';
import { dist } from '../core/math.js';

export const catalog={
  start:{label:'Старт',icon:0,size:116}, nest:{label:'Зомби',icon:4,size:105},
  home:{label:'Дом',kind:'home',w:119,h:86},
  shop:{label:'Магазин',kind:'shop',w:140,h:98},
  depot:{label:'Склад',kind:'depot',w:165,h:105},
  fountain:{label:'Фонтан',kind:'fountain',w:57,h:40},
  wall:{label:'Бетон',w:54,h:28,icon:37,size:116},
  brick:{label:'Стена',w:99,h:23,icon:'brick',size:200},
  barricade:{label:'Баррикада',w:84,h:19,icon:'barricade',size:172,hp:COVER.health},
  fence:{label:'Забор',w:84,h:19,icon:'fence',size:170,hp:14},
  crate:{label:'Ящик',w:36,h:35,icon:38,size:84,hp:7},
  barrel:{label:'Бочка',icon:36,size:78},lamp:{label:'Фонарь',size:86},
  med:{label:'Аптечка',icon:27,size:62},ammo:{label:'Патроны',icon:25,size:62},
  armor:{label:'Броня',icon:28,size:69},energy:{label:'Энергия',icon:29,size:69}
};
['Авто','Пикап','Фургон','Полиция'].forEach((label,i)=>{
  catalog['car'+i]={label,icon:32+i,w:79,h:43,size:181};
});
guns.forEach((g,i)=>{
  if(i)catalog['gun'+i]={label:g.short||g.name,title:g.name,gun:i,icon:g.icon,size:88};
});
for(const [id,label,size] of [[42,'Куст',106],[43,'Люк',64],[38,'Декор',62],[39,'Конус',49],[40,'Трава',46],[41,'Трещина',75],['bench','Скамья',88],['parking','Знак',61]]){
  catalog['prop'+id]={label,prop:id,size};
}
for(const [key,label,w,h,rise] of landmarks)catalog[key]={label,w,h,rise,size:2*Math.max(w,h*1.6)};
// Retain the exact 0.1.5 / 0.1.6 footprints.
catalog.prop4165={...catalog.prop41,size:65};
for(const [kind,w,h] of [['home',117.5,87],['shop',137.5,83],['shop',142,86],['depot',182.5,115],['shop',115,91]]){
  catalog[kind+w+'x'+h]={...catalog[kind],w,h};
}
export function limits(size){return regional(size)?REGION:WORLD}
export function dimensions(size){
  if(regional(size))return {width:size*REGION.district,height:size*REGION.district};
  return {width:size*WORLD.districtW,height:size*WORLD.districtH};
}
export function district(x,y,size){
  if(regional(size))return Math.floor(y/REGION.district)*size+Math.floor(x/REGION.district);
  return Math.floor(y/WORLD.districtH)*size+Math.floor(x/WORLD.districtW);
}
export function footprint(o){
  const def=catalog[o.t], k=o.scale??1, swap=o.turn%2===1;
  const w=(def.w||def.size*.44)*k,h=(def.h||def.size*.44)*k;
  return {w:swap?h:w,h:swap?w:h};
}
export const isWall=o=>Boolean(catalog[o.t].w);
export const canTransform=t=>Boolean(catalog[t]?.w||catalog[t]?.prop!==undefined);
export const decor=t=>catalog[t].prop!==undefined||t==='lamp';
export function blocked(a,b,pad){
  const {w,h}=footprint(b);
  return Math.abs(a.x-b.x)<w+pad&&Math.abs(a.y-b.y)<h+pad;
}
export function fits(o,size){
  const {width,height}=dimensions(size),{w,h}=isWall(o)?footprint(o):{w:0,h:0};
  return o.x>=Math.max(w,WORLD.marginX)&&o.x<=width-Math.max(w,WORLD.marginX)&&
         o.y>=Math.max(h,WORLD.marginTop)&&o.y<=height-Math.max(h,WORLD.marginBottom);
}
export function placement(layout,obj,ignore){
  if(!fits(obj,layout.size))return 'Слишком близко к краю карты';
  const others=layout.items.filter(a=>a!==ignore),box=isWall(obj);
  if(others.length>=limits(layout.size).maxObjects)return 'Лимит объектов на карте';
  if(box&&others.filter(isWall).length>=limits(layout.size).maxWalls)return 'Лимит препятствий на карте';
  if(regional(layout.size)&&dynamic(obj)&&others.filter(dynamic).length>=WORLD.maxObjects)return 'Лимит активных предметов';
  for(const a of others){
    if(box&&isWall(a)){
      const d=footprint(obj),b=footprint(a);
      if(Math.abs(obj.x-a.x)<d.w+b.w+EDITOR.gap&&Math.abs(obj.y-a.y)<d.h+b.h+EDITOR.gap)return 'Оставьте проход между препятствиями';
    }else if(box?blocked(a,obj,decor(a.t)?EDITOR.decorClearance:EDITOR.clearance):isWall(a)?blocked(obj,a,decor(obj.t)?EDITOR.decorClearance:EDITOR.clearance):dist(obj,a)<EDITOR.spacing)
      return 'Это место занято';
  }
  return '';
}
function dynamic(o){return (!isWall(o)&&!decor(o.t))||catalog[o.t].hp!==undefined}
export class Layout {
  static empty(size=WORLD.standard){
    if(!WORLD.sizes.includes(size))throw Error('Размер недоступен');
    const {width,height}=dimensions(size);
    return {version:regional(size)?WORLD.version:WORLD.classicVersion,name:'Новая карта',size,settings:{...STANDARD},ground:{},
      tiles:Array(size*size).fill(regional(size)?'grass':'block'),items:[{t:'start',x:width/2,y:height/2}]};
  }
  static read(data){
    const fail=()=>{throw new Error('Неверный формат карты')};
    if(!data||![1,2,WORLD.classicVersion,WORLD.version].includes(data.version)||typeof data.name!=='string')fail();
    const old=data.version===1,size=old?WORLD.standard:data.size;
    if(regional(size)!==(data.version===WORLD.version)||!WORLD.sizes.includes(size)||!Array.isArray(data.tiles)||data.tiles.length!==size*size||
      data.tiles.some(t=>typeof t!=='string'||(!Object.hasOwn(DISTRICTS,t)&&!(regional(size)&&t!=='clear'&&Object.hasOwn(SURFACES,t))))||
      !Array.isArray(data.items)||data.items.length>limits(size).maxObjects)fail();
    const items=data.items.map(o=>{
      if(!o||typeof o.t!=='string'||!Object.hasOwn(catalog,o.t)||!Number.isInteger(o.x)||!Number.isInteger(o.y))fail();
      const {t,x,y}=o,turn=old?0:o.turn??0,scale=old?1:o.scale??1;
      if(![0,1,2,3].includes(turn)||!WORLD.scales.includes(scale)||(!canTransform(t)&&(turn||scale!==1)))fail();
      const item={t,x,y,turn,scale};
      if(data.version>=3&&o.texture!==undefined){
        const n=o.texture;
        if(!Number.isInteger(n)||n<0||n>=textureCount(catalog[t].kind||t))fail();
        item.texture=n;
      }
      if(!fits(item,size))fail();
      return item;
    });
    const hard=items.filter(isWall);
    if(hard.length>limits(size).maxWalls||items.filter(dynamic).length>WORLD.maxObjects||items.filter(a=>a.t==='start').length!==1)fail();
    for(const a of items){
      if(!isWall(a)&&!decor(a.t)&&hard.some(b=>blocked(a,b,a.t==='start'?35:15)))fail();
    }
    const {waves,count,bossEvery,bossHp}=old?STANDARD:data.settings||{};
    if(![waves,count,bossEvery,bossHp].every(Number.isInteger)||waves<1||waves>GAME.maxWaves||
       (count!==0&&(count<GAME.minCount||count>GAME.maxCount))||bossEvery<0||bossEvery>waves||
       bossHp<EDITOR.minBossHp||bossHp>EDITOR.maxBossHp)fail();
    const ground={}, {width,height}=dimensions(size);
    if(!old){
      if(!data.ground||typeof data.ground!=='object'||Array.isArray(data.ground))fail();
      if(regional(size)&&Object.keys(data.ground).length>REGION.maxPaint)fail();
      for(const [key,value] of Object.entries(data.ground)){
        const i=Number(key);
        if(!Number.isInteger(i)||i<0||String(i)!==key||i>=width*height/WORLD.cell**2||
          typeof value!=='string'||value==='clear'||!Object.hasOwn(SURFACES,value))fail();
        ground[key]=value;
      }
    }
    return {version:regional(size)?WORLD.version:WORLD.classicVersion,name:data.name.trim().slice(0,WORLD.maxName)||'Моя карта',size,
      items,tiles:data.tiles.slice(),ground,settings:{waves,count,bossEvery,bossHp}};
  }
}
// Place new weapons in existing, validated pickup spots. Keep the four starter directions.
const extraGear={2240:14,510:15,3285:16,963:17,695:18,3750:19,1890:20,2950:21,1470:22,1260:23,2640:24,900:25,2420:26};
export const stockCity=Layout.read({...Layout.read(CITY),items:[...CITY.items.map(o=>
  ['gun1','gun2','gun3','gun4'].includes(o.t)&&extraGear[o.x]?{...o,t:'gun'+extraGear[o.x]}:o),
  {t:'barricade',x:1860,y:1290,turn:1},
  {t:'barricade',x:2360,y:1240,turn:1}
]});
