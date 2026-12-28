import { extraRadius } from '../config/classes.js';
import { LocalSession } from './LocalSession.js';
import { command } from './protocol.js';
import { arsenal } from '../config/weapons.js';
import { COMBAT } from '../config/rules.js';
import { dist } from '../core/math.js';

export class CouchSession extends LocalSession {
  constructor(...args){
    super(...args);
    this.couch=true;
    this.match.shared=true;
    this.partner=this.match.addPlayer(2);
    this.match.follow();
  }
  simulate(input,second={}){
    const g=this.match,p=this.partner,gun=arsenal[g.combat.active(p)];
    const passId=gun.cone&&!gun.burn?null:g.arena.coverAt(p)?.id;
    let angle=p.angle,distance=gun.range,trigger=false;
    for(const z of g.foes){
      const d=dist(z,p);
      if(z.hp<=0||d>distance||d<=gun.radius)continue;
      if(g.arena.trace(p,z.x-p.x,z.y-p.y,1,0,passId).wall)continue;
      // The second player cannot manually redirect auto-fire around a teammate.
      if(g.players.some(a=>{
        if(a===p||!a.hp)return false;
        const x=a.x-p.x,y=a.y-p.y,dx=(z.x-p.x)/d,dy=(z.y-p.y)/d;
        const along=x*dx+y*dy;
        if(gun.windup)return Math.hypot(x,y)<=gun.range+extraRadius(a)&&along>=Math.hypot(x,y)*Math.cos(gun.cone);
        return along>=0&&along<d&&Math.abs(x*dy-y*dx)<COMBAT.allyRadius+extraRadius(a);
      }))continue;
      distance=d;angle=Math.atan2(z.y-p.y,z.x-p.x);trigger=true;
    }
    return g.stepTeam({1:input,2:command(input.seq,{...second,distance,angle,trigger})});
  }
}
