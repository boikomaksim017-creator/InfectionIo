import { Arena } from '../world/Arena.js';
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
// Crossing a region bucket can otherwise require a full map scan per ray.
// Both endpoints are inside this square. Reuse its walls for this decision
// only, so opening a door takes effect on the very next observation.
export function sightWalls(arena,z,r){
  return arena.walls.filter(b=>Math.abs(b.x-z.x)<=b.w+r&&Math.abs(b.y-z.y)<=b.h+r);
}
export function clearRay(walls,eye,p){
  return !Arena.traceWalls(walls,eye,p.x-eye.x,p.y-eye.y,1).wall;
}
// Test each body directly, including narrow slits between obstacles.
export function visibleSurvivor(g,z){
  const view=eyes(z),range=sightRange(z);
  let nearest=null,best=range*range,walls;
  for(const p of g.players){
    if(!p.hp)continue;
    const dx=p.x-z.x,dy=p.y-z.y,d2=dx*dx+dy*dy;
    if(d2>best||(nearest&&d2===best)||!inCone(view,dx,dy,d2))continue;
    walls??=sightWalls(g.arena,z,range);
    if(!clearRay(walls,view.left,p)&&!clearRay(walls,view.right,p))continue;
    nearest=p;best=d2;
  }
  return nearest;
}
