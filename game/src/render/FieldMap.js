import { REGION,sector } from '../config/rules.js';
import { clamp } from '../core/math.js';
import { landColors } from './RegionTerrain.js';
import { STRUCTURES } from '../config/survival.js';

export function homeBadge(c,x,y,size){
  c.save();c.translate(x,y);c.scale(size/24,size/24);
  c.beginPath();c.moveTo(0,0);c.lineTo(-12,-11);c.lineTo(-12,-25);
  c.lineTo(12,-25);c.lineTo(12,-11);c.closePath();
  c.fillStyle='#ffda47';c.strokeStyle='#202e26';c.lineJoin='round';c.lineWidth=2.5;c.fill();c.stroke();
  c.beginPath();c.moveTo(-9,-16);c.lineTo(0,-23);c.lineTo(9,-16);c.lineTo(7,-16);
  c.lineTo(7,-10);c.lineTo(2,-10);c.lineTo(2,-15);c.lineTo(-2,-15);
  c.lineTo(-2,-10);c.lineTo(-7,-10);c.lineTo(-7,-16);c.closePath();c.fillStyle='#27332b';c.fill();
  c.restore();
}
export function mapView(width,center,zoom){
  const span=width/zoom;
  return {x:clamp(center.x-span/2,0,width-span),y:clamp(center.y-span/2,0,width-span),span};
}
export function mapPoint(view,u,v,width){
  const value=(n,origin)=>clamp(Math.round(origin+n*view.span),0,width-1);
  return {x:value(u,view.x),y:value(v,view.y)};
}
export function drawAtlas(canvas,g,view,selection){
  const {arena,p,survival:w}=g,{layout}=arena,{span}=view,c=canvas.getContext('2d');
  const scale=512/span,d=REGION.district;
  const X=x=>(x-view.x)*scale,Y=y=>(y-view.y)*scale;
  c.save();c.scale(canvas.width/512,canvas.height/512);
  c.fillStyle='#bccf83';c.fillRect(0,0,512,512);
  for(let j=Math.floor(view.y/d);j<Math.min(layout.size,Math.ceil((view.y+span)/d));j++)
    for(let i=Math.floor(view.x/d);i<Math.min(layout.size,Math.ceil((view.x+span)/d));i++){
      const tag=layout.tiles[j*layout.size+i];
      c.fillStyle=landColors[tag]||'#bccf83';
      c.fillRect(X(i*d),Y(j*d),d*scale+.8,d*scale+.8);
      if(tag==='block'){
        c.fillStyle='#544d41';const a=Math.max(2,Math.min(7,d*scale/5));
        c.fillRect(X((i+.5)*d)-a,Y((j+.5)*d)-a,a*2,a*2);
      }
    }
  for(const b of arena.walls){
    if(Math.abs(b.x-view.x-span/2)>span/2+b.w||Math.abs(b.y-view.y-span/2)>span/2+b.h)continue;
    if(scale<.012&&!STRUCTURES[b.kind])continue;
    c.fillStyle=STRUCTURES[b.kind]?'#704226':'#425944';
    c.fillRect(X(b.x-b.w),Y(b.y-b.h),Math.max(1.5,2*b.w*scale),Math.max(1.5,2*b.h*scale));
  }
  const km=REGION.metre*1000;
  c.lineWidth=1.5;c.strokeStyle='#20302455';c.font='bold 17px Arial';c.fillStyle='#173524b8';
  for(let y=0;y<arena.height;y+=km)for(let x=0;x<arena.width;x+=km){
    c.strokeRect(X(x),Y(y),km*scale,km*scale);
    c.fillText(sector(x,y),X(x)+5,Y(y)+19);
  }
  const base=p.basePin;
  if(base){
    c.save();c.setLineDash([6,7]);c.beginPath();c.moveTo(X(p.x),Y(p.y));c.lineTo(X(base.x),Y(base.y));
    c.strokeStyle='#2d3025';c.lineWidth=3;c.stroke();c.restore();
  }
  const dot=(q,size,fill)=>{
    c.beginPath();c.arc(X(q.x),Y(q.y),size,0,Math.PI*2);
    c.fillStyle=fill;c.fill();c.strokeStyle='#17231a';c.lineWidth=3;c.stroke();
  };
  if(w.to&&p.guide!=='base')dot(w.to,6,'#edfb74');
  dot(p,10,'#44e3fc');dot(p,3,'#18241b');
  if(base&&X(base.x)>=0&&X(base.x)<=512&&Y(base.y)>=0&&Y(base.y)<=512)
    homeBadge(c,clamp(X(base.x),18,494),clamp(Y(base.y)-5,39,509),33);
  if(selection){
    const x=X(selection.x),y=Y(selection.y);
    c.strokeStyle='#79271d';c.lineWidth=3;c.beginPath();c.arc(x,y,13,0,Math.PI*2);
    c.moveTo(x-20,y);c.lineTo(x+20,y);c.moveTo(x,y-20);c.lineTo(x,y+20);c.stroke();
  }
  const m=span/REGION.metre,bar=[1000,500,200,100,50,20,10,5,2,1].find(a=>a<=m*.24)||1;
  c.fillStyle='#152a25e6';c.fillRect(9,468,144,36);
  c.fillStyle='#fffef5';c.font='bold 16px Arial';c.fillText(bar===1000?'1 км':bar+' м',18,487);
  c.fillRect(18,493,512*bar/m,4);
  c.restore();
}
