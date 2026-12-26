export const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const TAU=Math.PI*2;
export function variation(seed){
  const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  next.state=()=>seed;
  return next;
}
export function visible(view,x,y,r=100){
  return x>view.x-r && x<view.x+view.w+r && y>view.y-r && y<view.y+view.h+r;
}
