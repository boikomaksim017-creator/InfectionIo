import { drawSight } from '../SightOverlay.js';
import { yards } from '../FrontierArt.js';
import { settlement } from '../OutpostArt.js';
import { floors } from '../../config/places.js';
import { U,V,sole,project } from './Projection.js';
import { sprite,materials,stains,variant } from './Pack.js';
import { daylight,tiers } from '../Hud.js';
import { catalog,isWall } from '../../world/layout.js';
import { guns } from '../../config/weapons.js';
import { variation,dist } from '../../core/math.js';

export class City {
  constructor(arena){
    this.cache=new Map();this.patterns=new Map();this.decals=[];
    if(arena.width===arena.height&&arena.width>0)return;
    const r=variation(25891);
    for(let i=0;i<arena.width*arena.height/36500;i++){
      const x=Math.floor(80+r()*(arena.width-160)),y=Math.floor(80+r()*(arena.height-160));
      const key=stains[Math.floor(r()*stains.length)];
      this.decals.push({key,x,y,n:variant(key,x,y)});
    }
  }
  get(c,key){
    if(!this.patterns.has(key)){
      const land=floors.indexOf(key),i=land<0?materials.indexOf(key):land,img=document.createElement('canvas');
      img.width=img.height=560;
      const ctx=img.getContext('2d');
      for(let j=0;j<4;j++)ctx.drawImage(sprite(land<0?'paving':'biomes',i+j*6).img,j%2*280,Math.floor(j/2)*280);
      this.patterns.set(key,c.createPattern(img,'repeat'));
    }
    return this.patterns.get(key);
  }
  art(key,n,w,d){
    const id=[key,n,w,d].join('/');
    if(!this.cache.has(id)){
      if(this.cache.size>=192)this.cache.delete(this.cache.keys().next().value);
      this.cache.set(id,sprite(key,n,w,d));
    }
    return this.cache.get(id);
  }
  stamp(c,key,n,w,d){
    const a=this.art(key,n,w,d);
    c.drawImage(a.img,-a.width/2,-a.foot,a.width,a.height);
  }
  floor(s){
    // Bake only static ground into a padded viewport. Zoomed-out couch play can
    // see a whole map, so bypass the buffer rather than allocate a map-sized canvas.
    const {c,cam}=s,w=cam.w/cam.zoom,h=cam.h/cam.zoom;
    if(w*h>3000000)this.terrain(s);
    else{
      const W=Math.ceil(w)+320,H=Math.ceil(h)+320;
      let layer=this.layer;
      const delta=layer&&project(layer.x-cam.x,layer.y-cam.y);
      if(!layer||layer.img.width!==W||layer.img.height!==H||Math.abs(delta.x)>158||Math.abs(delta.y)>158){
        const img=layer?.img||document.createElement('canvas');
        if(img.width!==W)img.width=W;
        if(img.height!==H)img.height=H;
        const ctx=img.getContext('2d');
        const ground=Object.create(s);
        ground.cam={...cam,w:W,h:H,zoom:1};
        ground.c=ctx;
        ctx.save();ctx.translate(W/2-cam.x,H/2-cam.y);
        this.terrain(ground);ctx.restore();
        layer=this.layer={x:cam.x,y:cam.y,img};
      }
      const d=project(layer.x-cam.x,layer.y-cam.y);
      c.drawImage(layer.img,cam.x+d.x-W/2,cam.y+d.y-H/2);
    }
    c.save();this.plane(s,sole*.58);s.effects.drawStains();c.restore();
  }
  terrain(s){
    const {c,cam,g}=s,{width,height,layout}=g.arena;
    const a=cam.w/cam.zoom,h=cam.h/cam.zoom;
    c.fillStyle='#abb99b';c.fillRect(cam.x-a/2,cam.y-h/2,a,h);
    c.save();this.plane(s,sole);
    const old=s.view,tex=s.textures,r=(a/U+h/V)/4+100;
    s.view={x:cam.x-r,y:cam.y-r,w:2*r,h:2*r};
    s.textures=this;s.ground(layout);s.textures=tex;s.view=old;
    c.beginPath();c.rect(0,0,width,height);c.clip();
    for(const {x,y,n,key} of this.decals){
      if(!s.inView(x,y,150))continue;
      c.save();c.translate(x,y);this.stamp(c,key,n);c.restore();
    }
    c.restore();
  }
  plane(s,rise=0){
    const {c,cam}=s;
    c.translate(cam.x,cam.y+rise);c.transform(U,V,-U,V,0,0);c.translate(-cam.x,-cam.y);
  }
  structure(s,o,night){
    const {c,g}=s,desc=catalog[o.t],key=desc.kind||o.t;
    const n=o.texture??variant(key,o.x,o.y),scale=o.scale||1;
    const w=o.w/scale,d=o.h/scale;
    c.save();c.translate(o.x,o.y+sole);c.scale(scale,scale);
    if(isWall(o)){
      const high=desc.rise||desc.kind&&desc.kind!=='fountain';
      const hide=p=>{
        const q=project((p.x-o.x)/scale,(p.y-o.y)/scale);
        return q.y<0&&Math.abs(q.x)<U*(w+d)+15&&q.y>-(w+d)*V-(desc.rise||(high?142:37));
      };
      if(g.players.some(p=>p.hp&&hide(p))||high&&g.foes.some(hide)){
        c.save();c.transform(U,V,-U,V,0,0);
        c.strokeStyle='#344038';c.lineWidth=4;c.strokeRect(-w,-d,w*2,d*2);c.restore();
        c.globalAlpha=.34;
      }
    }
    if(o.id===g.coverId){
      c.save();c.transform(U,V,-U,V,0,0);
      s.rect(-w-6,-d-6,2*w+12,2*d+12,6,'#a1faff','#16847f',4);c.restore();
    }
    if(desc.prop!==undefined&&o.turn%2)c.scale(-1,1);
    this.stamp(c,key,n,w,d);
    if(desc.hp&&o.hp<desc.hp){
      s.rect(-28,-64,56,7,3,'white');c.fillStyle='#fa6436';c.fillRect(-27,-63,54*o.hp/desc.hp,5);
    }
    if(night&&o.t==='lamp')s.glow(26,-95,105,'#fff5a8bf');
    c.restore();
  }
  draw(s){
    const {c,cam,g}=s,{night,warm}=daylight(g.clock);
    c.save();c.translate(cam.x,cam.y);c.scale(cam.zoom,cam.zoom);c.translate(-cam.x,-cam.y);
    this.floor(s);
    if(g.survival){c.save();this.plane(s,sole);yards(s);drawSight(s);c.restore()}
    s.effects.drawBodies();
    c.save();this.plane(s);s.effects.drawParts();c.restore();s.effects.drawSpray();
    // Upright sprites use their original world anchor. Never mutate a network frame.
    const at=(p,draw)=>{
      const q=project(p.x-cam.x,p.y-cam.y);
      c.save();c.translate(cam.x+q.x-p.x,cam.y+q.y-p.y);draw(p);c.restore();
    };
    const items=[];
    const add=(o,draw,pad=180)=>{
      if(s.inView(o.x,o.y,pad))items.push({o,draw,depth:o.x+o.y});
    };
    const architecture=o=>this.structure(s,o,night);
    for(const o of g.arena.objects){
      if(o.felled||o.hp===0||!(isWall(o)||o.t==='lamp'||catalog[o.t].prop!==undefined))continue;
      add(o,architecture,(o.w+o.h)*U+260);
    }
    for(const a of g.drums)if(a.live)add(a,o=>{
      c.translate(o.x,o.y+23);this.stamp(c,'barrel',0,18,18);
      if(o.fuse)s.glow(0,-38,55,'#ffb21d');
    });
    for(const a of g.supplies)if(a.cool<=0)add(a,o=>{
      s.oval(o.x,o.y+22,25,10,'#272e2833');s.sprite(catalog[o.kind].icon,o.x,o.y,catalog[o.kind].size);
    });
    for(const a of g.loot)add(a,o=>{
      const tier=tiers[guns[o.gun].tier];
      c.globalAlpha=dist(o,g.p)<55?.28:1;
      s.oval(o.x,o.y+18,45,13,tier[2]);s.oval(o.x,o.y+16,42,11,tier[1]);
      if(guns[o.gun].spin&&dist(g.p,o)>60)s.text('★',o.x,o.y-25,24,tier[2]);
      s.sprite(guns[o.gun].icon,o.x,o.y+Math.sin(g.clock*4)*3,88);
    });
    settlement(s,add);
    for(const z of g.foes)add(z,a=>s.drawEnemy(a));
    for(const p of g.players)if(p.hp&&(!s.crowd||p!==g.p))add(p,a=>s.drawPlayer(a));
    items.sort((a,b)=>a.depth-b.depth);
    for(const item of items)at(item.o,item.draw);
    if(s.crowd&&g.p.hp)at(g.p,a=>s.drawPlayer(a));
    const w=cam.w/cam.zoom,h=cam.h/cam.zoom;
    for(const [color,strength] of [['#f48b43',warm*.14],['#182d59',night*.34]]){
      if(!strength)continue;
      c.globalAlpha=strength;c.fillStyle=color;c.fillRect(cam.x-w/2,cam.y-h/2,w,h);c.globalAlpha=1;
    }
    if(g.cargo)at(g.cargo,()=>s.drawCargo());
    c.save();this.plane(s);
    for(const z of g.foes)if(z.windup||z.flight)s.drawWarning(z);
    s.drawEffects();c.restore();
    for(const p of g.players)if(p.hp)at(p,()=>s.feedback.muzzle(p));
    s.effects.drawRewards();
    if(s.danger)at(g.p,()=>s.healthAlert());
    const hit=s.feedback.target;
    if(s.ui.controls?.hideCursor&&hit)at(hit,()=>s.feedback.marker(hit.x,hit.y));
    c.restore();
  }
}
