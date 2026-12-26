'use strict';
// World coordinates are independent of the canvas and HUD.
const W=4200,H=2520, view={x:0,y:0,w:1400,h:720};
const districts=['Тихий квартал','Магазины','Склад','Переулки','Парковка','Рынок','Парк','Жилой квартал','Депо'];
const district=(x,y)=>Math.floor(y/840)*3+Math.floor(x/1400);
const quiet=(x,y)=>[0,6].includes(district(x,y));
const buildings=[],cars=[],walls=[],scenery=[],barrels=[],boxes=[],drops=[];
function building(x,y,w,h,kind){
 const b={x,y,w:w/2,h:h/2,kind};
 buildings.push(b);walls.push(b);
}
function car(x,y,id=32){
 const b={x,y,id,w:79,h:43};
 cars.push(b);walls.push(b);
}
for(const x of [310,700,1090]){
 building(x,248,238,172,'home');
 building(x+1400,265,280,196,'shop');
 building(x+1400,2190,235,174,'home');
}
for(const x of [310,695,1080]){
 for(const y of [1115,1410])building(x,y,275,166,'shop');
}
for(const x of [3140,3835]){
 building(x,280,330,210,'depot');
 building(x,1130,284,172,'shop');
 building(x,2190,365,230,'depot');
}
building(3500,1370,230,182,'shop');
building(690,2100,114,80,'fountain');
for(const [x,y,id] of [
 [375,575,32],[1140,539,33],[1625,565,34],[2320,545,32],[2675,632,35],
 [3110,652,33],[3930,657,34],[115,1260,32],[1240,1480,33],
 [1680,1064,32],[2460,1064,34],[1780,1480,35],[2430,1480,33],
 [3085,1470,32],[3890,1370,33],[3650,842,32],
 [1250,1910,35],[1620,1910,33],[2190,1900,32],[2660,2040,32],
 [3030,1935,35],[3545,1870,34],[3840,1935,32],[1410,785,33]
])car(x,y,id);

// Sequences are close enough for a delayed chain reaction.
function row(x,y,n,dx=130,dy=0){
 for(let i=0;i<n;i++)barrels.push([x+i*dx,y+i*dy]);
}
row(480,452,2);row(1210,680,1);row(1880,614,2);row(2560,440,1);
row(3460,170,3,0,130);row(2990,485,3);row(3640,512,3);
row(502,1200,2,0,125);row(890,1220,2,0,125);row(1082,1600,1);
row(1830,1135,2);row(2280,1375,2);row(2590,1190,1);
row(3010,1305,2);row(3650,1510,2);row(4010,945,1);
row(119,1760,1);row(1015,2290,2);row(1510,2350,1);row(1930,1780,2);
row(2630,2370,1);row(3440,2130,3,0,125);row(3800,1720,2);

const med=[[218,455],[2100,534],[3760,737],[78,1040],[1320,1160],[3300,1510],
 [315,2200],[925,1960],[2020,2325],[3570,2040]];
for(const [x,y] of med)boxes.push([x,y,true]);
boxes.push([755,535],[1760,690],[2480,705],[3575,325],[3310,655],[315,1260],
 [1110,1255],[2090,1025],[2170,1500],[3280,1280],[3910,1525],
 [550,1835],[1130,2030],[1840,1840],[2670,2230],[3585,2230],[4035,1900]);
// Each entry is one physical weapon. Exchanging it leaves the old one in its place.
drops.push(
 [1,1950,1240],[1,2240,442],[1,510,2260],[1,3285,1965],
 [2,2255,1300],[2,963,440],[2,695,1260],[2,3750,1290],[2,1890,2110],
 [3,650,650],[3,1470,625],[3,1260,1310],[3,2640,1310],[3,900,2160],[3,2420,1925],
 [4,620,960],[4,2950,1730],
 [5,1570,1540],[5,4010,525],
 [6,2600,800],[6,3680,1910],
 [7,3530,600]
);
for(const [x,y] of [[225,1890],[331,1910],[450,2010],[240,2320],[370,2315],[836,1870],
 [1090,1920],[1190,2180],[810,2320],[186,605],[808,408],[1245,165],[1845,2370],
 [2368,2335],[2015,163],[2860,1640],[1450,1650]])scenery.push([42,x,y,106]);
