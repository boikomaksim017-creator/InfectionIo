import { City } from '../render/iso/City.js';
import { U,V,sole,project } from '../render/iso/Projection.js';
import { variant } from '../render/iso/Pack.js';
import { Painter } from '../render/Painter.js';
import { tiers } from '../render/Hud.js';
import { catalog,footprint,isWall } from '../world/layout.js';
import { WORLD,EDITOR,REGION,sector } from '../config/rules.js';
import { guns } from '../config/weapons.js';

function structure(o){
  return isWall(o)||o.t==='lamp'||catalog[o.t].prop!==undefined;
}
export function graphic(city,o){
  if(o.t==='barrel')return city.art('barrel',0,18,18);
  if(!structure(o))return null;
  const key=catalog[o.t].kind||o.t,n=o.texture??variant(key,o.x,o.y);
  const {w,h}=footprint({...o,scale:1});
  return city.art(key,n,w,h);
}

export class Board {
  constructor(canvas,sheet){
    this.canvas=canvas;
    this.r=new Painter(canvas,sheet);
    this.r.g={players:[],foes:[],coverId:null};
    this.base=document.createElement('canvas');
    this.base.width=canvas.width;this.base.height=canvas.height;
    this.floor=new Painter(this.base,sheet);
    this.city=new City({width:0,height:0});
  }
  order(map){
    if(this.last!==map.items){
      this.last=map.items;
      this.ordered=map.items.slice().sort((a,b)=>(a.x+a.y)-(b.x+b.y));
    }
    return this.ordered;
  }
  hit(map,v,pos){
    if(!pos)return null;
    const items=v.iso?this.order(map):map.items;
    let fallback=null;
    for(let i=items.length-1;i>=0;i--){
      const a=items[i],dx=pos.x-a.x,dy=pos.y-a.y,{w,h}=footprint(a);
      const min=EDITOR.hitTolerance/v.zoom;
      const base=Math.abs(dx)<=Math.max(min,w)&&Math.abs(dy+(!v.iso&&a.t==='lamp'?38:0))<=Math.max(min,h);
      if(!v.iso){if(base)return a;continue}
      const q=project(dx,dy),k=a.scale||1;
      if(Math.abs(q.x)>U*(w+h)+90*k||Math.abs(q.y)>V*(w+h)+265*k)continue;
      const art=graphic(this.city,a);
      if(art){
        const flip=catalog[a.t].prop!==undefined&&a.turn%2;
        const x=Math.floor(art.width/2+q.x*(flip?-1:1)/k);
        const y=Math.floor(art.foot+(q.y+(a.t==='barrel'?sole-23:0))/k);
        // Ignore transparent margins and cast shadows, but let a roof be grabbed.
        if(x>=0&&y>=0&&x<art.img.width&&y<art.img.height){
          if(art.img.getContext('2d').getImageData(x,y,1,1).data[3]>90)return a;
        }
      }else if(a.t==='start'||a.t==='nest'){
        if(Math.hypot(q.x,q.y+30)<60||Math.abs(q.x)<82&&q.y<-77&&q.y>-137)return a;
      }else if(Math.hypot(q.x,q.y+sole)<catalog[a.t].size*.49)return a;
      if(base&&!fallback)fallback=a;
    }
    return fallback;
  }
  terrain(map,v,drag){
    const c=this.floor.c,{width:w,height:h}=this.canvas,k=v.unit;
    const key=[v.iso,v.width,v.x,v.y,k].join('/');
    if(!drag?.ground&&!drag?.tiles&&this.cached===key&&this.tiles===map.tiles&&this.ground===map.ground)return;
    this.cached=drag?.ground||drag?.tiles?null:key;this.tiles=map.tiles;this.ground=map.ground;
    const layout=drag?.tiles?{...map,tiles:drag.tiles}:drag?.ground?{...map,ground:drag.ground}:map;
    const s=this.floor;
    c.clearRect(0,0,w,h);c.save();
    if(v.iso){
      if(this.world!==v.width){
        this.world=v.width;
        this.surface=new City(v);
      }
      s.g={arena:{layout,width:v.width,height:v.height}};
      s.cam={x:v.x,y:v.y,zoom:k,w,h:h+Math.abs(v.centerY-h/2)*2};
      c.save();v.plane(c);
      c.fillStyle='#84947d';c.fillRect(8,8,v.width,v.height);c.restore();
      c.translate(w/2,v.centerY);c.scale(k,k);c.translate(-v.x,-v.y-sole);
      c.save();this.surface.plane(s,sole);
      c.beginPath();c.rect(-2,-2,v.width+4,v.height+4);c.restore();c.clip();
      this.surface.terrain(s);
    }else{
      s.cam=null;
      v.plane(c);
      s.view={...v.point(0,0),w:w/k,h:h/k};s.ground(layout);
    }
    c.restore();
  }
  grid(v,brush,wide){
    if(v.large){
      const c=this.r.c,k=v.unit;
      const gap=wide?REGION.district:k>.11?(brush?WORLD.cell:WORLD.grid):k>.012?REGION.district:REGION.metre*1000;
      const b=v.point(this.canvas.width/2,this.canvas.height/2),r=2*this.canvas.width/k;
      c.save();v.plane(c);c.beginPath();c.rect(0,0,v.width,v.height);c.clip();
      c.lineWidth=1.5/k;c.strokeStyle='#23393242';c.beginPath();
      for(let x=Math.max(0,Math.floor((b.x-r)/gap))*gap;x<Math.min(v.width,b.x+r);x+=gap){
        c.moveTo(x,0);c.lineTo(x,v.height)
      }
      for(let y=Math.max(0,Math.floor((b.y-r)/gap))*gap;y<Math.min(v.height,b.y+r);y+=gap){
        c.moveTo(0,y);c.lineTo(v.width,y)
      }
      c.stroke();c.restore();return;
    }
    const c=this.r.c,k=v.unit,gap=brush?WORLD.cell:v.zoom>=3?WORLD.grid:v.zoom>=2?40:100;
    c.save();v.plane(c);
    c.beginPath();c.rect(0,0,v.width,v.height);c.clip();
    if(brush){
      c.strokeStyle='#24342b4a';c.lineWidth=1.6/k;
      c.beginPath();
      for(let x=gap;x<v.width;x+=gap){c.moveTo(x,0);c.lineTo(x,v.height)}
      for(let y=gap;y<v.height;y+=gap){c.moveTo(0,y);c.lineTo(v.width,y)}
      c.stroke();
    }else{
      c.fillStyle='#24342b45';
      const size=2.6/k;
      for(let i=gap;i<v.width;i+=gap)for(let j=gap;j<v.height;j+=gap)c.fillRect(i-size/2,j-size/2,size,size);
    }
    c.restore();
  }
  drawItem(o,v,opacity=1){
    const r=this.r,c=r.c,point=v.screen(o),k=v.unit,d=catalog[o.t];
    const pad=500*k;
    if(point.x<-pad||point.y<-pad||point.x>this.canvas.width+pad||point.y>this.canvas.height+pad)return;
    c.save();c.globalAlpha=opacity;
    if(!v.iso){v.plane(c);r.object(o)}
    else{
      c.translate(point.x,point.y);c.scale(k,k);
      if(structure(o)){
        c.translate(-o.x,-o.y-sole);
        this.city.structure(r,{...o,...footprint(o)},false);
      }else if(o.t==='barrel'){
        c.translate(0,23-sole);this.city.stamp(c,'barrel',0,18,18);
      }else if(o.t==='start'||o.t==='nest'){
        const start=o.t==='start',color=start?'#1264cf':'#bf3820';
        r.oval(0,0,49,21,color);r.oval(0,0,42,16,'#fffde8');
        r.sprite(d.icon,0,-36,102);
        r.rect(-78,-132,156,52,15,color,'white',4);
        r.text(start?'СТАРТ':'ОРДА',0,-93,37,'white');
      }else{
        c.translate(0,-sole);
        if(d.gun){
          const tier=tiers[guns[d.gun].tier];
          r.oval(0,18,45,13,tier[2]);r.oval(0,16,42,11,tier[1]);
        }else r.oval(0,22,25,10,'#272e2833');
        r.sprite(d.icon,0,0,d.size);
      }
    }
    c.restore();
  }
  overview(map,v){
    const c=this.r.c,k=v.unit,km=REGION.metre*1000;
    c.save();c.textAlign='center';c.textBaseline='middle';
    if(k<.022){
      c.font='900 23px Arial';c.fillStyle='#182e2977';
      for(let x=0;x<v.width;x+=km)for(let y=0;y<v.height;y+=km){
        const p=v.screen({x:x+km/2,y:y+km/2});
        c.fillText(sector(x,y),p.x,p.y);
      }
    }
    const start=map.items.find(o=>o.t==='start'),p=v.screen(start);
    for(const o of map.items){
      if(!isWall(o))continue;
      const b=v.screen(o),w=Math.max(3,k*footprint(o).w*2);
      c.fillStyle=o.t==='spruce'?'#345636':'#39423b';
      c.fillRect(b.x-w/2,b.y-w/3,w,w*.7);
    }
    this.r.oval(p.x,p.y,14,14,'#18241e');this.r.oval(p.x,p.y,10,10,'#bffd33');
    c.fillStyle='#18241e';c.beginPath();c.roundRect(p.x-58,p.y-55,116,35,10);c.fill();
    c.font='900 21px Arial';c.fillStyle='#f8ffe1';c.fillText('СТАРТ',p.x,p.y-36);c.restore();
  }
  draw(map,v,drag,ghost,snap,brush,wide){
    this.terrain(map,v,drag);
    const c=this.r.c;
    c.clearRect(0,0,this.canvas.width,this.canvas.height);c.drawImage(this.base,0,0);
    if(snap)this.grid(v,brush,wide);
    if(v.large&&v.unit<.066){this.overview(map,v);return}
    for(const a of v.iso?this.order(map):map.items)this.drawItem(a,v,a===ghost?.from ? .22 : 1);
    if(ghost)this.drawItem(ghost.obj,v,.78);
  }
}
