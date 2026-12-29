import { clamp } from '../core/math.js';
import { COOP } from '../config/coop.js';
import { GAME } from '../config/rules.js';
import { axeStatus } from './Juggernaut.js';
import { arsenal } from '../config/weapons.js';

// The camera belongs to the renderer. Never change server coordinates or the shared view.
export function mobileView(frame,width,height,couch=false){
  const {arena,p,view}=frame;
  const scale=couch?Math.min(width/view.w,height/(view.h+150)):
    Math.max(Math.min(width/780,height/690),width/1840,height/1580);
  const w=width/scale,h=height/scale;
  const focus=couch||!p.hp?{x:view.x+view.w/2,y:view.y+view.h/2}:p;
  const edge=width>height?Math.min(w*.38,320):Math.min(w*.3,178);
  const top=Math.min(h*.46,Math.max(240,118/scale));
  const bottom=Math.min(h*.44,width>height?300:104);
  return {x:clamp(focus.x-w/2,-edge,arena.width-w+edge),
    y:clamp(focus.y-h/2,-top,arena.height-h+bottom),w,h};
}

export function fitCanvas(canvas,ratio){
  const width=canvas.clientWidth,height=canvas.clientHeight;
  if(!width||!height)return null;
  const density=Math.min(ratio||1,2.5,Math.sqrt(2200000/(width*height)));
  const w=Math.round(width*density),h=Math.round(height*density);
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  const ui=clamp(width/410,.8,Math.min(1.28,height/330));
  return {width,height,ui};
}