for(const [x,y] of [[1740,1180],[2660,1370],[1620,1350],[2980,605],[4000,470],
 [1610,437],[2180,2030],[3360,1810],[3735,1980],[1040,984]])scenery.push([39,x,y,49]);
for(const [x,y] of [[3355,262],[3610,160],[4045,327],[3070,434],[2860,2240],
 [3580,2160],[1510,1370],[1280,382]])scenery.push([38,x,y,62]);
for(const x of [612,1375,2345,2780,3400,4030]){
 scenery.push([43,x,856,64],[41,x+22,1660,75]);
}
for(let i=0;i<60;i++){
 const x=70+(i*673)%4060,y=78+(i*i*31+173*i)%2360;
 if(!walls.some(b=>Math.abs(x-b.x)<b.w+25&&Math.abs(y-b.y)<b.h+25))
   scenery.push([i%4?40:41,x,y,i%4?46:65]);
}

function inView(x,y,r=100){
 return x>view.x-r&&x<view.x+view.w+r&&y>view.y-r&&y<view.y+view.h+r;
}
function drawBuilding({x,y,w,h,kind}){
 if(!inView(x,y,w+80))return;
 c.save();c.translate(x,y);
 const ink='#1c211e';
 if(kind==='fountain'){
   oval(0,7,63,42,'#202824');oval(0,5,59,39,'#fff');oval(0,5,50,31,'#86ddff');
   oval(0,0,18,11,ink);oval(0,-2,14,9,'white');
   c.lineWidth=5;c.strokeStyle='#32a8e7';c.lineCap='round';
   for(const a of [-33,0,33]){c.beginPath();c.moveTo(0,-7);c.quadraticCurveTo(a/3,-65,a,-24);c.stroke()}
 }else{
   rect(-w+5,-h+9,2*w,2*h,9,'#17191520','transparent');
   rect(-w,-h,2*w,2*h,8,'#fffefa',ink,4);
   const accent=['#ff8366','#7bc1ff','#ffdb51','#b3dc66'][Math.floor(x/139)%4];
   if(kind==='depot'){
     rect(-w,-h,2*w,h-8,6,'#bbc7a5');
     for(let i=-w+26;i<w;i+=25){c.fillStyle='#809172';c.fillRect(i,-h+5,3,h-18)}
     rect(-82,6,164,h-7,3,'#454e50');
     for(let i=12;i<h-8;i+=11){c.fillStyle='#adb8b9';c.fillRect(-78,i,156,3)}
     for(const a of [-111,111])rect(a-10,23,20,34,2,'#ffcb35');
   }else{
     for(const dir of [-1,1]){
       const u=dir*w*.63;
       rect(u-25,17,50,38,3,'#cae8ef');
       c.fillStyle=ink;c.fillRect(u-1,18,3,37);
       rect(u-29,53,58,6,1,'#fafbf5',ink,2);
     }
     rect(-21,18,42,h-19,2,'#ead3ae');oval(11,51,3,3,ink);
     if(kind==='home'){
       c.beginPath();c.moveTo(-w-5,0);c.lineTo(-w+24,-h);c.lineTo(w-24,-h);c.lineTo(w+5,0);
       c.closePath();c.fillStyle=accent;c.fill();c.lineWidth=4;c.strokeStyle=ink;c.stroke();
       rect(-w+34,-h-4,24,34,3,'white');
     }else{
       rect(-w+8,-h+8,2*w-16,h-25,4,'#e6e7df','#81847c',2);
       rect(-w+24,-h+18,42,26,2,'white');oval(-w+45,-h+31,9,8,ink);
       for(let i=0;i<9;i++)rect(-w+i*w*2/9,-27,w*2/9,39,6,i%2?'white':accent,ink,2.5);
     }
   }
 }
 c.restore();
}
function street(){
 c.fillStyle='#e3ead7';c.fillRect(view.x,view.y,view.w,view.h);
 rect(0,0,W,H,30,'#edede8','#252924',5);
 for(const x of [1400,2800])for(let y=42;y<H;y+=87){c.fillStyle='#fff';c.fillRect(x-4,y,8,46)}
 for(const y of [840,1680])for(let x=45;x<W;x+=87){c.fillStyle='#fff';c.fillRect(x,y-4,46,8)}
 for(let i=0;i<9;i++){
   const x=i%3*1400+120,y=Math.floor(i/3)*840+120;
   if(!inView(x+580,y+300,675))continue;
   rect(x,y,1160,600,36,i===6?'#ebf6da':'#fffefa','#a4ada3',3);
   if(i===4){
     for(let j=1;j<=10;j++)for(const d of [15,455]){
       c.fillStyle='#dedfd8';c.fillRect(x+j*105,y+d,4,130);
     }
     text('P',x+580,y+340,112,'#edf0e9');
   }
   if(i===6){
     c.fillStyle='#fffdf1';c.fillRect(x+520,y+2,120,596);c.fillRect(x+2,y+250,1156,100);
   }
   c.fillStyle='white';
   if(i%3!==2)for(let k=0;k<8;k++)c.fillRect(x+1179+k*27,y+72,15,88);
   if(i<6)for(let k=0;k<8;k++)c.fillRect(x+950,y+619+k*27,88,15);
 }
 for(const a of scenery)if(inView(a[1],a[2]))furniture(...a);
 buildings.forEach(drawBuilding);
 for(const [x,y] of barricades)if(inView(x,y))sprite(37,x,y,116);
 for(const {x,y,id} of cars)if(inView(x,y)){oval(x,y+38,79,16,'#0002');sprite(id,x,y,181)}
}

