import { graphic } from './Board.js';
import { U,V } from '../render/iso/Projection.js';
import { landmarks } from '../config/places.js';
import { Painter } from '../render/Painter.js';
import { catalog } from '../world/layout.js';
import { SURFACES,DISTRICTS } from '../config/rules.js';
import { guns } from '../config/weapons.js';

export const groups={
  'Город':['start','nest','barricade','home','shop','depot','wall','brick','fence','crate','car0','car1','car2','car3','barrel','fountain'],
  'Оружие':guns.slice(1).map((_,i)=>'gun'+(i+1)),
  'Запасы':['med','ammo','armor','energy','barrel','crate'],
  'Декор':['prop42','prop43','lamp','propbench','propparking','prop38','prop39','prop40','prop41','fountain'],
  'Кисть':Object.keys(SURFACES).concat(Object.keys(DISTRICTS).map(k=>'tile-'+k)),
  'Локации':landmarks.map(a=>a[0]),
  'Матч':[]
};
export const $=q=>document.querySelector(q);
export const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
export function label(t){
  return catalog[t]?.label||SURFACES[t]||DISTRICTS[t.slice(5)];
}
export function thumbnail(t,sheet,city,texture=0,turn=0){
  const pic=document.createElement('canvas');pic.width=160;pic.height=112;
  const r=new Painter(pic,sheet),c=r.c,d=catalog[t];
  c.translate(80,56);
  const asset=d&&city&&graphic(city,{t,x:0,y:0,texture,turn});
  if(asset){
    // Crop atlas padding for readable landmarks, lamps and cars in small tiles.
    const {img,width,height}=asset;
    const px=img.getContext('2d').getImageData(0,0,width,height).data;
    let x0=width,y0=height,x1=0,y1=0;
    for(let i=3;i<px.length;i+=4)if(px[i]>55){
      const offset=(i-3)/4,x=offset%width,y=Math.floor(offset/width);
      x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
    }
    const w=x1-x0+5,h=y1-y0+5,k=Math.min(148/w,102/h);
    c.drawImage(img,x0-2,y0-2,w,h,-w*k/2,-h*k/2,w*k,h*k);
  }else if(!d){
    const key=t.startsWith('tile-')?t.slice(5):t;
    if(city&&key!=='clear'){
      c.save();c.transform(U,V,-U,V,0,0);c.scale(.32,.32);
      r.rect(-138,-123,276,246,8,city.get(c,key==='park'?'grass':key),'#344338',8);
      if(t==='tile-road')for(let x=-126;x<132;x+=84){c.fillStyle='#fff';c.fillRect(x,-10,52,16)}
      c.restore();
      if(key==='parking')r.text('P',0,17,51,'white');
      if(key==='park')r.sprite(42,0,-12,74);
      return pic;
    }
    const fill=key==='clear'?'#ffede5':key==='parking'?'#f8f6f0':r.textures.get(c,key==='park'?'grass':key);
    r.rect(-69,-41,138,82,9,fill);
    if(key==='park')r.sprite(42,0,-4,69);
    if(t==='tile-road')for(let x=-60;x<60;x+=36){c.fillStyle='#fff';c.fillRect(x,-4,25,8)}
    if(key==='parking')r.text('P',0,24,69,'#637993');
    if(key==='clear')r.text('×',0,22,74,'#b23224');
  }else{
    const scale=d.kind||d.rise?Math.min(67/d.w,43/d.h):d.w?140/d.size:['start','nest'].includes(t)?.76:t==='lamp'?1:108/d.size;
    c.scale(scale,scale);r.object({t,x:0,y:0},true);
  }
  return pic;
}
const icons={
 cube:'M12 2 2 7v10l10 5 10-5V7L12 2Zm0 20V12M2 7l10 5 10-5',
 swatch:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z',
 left:'M20 12H4m7-7-7 7 7 7',plus:'M4 12h16M12 4v16',minus:'M4 12h16',
 play:'M6 4v16l13-8Z',pen:'M4 16L16 4l4 4L8 20H4ZM14 6l4 4',
 move:'M2 12h20m-4-4 4 4-4 4M6 8l-4 4 4 4M12 2v20M8 6l4-4 4 4M8 18l4 4 4-4',
 erase:'M3 14 14 3l7 7-10 10H9Zm5-5 7 7m-6 4h12',
 upload:'M4 15v5h16v-5M12 15V3m-5 5 5-5 5 5',download:'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',
 undo:'M9 5 3 11l6 6M4 11h10q7 0 7 8',redo:'M15 5l6 6-6 6m5-6H10q-7 0-7 8',
 grid:'M3 3h18v18H3zM9 3v18m6-18v18M3 9h18M3 15h18',
 trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7'
};
export function addIcons(){
 for(const el of document.querySelectorAll('[data-icon]')){
   const id=el.dataset.icon;
   el.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" class="ico" viewBox="0 0 24 24" fill="'+(id==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[id]+'"/></svg>');
   if(el.title)el.setAttribute('aria-label',el.title);
 }
}
