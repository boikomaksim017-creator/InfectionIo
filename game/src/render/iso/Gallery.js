import { floors } from '../../config/places.js';
import { sets,sprite,kit,materials } from './Pack.js';

// ZIP stored entries. PNG data is already compressed. No dependencies or network.
export function zip(entries){
  const words=(...values)=>{
    const data=new Uint8Array(values.reduce((n,[size])=>n+size,0)),v=new DataView(data.buffer);
    let at=0;
    for(const [size,value] of values){v[size===2?'setUint16':'setUint32'](at,value,true);at+=size}
    return data;
  };
  const lookup=Array.from({length:256},(_,c)=>{
    for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);
    return c;
  });
  const body=[],dir=[];
  let offset=0,len=0;
  for(const [name,bytes] of entries){
    const id=new TextEncoder().encode(name);
    let crc=-1;
    for(const b of bytes)crc=(crc>>>8)^lookup[(crc^b)&255];
    const common=words([2,20],[2,0],[2,0],[2,0],[2,33],[4,~crc],[4,bytes.length],[4,bytes.length],[2,id.length],[2,0]);
    const local=words([4,0x04034b50]);
    body.push(local,common,id,bytes);
    dir.push(words([4,0x02014b50],[2,20]),common,words([2,0],[2,0],[2,0],[4,0],[4,offset]),id);
    offset+=30+id.length+bytes.length;len+=46+id.length;
  }
  return new Blob([...body,...dir,words([4,0x06054b50],[2,0],[2,0],[2,entries.length],[2,entries.length],[4,len],[4,offset],[2,0])],{type:'application/zip'});
}
function download(file,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function png(canvas){
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('PNG'))));
}
export function sheet([key,label,count]){
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
  const sprites=Array.from({length:count},(_,i)=>sprite(key,i));
  const w=Math.max(...sprites.map(a=>a.width)),h=Math.max(...sprites.map(a=>a.height));
  canvas.width=w*4;canvas.height=h*Math.ceil(count/4);
  const frames=sprites.map(({img,foot,width,height},i)=>{
    const x=(i%4)*w,y=Math.floor(i/4)*h;
    c.drawImage(img,x,y);
    return {key:key==='kit'?kit[i]:key==='paving'?materials[i%6]:key==='biomes'?floors[i%6]:key,index:i,x,y,width,height,anchor:[width/2,foot]};
  });
  return {canvas,meta:{label,file:key+'.png',frames}};
}
export function gallery(){
  const count=sets.reduce((n,a)=>n+a[2],0);
  document.title='Карантин · Атлас Infection.io';
  document.body.className='cityPack';
  document.body.innerHTML='<header><a id="back">← В игру</a><b>INFECTION.IO　/　03</b></header>'+
    '<div class="packHead"><div><small>АТЛАС ЛОКАЦИЙ　 /　 '+count+' ВАРИАНТОВ</small><h1>КАРАНТИН</h1></div>'+
    '<button id="allPng">Скачать весь набор ↓</button></div>'+
    '<div class="packGrid"><nav></nav><div><div class="packTitle"><h2></h2><button id="onePng">PNG ↓</button></div>'+
    '<div id="art"></div><p>В архиве '+sets.length+' листа PNG и файл atlas.json с размерами и точками привязки. Покрытия и следы лежат в плоскости карты.</p></div></div>';
  const $=s=>document.querySelector(s),buttons=[];
  $('#back').href=location.pathname;
  let current;
  function show(i){
    current=sheet(sets[i]);
    $('h2').textContent=current.meta.label;
    $('#art').replaceChildren(current.canvas);
    buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
  }
  for(const [i,[,name,n]] of sets.entries()){
    const btn=document.createElement('button');btn.textContent=name;
    const badge=document.createElement('span');badge.textContent=n;btn.append(badge);
    btn.onclick=()=>show(i);buttons.push(btn);$('nav').append(btn);
  }
  show(0);
  $('#onePng').onclick=async()=>{const {canvas,meta}=current;download(await png(canvas),meta.file)};
  $('#allPng').onclick=async()=>{
    const button=$('#allPng');button.disabled=true;
    try{
      const meta=[],entries=[];
      for(let i=0;i<sets.length;i++){
        button.textContent='Подготовка　'+(i+1)+' / '+sets.length;
        const item=sheet(sets[i]);
        entries.push([item.meta.file,new Uint8Array(await (await png(item.canvas)).arrayBuffer())]);
        meta.push(item.meta);item.canvas.width=0;
      }
      entries.push(['atlas.json',new TextEncoder().encode(JSON.stringify({version:1,count,sheets:meta},null,2))]);
      download(zip(entries),'InfectionIo-Quarantine.zip');
      button.textContent='Скачать ещё раз ↓';
    }catch{button.textContent='Повторить загрузку'}
    finally{button.disabled=false}
  };
}
