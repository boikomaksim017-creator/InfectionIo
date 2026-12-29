import { drawSight } from './SightOverlay.js';
import { yards } from './FrontierArt.js';
import { settlement } from './OutpostArt.js';
import { survivor } from './Survivor.js';
import { City } from './iso/City.js';
import { camera,offset,inverse,azimuth } from './iso/Projection.js';
import { FEEL } from '../config/feedback.js';
import { Feedback } from './Feedback.js';
import { COOP } from '../config/coop.js';
import { fitCanvas,mobileView,mobileHud } from './Mobile.js';
import { Hud,tiers,daylight,timer,ScorePulse,healthState } from './Hud.js';
import { Effects } from './Effects.js';
import { enemies } from '../config/enemies.js';
import { juggernaut } from '../config/classes.js';
import { arsenal } from '../config/weapons.js';
import { catalog,isWall } from '../world/layout.js';
import { dist,TAU } from '../core/math.js';
import { SCREEN,GAME } from '../config/rules.js';

export class Scene extends Hud {
  bind(game,ui){
    this.g=game;this.ui=ui;this.view=game.view;
    this.poses=new Map();
    this.city=new City(game.arena);this.cam=null;
    this.effects=new Effects(this,game);
    this.feedback=new Feedback(this);
    this.scorePulse=new ScorePulse(game.score);
  }
  resize(frame=this.g){
    const canvas=this.c.canvas;
    this.mobile=this.ui.controls?.touch&&canvas?.clientWidth?fitCanvas(canvas,globalThis.devicePixelRatio):null;
    this.view=this.mobile?mobileView(frame,this.mobile.width,this.mobile.height,this.ui.session.couch):frame.view;
    this.cam=this.ui.prefs.iso?camera(frame,this.view,this.ui.session.couch):null;
    if(this.cam){
      const {x,y,w,h}=this.cam;
      this.view={x:x-w/2,y:y-h/2,w,h};
    }
  }
  screen(p){return this.cam?offset(this.cam,p):{x:p.x-this.view.x,y:p.y-this.view.y}}
  inView(x,y,r=100){
    if(!this.cam)return super.inView(x,y,r);
    const q=this.screen({x,y});
    return q.x>=-r&&q.y>=-r&&q.x<this.cam.w+r&&q.y<this.cam.h+r;
  }
  aim(){
    const p=this.screen(this.g.p),{mouse}=this.ui;
    const x=mouse.x-p.x,y=mouse.y-SCREEN.top-p.y;
    return this.cam?inverse(x/this.cam.zoom,y/this.cam.zoom):{x,y};
  }
  angleToCursor(){
    const {x,y}=this.aim();
    return Math.atan2(y,x);
  }
  displayAngle(a){return this.cam?azimuth(a):a}
  street(){
    this.ground(this.g.arena.layout);
    yards(this);
    this.effects.drawStains();
    for(const o of this.g.arena.objects){
      if(o.felled||o.hp===0||!this.inView(o.x,o.y,300))continue;
      if(o.id===this.g.coverId){
        this.rect(o.x-o.w-5,o.y-o.h-5,2*o.w+10,2*o.h+10,9,'#79efff77','#1295af',4);
      }
      if(isWall(o)||catalog[o.t].prop!==undefined)this.object(o);
    }
  }
  lightCity(){
    const {c,view}=this,{night,warm}=daylight(this.g.clock);
    c.save();
    c.fillStyle='rgba(255,151,64,'+(warm*.22)+')';c.fillRect(view.x,view.y,view.w,view.h);
    c.fillStyle='rgba(16,32,93,'+(night*.55)+')';c.fillRect(view.x,view.y,view.w,view.h);
    for(const o of this.g.arena.objects){
      if(!this.inView(o.x,o.y,320))continue;
      const d=catalog[o.t];
      if(o.t==='lamp'){
        if(night){c.globalAlpha=night;this.glow(o.x,o.y,172,'#fff2aab5');c.globalAlpha=1}
        this.drawLamp(o.x,o.y,night);
      }else if(night&&['home','shop'].includes(d.kind)){
        c.save();c.translate(o.x,o.y);c.rotate(o.turn*Math.PI/2);c.scale(o.scale,o.scale);
        c.globalAlpha=night;
        for(const sign of [-1,1]){
          const x=sign*d.w*.63;
          this.glow(x,34,75,'#ffd26299');
          c.fillStyle='#ffe792';c.fillRect(x-22,19,20,32);c.fillRect(x+2,19,20,32);
        }
        c.restore();
      }
    }
    c.restore();
  }
  specialFx(f){
    const c=this.c,t=f.time/f.total;
    c.save();c.globalAlpha=t;c.lineCap='round';c.lineJoin='round';
    if(f.kind==='arc'){
      c.beginPath();
      f.points.forEach((q,i)=>{
        if(!i){c.moveTo(q.x,q.y);return}
        const a=f.points[i-1];
        for(let j=1;j<10;j++){
          c.lineTo(a.x+(q.x-a.x)*j/10+Math.sin(j*21+t*30)*9,a.y+(q.y-a.y)*j/10+Math.cos(j*11+t*30)*12);
        }
        c.lineTo(q.x,q.y);
      });
      c.strokeStyle='#1574f4';c.lineWidth=10;c.stroke();
      c.strokeStyle='#bafcff';c.lineWidth=5;c.stroke();
    }else{
      const cleave=f.kind==='axe';
      if(cleave||f.kind==='blade'||f.kind==='pulse'){
        const pulse=f.kind==='pulse',k=pulse?1-t*.76:1;
        c.beginPath();c.moveTo(f.x,f.y);
        for(const q of f.points)c.lineTo(f.x+(q.x-f.x)*k,f.y+(q.y-f.y)*k);
        c.fillStyle=cleave?'#ff8d3066':pulse?'#08c4ff59':'#fffad968';c.fill();
        c.strokeStyle=cleave?'#fff5b4':pulse?'#58eaff':'#fff6d8';c.lineWidth=cleave?10:7;c.stroke();
        c.restore();return;
      }
      const fire=f.kind==='fire';
      if(fire){
        c.beginPath();c.moveTo(f.x,f.y);
        for(const q of f.points)c.lineTo(q.x,q.y);
        c.closePath();c.fillStyle='#ff722953';c.fill();
      }
      f.points.forEach((q,i)=>{
        const k=fire?.25+.7*(1-t)+.05*Math.cos(i*3):.85;
        const x=f.x+(q.x-f.x)*k,y=f.y+(q.y-f.y)*k;
        if(fire){
          this.oval(x,y,21,21,'#ff6c14');this.oval(x-3,y,13,13,'#ffe23d');
        }else if(i%2===0)this.oval(x,y,4,4,'#ffa31d');
      });
    }
    c.restore();
  }
  drawWarning(z){
    const def=enemies[z.type],r=def.radius,progress=1-z.windup/def.windup;
    if(z.type==='spitter'||z.type==='jumper'){
      this.c.save();this.c.lineWidth=4;this.c.setLineDash([9,7]);
      this.c.strokeStyle=z.type==='jumper'?'#f7452e':'#63961b';
      this.c.beginPath();this.c.moveTo(z.x,z.y);this.c.lineTo(z.aim.x,z.aim.y);this.c.stroke();
      const radius=r||22;
      this.c.beginPath();this.c.arc(z.aim.x,z.aim.y,radius,0,TAU);this.c.stroke();
      this.c.globalAlpha=.35; this.c.fillStyle=this.c.strokeStyle;this.c.fill();this.c.restore();return;
    }
    this.c.save();
    this.oval(z.x,z.y,r,r,'#ff43232b');
    this.c.lineWidth=3;this.c.strokeStyle='#c9261d';this.c.setLineDash([9,6]);
    this.c.beginPath();this.c.arc(z.x,z.y,r,0,Math.PI*2);this.c.stroke();
    this.c.setLineDash([]);this.c.lineWidth=7;
    this.c.beginPath();this.c.arc(z.x,z.y,r-5,-Math.PI/2,Math.PI*(progress*2-.5));this.c.stroke();
    this.c.restore();
  }
  drawEnemy(z){
    const def=enemies[z.type],flip=this.cam?Math.cos(azimuth(z.heading))<0:
      !this.g.survival&&z.target?z.x>z.target.x:Math.cos(z.heading)<0;
    const sway=Math.sin(z.step*1.65);
    const icon=z.type+':'+Math.round(sway*3);
    const size=(def.size||92)*(z.windup?1+.045*Math.sin(this.g.clock*31):1);
    const bounce=z.windup?0:Math.abs(sway)*(z.type==='runner'?6:3);
    this.oval(z.x,z.y+size*.34,def.space*1.1,def.space*.28,'#17191424');
    const height=z.flight?Math.sin(Math.PI*z.flight/def.duration)*75:0;
    if(z.burn>0){
      for(let j=0;j<4;j++)this.oval(z.x-17+j*11,z.y-12+Math.sin(this.g.clock*20+j)*9,9,24,j%2?'#ff8b25':'#ffdf31');
    }
    if(z.type==='gold')this.glow(z.x,z.y,62,'#ffc500c0');
    this.feedback.enemy(z,icon,size,z.y-bounce-3-height,flip,sway*.045);
    this.c.globalAlpha=1;
    if((z.type==='tank'||z.type==='brute')&&z.hp<z.maxHp){
      this.rect(z.x-29,z.y-65,58,9,4,'#fff','#1b191e',2);
      this.c.fillStyle='#b469e4';this.c.fillRect(z.x-27,z.y-63,54*z.hp/z.maxHp,5);
    }
    if(z.windup){
      const y=z.y-size*.57-12;
      this.oval(z.x,y,14,14,'#de2d20');this.text('!',z.x,y+8,22,'white');
    }
  }
  drawEffects(){
    for(const ball of this.g.acid){
      this.oval(ball.x,ball.y,11,11,'#385e1e');this.oval(ball.x,ball.y,8,8,'#a8ff2b');this.oval(ball.x-3,ball.y-3,3,3,'white');
    }
    for(const g of this.g.grenades){
      const icon=arsenal[g.type].icon;
      if(g.age!=null){
        const gun=arsenal[g.type],mine=gun.arm,gas=gun.cloud,ready=g.age>=mine;
        const r=mine?gun.trigger:gun.radius;
        this.oval(g.x,g.y,r,r,gas?'#a1cb3460':'#ff62342e');
        this.c.lineWidth=3;this.c.strokeStyle=gas?'#639720':mine&&!ready?'#ffc844':'#e14829';this.c.stroke();
        if(gas){
          for(let j=0;j<10;j++){
            const phase=j*2.4+g.age*.55,d=29+j*9;
            this.oval(g.x+d*Math.cos(phase),g.y+d*Math.sin(phase),35,35,'#c7ff4288');
          }
        }else{
          this.sprite(icon,g.x,g.y,52);
          this.oval(g.x,g.y-12,5,5,Math.sin(g.age*24)>0?'#fff':'#ff2a0a');
        }
        continue;
      }
      if(icon==='disc'){
        this.c.save();this.c.translate(g.x,g.y);this.c.rotate(this.g.clock*24);
        for(let i=0;i<8;i++){this.c.rotate(Math.PI/4);this.rect(-5,-19,10,16,2,'#d7f0ff')}
        this.oval(0,0,13,13,'#738998');this.oval(0,0,7,7,'#ffb643');this.c.restore();continue;
      }
      if(['gas','mine','frag'].includes(icon)){this.sprite(icon,g.x,g.y,51,false,this.g.clock*8);continue}
      if(icon==='bow'||icon==='rocket'){
        const angle=Math.atan2(g.dy,g.dx);
        this.c.save();this.c.translate(g.x,g.y);this.c.rotate(angle);
        if(icon==='bow'){
          this.rect(-23,-2,31,4,2,'#85eeae');this.c.rotate(Math.PI/4);this.rect(0,-6,10,10,1,'#329978');
        }else{
          for(let j=1;j<=(this.ui.prefs.light?3:7);j++){
            this.c.globalAlpha=.52-j*.06;
            this.oval(-22-j*14,Math.sin(j*3+this.g.clock*12)*j,5+j*1.6,5+j,'#797563');
          }
          this.c.globalAlpha=1;
          this.oval(-23,0,21,6,'#ffb314');this.rect(-17,-6,30,12,5,'#546e39');this.oval(12,0,8,6,'#f3523e');
        }
        this.c.restore();continue;
      }
      const trail=Math.min(36,Math.hypot(this.g.p.x-g.x,this.g.p.y-g.y));
      this.c.beginPath();this.c.moveTo(g.x-g.dx*trail,g.y-g.dy*trail);this.c.lineTo(g.x,g.y);
      this.c.strokeStyle='#ff9f19';this.c.lineWidth=6;this.c.stroke();
      this.oval(g.x,g.y,10,10,'#161916');this.oval(g.x,g.y,6,6,'#ffd03c');
    }
    for(const f of this.g.fx){
      this.c.globalAlpha=1;
      if(f.kind){this.specialFx(f);continue}
      const t=f.total-f.time,life=f.time/f.total;
      if(f.icon===45){
        this.c.globalAlpha=1;this.effects.drawBlast(f,life);
      }else if(f.ring){
        this.c.globalAlpha=life;this.c.strokeStyle='#bc2f1e';this.c.lineWidth=10*life;
        this.c.beginPath();this.c.arc(f.x,f.y,f.size*(1-life*.78),0,Math.PI*2);this.c.stroke();
      }else if(f.icon){
        this.c.globalAlpha=Math.min(1,life*1.6);
        this.sprite(f.icon,f.x,f.y,f.size*(1.2-.5*life));
      }else{
        const c=this.c,len=Math.hypot(f.dx,f.dy);
        if(len<12)continue;
        const start=Math.min(.92,Math.max(28/len,(1-life)*.42));
        c.save();c.lineCap='round';c.globalAlpha=Math.min(1,life*1.45);
        c.beginPath();c.moveTo(f.x+f.dx*start,f.y+f.dy*start);c.lineTo(f.x+f.dx,f.y+f.dy);
        c.strokeStyle=f.laser?'#d0004f':f.sniper?'#9442dd':'#e47a12';c.lineWidth=f.sniper?8:4;c.stroke();
        c.strokeStyle=f.laser?'#fffbe9':f.sniper?'#fceaff':'#fff89c';c.lineWidth=f.sniper?3:2;c.stroke();c.restore();
      }
    }
    this.c.globalAlpha=1;
  }
  // Reuse a bounded set of poses for background players. The local player,
  // heavy class, wind-ups and moving weapon parts always use the full rig.
  drawAlly(p,weapon,angle,x,y){
    const n=FEEL.poseDirections,step=p.walk?Math.round(Math.sin(this.g.clock*17)):0;
    const turn=Math.round(angle*n/TAU),a=turn*TAU/n;
    const key=[p.skin,weapon,turn,step,p.hand||1,p.hurt>0].join('/');
    let img=this.poses.get(key);
    if(!img){
      if(this.poses.size>=FEEL.poseLimit){
        const id=this.poses.keys().next().value;
        img=this.poses.get(id);this.poses.delete(id);
        img.getContext('2d').clearRect(0,0,img.width,img.height);
      }else{
        img=document.createElement('canvas');img.width=img.height=160;
      }
      survivor(img.getContext('2d'),p.skin,80,80,Math.cos(a)<0,step,
        {angle:a,weapon,hand:p.hand||1,action:p.hurt>0?'hurt':''});
      this.poses.set(key,img);
    }
    this.c.drawImage(img,x-80,y-80);
  }
  drawPlayer(p){
    const local=p===this.g.p,heavy=juggernaut(p),lift=heavy?29:0,active=heavy||p.ammo?p.gun:0;
    const color=COOP.colors[p.id-1],a=this.displayAngle(local?this.angleToCursor():p.angle),flip=Math.cos(a)<0;
    if(local&&this.crowd){
      this.oval(p.x,p.y+35,heavy?49:41,17,'#112435');
      this.oval(p.x,p.y+35,heavy?45:37,14,'#dcff47');
    }
    if(p.energy>0){
      this.oval(p.x,p.y+35,36,13,'#ffbf19');
      for(let i=0;i<5;i++){
        const phase=this.g.clock*2+i*1.257;
        this.oval(p.x+33*Math.cos(phase),p.y+35+12*Math.sin(phase),3,3,'#ffcc11');
      }
    }
    this.oval(p.x,p.y+35,heavy?38:29,heavy?12:9,color);this.oval(p.x,p.y+35,heavy?33:24,heavy?8:6,'white');
    this.c.globalAlpha=p.hurt>0?.55:1;
    const gun=arsenal[active],kick=this.feedback.kick(p),side=flip?-1:1;
    const dx=Math.cos(a),dy=Math.sin(a);
    const phase=gun.reload&&p.reload?Math.sin(Math.PI*p.reload/gun.reload):0;
    if(this.crowd&&!local&&!heavy&&!gun.spin&&!gun.windup&&!p.reload)
      this.drawAlly(p,active,a,p.x-dx*kick*.24,p.y-dy*kick*.22);
    else survivor(this.c,p.skin,p.x-dx*kick*.24,p.y-dy*kick*.22,flip,p.walk?Math.sin(this.g.clock*17):0,{
      angle:a,wind:p.wind,wait:p.wait,weapon:active,kick,hand:p.hand,rotor:p.rotor,load:phase,clock:this.g.clock,
      action:p.hurt>0?'hurt':kick?'shoot':(this.g.clock+p.id)%3<.095?'blink':''
    });
    if(gun.spin&&p.spin>0){
      const reach=28-kick*.6;
      // Barrel tips turn around the muzzle as the motor comes up to speed.
      this.c.save();this.c.translate(p.x+Math.cos(a)*reach,p.y+Math.sin(a)*reach);
      this.c.rotate(a-side*kick*.014);
      for(let j=0;j<3;j++){
        const phase=p.rotor+2*Math.PI*j/3;
        this.oval(35+Math.cos(phase)*3,Math.sin(phase)*8,2,2,'#121411');
      }
      this.c.restore();
    }
    this.c.globalAlpha=1;
    if(local&&this.danger)return;
    if(!local&&this.crowd)return;
    if(this.g.players.length>1||this.ui.session?.remote){
      const name=p.name||'И'+p.id;
      const w=Math.min(215,Math.max(42,18+name.length*15));
      this.rect(p.x-w/2,p.y-80-lift,w,23,8,color,'#161c1a',2);
      this.text(name,p.x,p.y-63-lift,16);
    }else this.text('▼',p.x,p.y-54-lift,22,'#1579ff');
  }
  draw(frame=this.g){
    this.g=frame;this.resize(frame);
    this.crowd=!!frame.roster&&frame.players.filter(p=>p.hp&&this.inView(p.x,p.y)).length>FEEL.crowdSize;
    this.scorePulse.update(frame.score,frame.clock);
    this.healthLevel=healthState(frame.p.hp,frame.p);
    this.danger=this.healthLevel==='low'||this.healthLevel==='critical';
    const c=this.c,top=this.mobile?0:SCREEN.top;
    c.save();
    if(this.mobile)c.scale(c.canvas.width/this.view.w,c.canvas.height/this.view.h);
    c.save();c.translate(-this.view.x,top-this.view.y);this.feedback.camera();
    if(this.cam)this.city.draw(this);
    else this.classic();
    this.c.restore();
    if(this.g.p.hurt>.43&&this.g.p.hurt<=GAME.immunity){this.c.fillStyle=this.g.p.shieldHit?'#3294ff32':'#ff372628';this.c.fillRect(0,0,this.view.w,this.mobile?this.view.h:SCREEN.height)}
    c.restore();
    if(this.mobile)mobileHud(this,this.mobile,timer);
    else this.hud();
    this.cursor();
  }
  classic(){
    this.street();
    this.lightCity();
    drawSight(this);
    this.effects.drawBodies();this.effects.drawParts();this.effects.drawSpray();
    for(const a of this.g.drums)if(a.live&&this.inView(a.x,a.y))this.sprite(36,a.x,a.y,a.fuse?96:78);
    for(const a of this.g.supplies)if(a.cool<=0&&this.inView(a.x,a.y))this.sprite(catalog[a.kind].icon,a.x,a.y,catalog[a.kind].size);
    this.drawCargo();
    for(const a of this.g.loot){
      if(!this.inView(a.x,a.y))continue;
      const tier=tiers[arsenal[a.gun].tier];
      this.c.globalAlpha=dist(a,this.g.p)<55?.28:1;
      this.oval(a.x,a.y+13,45,13,tier[2]);
      this.oval(a.x,a.y+11,42,11,tier[1]);
      if(arsenal[a.gun].spin&&dist(this.g.p,a)>60)this.text('★',a.x,a.y-25,24,tier[2]);
      this.c.globalAlpha=1;
      this.sprite(arsenal[a.gun].icon,a.x,a.y+Math.sin(this.g.clock*4)*3,88);
    }
    settlement(this,(q,draw)=>{if(this.inView(q.x,q.y,180))draw(q)});
    for(const z of this.g.foes)if(z.windup||z.flight)this.drawWarning(z);
    for(const z of this.g.foes)if(this.inView(z.x,z.y))this.drawEnemy(z);
    for(const p of this.g.players)if(p.hp&&(!this.crowd||p!==this.g.p)&&this.inView(p.x,p.y))this.drawPlayer(p);
    if(this.crowd&&this.g.p.hp)this.drawPlayer(this.g.p);
    this.drawEffects();
    for(const p of this.g.players)if(p.hp&&this.inView(p.x,p.y))this.feedback.muzzle(p);
    this.effects.drawRewards();
    if(this.danger)this.healthAlert();
    if(this.ui.controls?.hideCursor&&this.feedback.target){
      const {x,y}=this.feedback.target;
      this.feedback.marker(x,y);
    }
  }
  cursor(){
    const c=this.c;
    if(this.ui.mode==='play'&&!this.ui.controls?.hideCursor){
      c.save();
      if(this.mobile){c.scale(c.canvas.width/this.view.w,c.canvas.height/this.view.h);c.translate(0,-SCREEN.top)}
      const gun=arsenal[this.g.activeGun];
      if(gun.spin&&this.g.p.spin>0){
        this.c.lineWidth=5;this.c.strokeStyle='#ff542f';this.c.beginPath();
        this.c.arc(this.ui.mouse.x,this.ui.mouse.y,18,-Math.PI/2,this.g.p.spin*2*Math.PI-Math.PI/2);this.c.stroke();
      }
      this.c.lineWidth=2;this.c.strokeStyle='#111';this.c.beginPath();this.c.arc(this.ui.mouse.x,this.ui.mouse.y,10,0,7);this.c.stroke();this.oval(this.ui.mouse.x,this.ui.mouse.y,3,3,'#f33');
      this.feedback.marker(this.ui.mouse.x,this.ui.mouse.y);
      c.restore();
    }
  }
}
