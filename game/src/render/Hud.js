import { homeBadge } from './FieldMap.js';
import { DESTINATIONS } from '../config/survival.js';
import { places,pigments } from '../config/places.js';
import { inverse } from './iso/Projection.js';
import { FEEL } from '../config/feedback.js';
import { COOP } from '../config/coop.js';
import { Painter } from './Painter.js';
import { landColors } from './RegionTerrain.js';
import { GAME,WORLD,DISTRICTS,REGION,sector,regional } from '../config/rules.js';
import { clamp } from '../core/math.js';
import { axeStatus } from './Juggernaut.js';
import { maxHealth } from '../config/classes.js';
import { arsenal } from '../config/weapons.js';
import { district } from '../world/layout.js';
import { INTRO } from '../config/enemies.js';

const districts=['Тихий квартал','Магазины','Склад','Переулки','Парковка','Рынок','Парк','Жилой квартал','Депо'];
export const tiers=[
 ['Базовое','#eeefe7','#555e56'],['Обычное','#c2ee73','#3d7921'],
 ['Редкое','#98d5ff','#166ec6'],['Эпическое','#d2afff','#743db0'],
 ['Легендарное','#ffcc5d','#ad5407'],['Уникальное','#ff947e','#bb2f1e']
];
export function timer(seconds){
 const t=Math.max(0,Math.ceil(seconds-1e-8));
 return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
}
export function daylight(t){
 const phase=t%80;
 const transition=clamp(Math.min((phase-20)/12,(72-phase)/12),0,1);
 const night=transition*transition*(3-2*transition);
 return {night,warm:4*night*(1-night),
   name:phase<20||phase>=72?'День':phase<32?'Закат':phase<60?'Ночь':'Рассвет'};
}

export function standings(players){
  return [...players].sort((a,b)=>b.points-a.points||b.kills-a.kills||a.serial-b.serial);
}

export function healthState(hp,player){
  const ratio=hp/maxHealth(player);
  if(hp<=0)return 'dead';
  return ratio<=FEEL.criticalHealth?'critical':ratio<=FEEL.lowHealth?'low':ratio<=FEEL.warnHealth?'warn':'ok';
}

export class ScorePulse {
  constructor(total){
    this.total=total;this.gain=0;this.at=-Infinity;
  }
  update(total,clock){
    if(total<this.total||clock<this.at){this.gain=0;this.at=-Infinity}
    if(total>this.total){
      this.gain=(clock-this.at<FEEL.scoreGroup?this.gain:0)+total-this.total;
      this.at=clock;
    }
    this.total=total;
    if(clock-this.at>=FEEL.scoreNotice)this.gain=0;
  }
}

