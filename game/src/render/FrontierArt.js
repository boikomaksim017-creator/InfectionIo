import { stockade,localNature } from '../world/Frontier.js';
import { LAND,GUIDES,DESTINATIONS } from '../config/survival.js';
import { project,sole } from './iso/Projection.js';
import { variation } from '../core/math.js';

function polygon(c,points,fill,outline='#25332a',width=2.7){
  c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
  c.closePath();c.fillStyle=fill;c.fill();
  if(outline){c.strokeStyle=outline;c.lineWidth=width;c.stroke()}
}
function line(c,a,b,color,width){
  c.beginPath();c.moveTo(...a);c.lineTo(...b);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
// The walking plane is painted before the actors. Dirt, tread marks, painted
// yard numbers and a dashed safe lane help locate the two entrances.
export function yards(s){
  if(!s.g.survival)return;
  const c=s.c;
  for(const a of s.g.survival.sites){
    const rng=variation(1435+a.id),mil=a.kind==='fort';
    c.save();c.translate(a.x,a.y);
    s.rect(-495,-375,990,750,39,mil?'#878b74':a.kind==='clinic'?'#c2c0a9':'#cfa776','#5d553d99',8);
    c.fillStyle=mil?'#757a64':'#75684644';c.fillRect(-116,-385,232,770);
    for(let i=0;i<220;i++){
      const x=rng()*948-474,y=rng()*712-356;
      s.oval(x,y,rng()*14+3,rng()*7+2,i%2?'#3e381a23':'#fff3c13b');
    }
    for(const side of [-1,1]){
      c.fillStyle='#ffec9777';c.fillRect(97*side-3,-359,6,718);
      for(let y=-380;y<365;y+=22){
        c.fillStyle='#2c2e283d';c.fillRect(62*side-12,y,24,9);
      }
    }
    c.strokeStyle='#ffedb9ad';c.lineWidth=4;c.setLineDash([35,16]);
    c.strokeRect(-398,-278,796,556);c.setLineDash([]);
    s.text(mil?'★  07':a.kind==='clinic'?'+  03':a.kind==='mill'?'Л-4':'К-2',-205,104,51,'#fff5ce80');
    c.restore();
  }
}
function natural(s,o){
  const c=s.c,rock=o.kind==='stone',variant=Math.abs(o.id)%5;
  c.save();c.translate(o.x,o.y+(s.cam?sole:16));c.lineJoin='round';
  const d=s.screen(o),player=s.screen(s.g.p);
  if(d.y>player.y&&d.y-player.y<140&&Math.abs(d.x-player.x)<63)c.globalAlpha=.48;
  const w=s.g.survival,active=w.tree&&w.tree.x===o.x&&w.tree.y===o.y;
  if(active){s.oval(0,0,45,19,'#fffac5');s.oval(0,0,41,16,'#aff540')}
  if(o.id<0||o.empty){
    s.oval(7,0,39,14,'#1a271b45');
    if(rock){
      const lump=(x,y,k)=>{
        c.save();c.translate(x,y);c.scale(k,k);
        polygon(c,[[-34,-3],[-27,-27],[-7,-41],[19,-37],[35,-15],[29,2],[5,11],[-17,8]],'#697785');
        polygon(c,[[-27,-27],[-7,-41],[19,-37],[11,-19],[-6,-14]],'#cdd8dd',null);
        polygon(c,[[11,-19],[19,-37],[35,-15],[29,2],[14,5]],'#46596c',null);
        polygon(c,[[-27,-27],[-6,-14],[-17,8],[-34,-3]],'#97a7b3',null);
        line(c,[-18,-27],[-7,-33],'#f4fcff',4);
        c.restore();
      };
      if(!o.empty)lump(0,-4,1.08-o.hits*.15);
      lump(24,7,.38);lump(-25,7,.3);
    }else{
      s.rect(-10,o.empty?-16:-68,20,o.empty?19:70,4,'#965c35','#382d20');
      if(o.empty){
        s.oval(0,-15,13,7,'#3f2a1b');s.oval(0,-15,10.5,5,'#ffcb7c');s.oval(0,-15,6,3,'#c38b4e');
      }else{
        c.translate(0,-33);c.scale(.88+variant*.05,.92+variant*.066);
        for(let i=0;i<3;i++){
          const r=45-i*8,y=-i*26;
          polygon(c,[[-r,y],[-r*.67,y-18],[-r*.74,y-18],[0,y-57],[r*.78,y-17],[r*.65,y-18],[r,y],[r*.4,y-4],[0,y+7],[-r*.5,y-4]],['#276653','#3a8658','#66a54e'][i]);
          polygon(c,[[0,y-53],[r*.6,y-19],[r*.48,y-18],[r*.85,y-3],[r*.4,y-7],[0,y+3]],'#163e348c',null);
          line(c,[-r*.51,y-20],[-5,y-42],i===2?'#c2e88b':'#8cc772',4);
        }
      }
    }
  }
  c.restore();
  if(active||o.hits&&!o.empty){
    c.save();c.translate(o.x,o.y+42);
    for(let i=0;i<LAND.hitCount;i++)s.rect(-25+i*18,-3,15,7,2,i<o.hits?'#fee889':'#f6fff4','#20291b',1.8);
    c.restore();
  }
}
function landmark(s,b){
  const c=s.c,kind=b.theme,k=b.feature,med=kind==='clinic',mil=kind==='fort',wood=kind==='mill';
  c.save();c.translate(b.x,b.y+(s.cam?sole:14));c.lineJoin='round';
  const v=(x,y,z=0)=>{const a=s.cam?project(x,y):{x,y};return [a.x,a.y-z]};
  const box=(x,y,z,w,h,r,front,side,top)=>{
    const corners=[[-w,-h],[w,-h],[w,h],[-w,h]];
    const foot=corners.map(([u,t])=>v(x+u,y+t,z));
    const cap=corners.map(([u,t])=>v(x+u,y+t,z+r));
    polygon(c,[foot[1],foot[2],cap[2],cap[1]],side);
    polygon(c,[foot[2],foot[3],cap[3],cap[2]],front);
    polygon(c,cap,top);
  };
  if(k==='fence'){
    const horizontal=b.w>b.h;
    box(0,0,0,b.w,b.h,35,'#837c65','#53584b','#c4bc95');
    for(let t=-1;t<=1;t++){
      const x=horizontal?t*(b.w-10):0,y=horizontal?0:t*(b.h-10);
      box(x,y,0,9,9,49,'#645f50','#414738','#b7b587');
    }
    for(const z of [40,46])line(c,v(-b.w+8,-b.h+8,z),v(b.w-8,b.h-8,z),'#43483b',2);
  }else if(k==='entry'){
    for(const j of [-1,1])box(j*95,0,0,7,14,66,'#b44c2b','#86371f','#fff7ae');
    if(!b.open){
      box(0,0,0,88,9,46,'#555d4b','#484a39','#a8a784');
      for(let x=-78;x<84;x+=24)line(c,v(x,10,7),v(x+14,10,38),'#ffd55a',9);
      s.rect(-14,-49,28,21,4,'#e77231');s.text('G',0,-32,17,'white');
    }
  }else if(k==='post'){
    const h=mil?104:57;
    for(const a of [-1,1])for(const d of [-1,1])line(c,v(26*a,26*d),v(26*a,26*d,h),'#383f30',8);
    for(const a of [-1,1])line(c,v(a*26,26),v(-a*26,26,h),'#54523e',5);
    box(0,0,h,37,37,25,'#8a8b61','#5b674d','#d5d29f');
    if(mil){
      box(0,0,h+25,31,31,20,'#253c42','#172f31','#334237');
      box(0,0,h+45,42,42,7,'#535c42','#343e31','#a1b376');
      s.oval(0,-h-33,9,8,'#ffdc62');
    }
  }else if(k==='station'){
    const tint=med?'#f7f3e7':mil?'#859453':wood?'#ad5631':'#d7a340';
    box(0,0,0,118,74,67,med?'#adcfc8':'#77755a','#4d594a',tint);
    for(let i=-100;i<120;i+=24)line(c,v(i,75,0),v(i,75,61),'#332f2577',3);
    for(const j of [-1,1]){
      polygon(c,[v(-124,j*80,65),v(124,j*80,65),v(124,0,117),v(-124,0,117)],j===1?tint:med?'#c7ddd5':mil?'#5c6940':'#754126');
      for(let x=-90;x<=100;x+=60)line(c,v(x,j*80,67),v(x,0,119),'#29281b6b',3);
    }
    if(med){s.rect(-27,-116,54,18,3,'#dd4736','#dd4736');s.rect(-9,-134,18,54,3,'#dd4736','#dd4736')}
    if(mil)s.text('★',0,-92,40,'#f1e4c4');
    const ink=DESTINATIONS[kind].color;
    s.rect(-89,-177,178,32,5,ink,'#262922');s.text(GUIDES[kind].toUpperCase(),0,-154,19,'white');
  }else{
    if(wood){
      for(let i=0;i<3;i++){
        const a=v(-64,i*23-26,15),d=v(64,i*23-26,15);
        line(c,a,d,'#593d24',26);line(c,a,d,'#aa6531',20);
        s.oval(...d,10,11,'#ffcc7c');
      }
    }else{
      for(const x of [-43,43])box(x,0,0,40,44,37,'#83693a','#685235','#c6ab68');
      box(0,0,38,53,33,36,med?'#e4ede8':'#6b7b58','#4a523a',med?'#fff':'#9dab70');
      s.text(med?'+':mil?'★':'▲',0,-66,26,med?'#dd402a':'#fff9c6');
    }
  }
  c.restore();
}
export function outdoors(s,add){
  const w=s.g.survival;
  for(const row of w.nature)add(localNature(row),o=>natural(s,o));
  for(const site of w.sites)for(const o of stockade(site))add(o,b=>landmark(s,b),450);
}
