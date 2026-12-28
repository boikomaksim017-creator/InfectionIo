import { WORLD,REGION,regional } from '../config/rules.js';
import { Layout,dimensions,fits,placement } from '../world/layout.js';
import { clamp } from '../core/math.js';

export class MapDocument {
  constructor(layout,onChange=()=>{}){
    this.map=Layout.read(layout);
    this.onChange=onChange;
    this.undo=[];this.redo=[];
  }
  commit(changes){
    const next={...this.map,...changes};
    this.undo.push(this.map);
    if(this.undo.length>WORLD.history)this.undo.shift();
    this.redo=[];
    this.publish(next);
  }
  publish(map){this.map=map;this.onChange(map)}
  history(back){
    const from=back?this.undo:this.redo,to=back?this.redo:this.undo;
    if(!from.length)return;
    to.push(this.map);this.publish({...from.pop(),name:this.map.name});
  }
  put(item,old){
    const error=placement(this.map,item,old);
    if(error)return error;
    const items=this.map.items.slice();
    if(old)items[items.indexOf(old)]=item;
    else items.push(item);
    this.commit({items});
    return '';
  }
  remove(item){
    if(item.t==='start')return false;
    this.commit({items:this.map.items.filter(o=>o!==item)});
    return true;
  }
  resize(size){
    if(this.map.size===size)return;
    if(!WORLD.sizes.includes(size)||regional(this.map.size)!==regional(size))throw Error('Размер недоступен');
    if(this.map.items.length>1&&this.map.items.some(o=>!fits(o,size)))throw Error('Перенесите объекты за границей в левый верхний угол');
    const old=this.map.size,tiles=Array(size*size).fill(regional(size)?'grass':'block');
    for(let i=0;i<Math.min(old,size);i++)for(let j=0;j<Math.min(old,size);j++)tiles[j*size+i]=this.map.tiles[j*old+i];
    const before=dimensions(old).width/WORLD.cell,after=dimensions(size).width/WORLD.cell;
    const ground={};
    for(const [k,v] of Object.entries(this.map.ground)){
      const x=k%before,y=Math.floor(k/before);
      if(x<after&&y<dimensions(size).height/WORLD.cell)ground[y*after+x]=v;
    }
    const {width,height}=dimensions(size);
    const items=this.map.items.length===1?[{...this.map.items[0],x:width/2,y:height/2}]:this.map.items;
    this.commit({size,tiles,ground,items});
  }
  // Rasterize the entire drag as one undoable edit, including skipped cells.
  stroke(ground,a,b,key,radius,wide=false){
    const {width,height}=dimensions(this.map.size),cell=wide?REGION.district:WORLD.cell,cols=width/cell,rows=height/cell;
    const steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)*2/cell));
    if(!wide&&regional(this.map.size)&&steps>REGION.maxPaint)return;
    for(let i=0;i<=steps;i++){
      const x=Math.floor((a.x+(b.x-a.x)*i/steps)/cell),y=Math.floor((a.y+(b.y-a.y)*i/steps)/cell);
      for(let j=clamp(y-radius,0,rows);j<=Math.min(y+radius,rows-1);j++){
        for(let k=clamp(x-radius,0,cols);k<=Math.min(x+radius,cols-1);k++){
          if(wide)ground[j*cols+k]=key==='clear'?'grass':key;
          else if(key==='clear')delete ground[j*cols+k];
          else ground[j*cols+k]=key;
        }
      }
    }
  }
}
