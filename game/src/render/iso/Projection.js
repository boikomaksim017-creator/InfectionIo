// Orthographic 2:1 diamonds. Coordinates of actors are anchored at the torso.
export const U=.86;
export const V=U/2;
export const sole=32;
export function project(x,y){return {x:(x-y)*U,y:(x+y)*V}}
export function inverse(x,y){return {x:x/(2*U)+y/(2*V),y:y/(2*V)-x/(2*U)}}
export function azimuth(angle){
  const v=project(Math.cos(angle),Math.sin(angle));
  return Math.atan2(v.y,v.x);
}
export function worldControls(input){
  const {x,y}=inverse(input.dx,input.dy);
  const k=Math.min(1,Math.hypot(input.dx,input.dy))/(Math.hypot(x,y)||1);
  input.dx=x*k;input.dy=y*k;
  return input;
}
export function camera(g,view,shared){
  const team=g.players.filter(a=>a.hp);
  const p=g.p.hp?g.p:team[0]||g.p;
  let x=p.x,y=p.y,zoom=1;
  if(shared&&team.length===2){
    const [a,b]=team,span=project(a.x-b.x,a.y-b.y);
    x=(a.x+b.x)/2;y=(a.y+b.y)/2;
    zoom=Math.min(1,(view.w-180)/Math.max(1,Math.abs(span.x)),(view.h-192)/Math.max(1,Math.abs(span.y)));
  }
  return {x,y,zoom,w:view.w,h:view.h};
}
export function offset(cam,p){
  const d=project(p.x-cam.x,p.y-cam.y);
  return {x:cam.w/2+d.x*cam.zoom,y:cam.h/2+d.y*cam.zoom};
}
