import { AI,FRONT,GAME,REGION } from '../config/rules.js';
import { enemies } from '../config/enemies.js';
import { dist,visible } from '../core/math.js';

// Place a complete wave at once. All ranks use the same bearing and a fixed rally
// point. The front is never recomputed as a player moves or an enemy dies.
export function deployment(g,types,total){
  const {arena,random}=g,team=g.players.filter(p=>p.hp);
  const views=team.map(p=>g.viewFor(p));
  const anchor=team[Math.floor(random()*team.length)];
  const {spacing,spread,depth,margin,distance,band,offset}=FRONT;
  // Match moves the player and resolves the first enemy step in the same tick.
  const buffer=(GAME.speed*GAME.boost+enemies.runner.speed+2*GAME.maxWaves)/GAME.hz;
  function safe(q){
    return q.x>=margin&&q.x<=arena.width-margin&&q.y>=margin&&q.y<=arena.height-margin&&
      (!arena.large||dist(q,anchor)<=REGION.spawnRadius)&&
      team.every((p,i)=>dist(q,p)>=GAME.safeSpawn+buffer&&!visible(views[i],q.x,q.y,margin+buffer));
  }
  function fits(type,q,placed){
    const space=enemies[type].space;
    const overlaps=z=>dist(z,q)<space+enemies[z.type].space+offset;
    return !arena.solid(q.x,q.y,type==='boss'?AI.bossClearance:space+offset)&&
      !g.foes.some(overlaps)&&!placed.some(overlaps);
  }
  function assemble(entry){
    const length=dist(entry,anchor),ux=(entry.x-anchor.x)/length,uy=(entry.y-anchor.y)/length;
    const sites=[];
    for(let i=-Math.floor(depth/spacing);i<=depth/spacing;i++){
      if(length+i*spacing<FRONT.minAdvance)continue;
      for(let j=-Math.floor(spread/spacing);j<=spread/spacing;j++){
        if(!i&&!j)continue;
        const x=entry.x+(i*ux-j*uy)*spacing,y=entry.y+(i*uy+j*ux)*spacing;
        if(safe({x,y}))sites.push({x,y});
      }
    }
    const placed=[];
    function add(q){
      const type=types[placed.length];
      if(fits(type,q,placed))placed.push({type,x:q.x,y:q.y});
    }
    add(entry);
    while(placed.length<types.length&&sites.length){
      const i=Math.floor(random()*sites.length),q=sites[i];
      sites[i]=sites[sites.length-1];sites.pop();
      add(q);
    }
    return placed;
  }
  // Prefer one authored nest. In tight maps try other sectors before accepting
  // a smaller wave. Do not fill the shortfall by spawning behind the team.
  let best=[];
  function trySites(sites){
    const tries=Math.min(FRONT.fronts,sites.length);
    for(let i=0;i<tries;i++){
      const index=Math.floor(random()*sites.length);
      const group=assemble(sites.splice(index,1)[0]);
      if(group.length>best.length)best=group;
      if(best.length===types.length)return true;
    }
    return false;
  }
  const nests=arena.nests.filter(safe);
  const local=nests.filter(q=>dist(q,anchor)<=REGION.spawnRadius);
  if(types.length&&!trySites(local.length?local:nests)){
    const open=arena.sitesNear(anchor).filter(safe);
    const nearby=open.filter(q=>Math.abs(dist(q,anchor)-distance)<=band);
    if(!trySites(nearby))trySites(open);
  }
  // A full map must not turn later waves into empty countdowns. Rally idle
  // survivors on the same side in place, keeping HP, positions and identities.
  if(best.length<total){
    const idle=g.foes.filter(z=>!z.target&&!z.windup&&!z.flight&&z.type!=='gold'&&
      z.hp>0&&dist(z,anchor)>=FRONT.minAdvance);
    const lead=best[0]||idle[Math.floor(random()*idle.length)];
    if(lead)for(const z of idle){
      if(best.length>=total)break;
      const dot=(lead.x-anchor.x)*(z.x-anchor.x)+(lead.y-anchor.y)*(z.y-anchor.y);
      if(dot>=Math.SQRT1_2*dist(lead,anchor)*dist(z,anchor))best.push({existing:z});
    }
  }
  return best.map(z=>({...z,target:{x:anchor.x,y:anchor.y}}));
}
