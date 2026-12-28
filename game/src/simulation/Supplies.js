import { maxHealth,juggernaut } from '../config/classes.js';
import { GAME } from '../config/rules.js';
import { guns } from '../config/weapons.js';
import { dist,visible,hasPosition } from '../core/math.js';

export class Supplies {
  constructor(game){
    this.g=game;
    this.untilDrop=GAME.dropTime;
    game.cargo=null;
    game.receiptTime=0;
  }
  collect(dt){
    const g=this.g;
    for(const b of g.supplies)b.cool-=dt;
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
      b.cool=['energy','armor'].includes(b.kind)?GAME.gearCooldown:GAME.supplyCooldown;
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
