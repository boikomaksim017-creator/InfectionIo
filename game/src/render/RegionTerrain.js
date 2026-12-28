import { LAND } from '../config/survival.js';
import { REGION,WORLD } from '../config/rules.js';
import { pigments } from '../config/places.js';
import { variation } from '../core/math.js';

export const landColors={...pigments,grass:'#bccf83',park:'#8caf73',road:'#93978a',parking:'#c2beac',block:'#ece0bf',sand:'#edd296',water:'#67b7cd',moss:'#7ea369',snow:'#dcebec',clay:'#d59868'};

// Only visit the districts intersecting the camera. The editor uses flat colours at atlas scale.
export function regionTerrain(r,map){
  const {c,view}=r,{size,tiles,ground}=map,d=REGION.district,side=d*size;
  const x0=Math.max(0,view.x),x1=Math.min(side,view.x+view.w);
  const y0=Math.max(0,view.y),y1=Math.min(side,view.y+view.h);
  const k=Math.hypot(c.getTransform().a,c.getTransform().b),detail=k>.066;
  c.fillStyle='#dae2d1';c.fillRect(view.x,view.y,view.w,view.h);
  if(x1<=x0||y1<=y0)return;
  c.save();c.beginPath();c.rect(x0,y0,x1-x0,y1-y0);c.clip();
  const paint=t=>detail?r.textures.get(c,t==='park'?'grass':!r.cam&&t==='parking'?'block':t):landColors[t];
  for(let j=Math.floor(y0/d);j<Math.ceil(y1/d);j++)for(let i=Math.floor(x0/d);i<Math.ceil(x1/d);i++){
    const x=i*d,y=j*d,index=j*size+i,t=tiles[index];
    const left=Math.max(x,x0),top=Math.max(y,y0),w=Math.min(x+d,x1)-left,h=Math.min(y+d,y1)-top;
    c.fillStyle=paint(t);c.fillRect(left,top,w+1.25/k,h+1.25/k);
    if(t==='road'||t==='block'){
      const stripe=Math.min(.48*d,Math.max(260,5/k)),mid=d/2;
      for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]]){
        if(i+a<0||i+a>=size||!['block','road'].includes(tiles[index+b*size+a]))continue;
        c.save();c.translate(x+mid,y+mid);c.rotate(Math.atan2(b,a));
        c.fillStyle=detail?paint('road'):'#f9e9bd';
        c.fillRect(-stripe/2,-stripe/2,mid+stripe/2,stripe);
        if(detail){c.fillStyle='#fff4c6';for(let u=stripe/2;u<mid;u+=102)c.fillRect(u,-5,54,10)}
        c.restore();
      }
    }
    if(!detail)continue;
    // The same seed gives stable markings as the viewport crosses district boundaries.
    const rng=variation(index*82561+41);
    if(r.g?.survival&&t!=='water'){
      const city=t==='road'||t==='block';
      for(let n=0;n<445;n++){
        const u=x+rng()*d,v=y+rng()*d;
        if(u<x0-80||v<y0-80||u>x1+80||v>y1+80)continue;
        c.save();c.translate(u,v);c.rotate(n*2.35);
        if(city){
          c.strokeStyle='#4b4d4140';c.lineWidth=2;
          c.beginPath();c.moveTo(-15,3);c.lineTo(-8,-5);c.lineTo(1,-2);c.lineTo(11,-12);c.stroke();
          c.fillStyle=n%4?'#61544355':'#fefad8a3';c.fillRect(7,6,10,6);c.fillRect(16,-9,4,5);
        }else{
          c.fillStyle='#394e3d24';c.beginPath();c.ellipse(0,0,23,11,0,0,Math.PI*2);c.fill();
          for(let k=0;k<4;k++){
            c.fillStyle=t==='snow'?'#95adab':k%2?'#638738':'#4c6c32';
            c.beginPath();c.ellipse(k*7-12,k%2*4,3,9,k*.55-1,0,Math.PI*2);c.fill();
          }
          if(n%4===0){c.fillStyle=n%8?'#ffd36b':'#ffefcc';c.fillRect(-6,-5,6,6);c.fillRect(7,-2,5,6)}
        }
        c.restore();
      }
    }
    for(let n=0;n<118;n++){
      const u=x+rng()*d,v=y+rng()*d;
      if(u<x0-64||v<y0-64||u>x1+64||v>y1+64)continue;
      c.fillStyle=t==='water'?'#e7fcff99':n%2?'#31492f32':'#fffad344';
      c.beginPath();c.ellipse(u,v,9+n%25,3+n%5,-.35,0,Math.PI*2);c.fill();
    }
  }
  if(detail&&r.g?.survival){
    const origin=map.items.find(q=>q.t==='start');
    const cx=origin.x,cy=origin.y+LAND.clearing;
    if(cx>x0-500&&cx<x1+500&&cy>y0-500&&cy<y1+500){
      c.save();c.translate(cx,cy);
      const rng=variation(25425);
      c.fillStyle='#6b774b';c.beginPath();c.roundRect(-360,-350,720,700,54);c.fill();
      c.fillStyle=paint('grass');c.beginPath();c.roundRect(-355,-345,710,690,49);c.fill();
      c.fillStyle='#f0da9680';c.beginPath();c.roundRect(-328,-318,656,636,32);c.fill();
      for(let i=0;i<138;i++){
        const x=rng()*664-332,y=rng()*630-315;
        c.fillStyle=i%2?'#62743d35':'#fff4c657';
        c.beginPath();c.ellipse(x,y,3+rng()*9,2+rng()*4,-.5,0,Math.PI*2);c.fill();
      }
      for(const x of [-1,1])for(const y of [-1,1]){
        c.save();c.scale(x,y);c.translate(303,293);
        c.strokeStyle='#fffbda';c.lineWidth=7;
        c.beginPath();c.moveTo(-66,0);c.lineTo(0,0);c.lineTo(0,-66);c.stroke();
        c.restore();
      }
      c.restore();
    }
  }
  const cell=WORLD.cell,cols=side/cell;
  if(detail){
    for(let y=Math.floor(y0/cell);y<Math.ceil(y1/cell);y++)
      for(let x=Math.floor(x0/cell);x<Math.ceil(x1/cell);x++){
        const key=ground[y*cols+x];
        if(key){c.fillStyle=paint(key);c.fillRect(x*cell,y*cell,cell+.4,cell+.4)}
      }
  }else if(k>.009){
    for(const [index,key] of Object.entries(ground)){
      const x=index%cols*cell,y=Math.floor(index/cols)*cell;
      if(x+cell<x0||x>x1||y+cell<y0||y>y1)continue;
      c.fillStyle=landColors[key];c.fillRect(x,y,cell+1,cell+1);
    }
  }
  c.restore();
  c.strokeStyle='#213831';c.lineWidth=Math.max(5,2/k);c.strokeRect(0,0,side,side);
}
