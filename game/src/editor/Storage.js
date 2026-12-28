import { expedition } from '../world/expedition.js';
import { places,place } from '../config/places.js';
import { Layout,stockCity } from '../world/layout.js';
import { lagoon } from '../world/lagoon.js';
import { WORLD } from '../config/rules.js';

const KEY='infectionio.maps.v3',PREVIOUS='infectionio.maps.v2',LEGACY='infectionio.maps.v1';
export class MapStore {
  constructor(){
    this.presets=new Map();this.maps=new Map();this.ok=true;
    this.maps.set('lagoon',lagoon());
    try{
      const latest=localStorage.getItem(KEY)??localStorage.getItem(PREVIOUS);
      const data=JSON.parse(latest??localStorage.getItem(LEGACY)??'[]');
      if(latest!==null)this.maps.clear();
      for(const saved of data){
        try{this.add(Layout.read(saved),false)}catch{this.ok=false}
      }
    }catch{this.ok=false}
  }
  add(layout,save=true){
    const names=new Set([...places,...this.maps.values()].map(m=>m.name));
    let name=layout.name,n=2;
    while(names.has(name))name=layout.name.slice(0,WORLD.maxName-5)+' '+n++;
    const id=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    this.maps.set(id,{...layout,name});
    if(save)this.persist();
    return id;
  }
  get(id){
    if(!place(id))return this.maps.get(id)||stockCity;
    if(!this.presets.has(id))this.presets.set(id,expedition(id));
    return this.presets.get(id);
  }
  update(id,layout){this.maps.set(id,layout);this.persist()}
  remove(id){this.maps.delete(id);this.persist()}
  persist(){
    try{localStorage.setItem(KEY,JSON.stringify([...this.maps.values()]));this.ok=true}
    catch{this.ok=false}
  }
  async importFile(file){
    if(file.size>WORLD.maxBytes)throw Error('Файл слишком большой');
    const map=Layout.read(JSON.parse(await file.text()));
    return this.add(map);
  }
  download(map){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(map)],{type:'application/json'}));
    link.download=map.name.replace(/[^\p{L}\p{N} _-]/gu,'_')+'.json';
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  }
}
