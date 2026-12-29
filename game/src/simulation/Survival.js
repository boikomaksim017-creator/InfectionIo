import { Armory } from './Armory.js';
import { Expeditions } from './Expeditions.js';
import { LIFE,LAND,DESTINATIONS,ITEMS,STRUCTURES,RECIPES,amount,taskAllowed } from '../config/survival.js';
import { GAME,REGION } from '../config/rules.js';
import { guns } from '../config/weapons.js';
import { maxHealth,juggernaut } from '../config/classes.js';
import { dist,TAU,variation } from '../core/math.js';
import { Outpost,pay,transfer,setWalls } from './Outpost.js';

function nearest(list,p,range=Infinity,accept=()=>true){
  let best;
  for(const a of list){
    const d=(a.x-p.x)**2+(a.y-p.y)**2;
    if(d<=range*range&&accept(a)){best=a;range=Math.sqrt(d)}
  }
  return best;
}
function say(p,text){p.notice=text;p.noticeTime=2.6}
function publicBlock(b){
  const {store,rack,cool,...fields}=b;
  return {...fields,stock:store?amount(store):undefined};
}

// Everything advances on the match clock. A vacant world is frozen.
export class Survival {
  constructor(g,data){
    g.survival=this;this.g=g;
    g.foes=[];g.supplies=[];g.packs=[];g.boss=null;g.left=LIFE.day;
    g.resting=false;g.waveNotice=0;g.cargo=null;g.wave=g.cycle=1;
    this.base=new Outpost(this);
    this.armory=new Armory(this,data?.weaponSerial);
    this.next=LIFE.firstPack;this.nodes=[];this.bags=[];this.serial=0;
    this.routes=new WeakMap();
    if(data)this.restore(data);
    else this.scatter();
    this.expeditions=new Expeditions(this,data?.explored);
  }
  scatter(){
    const {arena,random}=this.g,n=arena.layout.size,d=REGION.district;
    const spawn=(kind,x,y,min,max)=>{
      for(let i=0;i<36;i++){
        const a=random()*TAU,r=min+random()*(max-min);
        const q={x:Math.round(x+Math.cos(a)*r),y:Math.round(y+Math.sin(a)*r),kind,ready:0};
        if(dist(q,{x:arena.start.x,y:arena.start.y+LAND.clearing})<450)continue;
        if(q.x<100||q.y<100||q.x>arena.width-100||q.y>arena.height-100||arena.solid(q.x,q.y,LIFE.clearance)||
          nearest(this.nodes,q,175)||nearest(this.g.loot,q,100))continue;
        this.nodes.push(q);break;
      }
    };
    for(let i=0;i<n*n;i++){
      const tag=arena.layout.tiles[i],x=(i%n+.5)*d,y=(Math.floor(i/n)+.5)*d;
      if(tag==='block'){
        for(const k of ['wood','stone','food','water'])spawn(k,x,y,360,950);
        for(const k of ['wood','wood','stone','scrap','scrap','food','water','herb','herb','cloth','cloth','powder','rounds','wire','chip','meds','bandage'])
          spawn(k,x,y,1100,LIFE.zone);
        if(random()<.25)spawn('serum',x,y,1800,LIFE.zone);
      }else if(tag!=='water'&&i%n%LIFE.wildStep===2&&Math.floor(i/n)%LIFE.wildStep===2){
        const types=['wood','herb','water','stone','food','scrap','cloth','powder'];
        for(let j=0;j<3;j++)spawn(types[Math.floor(random()*types.length)],x,y,100,d);
      }
    }
  }
  enter(p,saved){
    if(saved){
      const {id,serial,name}=p;Object.assign(p,saved,{id,serial,name});
    }else{
      p.bag={...LIFE.start};p.guide='nearest';p.home=0;
      p.food=p.water=100;p.virus=p.blocked=p.lossTime=p.lost=0;
    }
    p.basePin??=null;
    this.armory.enter(p);
    this.expeditions.update(true);
    if(p.hp&&this.g.arena.solid(p.x,p.y))this.spawn(p);
    say(p,'E · взять оружие    I · вещи    B · постройки');
  }
  spawn(p){
    const {arena}=this.g;
    const home=this.base.all.find(b=>b.id===p.home)||arena.start;
    p.x=home.x;p.y=home.y;
    this.expeditions.update(true);
    for(let r=78;r<=650;r+=55)for(let i=0;i<12;i++){
      const x=home.x+r*Math.cos(i*TAU/12),y=home.y+r*Math.sin(i*TAU/12);
      if(x>40&&x<arena.width-40&&y>55&&y<arena.height-55&&!arena.solid(x,y)&&
        !this.g.players.some(q=>q!==p&&q.hp&&dist(q,{x,y})<40)){
        p.x=x;p.y=y;return;
      }
    }
    p.x=arena.start.x;p.y=arena.start.y;
  }
  revive(p){
    this.spawn(p);p.food=p.water=70;p.virus=p.blocked=p.lossTime=0;
    p.bag={};p.guide=p.lost?'lost':'nearest';p.fallen=false;
    say(p,'Ты вернулся. Забери вещи до их исчезновения');
  }
  collect(p,item){say(p,this.armory.collect(p,item))}
  drop(a,bag,arms=[]){
    if(!amount(bag)&&!arms.length)return 0;
    const id=++this.serial;
    this.bags.push({x:a.x,y:a.y,id,bag,arms,until:this.g.clock+LIFE.bagLife});
    if(this.bags.length>LIFE.maxBags)this.bags.shift();
    return id;
  }
  nearBlock(p){
    const visible=b=>b.hp&&!this.g.arena.trace(p,b.x-p.x,b.y-p.y,1,0,b.id).wall;
    const priority=nearest(this.base.all,p,LIFE.reach+18,b=>(b.store||STRUCTURES[b.kind].gate)&&visible(b));
    return priority||nearest(this.base.all,p,LIFE.reach+46,b=>b.store&&visible(b))||
      nearest(this.base.all,p,LIFE.reach+46,visible);
  }
  nearItem(p){
    const g=this.g,free=a=>g.arena.clear(p,a);
    return nearest(this.bags,p,LIFE.reach,free)||nearest(this.nodes,p,LIFE.reach,a=>!a.ready&&free(a));
  }
  take(p){
    const a=this.nearItem(p);
    if(!a)return 'Подойди к припасам';
    if(a.bag){
      const before=amount(p.bag);
      for(const k of Object.keys(a.bag))transfer(a.bag,p.bag,k,LIFE.pack);
      const moved=this.armory.recover(p,a);
      if(!amount(a.bag)&&!a.arms?.length)this.bags.splice(this.bags.indexOf(a),1);
      if(moved)return 'Оружие в рюкзаке · '+moved;
      if(amount(p.bag)>before)return 'Вещи в рюкзаке';
      return a.arms?.length?'Нужен свободный слот для оружия':'Рюкзак полон';
    }
    const [label,,count,delay]=ITEMS[a.kind];
    if(amount(p.bag)+count>LIFE.pack)return 'Освободи место в рюкзаке';
    p.bag[a.kind]=(p.bag[a.kind]||0)+count;
    a.ready=this.g.clock+delay*(1+this.g.random()*.25);
    this.routes=new WeakMap();
    return label+' +'+count;
  }
  use(p,k){
    if(!p.bag[k])return 'Нет в рюкзаке';
    if(k==='food'||k==='water'){
      if(p[k]>=99)return 'Сейчас не нужно';
      p[k]=Math.min(100,p[k]+(k==='food'?42:46));
    }else if(k==='bandage'){
      if(p.hp>=maxHealth(p))return 'Здоровье полное';
      p.hp=Math.min(maxHealth(p),p.hp+28);
    }else if(k==='rounds'){
      if(!p.gun||juggernaut(p)||p.ammo>=guns[p.gun].cap)return 'Нужно оружие с неполным боезапасом';
      const max=guns[p.gun].cap;
      p.ammo=Math.min(max,p.ammo+Math.ceil(max*GAME.ammoFraction));
    }else{
      if(!p.virus)return 'Заражения нет';
      p.virus=k==='serum'?0:Math.max(0,p.virus-35);p.blocked=LIFE.drugDelay;
    }
    p.bag[k]--;return ITEMS[k][0]+' · использовано';
  }
  action(p,input){
    if(!p.hp||!taskAllowed(input.task))return;
    const [op,key,turn]=input.task.split('.');
    this.routes.delete(p);
    if(['equip','discard','stash','draw','move'].includes(op))return say(p,this.armory.action(p,op,Number(key),Number(turn)));
    if(op==='passage')return say(p,this.expeditions.passage(p));
    if(op==='harvest'){
      const note=this.expeditions.harvest(p);
      if(note)say(p,note);
      return;
    }
    if(op==='take')return say(p,this.take(p));
    if(op==='pin'){
      // This personal annotation never changes build permissions, a bed or a spawn.
      const x=key===undefined?Math.round(p.x):Number(key),y=turn===undefined?Math.round(p.y):Number(turn);
      if(x<0||y<0||x>=this.g.arena.width||y>=this.g.arena.height)return say(p,'Метка за краем карты');
      p.basePin={x,y};p.guide='base';
      return say(p,'База отмечена');
    }
    if(op==='unpin'){
      p.basePin=null;if(p.guide==='base')p.guide='nearest';
      return say(p,'Метка снята');
    }
    if(op==='track'){
      if(key==='base'&&!p.basePin)return say(p,'Отметь базу на карте');
      p.guide=key;return say(p,'Маршрут обновлён');
    }
    if(op==='use')return say(p,this.use(p,key));
    if(op==='make'){
      if(!pay(p.bag,RECIPES[key]))return say(p,'Недостаточно материалов');
      p.bag[key]=(p.bag[key]||0)+1;return say(p,ITEMS[key][0]+' +1');
    }
    if(op==='build')return say(p,this.base.build(p,key,input.angle,Number(turn),input.distance));
    say(p,this.base.work(p,this.nearBlock(p),op,key));
  }
  // Choose one off-screen cluster. Each member has a distinct time to peel off.
  migrate(){
    const g=this.g,r=g.random,live=g.players.filter(p=>p.hp);
    if(!live.length)return;
    const p=live[Math.floor(r()*live.length)],a=TAU*r(),radius=LIFE.packNear+r()*(LIFE.packFar-LIFE.packNear);
    const x=p.x+radius*Math.cos(a),y=p.y+radius*Math.sin(a),heading=a+Math.PI+(r()-.5)*1.5;
    const count=Math.min(LIFE.cap-g.foes.length,LIFE.packMin+Math.floor(r()*LIFE.packExtra));
    for(let i=0;i<count;i++){
      const q={x:x+(r()-.5)*320,y:y+(r()-.5)*320};
      if(q.x<90||q.y<90||q.x>g.arena.width-90||q.y>g.arena.height-90||
        g.arena.solid(q.x,q.y,36)||live.some(t=>dist(t,q)<GAME.safeSpawn+170)||
        g.foes.some(t=>dist(t,q)<40))continue;
      const dice=r(),type=dice<.09?'spitter':dice<.23?'runner':dice<.3?'tank':'normal';
      const z=g.horde.create(type,q.x,q.y);
      z.heading=heading+(r()-.5)*.24;z.roam=16+r()*LIFE.spread;z.drift=g.clock+z.roam;z.born=g.clock;
      g.foes.push(z);
    }
  }
  step(dt){
    const g=this.g;
    g.cycle=1+Math.floor(g.clock/LIFE.day);g.left=LIFE.day-g.clock%LIFE.day;
    if(g.clock>=this.next){
      this.migrate();this.next=g.clock+LIFE.packDelay+g.random()*LIFE.packJitter;
    }
    this.base.step(dt);
    if(g.tick%LAND.recheck===0)this.expeditions.update();
    if(g.tick%GAME.hz===0){
      this.bags=this.bags.filter(b=>b.until>g.clock);
      for(const q of this.nodes){
        if(!q.ready||q.ready>g.clock)continue;
        if(g.players.some(p=>p.hp&&dist(p,q)<LIFE.restockRadius))q.ready=g.clock+LIFE.restockDelay;
        else{q.ready=0;this.routes=new WeakMap()}
      }
    }
    for(const e of g.events)if(e.kind==='wound'&&e.loss&&!e.friendly&&
      ['contact','jump','slam','acid','heavy'].includes(e.cause)){
      const p=g.players.find(t=>t.serial===e.serial);
      if(!p||!p.hp||p.blocked>0)continue;
      p.virus=Math.min(100,p.virus+(e.cause==='acid'?LIFE.acid:LIFE.bite));
      say(p,'Заражение! Ищи лекарство или сыворотку');
    }
    for(const p of g.players){
      p.noticeTime=Math.max(0,p.noticeTime-dt);
      if(p.hp){
        p.food=Math.max(0,p.food-100*dt/LIFE.foodSeconds);
        p.water=Math.max(0,p.water-100*dt/LIFE.waterSeconds);
        p.blocked=Math.max(0,p.blocked-dt);
        if(p.virus&&!p.blocked)p.virus=Math.min(100,p.virus+100*dt/LIFE.virusSeconds);
        if(!p.water||!p.food||p.virus>=100){
          if((p.lossTime-=dt)<=0){
            p.lossTime=LIFE.illInterval;
            g.combat.hurt(LIFE.illDamage,p,'exposure');
          }
        }
      }
      if(!p.hp&&!p.fallen){
        p.lost=this.drop(p,p.bag,p.arms.filter(Boolean));p.arms.fill(null);p.bag={};p.fallen=true;
      }
    }
  }
  view(p){
    const g=this.g,near=q=>Math.abs(p.x-q.x)<=LIFE.vision&&Math.abs(p.y-q.y)<=LIFE.vision;
    const nodes=[];
    let route=this.routes.get(p);
    for(const q of this.nodes)if(!q.ready&&near(q))nodes.push({x:q.x,y:q.y,kind:q.kind});
    if(!route||route.tick+LIFE.tracePeriod<=g.tick){
      const dest=p.guide==='base'?p.basePin:p.guide==='home'?this.base.all.find(b=>b.id===p.home)||g.arena.start:
        p.guide==='depot'?nearest(this.base.all,p,Infinity,a=>a.hp&&a.store):
        p.guide==='camp'?{x:g.arena.start.x,y:g.arena.start.y+LAND.clearing}:
        p.guide==='lost'?this.bags.find(b=>b.id===p.lost):
        Object.hasOwn(DESTINATIONS,p.guide)?nearest(this.expeditions.places,p,Infinity,a=>a.kind===p.guide):
        nearest(p.guide==='wood'||p.guide==='stone'?[...this.expeditions.live,...this.nodes]:this.nodes,
          p,Infinity,a=>!a.ready&&(p.guide==='nearest'||p.guide===a.kind));
      route={tick:g.tick,to:dest?{x:dest.x,y:dest.y,kind:dest.kind}:null};this.routes.set(p,route);
    }
    const b=this.nearBlock(p),q=this.nearItem(p);
    for(const a of this.bags)if(near(a))nodes.push({x:a.x,y:a.y,kind:'lost'});
    return {...this.expeditions.view(p),nodes,blocks:this.base.all.filter(near).map(publicBlock),to:route.to,
      block:b?{...publicBlock(b),store:b.store?{...b.store}:undefined,rack:b.rack?.map(a=>({...a}))}:null,take:q?.kind||(q?'lost':null)};
  }
  save(){
    const g=this.g;
    return {v:LIFE.version,weaponSerial:this.armory.serial,explored:this.expeditions.save(),tick:g.tick,score:g.score,seed:g.random.state(),loot:g.loot,drums:g.drums,
      cover:g.arena.objects.filter(o=>o.hp!==undefined).map(o=>[o.id,o.hp]),
      blocks:this.base.all,buildId:this.base.serial,bags:this.bags,serial:this.serial,nodes:this.nodes,
      foes:g.foes.map(({point,...z})=>z),foeId:g.horde.serial,next:this.next,playerId:g.serialPlayer};
  }
  restore(data){
    if(data.v!==LIFE.version||!Array.isArray(data.nodes)||!Array.isArray(data.blocks))throw Error('Несовместимое сохранение');
    const g=this.g;
    this.nodes=data.nodes;this.next=data.next;this.bags=data.bags;this.serial=data.serial;
    this.base.all=data.blocks;this.base.serial=data.buildId;
    for(const b of this.base.all)if(b.store)b.rack??=[];
    g.tick=data.tick;g.clock=g.tick/GAME.hz;g.random=variation(data.seed);g.score=data.score;
    g.foes=data.foes;g.horde.serial=data.foeId;g.serialPlayer=data.playerId;
    // A legacy target could come from gathering or proximity. Do not treat it as a shot.
    for(const z of g.foes)if(z.target&&!z.cue){
      z.target=null;z.sees=false;z.alert=z.route=z.roam=0;
    }
    g.loot=data.loot;g.drums=data.drums;g.cycle=1+Math.floor(g.clock/LIFE.day);
    for(const [id,hp] of data.cover)g.arena.objects[id].hp=hp;
    g.arena.walls=g.arena.walls.filter(w=>w.hp!==0);setWalls(g.arena,this.base.all);
  }
}