// Slate barriers are hard cover. Street furniture is decorative.
const barricades=[[970,663],[2190,690],[2890,245],[3900,865],
 [1190,915],[1570,1150],[2625,1470],[3020,1180],
 [1170,1760],[1705,2355],[3130,1700],[4000,2070]];
// Keep them separate from buildings but register before navigation.js runs.
for(const [x,y] of barricades)walls.push({x,y,w:54,h:28});
const lamps=[
 [161,194],[1200,470],[590,760],[1475,495],[2150,785],[2600,550],
 [3000,720],[3620,445],[4030,212],[140,1165],[1370,1410],[810,1580],
 [1550,1050],[2010,1540],[2640,1085],[2940,1010],[3370,1280],[4040,1540],
 [175,2110],[744,1910],[785,2330],[1565,2180],[2300,1730],[2590,1980],
 [2930,2300],[3380,2030],[3965,2420]];
for(const [x,y] of [[413,1875],[1040,2070],[515,2370],[930,580],[750,720],[2510,2350]])
 scenery.push(['bench',x,y,88]);
for(const [x,y] of [[1605,1440],[2525,1290],[3180,880],[2490,595],[460,790],[2700,1810]])
 scenery.push(['parking',x,y,61]);
function furniture(id,x,y,s){
 if(typeof id==='number')return sprite(id,x,y,s);
 c.save();c.translate(x,y);
 if(id==='bench'){
   oval(0,12,43,9,'#1719141c');
   for(const a of [-28,28])rect(a-3,-16,6,36,2,'#859391','#1d2224',2);
   for(const a of [-19,-8,5])rect(-42,a,84,10,3,'#ecb566','#1d2224',2);
 }else{
   rect(-2,-13,4,43,2,'#cbd7d6','#1b1e20',2);
   rect(-18,-31,36,35,6,'#4187f2');
   text('P',0,-5,24,'white');
 }
 c.restore();
}
