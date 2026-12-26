import { Layout,dimensions } from './layout.js';
import { WORLD } from '../config/rules.js';

// A small editable example with all six new weapons near the spawn.
export function lagoon(){
  const map=Layout.empty(2),{width,height}=dimensions(map.size);
  map.name='Лагуна';
  map.tiles.fill('road');
  const cols=width/WORLD.cell,rows=height/WORLD.cell;
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const dx=Math.abs(x+.5-cols/2),dy=Math.abs(y+.5-rows/2);
    const shore=Math.min(cols/2-dx,rows/2-dy)-Math.round(Math.sin(x*.52+y*.75));
    const road=dy<1.6||dx<1.8;
    const ground=shore<2?'water':shore<4?'sand':road?'road':dx<6&&dy<5?'sand':'grass';
    map.ground[y*cols+x]=ground;
  }
  const add=(t,x,y,turn=0,scale=1)=>map.items.push({t,x,y,turn,scale});
  const cx=width/2,cy=height/2;
  for(let i=0;i<6;i++){
    const angle=Math.PI*i/3;
    add('gun'+(8+i),Math.round(cx+182*Math.cos(angle)),Math.round(cy+162*Math.sin(angle)));
  }
  for(const a of [-1,1]){
    add('nest',cx+a*830,cy);
    add('nest',cx,cy+a*520);
    add('brick',cx+a*720,cy+260*a);
    add('car1',cx-a*600,cy+300*a,1);
    add('armor',cx-a*420,cy+285*a);
    add('energy',cx+a*244,cy-a*172);
    add('med',cx+a*955,cy-240*a);
    for(const b of [-1,1]){
      add(a===b?'barricade':'fence',cx+350*a,cy+105*b,1);
      add('crate',cx+265*a,cy+270*b);
      add('barrel',cx+485*a,cy+65*b);
      add('prop42',cx+800*a,cy+430*b,0,1.5);
      add('home',cx+610*a,cy+490*b,0,.75);
      add('lamp',cx+1090*a,cy+130*b);
      add('ammo',cx+490*a,cy+168*b);
    }
  }
  return Layout.read(map);
}
