import { LIFE,STRUCTURES,amount,affordable,plan } from '../config/survival.js';
import { stockade } from '../world/Frontier.js';
import { Arena } from '../world/Arena.js';
import { isWall } from '../world/layout.js';
import { dist } from '../core/math.js';

export function pay(bag,cost){
  if(!affordable(bag,cost))return false;
  for(const [k,n] of Object.entries(cost))bag[k]-=n;
  return true;
}
export function transfer(from,to,k,limit,n=Infinity){
  const count=Math.min(from[k]||0,limit-amount(to),n);
  if(count<=0)return 0;
  from[k]-=count;to[k]=(to[k]||0)+count;
  return count;
}
export function setWalls(arena,buildings){
  arena.walls=arena.objects.filter(w=>isWall(w)&&w.hp!==0&&!w.felled);
  if(arena.wild)for(const b of arena.wild)if(!b.open)arena.walls.push(b);
  for(const b of buildings)if(b.hp&&!b.open)arena.walls.push(b);
  arena.rebuild();
}
function touches(b,p,r){return Math.abs(b.x-p.x)<b.w+r&&Math.abs(b.y-p.y)<b.h+r}
// Shared between the preview and the authoritative simulation. A wall may
// touch any other edge exactly. Require sight of at least one piece of it.
export function buildError(g,p,b,blocks,items){
  const a=g.arena;
  if(b.x-b.w<50||b.y-b.h<50||b.x+b.w>a.width-50||b.y+b.h>a.height-50)return 'Край карты';
  if([...g.players,...g.foes,a.start||a.objects.find(o=>o.t==='start')].some(q=>q&&touches(b,q,27)))return 'Отойди от прохода или точки старта';
  const overlaps=w=>Math.abs(w.x-b.x)<b.w+w.w&&Math.abs(w.y-b.y)<b.h+w.h;
  const gates=g.survival.expeditions?.openings||g.survival.sites.flatMap(stockade).filter(b=>b.feature==='entry');
  if(gates.some(overlaps))return 'Оставь проход ворот свободным';
  if(a.walls.some(overlaps)||blocks.some(overlaps))return 'Место занято';
  if([items,g.loot,g.drums].some(row=>row.some(q=>q.live!==false&&touches(b,q,17))))return 'Убери предметы под постройкой';
  const visible=[0,-.8,.8].some(t=>!Arena.traceWalls(a.walls,p,b.x-p.x+(b.turn?0:t*b.w),b.y-p.y+(b.turn?t*b.h:0),1).wall);
  return visible?'':'Нет доступа к месту';
}
export class Outpost {
  constructor(world){this.world=world;this.all=[];this.serial=0}
  intersects(b){
    const g=this.world.g;
    return [...g.players,...g.foes,g.arena.start].some(a=>touches(b,a,27));
  }
  build(p,kind,angle,turn,distance){
    const g=this.world.g,b=plan(p,kind,angle,turn,this.all,distance),a=STRUCTURES[kind];
    if(this.all.length>=LIFE.maxBuild)return 'Лимит построек в мире';
    const {arena}=g;
    const problem=buildError(g,p,b,this.all,[...this.world.nodes,...this.world.bags]);
    if(problem)return problem;
    delete b.snapped;
    if(!pay(p.bag,a.cost))return 'Недостаточно материалов';
    Object.assign(b,{t:'barricade',id:--this.serial,hp:a.hp});
    if(a.capacity){b.store={};b.rack=[]}
    if(kind==='bed'){p.home=b.id;p.guide='home'}
    if(kind==='rain'){b.level=0;b.fill=LIFE.rain}
    if(kind==='turret'){b.ammo=0;b.cool=0;b.angle=angle}
    this.all.push(b);setWalls(arena,this.all);
    return a.label+' · готово';
  }
  work(p,b,op,key){
    if(!b)return 'Подойди к постройке';
    const a=STRUCTURES[b.kind];
    if(op==='fix'){
      if(b.hp>=a.hp)return 'Постройка цела';
      const k=Object.keys(a.cost)[0];
      if(!pay(p.bag,{[k]:1}))return 'Нужен основной материал';
      b.hp=Math.min(a.hp,b.hp+LIFE.repair);return 'Отремонтировано';
    }
    if(op==='salvage'){
      if(b.store&&(amount(b.store)||b.rack.length))return 'Сначала забери всё из хранилища';
      if(b.level)return 'Сначала набери воду';
      const bag={};
      if(b.ammo>=LIFE.reload)bag.rounds=Math.floor(b.ammo/LIFE.reload);
      for(const [k,n] of Object.entries(a.cost))if(n>1)bag[k]=Math.floor(n/2);
      this.world.drop(b,bag);b.hp=0;this.clean();
      return 'Разобрано · забери материалы';
    }
    if(b.store){
      if(op==='empty'){
        for(const k of Object.keys(p.bag))transfer(p.bag,b.store,k,a.capacity);
        return a.label+' · '+amount(b.store);
      }
      if(['put','get','putOne','getOne'].includes(op)){
        const n=op.endsWith('One')?1:Infinity;
        const moved=op.startsWith('put')?transfer(p.bag,b.store,key,a.capacity,n):transfer(b.store,p.bag,key,LIFE.pack,n);
        return moved?'Перенесено · '+moved:'Нет места или запасов';
      }
      return 'Открой рюкзак для обмена';
    }
    if(op==='toggle'&&b.kind==='turret'){
      b.off=!b.off;
      return b.off?'Турель выключена':'Турель включена';
    }
    if(op!=='service')return 'Подойди к складу';
    if(b.kind==='bed'){p.home=b.id;p.guide='home';return 'Дом отмечен на компасе'}
    if(a.gate){
      if(b.open&&this.intersects(b))return 'Проход занят';
      b.open=!b.open;setWalls(this.world.g.arena,this.all);
      return a.label+(b.open?' · открыто':' · закрыто');
    }
    if(b.kind==='rain'){
      if(!b.level)return 'Вода ещё собирается';
      if(amount(p.bag)>=LIFE.pack)return 'Рюкзак полон';
      b.level--;p.bag.water=(p.bag.water||0)+1;return 'Вода +1';
    }
    if(b.kind==='turret'){
      if(b.ammo>LIFE.clip-LIFE.reload)return 'Магазин заполнен';
      if(!pay(p.bag,{rounds:1}))return 'Нужны патроны';
      b.ammo+=LIFE.reload;return 'В турели · '+b.ammo;
    }
    return 'Прочность · '+b.hp;
  }
  clean(){
    if(!this.all.some(b=>!b.hp))return;
    for(const b of this.all)if(!b.hp&&b.store)this.world.drop(b,b.store,b.rack);
    this.all=this.all.filter(b=>b.hp);setWalls(this.world.g.arena,this.all);
  }
  step(dt){
    const g=this.world.g;
    for(const b of this.all){
      if(!b.hp)continue;
      if(b.kind==='rain'&&b.level<LIFE.collector&&(b.fill-=dt)<=0){b.level++;b.fill=LIFE.rain}
      if(b.kind!=='turret'||b.off||!b.ammo||(b.cool-=dt)>0)continue;
      let target,range=LIFE.turretRange;
      for(const z of g.foes){
        if(!z.hp||z.hp<0)continue;
        const d=dist(b,z);
        if(d>0&&d<=range&&!g.arena.trace(b,z.x-b.x,z.y-b.y,1,0,b.id).wall){target=z;range=d}
      }
      if(!target){b.cool=.2;continue}
      const dx=target.x-b.x,dy=target.y-b.y;
      b.angle=Math.atan2(dy,dx);b.cool=LIFE.attack;b.ammo--;
      g.fx.push({x:b.x,y:b.y,dx,dy,time:.09,total:.09});
      g.horde.noise(b,LIFE.noise,true);g.sound('hit',b);
      g.combat.hit(target,2,dx/range,dy/range,18,false,0,-1,0);
    }
    this.clean();
  }
}
