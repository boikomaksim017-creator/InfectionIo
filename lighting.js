'use strict';
// Time of day is visual only. It never feeds perception, damage or navigation.
function daylight(t){
 const phase=t%80;
 const transition=clamp(Math.min((phase-20)/12,(72-phase)/12),0,1);
 const night=transition*transition*(3-2*transition);
 return {night,warm:4*night*(1-night),
   name:phase<20||phase>=72?'День':phase<32?'Закат':phase<60?'Ночь':'Рассвет'};
}
function glow(x,y,r,center){
 const light=c.createRadialGradient(x,y,0,x,y,r);
 light.addColorStop(0,center);light.addColorStop(1,'rgba(255,215,100,0)');
 c.fillStyle=light;c.fillRect(x-r,y-r,2*r,2*r);
}
function lightCity(){
 const {night,warm}=daylight(clock);
 c.save();
 c.fillStyle='rgba(255,151,64,'+(warm*.22)+')';
 c.fillRect(view.x,view.y,view.w,view.h);
 c.fillStyle='rgba(16,32,93,'+(night*.55)+')';
 c.fillRect(view.x,view.y,view.w,view.h);
 if(night>0){
   c.globalAlpha=night;
   for(const b of buildings){
     if(!inView(b.x,b.y,240)||!['shop','home'].includes(b.kind))continue;
     for(const sign of [-1,1]){
       const x=b.x+sign*b.w*.63;
       glow(x,b.y+34,75,'#ffd26299');
       c.fillStyle='#ffe792';
       c.fillRect(x-22,b.y+19,20,32);c.fillRect(x+2,b.y+19,20,32);
     }
   }
   c.globalAlpha=1;
 }
 for(const [x,y] of lamps){
   if(!inView(x,y,210))continue;
   if(night>0){
     c.globalAlpha=night;
     glow(x,y+6,172,'#fff2aab5');
     c.globalAlpha=1;
   }
   oval(x,y+2,17,5,'#0002');
   rect(x-3,y-59,6,56,2,'#848f92','#17181a',2);
   rect(x-9,y-9,18,11,3,'#54585a','#17181a',2);
   rect(x-11,y-76,22,23,4,'#fffff8','#17181a',3);
   c.fillStyle='#222526';c.beginPath();
   c.moveTo(x-17,y-74);c.lineTo(x,y-88);c.lineTo(x+17,y-74);c.fill();
   c.globalAlpha=night;
   glow(x,y-63,54,'#ffd442c0');
   c.fillStyle='#fff9ab';c.fillRect(x-9,y-72,18,17);
   c.globalAlpha=1;
 }
 c.restore();
}
function drawCargo(){
 if(!cargo||!inView(cargo.x,cargo.y,320))return;
 const {x,y,flight}=cargo;
 c.save();
 const r=48+4*Math.sin(clock*5);
 oval(x,y,r,r*.49,'#ffd63464');
 c.strokeStyle='#bd7910';c.lineWidth=3;c.setLineDash([9,7]);c.beginPath();
 c.ellipse(x,y,r,r*.49,0,0,2*Math.PI);c.stroke();c.setLineDash([]);
 glow(x,y,88,'#ffdb4f99');
 if(flight>0){
   const f=flight/descent;
   const altitude=Math.min(172,Math.max(26,y-view.y-134))*f;
   sprite(30,x+Math.sin(clock*3)*13*f,y-48-altitude,126,false,.09*Math.sin(clock*3));
 }else{
   sprite(31,x,y-9,78);
 }
 c.restore();
}
function eventMap(){
 for(const pack of packs){
   const nearby=pack.members.filter(z=>z.hp>0&&z.home&&dist(z,pack)<205);
   if(nearby.length<4)continue;
   oval(pack.x,pack.y,166,166,'#ee592d47');
   for(const offset of [-67,0,67])oval(pack.x+offset,pack.y+(offset===0?-33:22),30,30,'#ae361b');
 }
 if(cargo){
   const {x,y}=cargo;
   oval(x,y,171,171,'#ffe139');
   sprite(cargo.flight?30:31,x,y,345);
 }
}
function eventHud(){
 const {name,night}=daylight(clock);
 oval(265,820,10,10,night>.5?'#3c4f99':'#e8950a');
 if(night>.5)oval(269,817,8,8,'#fffef9');
 text(name,282,827,17,'#41483a','left');
 if(p.energy>0){
   sprite(29,900,39,42);
   text(Math.ceil(p.energy-1e-8)+' с',924,47,19,'#664900','left');
 }
 if(cargo){
   const {x,y,flight,life}=cargo;
   const status=flight?'Сброс':'Ящик';
   sprite(flight?30:31,1050,821,36);
   text(status+'  '+Math.ceil((flight||life)-1e-8)+' с',1075,827,17,'#6e4800','left');
   // Direction follows the player rather than the centre of a clamped camera.
   const dx=x-p.x,dy=y-p.y,px=p.x-view.x,py=p.y-view.y;
   const tx=clamp(x-view.x,40,1360),ty=clamp(y-view.y,44,676);
   const off=tx!==x-view.x||ty!==y-view.y;
   if(off){
     const leftMap=px>1130&&py>540;
     const safeY=ty>527&&((leftMap&&tx<280)||(!leftMap&&tx>1120))?527:ty;
     c.save();c.translate(tx,safeY+80);
     c.rotate(Math.atan2(dy,dx));c.beginPath();
     c.moveTo(26,0);c.lineTo(-16,-17);c.lineTo(-9,0);c.lineTo(-16,17);c.closePath();
     c.fillStyle='#ffda2e';c.fill();c.strokeStyle='#211a0d';c.lineWidth=3;c.stroke();c.restore();
   }
 }
 if(receiptTime>0){
   rect(22,96,358,38,10,'#fffde9');text(receipt,201,122,18);
 }
}