// Draw in logical interface pixels, independently of the world zoom.
export function mobileHud(hud,layout,timer){
  const {c,g,ui,view}=hud,{p}=g,{session}=ui;
  const W=layout.width/layout.ui,H=layout.height/layout.ui;
  const compact=W<640,ink='#151914',paper='#fffff8',sub='#42493f';
  const label=(s,x,y,size,color=ink,align='center')=>hud.text(s,x,y,size,color,align);
  const badge=(x,y,w,h,fill=paper,r=8)=>hud.rect(x,y,w,h,r,fill,ink,2);
  const right=W-50/layout.ui,mid=(right+5)/2;
  const bar=compact?56:49;
  c.save();
  c.scale(c.canvas.width/W,c.canvas.height/H);
  c.fillStyle=paper;c.fillRect(0,0,W,bar);
  c.fillStyle=ink;c.fillRect(0,bar-2,W,2);
  const hpWidth=compact?91:110;
  hud.health(10,5,hpWidth,compact?24:22);
  hud.warningEdges(W,bar,H);
  hud.sprite(28,18,bar-15,17);
  badge(30,bar-19,hpWidth-50,8,'#edeff0',4);
  c.fillStyle='#58b7ff';c.fillRect(32,bar-17,(hpWidth-54)*p.armor/GAME.armor,4);
  label(p.armor,hpWidth+1,bar-11,12);
  const gun=arsenal[g.activeGun],ammo=gun.windup?axeStatus(p):p.reload?'Смена…':g.activeGun?p.ammo+' / '+gun.cap:'∞';
  const gy=compact?bar+9:6,gx=compact?10:128;
  if(!(compact&&g.survival)){
  if(compact)badge(gx,gy,121,35,'#fffff8ee');
  hud.sprite(gun.icon,gx+20,gy+18,36);
  label(gun.short||gun.name,gx+40,gy+15,11,ink,'left');
  label(gun.spin&&p.spin>0&&p.spin<1?Math.round(p.spin*100)+'%':ammo,gx+40,gy+29,13,
    g.activeGun&&p.ammo<=gun.cap*.2?'#bc3218':sub,'left');
  }
  label(g.survival?'ДЕНЬ  '+g.cycle:g.resting?'ЗОМБИ  '+(g.totalFoes??g.foes.length):'ВОЛНА  '+g.wave+' / '+g.rules.waves,mid,17,13);
  badge(mid-34,21,68,bar-27,g.resting?'#a7eaff':'#c3f539',6);
  label(timer(g.left),mid,bar-12,18);
  const ms=Math.round(session.rtt||0);
  const scoreW=Math.min(compact?119:143,right-mid-56);
  hud.scoreBadge(right-scoreW-2,4,scoreW,compact?26:24,session.remote);
  const status=session.remote?(session.publicMatch?
    g.players.filter(a=>!a.away).length+'/'+COOP.capacity:session.code)+'  ·  '+
    (session.failures?'Связь…':(session.transport||'HTTP')+' '+(ms||'…')+' мс'):
    g.survival?'ВЫЖИВАНИЕ':session.couch?'ВДВОЁМ':ui.practice?'ТРЕНИРОВКА':'РЕКОРД  '+ui.best;
  label(status,right-4,bar-(compact?12:7),compact&&status.length>18?10:12,ms>180?'#aa3b24':sub,'right');
  const mapWidth=compact?83:99;
  const mapLeft=(!g.survival&&!compact&&p.x-view.x>view.w*.72&&p.y-view.y<view.h*.42);
  const mx=mapLeft?10:W-mapWidth-10,my=bar+9;
  if(g.survival)hud.radarBox={x:mx*layout.ui,y:my*layout.ui,w:mapWidth*layout.ui,h:mapWidth*.625*layout.ui};
  c.save();c.translate(mx,my);c.scale(mapWidth/224,mapWidth/224);
  hud.minimap(0,0);c.restore();
  if(p.energy>0){
    const x=compact?26:mapLeft?134:26,y=compact?bar+63:bar+25;
    hud.sprite(29,x,y,27);label(Math.ceil(p.energy)+' с',x+16,y+5,14,ink,'left');
  }
  if(g.cargo){
    const {x,y,life,flight}=g.cargo;
    const q=hud.screen({x,y}),origin=hud.screen(p);
    const dx=q.x-origin.x,dy=q.y-origin.y;
    const px=q.x*W/view.w,py=q.y*H/view.h;
    const tx=clamp(px,20,W-20),ty=clamp(py,bar+78,H-25);
    if(tx!==px||ty!==py){
      c.save();c.translate(tx,ty);c.rotate(Math.atan2(dy,dx));
      c.beginPath();c.moveTo(14,0);c.lineTo(-10,-10);c.lineTo(-6,0);c.lineTo(-10,10);c.closePath();
      c.fillStyle='#ffdc37';c.fill();c.strokeStyle=ink;c.lineWidth=2;c.stroke();c.restore();
    }
    badge(mx,my+mapWidth*.625+4,mapWidth,21,'#ffe899',6);
    label((flight?'Сброс ':'Ящик ')+Math.ceil(flight||life)+' с',mx+mapWidth/2,my+mapWidth*.625+19,11);
  }else if(!g.resting&&!compact){
    badge(mx,my+mapWidth*.625+4,mapWidth,21,paper,6);
    label('ЗОМБИ  '+(g.totalFoes??g.foes.length),mx+mapWidth/2,my+mapWidth*.625+19,11,'#9b3024');
  }
  c.save();
  const k=Math.min(.68,(W-(compact?20:240))/530);
  c.translate(W/2-700*k,bar+(compact?66:8)-90*k);c.scale(k,k);
  const hasLabel=hud.encounterHud();
  if(W<=H||!g.boss&&!hasLabel)hud.feedback.ribbon((g.boss?141:96)+(hasLabel?50:0));
  c.restore();
  if(W>H&&(g.boss||hasLabel)){
    // Stay out of the boss telegraph and the player's line of sight.
    const scale=compact?Math.min(.53,(W-237)/395):Math.min(.56,(W-380)/465);
    const x=compact?W/2+19:mapLeft?W-106:106;
    const y=bar+(compact?25:p.energy>0?61:27);
    c.save();c.translate(x-700*scale,y-20*scale);c.scale(scale,scale);
    hud.feedback.ribbon(0);c.restore();
  }
  const notice=!p.hp&&!g.over?'Возвращение через '+Math.ceil(p.respawn)+' с':
    g.receiptTime>0?g.receipt:g.coverId!=null&&(!gun.cone||gun.burn)?'Укрытие  ·  стреляй поверх мешков':'';
  if(notice){
    const y=H-(compact?40:76);
    badge(W/2-133,y,266,28,'#fffef2ee');label(notice,W/2,y+19,13);
  }
  if(session.remote&&ui.showBoard){
    const factor=Math.min(.89,(W-28)/488,(H-bar-20)/(42+Math.min(12,(g.roster||g.players).length)*41));
    c.save();c.translate(W/2-700*factor,bar+14-215*factor);
    c.scale(factor,factor);hud.leaderboard();c.restore();
  }
  c.restore();
}
