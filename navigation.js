'use strict';
// The same footprints block bullets, sight and movement. Actors need extra clearance.
function solid(x,y,pad=14){
 for(const b of walls)if(Math.abs(x-b.x)<b.w+pad&&Math.abs(y-b.y)<b.h+pad)return true;
 return false;
}
function move(a,dx,dy){
 const x=clamp(a.x+dx,35,W-35),y=clamp(a.y+dy,48,H-45);
 if(!solid(x,a.y))a.x=x;
 if(!solid(a.x,y))a.y=y;
}
function ray(a,dx,dy,limit,pad=0){
 const ix=1/(dx||1e-10),iy=1/(dy||1e-10);
 for(const b of walls){
   const tx=(b.x-a.x)*ix,rx=(b.w+pad)*Math.abs(ix);
   if(tx-rx>limit||tx+rx<0)continue;
   const ty=(b.y-a.y)*iy,ry=(b.h+pad)*Math.abs(iy);
   const enter=Math.max(0,tx-rx,ty-ry);
   if(enter<=Math.min(tx+rx,ty+ry)&&enter<limit)limit=enter;
 }
 return limit;
}
function clear(a,b,pad=0){return ray(a,b.x-a.x,b.y-a.y,1,pad)===1}

// Build a visibility graph once. A moving target only needs links to visible corners.
const corners=[];
for(const b of walls)for(const u of [-1,1])for(const v of [-1,1]){
 const x=b.x+(b.w+19)*u,y=b.y+(b.h+19)*v;
 if(x>=35&&x<=W-35&&y>=48&&y<=H-45&&!solid(x,y))corners.push({x,y});
}
const routes=corners.map(a=>Float64Array.from(corners,b=>clear(a,b,14)?Math.hypot(a.x-b.x,a.y-b.y):Infinity));
for(let k=0;k<routes.length;k++)for(const row of routes){
 const via=routes[k],d=row[k];
 if(!Number.isFinite(d))continue;
 for(let j=0;j<row.length;j++)if(d+via[j]<row[j])row[j]=d+via[j];
}
function waypoint(a,target){
 if(clear(a,target,14))return target;
 const exits=[];
 for(let i=0;i<corners.length;i++)if(clear(target,corners[i],14))
   exits.push({i,d:dist(target,corners[i])});
 let best=Infinity,point=target;
 for(let i=0;i<corners.length;i++){
   const q=corners[i],start=dist(a,q);
   if(start<2||start+dist(q,target)>=best||!clear(a,q,14))continue;
   for(const e of exits){
     const length=start+routes[i][e.i]+e.d;
     if(length<best){point=q;best=length}
   }
 }
 return point;
}
