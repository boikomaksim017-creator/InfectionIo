import { COVER } from '../config/coop.js';
import { WORLD } from '../config/rules.js';
import { catalog,dimensions,district,footprint,isWall } from './layout.js';
import { clamp,dist,hasPosition } from '../core/math.js';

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
    // Reject the whole step. Clamping a null coordinate would move it to the edge.
    if(!hasPosition(a)||!Number.isFinite(dx)||!Number.isFinite(dy))return;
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
    return Arena.traceWalls(this.walls,a,dx,dy,limit,pad,passId);
  }
  static traceWalls(walls,a,dx,dy,limit,pad=0,passId=null){
    const ix=1/(dx||1e-10),iy=1/(dy||1e-10);
    let wall=null;
    for(const b of walls){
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
    const cache=this.geometry;
    const key=cache&&JSON.stringify([this.width,this.height,...this.walls.map(b=>[b.x,b.y,b.w,b.h])]);
    if(cache&&cache.key===key){
      this.links=cache.links;
      this.sites=cache.sites;
      this.corners=cache.corners;
      return;
    }
    this.sites=[];
    for(let x=100;x<this.width-85;x+=80)for(let y=100;y<this.height-85;y+=80){
      if(!this.solid(x,y,74))this.sites.push({x,y});
    }
    this.corners=[];
    for(const b of this.walls)for(const u of [-1,1])for(const v of [-1,1]){
      const x=b.x+(b.w+WORLD.corner)*u,y=b.y+(b.h+WORLD.corner)*v;
      if(x>=WORLD.marginX&&x<=this.width-WORLD.marginX&&y>=WORLD.marginTop&&y<=this.height-WORLD.marginBottom&&!this.solid(x,y))
        this.corners.push({x,y});
    }
    this.corners.forEach((q,i)=>q.index=i);
    this.links=[];
    // Cache immutable geometry only, never per-match costs, entities or destinations.
    if(cache)Object.assign(cache,{key,links:this.links,sites:this.sites,corners:this.corners});
  }
  neighbors(a){
    if(!this.links[a.index]){
      const edges=[];
      for(const b of this.corners){
        if(a!==b&&this.clear(a,b,WORLD.clearance))edges.push([b,dist(a,b)]);
      }
      this.links[a.index]=edges;
    }
    return this.links[a.index];
  }
  waypoint(a,target){
    if(this.clear(a,target,WORLD.clearance))return target;
    // A* explores only corners that can improve the route to this destination.
    // The heuristic is straight-line distance. The first visible exit is optimal.
    const n=this.corners.length;
    const costs=new Float64Array(n).fill(Infinity),rank=new Float64Array(n).fill(Infinity);
    const first=new Array(n),closed=new Uint8Array(n);
    for(const q of this.corners){
      const start=dist(a,q);
      if(start<=2||!this.clear(a,q,WORLD.clearance))continue;
      costs[q.index]=start;
      rank[q.index]=start+dist(q,target);
      first[q.index]=q;
    }
    for(;;){
      let best=-1,length=Infinity;
      for(let i=0;i<n;i++)if(rank[i]<length){best=i;length=rank[i]}
      if(best<0)return target;
      const q=this.corners[best];
      if(this.clear(q,target,WORLD.clearance))return first[best];
      closed[best]=1;rank[best]=Infinity;
      for(const [b,d] of this.neighbors(q)){
        const j=b.index,next=costs[best]+d;
        if(closed[j]||next>=costs[j])continue;
        costs[j]=next;rank[j]=next+dist(b,target);first[j]=first[best];
      }
    }
  }
}
