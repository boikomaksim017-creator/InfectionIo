import { eyes,inCone,sightRange } from '../simulation/Vision.js';
import { SIGHT } from '../config/survival.js';
import { Arena } from '../world/Arena.js';
import { dist } from '../core/math.js';
import { inverse,sole } from './iso/Projection.js';
import { enemies } from '../config/enemies.js';

// Optional ground projection. The fan is for drawing only. The simulation
// tests actual players, so nobody can slip between the display samples.
const steps=48,displayLimit=8;
export function drawSight(s){
  const {c,g}=s,p=g.p;
  if(!s.ui.field?.sight||!g.survival||!p.hp)return;
  const nearby=g.foes.filter(z=>z.hp>0&&s.inView(z.x,z.y))
    .sort((a,b)=>dist(p,a)-dist(p,b)).slice(0,displayLimit);
  c.save();
  c.lineJoin='round';
  for(const z of nearby){
    const r=sightRange(z),view=eyes(z);
    const walls=g.arena.walls.filter(b=>Math.abs(b.x-z.x)<=b.w+r&&Math.abs(b.y-z.y)<=b.h+r);
    const dx=p.x-z.x,dy=p.y-z.y,d2=dx*dx+dy*dy;
    const rays=d2<=r*r&&inCone(view,dx,dy,d2)?[view.left,view.right].filter(a=>
      !Arena.traceWalls(walls,a,p.x-a.x,p.y-a.y,1).wall):[];
    c.beginPath();c.moveTo(z.x,z.y);
    for(let i=0;i<=steps;i++){
      const angle=z.heading+SIGHT.halfAngle*(2*i/steps-1);
      const x=Math.cos(angle),y=Math.sin(angle);
      const {limit}=Arena.traceWalls(walls,z,x,y,r);
      c.lineTo(z.x+x*limit,z.y+y*limit);
    }
    c.closePath();
    c.fillStyle=rays.length?'#f13e312d':'#edaa1828';c.fill();
    c.strokeStyle=rays.length?'#be352bc9':'#9765109e';c.lineWidth=2;c.stroke();
    if(rays.length){
      c.beginPath();
      // Raise the overlay from the floor to eye level. Occlusion above is
      // still tested in world space with the same eye origins as the server.
      const rise=(enemies[z.type].size||92)*.17+Math.abs(Math.sin(z.step*1.65))*3;
      const a=s.cam?inverse(0,-sole-rise):{x:0,y:-rise};
      const b=s.cam?inverse(0,-sole):{x:0,y:0};
      for(const eye of rays){c.moveTo(eye.x+a.x,eye.y+a.y);c.lineTo(p.x+b.x,p.y+b.y)}
      c.strokeStyle='#c53127';c.lineWidth=2.5;c.stroke();
    }
  }
  c.restore();
}