export class Hud extends Painter {
  health(x,y,w,h){
    const hp=this.g.p.hp,ratio=clamp(hp/maxHealth(this.g.p),0,1),c=this.c;
    const low=this.danger,fill=low?'#fa3745':this.healthLevel==='warn'?'#ffb537':'#79e690';
    this.rect(x,y,w,h,h*.29,low?'#751b2b':'#f1f3eb','#171914',2);
    if(hp){
      const inset=h*.16;
      c.fillStyle=fill;c.fillRect(x+inset,y+inset,(w-2*inset)*ratio,h-2*inset);
    }
    this.text('♥  '+hp,x+w/2,y+h*.76,h*.71,low?'white':'#141a14');
  }
  scoreBadge(x,y,w,h,ranking=false){
    const {gain,at,total}=this.scorePulse,c=this.c;
    const age=this.g.clock-at;
    const pop=gain&&!this.ui.prefs?.reduced?Math.sin(Math.PI*clamp(age/.29,0,1)):0;
    c.save();c.translate(x+w/2,y+h/2);c.scale(1+pop*.035,1+pop*.07);
    x=-w/2;y=-h/2;
    this.rect(x,y+2,w,h,h*.28,'#171914','#171914',2);
    this.rect(x,y,w,h,h*.28,gain?'#ffe878':'#ffce3c','#171914',2);
    const starX=x+h*.52;
    c.beginPath();
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5-Math.PI/2,r=h*(i%2?.155:.315);
      c.lineTo(starX+Math.cos(a)*r,Math.sin(a)*r);
    }
    c.closePath();c.fillStyle='#171914';c.fill();
    const label=gain?'+'+gain:'ОЧКИ';
    c.textAlign='left';c.fillStyle=gain?'#205219':'#493909';
    c.font='italic 900 '+h*(gain?.52:.4)+'px Arial';
    c.fillText(label,x+h*.96,h*.16,w*.29);
    c.textAlign='right';c.fillStyle='#151914';
    c.font='italic 900 '+h*(.74+.08*pop)+'px Arial';
    c.fillText(String(total),w/2-h*(ranking?.61:.3),h*.26,w*.71-h*(ranking?1.64:1.34));
    if(ranking)this.text(this.ui.showBoard?'▴':'▾',w/2-h*.31,h*.16,h*.45);
    c.restore();
  }
  warningEdges(width,top,bottom){
    if(!this.danger)return;
    const c=this.c,critical=this.healthLevel==='critical';
    const pulse=this.ui.prefs?.reduced?.5:(1+Math.sin(this.g.clock*(critical?6:4)))/2;
    const edge=Math.min(width,bottom-top)*(critical?.11:.075);
    c.save();c.globalAlpha=(critical?.43:.26)+.17*pulse;
    // Keep the centre clear. The very low health state also has a thicker outline.
    c.strokeStyle='#e21130';c.lineWidth=critical?8:4;c.strokeRect(0,top,width,bottom-top);
    for(const [x,y,a,len] of [[0,top,0,width],[width,bottom,Math.PI,width],
      [0,bottom,-Math.PI/2,bottom-top],[width,top,Math.PI/2,bottom-top]]){
      c.save();c.translate(x,y);c.rotate(a);
      const gradient=c.createLinearGradient(0,0,0,edge);
      gradient.addColorStop(0,'#ed1532');gradient.addColorStop(1,'#ed153200');
      c.fillStyle=gradient;c.fillRect(0,0,len,edge);c.restore();
    }
    c.restore();
  }
  healthAlert(){
    const {c,view,g:{p}}=this;
    const k=this.mobile?Math.max(1,view.w/this.mobile.width):1.24;
    c.save();
    c.translate(clamp(p.x,view.x+60*k,view.x+view.w-60*k),p.y-45-14*k);
    c.scale(k,k);
    this.rect(-54,-11,108,22,7,'#c71c34','#2f1111',1.8);
    this.text('♥ '+p.hp,-48,4,13,'white','left');
    this.text(this.healthLevel==='critical'?'КРИТИЧНО':'МАЛО HP',47,4,11,'white','right');
    c.restore();
  }
  leaderboard(){
    const sorted=standings(this.g.roster||this.g.players),full=this.ui.showBoard;
    const list=sorted.slice(0,full?12:6);
    const rank=sorted.findIndex(p=>p.serial===this.g.p.serial);
    if(rank>=list.length)list[list.length-1]=sorted[rank];
    const x=full?456:1100,y=full?215:94,w=full?488:276,h=full?41:26;
    const col=full?22:14;
    this.rect(x,y,w,42+list.length*h,12,'#fffef9ee','#171914',2);
    this.text(full?'ИГРОК':this.g.roster?'ТОП · '+sorted.length:'ТОП  ·  TAB',x+col,y+23,full?17:14,'#415032','left');
    this.text('УБИТО',x+w-(full?145:83),y+23,full?17:13,'#415032','right');
    this.text('ОЧКИ',x+w-col,y+23,full?17:13,'#415032','right');
    list.forEach((p,i)=>{
      const cy=y+33+i*h;
      if(p.serial===this.g.p.serial)this.rect(x+6,cy,w-12,h-1,6,'#e1fa98','transparent',0);
      this.oval(x+col+4,cy+h/2,5,5,p.away?'#93948a':COOP.colors[p.id-1]);
      const size=full?19:15,base=cy+h*.7;
      const name=full||p.name.length<=9?p.name:p.name.slice(0,8)+'…';
      this.text((sorted.indexOf(p)+1)+'  '+name,x+col+15,base,size,'#161914','left');
      if(full)this.text(p.away?'Нет связи':p.hp?'♥ '+p.hp:Math.ceil(p.respawn)+' с',x+255,base,16,'#814031');
      this.text(p.kills,x+w-(full?145:83),base,size,'#161914','right');
      this.text(p.points,x+w-col,base,size,'#161914','right');
    });
  }
  regionRadar(){
    const {arena,p,players,foes,loot}=this.g,{layout,width}=arena,c=this.c,k=210/REGION.radar,d=REGION.district;
    const x=clamp(p.x-105/k,0,width-210/k),y=clamp(p.y-63/k,0,width-126/k);
    c.save();c.translate(7,7);c.beginPath();c.rect(0,0,210,126);c.clip();c.scale(k,k);c.translate(-x,-y);
    for(let j=Math.floor(y/d);j<Math.ceil((y+126/k)/d)&&j<layout.size;j++)
      for(let i=Math.floor(x/d);i<Math.ceil((x+210/k)/d)&&i<layout.size;i++){
        c.fillStyle=landColors[layout.tiles[j*layout.size+i]];c.fillRect(i*d,j*d,d+24,d+24);
      }
    const cols=width/WORLD.cell;
    for(let v=Math.floor(y/WORLD.cell);v<Math.ceil((y+126/k)/WORLD.cell);v++)
      for(let u=Math.floor(x/WORLD.cell);u<Math.min(cols,Math.ceil((x+210/k)/WORLD.cell));u++){
        const t=layout.ground[v*cols+u];if(t){c.fillStyle=landColors[t];c.fillRect(u*WORLD.cell,v*WORLD.cell,WORLD.cell+5,WORLD.cell+5)}
      }
    const near=o=>o.x>x-300&&o.x<x+210/k+300&&o.y>y-300&&o.y<y+126/k+300;
    c.fillStyle='#364745';
    for(const b of arena.walls)if(near(b))c.fillRect(b.x-b.w,b.y-b.h,b.w*2,b.h*2);
    for(const o of loot)if(near(o))this.oval(o.x,o.y,52,52,'#ffc035');
    this.hordeDots(near);
    for(const o of foes)if(near(o)&&['boss','gold'].includes(o.type))this.oval(o.x,o.y,110,110,o.type==='gold'?'#fff855':'#c83751');
    if(this.g.cargo&&near(this.g.cargo))this.oval(this.g.cargo.x,this.g.cargo.y,110,110,'#ff6327');
    c.strokeStyle='#33566f';c.lineWidth=28;c.strokeRect(this.view.x,this.view.y,this.view.w,this.view.h);
    if(this.g.survival){
      for(const a of this.g.survival.sites){
        this.rect(a.x-450,a.y-340,900,680,64,a.cleared?'#659651':DESTINATIONS[a.kind].color,'#26322c',37);
        this.text(({fort:'★',clinic:'+',mill:'Л',pit:'К'})[a.kind],a.x,a.y+119,360,'#fff');
      }
      for(const a of this.g.survival.nature)if(!a[5])this.oval(a[1],a[2],38,38,a[3]?'#636d87':'#56814d');
      for(const q of this.g.survival.nodes)this.oval(q.x,q.y,62,62,'#ffc725');
      for(const q of this.g.survival.blocks)this.rect(q.x-65,q.y-65,130,130,12,'#fcfff5','#162522',26);
      const q=this.g.survival.to;
      if(q)this.oval(clamp(q.x,x+100,x+210/k-100),clamp(q.y,y+100,y+126/k-100),100,100,'#16dfff');
    }
    if(this.g.roster){
      const ids=new Set(players.map(a=>a.id));
      for(const a of this.g.roster)if(a.hp&&!a.away&&!ids.has(a.id)){
        this.oval(clamp(a.x,x+100,x+210/k-100),clamp(a.y,y+100,y+126/k-100),55,55,COOP.colors[a.id-1]);
      }
    }
    for(const a of players)if(a.hp){
      const u=clamp(a.x,x+100,x+210/k-100),v=clamp(a.y,y+100,y+126/k-100);
      this.oval(u,v,125,125,'#17201e');this.oval(u,v,89,89,COOP.colors[a.id-1]);
    }
    const pin=this.g.survival&&p.basePin;
    if(pin)homeBadge(c,clamp(pin.x,x+14/k,x+196/k),clamp(pin.y-3/k,y+25/k,y+124/k),20/k);
    c.restore();this.rect(9,9,36,22,6,'#162622');this.text(sector(p.x,p.y),27,25,15,'#edfd93');
  }
  minimap(left,top){
    // Move the panel away when the player is backed into its corner.
    const right=this.g.p.x-this.view.x>1130&&this.g.p.y-this.view.y>540;
    const x=left??(right?22:1154),y=top??645;
    if(left==null&&this.g.survival)this.radarBox={x,y,w:224,h:140};
    this.c.save();this.c.translate(x,y);
    this.rect(0,0,224,140,12,'#fffef9');
    if(regional(this.g.arena.layout.size)){this.regionRadar();this.c.restore();return}
    this.c.translate(7,7);this.c.scale(210/this.g.arena.width,126/this.g.arena.height);
    const size=this.g.arena.layout.size;
    this.c.fillStyle='#efece5';this.c.fillRect(0,0,this.g.arena.width,this.g.arena.height);
    this.c.fillStyle='#d3ecad';
    this.g.arena.layout.tiles.forEach((t,i)=>{if(t==='park')this.c.fillRect(120+i%size*WORLD.districtW,120+Math.floor(i/size)*WORLD.districtH,1160,600)});
    this.c.fillStyle='#bec2b9';
    for(let i=1;i<size;i++)this.c.fillRect(i*WORLD.districtW-62,0,124,this.g.arena.height);
    for(let i=1;i<size;i++)this.c.fillRect(0,i*WORLD.districtH-62,this.g.arena.width,124);
    const {layout,width:mapW,height:mapH}=this.g.arena;
    if(this.mapData!==layout.ground){
      const palette={...pigments,road:'#a6aaa2',water:'#65bfdf',sand:'#edd29d',grass:'#b9e188'};
      const cols=mapW/WORLD.cell,layer=document.createElement('canvas');
      layer.width=cols;layer.height=mapH/WORLD.cell;
      const pen=layer.getContext('2d');
      for(const [index,key] of Object.entries(layout.ground)){
        pen.fillStyle=palette[key];pen.fillRect(index%cols,Math.floor(index/cols),1,1);
      }
      this.mapData=layout.ground;this.mapFloor=layer;
    }
    this.c.save();this.c.imageSmoothingEnabled=false;
    this.c.drawImage(this.mapFloor,0,0,mapW,mapH);this.c.restore();
    this.c.fillStyle='#494e48';
    for(const b of this.g.arena.walls)this.c.fillRect(b.x-b.w,b.y-b.h,b.w*2,b.h*2);
    this.c.fillStyle='#ff5343';
    for(const b of this.g.drums)if(b.live)this.c.fillRect(b.x-24,b.y-24,48,48);
    for(const a of this.g.loot)if(arsenal[a.gun].tier>=4){
      this.oval(a.x,a.y,83,83,'#1b1d1b');this.oval(a.x,a.y,61,61,tiers[arsenal[a.gun].tier][1]);
    }
    this.eventMap();
    for(const z of this.g.foes)if(z.type==='gold'){this.oval(z.x,z.y,86,86,'#34260e');this.oval(z.x,z.y,62,62,'#ffca19')}
    if(this.g.boss){
      this.oval(this.g.boss.x,this.g.boss.y,145,145,'#171714');this.oval(this.g.boss.x,this.g.boss.y,114,114,'#bf5edb');
      this.oval(this.g.boss.x,this.g.boss.y,54,54,'#fff04b');
    }
    this.c.lineWidth=28;this.c.strokeStyle='#287cf9';if(this.cam){
      const {x,y,w,h,zoom}=this.cam;
      this.c.save();this.c.beginPath();this.c.rect(0,0,this.g.arena.width,this.g.arena.height);this.c.clip();
      this.c.beginPath();
      for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        const q=inverse(a*w/(2*zoom),b*h/(2*zoom));
        this.c.lineTo(x+q.x,y+q.y);
      }
      this.c.closePath();this.c.stroke();this.c.restore();
    }else this.c.strokeRect(this.view.x,this.view.y,this.view.w,this.view.h);
    for(const a of this.g.players)if(a.hp){
      this.oval(a.x,a.y,116,116,'#151716');this.oval(a.x,a.y,84,84,COOP.colors[a.id-1]);
    }
    this.c.restore();
  }
  hud(){
    this.c.fillStyle='#fffef9';this.c.fillRect(0,0,1400,80);this.c.fillRect(0,800,1400,40);
    this.c.fillStyle='#171914';this.c.fillRect(0,77,1400,3);this.c.fillRect(0,800,1400,2);
    this.health(24,8,177,32);
    this.warningEdges(1400,80,800);
    this.sprite(28,38,57,31);
    this.rect(60,50,100,14,5,'#f1f3f5','#191c19',2);
    if(this.g.p.armor){this.c.fillStyle='#4cacf6';this.c.fillRect(63,53,94*this.g.p.armor/GAME.armor,8)}
    this.text(String(this.g.p.armor),181,64,18);
    const gun=arsenal[this.g.activeGun];
    this.rect(213,12,75,53,11,tiers[gun.tier][1],'#191c19',2);
    this.sprite(gun.icon,251,39,68);
    this.text(gun.short||gun.name,304,33,21,'#171914','left');
    if(gun.windup)this.text(axeStatus(this.g.p),304,59,18,this.g.p.wind?'#bc3218':'#454a43','left');
    else if(this.g.p.reload)this.text('Перезарядка',304,59,17,'#bb4229','left');
    else if(!this.g.activeGun&&this.g.p.gun)this.text('Нет патронов  ·  '+(arsenal[this.g.p.gun].short||arsenal[this.g.p.gun].name),304,58,14,'#bb4229','left');
    else if(gun.spin&&this.g.p.spin>0&&this.g.p.spin<.999){
      this.text('Раскрутка',304,57,15,'#af3919','left');
      this.rect(395,46,99,10,5,'#fff','#1b1b1a',2);
      this.c.fillStyle='#ff6745';this.c.fillRect(397,48,95*this.g.p.spin,6);
    }else this.text(this.g.activeGun?this.g.p.ammo+' / '+gun.cap:'∞',304,59,20,this.g.activeGun&&this.g.p.ammo<=gun.cap*.2?'#cc3318':'#454a43','left');
    this.text(this.g.survival?'ДЕНЬ  '+this.g.cycle:this.g.resting?'ПЕРЕРЫВ':'ВОЛНА  '+this.g.wave+' / '+this.g.rules.waves,641,35,23);
    this.text('ЗОМБИ  '+(this.g.totalFoes??this.g.foes.length),641,59,17,(this.g.totalFoes??this.g.foes.length)?'#9b3024':'#346329');
    this.rect(762,17,100,45,12,this.g.resting?'#9bdcff':'#c7f640');
    this.text(timer(this.g.left),812,49,27);
    this.scoreBadge(922,15,242,46);const session=this.ui.session;
    const label=this.g.survival&&!session?.remote?'ВЫЖИВАНИЕ':session?.publicMatch?'ОНЛАЙН  '+this.g.players.filter(p=>!p.away).length+' / '+COOP.capacity:session?.remote?'КОД  '+session.code:session?.couch?'ВДВОЁМ':this.ui.practice?'ТРЕНИРОВКА':'РЕКОРД  '+this.ui.best;
    this.text(label,1290,session?.remote?34:48,18);
    if(session?.remote){
      const ms=Math.round(session.rtt||0);
      this.text(session.failures?'Связь…':(session.transport||'HTTP')+' '+(ms||'…')+' мс',1290,59,16,ms>180?'#a43320':'#415032');
    }
    let slot=0;
    if(!session?.remote)for(const a of this.g.players)if(a!==this.g.p){
      const x=1376-(++slot)*128;
      this.rect(x,95,119,32,9,COOP.colors[a.id-1],'#181915',2);
      this.text('И'+a.id+'   '+(a.hp?'♥ '+a.hp:Math.ceil(a.respawn)+' с'),x+59,117,18);
    }
    if(!this.g.p.hp&&!this.g.over){
      this.rect(509,698,382,46,12,'#fffefa');
      this.text('Возвращение через '+Math.ceil(this.g.p.respawn)+' с',700,729,23);
    }
    const zone=district(this.g.p.x,this.g.p.y,this.g.arena.layout.size);
    const locationName=regional(this.g.arena.layout.size)?'Сектор '+sector(this.g.p.x,this.g.p.y):places.find(z=>z.name===this.g.arena.layout.name)?.name;
    this.text((locationName||(this.ui.custom?DISTRICTS[this.g.arena.layout.tiles[zone]]+'  ·  '+(zone+1):districts[zone])).toUpperCase(),24,827,17,'#41483a','left');
    const keys=this.g.survival?'E  взять    1–5  оружие    I  рюкзак    B  строить    G  действие    L  поиск    N  карта    V  обзор':this.ui.controls?.touch?'Слева движение     Справа огонь     Можно стрелять касанием по цели':session?.couch?'И1   WASD · ЛКМ · E       И2   Стрелки · автоогонь · Enter':
      'WASD   движение     ЛКМ   '+(gun.windup?'удар секирой':'огонь     E   оружие')+'     Esc   '+(session?.remote?'меню':'пауза')+'     M   '+(this.ui.muted?'звук выкл.':'звук');
    if(this.g.coverId!=null&&(!gun.cone||gun.burn)){
      this.rect(524,807,352,28,8,'#92ecfc','#152625',2);
      this.text('Укрытие   ·   Стреляй поверх мешков',700,827,17);
    }else this.text(keys,700,827,17,'#545a50');
    this.text(this.g.survival?'УБИТО  '+this.g.p.kills:'ЦИКЛ  '+this.g.cycle,1375,827,17,'#41483a','right');
    this.minimap();
    this.eventHud();
    this.encounterHud();
    if(session?.remote)this.leaderboard();
  }
  encounterHud(){
    if(this.g.boss){
      const ratio=this.g.boss.hp/this.g.boss.maxHp;
      this.rect(494,90,412,39,12,'#fffefa');
      this.text(ratio>.5?'БОСС':'ЯРОСТЬ',553,116,19,'#58265d');
      this.rect(607,100,206,18,6,'#eee8ea','#171914',2);
      this.c.fillStyle=ratio>.5?'#b469e4':'#ff5650';this.c.fillRect(611,104,198*ratio,10);
      this.text(this.g.boss.hp+' / '+this.g.boss.maxHp,855,116,16);
    }
    let label='',color='white';
    if(this.g.resting){
      const next=this.g.wave%this.g.rules.waves+1;
      const prefix=this.g.finalResult||((this.g.totalFoes??this.g.foes.length)?'Осталось зомби: '+(this.g.totalFoes??this.g.foes.length):
        this.g.rules.bossEvery&&next%this.g.rules.bossEvery===0?'Приближается босс':'Зачищено');
      label=prefix+'   ·   Волна '+next+' через '+Math.ceil(this.g.left-1e-8)+' с';
      if(this.g.finalResult)color='#d6fa83';
    }else if(this.g.bonusTimer>0){
      label='ВЗРЫВ  ×'+this.g.combo+'    +'+(this.g.combo-1)*GAME.comboBonus+' БОНУС';color='#ffcd49';
    }else if(this.g.waveNotice>0)label=this.g.boss?'Босс  ·  Выбегай из круга':INTRO[this.g.wave]||
      'Орда отмечена красным на карте';
    if(label){
      const y=this.g.boss?139:96;
      this.rect(438,y,524,38,10,color);this.text(label,700,y+26,19);
    }
    if(!this.mobile)this.feedback?.ribbon((this.g.boss?141:96)+(label?50:0));
    return !!label;
  }
  drawCargo(){
    if(!this.g.cargo||!this.inView(this.g.cargo.x,this.g.cargo.y,320))return;
    const {x,y,flight}=this.g.cargo;
    this.c.save();
    const r=48+4*Math.sin(this.g.clock*5);
    this.oval(x,y,r,r*.49,'#ffd63464');
    this.c.strokeStyle='#bd7910';this.c.lineWidth=3;this.c.setLineDash([9,7]);this.c.beginPath();
    this.c.ellipse(x,y,r,r*.49,0,0,2*Math.PI);this.c.stroke();this.c.setLineDash([]);
    this.glow(x,y,88,'#ffdb4f99');
    if(flight>0){
      const f=flight/GAME.dropTime;
      const altitude=Math.min(172,Math.max(26,y-this.view.y-134))*f;
      this.sprite(30,x+Math.sin(this.g.clock*3)*13*f,y-48-altitude,126,false,.09*Math.sin(this.g.clock*3));
    }else{
      this.sprite(31,x,y-9,78);
    }
    this.c.restore();
  }
  hordeDots(inRange){
    const c=this.c;
    c.fillStyle='#ab3027';
    c.beginPath();
    for(const z of this.g.foes){
      if(z.type==='gold'||z.type==='boss'||inRange&&!inRange(z))continue;
      c.rect(z.x-21,z.y-21,42,42);
    }
    c.fill();
  }
  eventMap(){
    this.hordeDots();
    for(const pack of this.g.packs){
      this.oval(pack.x,pack.y,166,166,'#ee592d47');
      for(const offset of [-67,0,67])this.oval(pack.x+offset,pack.y+(offset===0?-33:22),30,30,'#ae361b');
    }
    if(this.g.cargo){
      const {x,y}=this.g.cargo;
      this.oval(x,y,171,171,'#ffe139');
      this.sprite(this.g.cargo.flight?30:31,x,y,345);
    }
  }
  eventHud(){
    const {name,night}=daylight(this.g.clock);
    this.oval(265,820,10,10,night>.5?'#3c4f99':'#e8950a');
    if(night>.5)this.oval(269,817,8,8,'#fffef9');
    this.text(name,282,827,17,'#41483a','left');
    if(this.g.p.energy>0){
      this.sprite(29,900,39,42);
      this.text(Math.ceil(this.g.p.energy-1e-8)+' с',924,47,19,'#664900','left');
    }
    if(this.g.cargo){
      const {x,y,flight,life}=this.g.cargo;
      const status=flight?'Сброс':'Ящик';
      this.sprite(flight?30:31,1050,821,36);
      this.text(status+'  '+Math.ceil((flight||life)-1e-8)+' с',1075,827,17,'#6e4800','left');
      // Direction follows the player rather than the centre of a clamped camera.
      const q=this.screen({x,y}),{x:px,y:py}=this.screen(this.g.p);
      const dx=q.x-px,dy=q.y-py;
      const tx=clamp(q.x,40,1360),ty=clamp(q.y,44,676);
      const off=tx!==q.x||ty!==q.y;
      if(off){
        const leftMap=px>1130&&py>540;
        const safeY=ty>527&&((leftMap&&tx<280)||(!leftMap&&tx>1120))?527:ty;
        this.c.save();this.c.translate(tx,safeY+80);
        this.c.rotate(Math.atan2(dy,dx));this.c.beginPath();
        this.c.moveTo(26,0);this.c.lineTo(-16,-17);this.c.lineTo(-9,0);this.c.lineTo(-16,17);this.c.closePath();
        this.c.fillStyle='#ffda2e';this.c.fill();this.c.strokeStyle='#211a0d';this.c.lineWidth=3;this.c.stroke();this.c.restore();
      }
    }
    if(this.g.receiptTime>0){
      this.rect(22,96,358,38,10,'#fffde9');this.text(this.g.receipt,201,122,18);
    }
  }
}
