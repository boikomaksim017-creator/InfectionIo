import { COVER } from '../config/coop.js';
import { WORLD,REGION,regional } from '../config/rules.js';
import { catalog,dimensions,district,footprint,isWall } from './layout.js';
import { clamp,dist,hasPosition } from '../core/math.js';

// One spatial index per match. AABB extents are shared by rendering, movement and traces.
export class Arena {
  constructor(layout,geometry){
    this.geometry=geometry;this.large=regional(layout.size);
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
  // Index padded footprints once. Neighbour buckets contain the same wall references.
  indexWalls(){
    this.buckets=new Map();
    const k=REGION.bucket;
    for(const b of this.walls){
      for(let y=Math.floor((b.y-b.h-160)/k);y<=Math.floor((b.y+b.h+160)/k);y++)
        for(let x=Math.floor((b.x-b.w-160)/k);x<=Math.floor((b.x+b.w+160)/k);x++){
          const id=y*1000+x;
          if(!this.buckets.has(id))this.buckets.set(id,[]);
          this.buckets.get(id).push(b);
        }
    }
  }
  candidates(x,y){
    return this.buckets.get(Math.floor(y/REGION.bucket)*1000+Math.floor(x/REGION.bucket))||[];
  }
  sitesNear(p){
    if(!this.large)return this.sites;
    const points=[],r=REGION.nearSites;
    for(let x=Math.max(100,Math.ceil((p.x-r-100)/80)*80+100);x<=Math.min(p.x+r,this.width-86);x+=80)
      for(let y=Math.max(100,Math.ceil((p.y-r-100)/80)*80+100);y<=Math.min(p.y+r,this.height-86);y+=80)
        if(!this.solid(x,y,74))points.push({x,y});
    return points;
  }
  solid(x,y,pad=WORLD.clearance){
    return (this.large&&pad<=160?this.candidates(x,y):this.walls).some(b=>b.hp!==0&&Math.abs(x-b.x)<b.w+pad&&Math.abs(y-b.y)<b.h+pad);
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
      if(b.t!=='barricade'||(b.kind&&b.kind!=='low'))continue;
      const d=Math.hypot(Math.max(0,Math.abs(b.x-p.x)-b.w),Math.max(0,Math.abs(b.y-p.y)-b.h));
      if(d<=range){range=d;best=b}
    }
    return best;
  }
  trace(a,dx,dy,limit,pad=0,passId=null){
    let walls=this.walls;
    if(this.large&&pad<=160){
      const k=REGION.bucket,x=Math.floor(a.x/k),y=Math.floor(a.y/k);
      if(Math.floor((a.x+dx*limit)/k)===x&&Math.floor((a.y+dy*limit)/k)===y)
        walls=this.candidates(a.x,a.y);
    }
    return Arena.traceWalls(walls,a,dx,dy,limit,pad,passId);
  }
  static traceWalls(walls,a,dx,dy,limit,pad=0,passId=null){
    const ix=1/(dx||1e-10),iy=1/(dy||1e-10);
    let wall=null;
    for(const b of walls){
      if(b.hp===0)continue;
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
    if(this.large)this.indexWalls();
    const cache=this.geometry;
    const key=cache&&JSON.stringify([this.width,this.height,...this.walls.map(b=>[b.x,b.y,b.w,b.h])]);
    if(cache&&cache.key===key){
      this.links=cache.links;
      this.sites=cache.sites;
      this.corners=cache.corners;
      return;
    }
    this.sites=[];
    if(!this.large)for(let x=100;x<this.width-85;x+=80)for(let y=100;y<this.height-85;y+=80){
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
        if(a!==b&&(!this.large||dist(a,b)<REGION.routeRange)&&this.clear(a,b,WORLD.clearance))edges.push([b,dist(a,b)]);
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
      if(start<=2||this.large&&start>REGION.routeRange||!this.clear(a,q,WORLD.clearance))continue;
      costs[q.index]=start;
      rank[q.index]=start+dist(q,target);
      first[q.index]=q;
    }
    let budget=this.large?48:Infinity;
    for(;;){
      if(--budget<0)return target;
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
