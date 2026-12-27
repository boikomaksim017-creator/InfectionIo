import { COVER } from '../config/coop.js';
import { WORLD } from '../config/rules.js';
import { catalog,dimensions,district,footprint,isWall } from './layout.js';
import { clamp,dist } from '../core/math.js';

// One spatial index per match. AABB extents are shared by rendering, movement and traces.
export class Arena {
  constructor(layout,geometry){
    this.geometry=geometry;
    this.layout=layout;
    Object.assign(this,dimensions(layout.size));
    this.objects=layout.items.map((o,id)=>({...o,id,...footprint(o),hp:catalog[o.t].hp}));
    this.walls=this.objects.filter(isWall);
    this.start=this.objects.find(o=>o.t==='start');
    this.nests=this.objects.filter(o=>o.t==='nest');
    this.rebuild();
  }
  quiet(x,y){
    return this.layout.tiles[district(x,y,this.layout.size)]==='park';
  }
  solid(x,y,pad=WORLD.clearance){
    return this.walls.some(b=>Math.abs(x-b.x)<b.w+pad&&Math.abs(y-b.y)<b.h+pad);
  }
  move(a,dx,dy){
    const x=clamp(a.x+dx,WORLD.marginX,this.width-WORLD.marginX);
    const y=clamp(a.y+dy,WORLD.marginTop,this.height-WORLD.marginBottom);
    if(!this.solid(x,a.y))a.x=x;
    if(!this.solid(a.x,y))a.y=y;
  }
  coverAt(p){
    let best=null,range=COVER.reach;
    for(const b of this.walls){
      if(b.t!=='barricade')continue;
      const d=Math.hypot(Math.max(0,Math.abs(b.x-p.x)-b.w),Math.max(0,Math.abs(b.y-p.y)-b.h));
      if(d<=range){range=d;best=b}
    }
    return best;
  }
  trace(a,dx,dy,limit,pad=0,passId=null){
    const ix=1/(dx||1e-10),iy=1/(dy||1e-10);
    let wall=null;
    for(const b of this.walls){
      if(b.id===passId&&b.t==='barricade')continue;
      const tx=(b.x-a.x)*ix,rx=(b.w+pad)*Math.abs(ix);
      if(tx-rx>limit||tx+rx<0)continue;
      const ty=(b.y-a.y)*iy,ry=(b.h+pad)*Math.abs(iy);
      const enter=Math.max(0,tx-rx,ty-ry);
      if(enter<=Math.min(tx+rx,ty+ry)&&enter<limit){limit=enter;wall=b}
    }
    return {limit,wall};
  }
  clear(a,b,pad=0){return !this.trace(a,b.x-a.x,b.y-a.y,1,pad).wall}
  damage(wall,power){
    if(!wall?.hp)return false;
    wall.hp=Math.max(0,wall.hp-power);
    if(!wall.hp){
      this.walls.splice(this.walls.indexOf(wall),1);
      this.dirty=true;
      return true;
    }
    return false;
  }
  rebuild(){
    this.dirty=false;
    this.sites=[];
    for(let x=100;x<this.width-85;x+=80)for(let y=100;y<this.height-85;y+=80){
      if(!this.solid(x,y,74))this.sites.push({x,y});
    }
    // Lazy single-target shortest paths. Avoid a cubic rebuild after each broken fence.
    this.corners=[];
    for(const b of this.walls)for(const u of [-1,1])for(const v of [-1,1]){
      const x=b.x+(b.w+WORLD.corner)*u,y=b.y+(b.h+WORLD.corner)*v;
      if(x>=WORLD.marginX&&x<=this.width-WORLD.marginX&&y>=WORLD.marginTop&&y<=this.height-WORLD.marginBottom&&!this.solid(x,y))
        this.corners.push({x,y});
    }
    // Only reusable static visibility indices live in the worker cache.
    // Every match owns its wall health, corner costs and paths.
    this.edges=new Map();
    if(this.geometry){
      const key=JSON.stringify([this.width,this.height,...this.walls.map(b=>[b.x,b.y,b.w,b.h])]);
      if(this.geometry.key!==key){this.geometry.key=key;this.geometry.links=[]}
      this.links=this.geometry.links;
      this.corners.forEach((q,i)=>q.index=i);
    }
    this.target=null;
  }
  neighbors(a){
    if(!this.edges.has(a)){
      let indices=this.links?.[a.index];
      if(!indices){
        indices=[];
        this.corners.forEach((b,i)=>{if(a!==b&&this.clear(a,b,WORLD.clearance))indices.push(i)});
        if(this.links)this.links[a.index]=indices;
      }
      this.edges.set(a,indices.map(i=>[this.corners[i],dist(a,this.corners[i])]));
    }
    return this.edges.get(a);
  }
  waypoint(a,target){
    if(this.clear(a,target,WORLD.clearance))return target;
    if(!this.target||dist(this.target,target)>10){
      this.target={...target};
      const pending=new Set(this.corners);
      for(const q of pending)q.cost=this.clear(q,target,WORLD.clearance)?dist(q,target):Infinity;
      while(pending.size){
        let best;
        for(const q of pending)if(!best||q.cost<best.cost)best=q;
        if(!Number.isFinite(best.cost))break;
        pending.delete(best);
        for(const [q,d] of this.neighbors(best))q.cost=Math.min(q.cost,best.cost+d);
      }
    }
    let best=Infinity,point=target;
    for(const q of this.corners){
      const start=dist(a,q),length=start+q.cost;
      if(start>2&&length<best&&this.clear(a,q,WORLD.clearance)){best=length;point=q}
    }
    return point;
  }
}
