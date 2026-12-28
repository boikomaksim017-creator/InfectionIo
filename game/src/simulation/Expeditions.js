import { LAND,LIFE,DESTINATIONS,ITEMS,amount } from '../config/survival.js';
import { guns } from '../config/weapons.js';
import { dist } from '../core/math.js';
import { districts,wildPatch,stockade } from '../world/Frontier.js';
import { setWalls } from './Outpost.js';

const touches=(a,b,pad)=>Math.abs(a.x-b.x)<(a.w||0)+(b.w||0)+pad&&Math.abs(a.y-b.y)<(a.h||0)+(b.h||0)+pad;
function row(o,state){return [o.id,o.x,o.y,+(o.kind==='stone'),state?.hits||0,+(!!state?.until)]}
function closeTo(a,b){return Math.abs(a.x-b.x)<LAND.patch+100&&Math.abs(a.y-b.y)<LAND.patch+100}

export class Expeditions {
  constructor(w,data){
    this.w=w;this.g=w.g;
    const g=w.g,a=g.arena;
    this.raw=a.objects.filter(q=>q.t==='spruce').map(o=>({...o,kind:'wood'}));
    this.state=new Map(data?.state||[]);
    this.places=data?.places||districts(a,[...a.objects,...w.nodes,...w.base.all,...g.loot]);
    this.patches=new Map();this.active=[];this.live=[];this.openings=[];
    // The player position is assigned after deserializing the world. Keep
    // previously loaded defenses until the first real survivor enters.
    this.active=this.places.filter(q=>q.awake);
    this.rebuild();
  }
  save(){
    return {state:[...this.state],places:this.places};
  }
  patch(i,j){
    const id=i+':'+j;
    if(this.patches.has(id))return this.patches.get(id);
    const {arena}=this.g,k=LAND.patch;
    const local=o=>o.x>=i*k-300&&o.x<=(i+1)*k+300&&o.y>=j*k-300&&o.y<=(j+1)*k+300;
    const obstacles=[...arena.objects.filter(local),...this.w.nodes.filter(local)];
    const list=wildPatch(arena,i,j,this.places.filter(o=>o.x>=i*k-600&&o.x<(i+1)*k+600&&o.y>=j*k-600&&o.y<(j+1)*k+600),
      q=>obstacles.some(o=>touches(o,q,75)));
    this.patches.set(id,list);
    return list;
  }
  rebuild(){
    const a=this.g.arena;
    for(const o of this.raw)a.objects[o.id].felled=!!this.state.get(o.id)?.until;
    const natural=[];
    for(const list of this.patches.values())for(const o of list){
      if(this.state.get(o.id)?.until||this.w.base.all.some(b=>touches(o,b,0)))continue;
      natural.push(o);
    }
    this.live=[...natural,...this.raw.filter(o=>!this.state.get(o.id)?.until)];
    const walls=this.active.flatMap(stockade);
    this.openings=walls.filter(b=>b.feature==='entry');
    a.wild=[...natural,...walls];
    setWalls(a,this.w.base.all);
    this.w.routes=new WeakMap();
  }
  stock(s){
    if(s.stocked)return;
    const {g,w}=this,loot=DESTINATIONS[s.kind].items;
    const spots=[[-202,26],[80,-175],[230,-70],[-60,112],[215,222]];
    for(let i=0;i<loot.length;i++)w.nodes.push({x:s.x+spots[i][0],y:s.y+spots[i][1],kind:loot[i],ready:0,post:s.id});
    if(s.kind==='fort'){
      for(const [x,y,gun] of [[-355,14,5],[286,-218,4],[114,49,[6,8,15,22][Math.floor(g.random()*4)]]]){
        g.loot.push({x:s.x+x,y:s.y+y,gun,ammo:guns[gun].cap});
      }
    }
    s.stocked=true;
  }
  guards(s,players){
    const {g}=this;
    if(!s.stocked)this.stock(s);
    if(s.ready&&s.ready<=g.clock&&players.every(p=>dist(p,s)>LAND.alert)){s.ready=0;delete s.remaining}
    if(s.ready||s.awake||players.some(p=>dist(p,s)<LAND.avoid+760))return;
    const wanted=s.remaining??DESTINATIONS[s.kind].count;
    let left=wanted;
    for(let i=0;i<wanted*7&&left>0&&g.foes.length<LAND.defenders;i++){
      const side=i%4,edge=(i%2?1:-1)*(side<2?415:528),v=(g.random()-.5)*922;
      const z={x:s.x+(side<2?v:edge),y:s.y+(side<2?edge:v)};
      if(g.arena.solid(z.x,z.y,35)||g.foes.some(a=>dist(a,z)<59)||players.some(p=>dist(p,z)<LAND.avoid))continue;
      const type=s.kind==='fort'&&left%8===0?'tank':left%5===0?'runner':s.kind==='clinic'&&left%6===0?'spitter':'normal';
      const foe=g.horde.create(type,z.x,z.y);
      foe.home=z;foe.post=s.id;foe.born=g.clock;
      g.foes.push(foe);left--;
    }
    if(left<wanted){s.awake=true;s.remaining=wanted-left}
  }
  update(force=false){
    const g=this.g,players=g.players.filter(p=>p.hp);
    let dirty=force;
    const cells=new Set(),k=LAND.patch;
    for(const p of players){
      const x=Math.floor(p.x/k),y=Math.floor(p.y/k);
      for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
        const key=i+':'+j;
        if(!this.patches.has(key)){this.patch(i,j);dirty=true}
        cells.add(key);
      }
    }
    for(const id of this.patches.keys())if(!cells.has(id)){this.patches.delete(id);dirty=true}
    const active=this.places.filter(s=>players.some(p=>dist(p,s)<(this.active.includes(s)?LAND.retire:LAND.activate)));
    for(const s of this.active)if(!active.includes(s)){
      dirty=true;
      if(!s.awake)continue;
      s.remaining=0;
      g.foes=g.foes.filter(z=>{
        if(z.post!==s.id)return true;
        if(players.some(p=>dist(p,z)<LAND.alert)){delete z.post;return true}
        if(z.hp>0)s.remaining++;
        return false;
      });
      if(!s.remaining)s.ready=g.clock+LAND.reset;
      s.awake=false;
    }
    if(active.length!==this.active.length)dirty=true;
    this.active=active;
    for(const [id,b] of this.state)if(b.until&&g.clock>=b.until){
      if([...players,...g.foes].some(q=>dist(q,b)<LIFE.restockRadius)||this.w.base.all.some(q=>touches(q,b,72))){
        b.until=g.clock+LIFE.restockDelay;continue;
      }
      this.state.delete(id);dirty=true;
    }
    if(dirty)this.rebuild();
    for(const s of active){
      if(s.awake&&!g.foes.some(z=>z.hp>0&&z.post===s.id)){s.awake=false;s.remaining=0;s.ready=g.clock+LAND.reset}
      this.guards(s,players);
    }
  }
  target(p){
    let best,d=LIFE.reach;
    for(const a of this.live){
      if(Math.abs(p.x-a.x)>d||Math.abs(p.y-a.y)>d)continue;
      const t=dist(p,a);
      if(t>d)continue;
      const hit=this.g.arena.trace(p,a.x-p.x,a.y-p.y,1).wall;
      if(hit&&hit.id!==a.id)continue;
      d=t;best=a;
    }
    return best;
  }
  harvest(p){
    const g=this.g,a=this.target(p);
    if(!a)return 'Подойди к дереву или камню';
    if(p.harvestAt>g.clock)return '';
    const n=Math.min(LIFE.pack-amount(p.bag),LAND[a.kind]);
    if(n<=0)return 'Рюкзак полон';
    p.harvestAt=g.clock+LAND.hitDelay;
    const b=this.state.get(a.id)||{x:a.x,y:a.y,kind:a.kind,hits:0};
    b.hits++;this.state.set(a.id,b);
    p.bag[a.kind]=(p.bag[a.kind]||0)+n;
    g.sound('hit',a);g.horde.noise(a,LAND.noise);
    g.ring(a,39);
    if(b.hits===LAND.hitCount){
      b.until=g.clock+LAND.regen;this.rebuild();
    }
    return ITEMS[a.kind][0]+' +'+n+' · '+b.hits+'/'+LAND.hitCount;
  }
  gate(p){
    return this.openings.find(b=>touches(b,p,LAND.access)&&Math.abs(b.x-p.x)<b.w+16&&
      (b.open||this.g.arena.trace(p,b.x-p.x,b.y-p.y,1).wall?.id===b.id));
  }
  passage(p){
    const gate=this.gate(p);
    if(!gate)return 'Подойди к воротам';
    if(gate.open&&(this.w.base.intersects(gate)||this.w.base.all.some(b=>touches(gate,b,0))))return 'Проход занят';
    const s=this.active.find(a=>a.id===gate.site);
    s.open=!s.open;this.rebuild();
    return s.open?'Ворота открыты':'Ворота закрыты';
  }
  view(p){
    const nature=[],cut=[];
    for(const a of this.live)if(closeTo(a,p)){
      const b=this.state.get(a.id);
      if(a.id<0||b)nature.push(row(a,b));
    }
    for(const [id,b] of this.state)if(b.until&&closeTo(b,p)){
      if(id>=0)cut.push(id);
      nature.push([id,b.x,b.y,+(b.kind==='stone'),b.hits,1]);
    }
    const sites=this.active.filter(a=>dist(a,p)<LAND.radar).map(({x,y,kind,id,open,ready})=>({x,y,kind,id,open:!!open,cleared:!!ready}));
    const target=this.target(p),tree=target&&{x:target.x,y:target.y,kind:target.kind,hits:this.state.get(target.id)?.hits||0};
    const gate=this.gate(p);
    return {nature,cut,sites,tree,gate:gate?gate.open?'Закрыть ворота':'Открыть ворота':null};
  }
}
