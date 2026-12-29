import { SIGHT } from '../config/survival.js';
import { enemies } from '../config/enemies.js';

const edge=Math.cos(SIGHT.halfAngle);
export function sightRange(z){return Math.max(SIGHT.range,enemies[z.type].range||0)}
export function eyes(z){
  const u=Math.cos(z.heading),v=Math.sin(z.heading);
  const x=z.x+u*SIGHT.eyeForward,y=z.y+v*SIGHT.eyeForward;
  return {u,v,left:{x:x+v*SIGHT.eyeSide,y:y-u*SIGHT.eyeSide},
    right:{x:x-v*SIGHT.eyeSide,y:y+u*SIGHT.eyeSide}};
}
export function inCone(view,dx,dy,d2){
  return dx*view.u+dy*view.v>=edge*Math.sqrt(d2);
}
// Sweep candidates, not a discretized fan. Each survivor gets an exact ray
// from each eye to the body, even through a narrow opening between obstacles.
export function visibleSurvivor(g,z){
  const view=eyes(z);
  let nearest=null,best=sightRange(z)**2;
  for(const p of g.players){
    if(!p.hp)continue;
    const dx=p.x-z.x,dy=p.y-z.y,d2=dx*dx+dy*dy;
    if(d2>best||(nearest&&d2===best)||!inCone(view,dx,dy,d2))continue;
    if(!g.arena.clear(view.left,p)&&!g.arena.clear(view.right,p))continue;
    nearest=p;best=d2;
  }
  return nearest;
}
