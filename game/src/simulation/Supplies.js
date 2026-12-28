import { maxHealth,juggernaut } from '../config/classes.js';
import { GAME,SUPPLY } from '../config/rules.js';
import { guns } from '../config/weapons.js';
import { dist,visible,hasPosition,TAU } from '../core/math.js';

export class Supplies {
  constructor(game){
    this.g=game;
    this.untilDrop=GAME.dropTime;
    game.cargo=null;
    game.receiptTime=0;
  }
  scatter(){
    const {arena,loot,supplies,random}=this.g;
    // Shuffle indices, not the arrays shared with pickup and snapshot code.
    for(const group of [loot,supplies]){
      const pool=group.filter(b=>dist(b,arena.start)>SUPPLY.starterRadius);
      const n=Math.round(pool.length*SUPPLY.scatter);
      for(let i=0;i<n;i++){
        const j=i+Math.floor(random()*(pool.length-i));
        [pool[i],pool[j]]=[pool[j],pool[i]];
        this.relocate(pool[i],pool[i]);
      }
    }
  }
  relocate(item,origin){
    const {arena,loot,supplies,players,cargo,random}=this.g;
    // Sampling the local disc avoids rebuilding a regional grid per item.
    const sites=arena.sites,pad=SUPPLY.clearance;
    const offset=Math.floor(random()*sites.length);
    const limit=arena.large?SUPPLY.attempts:Math.min(sites.length,SUPPLY.attempts);
    for(let i=0;i<limit;i++){
      let site;
      if(arena.large){
        const angle=random()*TAU,r=SUPPLY.localRange*Math.sqrt(random());
        const x=origin.x+r*Math.cos(angle),y=origin.y+r*Math.sin(angle);
        if(x<pad||x>arena.width-pad||y<pad||y>arena.height-pad||arena.solid(x,y,pad))continue;
        site={x,y};
      }else site=sites[(offset+i)%sites.length];
      const close=o=>dist(o,site)<SUPPLY.spacing;
      if(players.some(p=>p.hp&&dist(site,p)<SUPPLY.playerGap))continue;
      if(loot.some(close)||supplies.some(close)||cargo&&close(cargo))continue;
      if(arena.objects.some(o=>['barrel','nest','start','lamp','prop42','propbench'].includes(o.t)&&close(o)))continue;
      item.x=site.x;item.y=site.y;
      return true;
    }
    return false;
  }
  replenish(b,index){
    const g=this.g;
    // Derive the home site from immutable layout order, also after a server restore.
    this.origins??=g.arena.objects.filter(o=>['med','ammo','armor','energy'].includes(o.t));
    if(this.relocate(b,this.origins[index]||b))return true;
    // Very dense editor maps may have no spare site. Never refill under a camper.
    return !g.players.some(p=>p.hp&&dist(b,p)<SUPPLY.playerGap);
  }
  collect(dt){
    const g=this.g;
    for(const [index,b] of g.supplies.entries()){
      if(b.cool<=0)continue;
      b.cool-=dt;
      if(b.cool<=1e-8)b.cool=this.replenish(b,index)?0:SUPPLY.retry;
    }
    for(const p of g.players)if(p.hp)this.pickup(p);
  }
  pickup(p){
    if(!hasPosition(p))return;
    const g=this.g;
    for(const b of g.supplies){
      if(b.cool>0||dist(b,p)>GAME.pickup)continue;
      if(b.kind==='armor'&&p.armor<GAME.armor){
        g.notify('Броня  +'+(GAME.armor-p.armor));
        p.armor=GAME.armor;
      }else if(b.kind==='energy'&&p.energy<=0){
        p.energy=GAME.boostTime;g.notify('Скорость  +'+Math.round((GAME.boost-1)*100)+'%');
      }else if(b.kind==='med'&&p.hp<maxHealth(p))p.hp=Math.min(maxHealth(p),p.hp+GAME.restore);
      else if(b.kind==='ammo'&&p.gun&&!juggernaut(p)&&p.ammo<guns[p.gun].cap){
        const cap=guns[p.gun].cap;
        p.ammo=Math.min(cap,p.ammo+Math.ceil(cap*GAME.ammoFraction));
      }else continue;
      b.cool=SUPPLY[b.kind];
      g.effect(46,b,48,.25);
    }
  }
  dispatch(){
    const {p,arena,view,clock,random,loot,supplies,drums}=this.g;
    const free=q=>![loot,supplies,drums].some(list=>list.some(a=>dist(q,a)<105))&&
      !arena.objects.some(a=>['lamp','prop42','propbench'].includes(a.t)&&dist(a,q)<100);
    const nearby=arena.sitesNear(p).filter(q=>dist(p,q)>=320).sort((a,b)=>dist(p,a)-dist(p,b));
    const local=clock<GAME.dropInterval;
    const choices=nearby.filter(q=>dist(q,p)<(local?590:880)&&free(q)&&
      (!local||visible(view,q.x,q.y,-110)&&q.y>view.y+225&&arena.clear(p,q)));
    const site=choices[Math.floor(random()*choices.length)]||nearby.find(free);
    return site?{...site,flight:GAME.dropTime,life:GAME.dropLife}:null;
  }
  step(dt){
    const g=this.g,{cargo}=g;
    for(const p of g.players)p.energy=p.energy-dt<1e-8?0:p.energy-dt;
    g.receiptTime-=dt;this.untilDrop-=dt;
    this.collect(dt);
    if(!cargo&&this.untilDrop<=1e-8){
      g.cargo=this.dispatch();
      this.untilDrop=g.cargo?GAME.dropInterval:1;
      return;
    }
    if(!cargo)return;
    if(cargo.flight>0){
      cargo.flight-=dt;
      if(cargo.flight>1e-8)return;
      cargo.flight=0;g.effect(46,cargo,103,.35);g.horde.noise(cargo,760);
    }else if((cargo.life-=dt)<=1e-8){g.cargo=null;return}
    const p=g.players.find(a=>a.hp&&dist(a,cargo)<53);
    if(p){
      p.armor=GAME.armor;p.hp=Math.min(maxHealth(p),p.hp+GAME.restore);
      const refill=p.gun&&!juggernaut(p);
      if(refill)p.ammo=guns[p.gun].cap;
      g.notify(refill?'Груз  ·  Броня, аптечка и патроны':'Груз  ·  Броня и аптечка');
      g.effect(46,cargo,96,.4);g.cargo=null;
    }
  }
}
