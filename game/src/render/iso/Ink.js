import { U,V } from './Projection.js';
import { variation } from '../../core/math.js';

export const ink='#263533';
export const paper='#fff6d8';
export const glass='#38545a';
export const rust='#aa553a';
export const gold='#ffd045';
export const accents=['#c1df56','#fdc447','#68c9ce','#f87550','#8eb7ca','#f5a759','#89ce85','#e98069'];
export const shade=['#708e37','#d5802c','#368080','#b55036','#466788','#aa5732','#438463','#9e5046'];

export class Ink {
  constructor(c,seed){
    this.c=c;this.r=variation(99173+seed*97873);
    c.lineJoin='round';c.lineCap='round';
  }
  rand(n){return Math.floor(this.r()*n)}
  path(points,fill,line=ink,w=2){
    const c=this.c;c.beginPath();c.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
    if(fill){c.closePath();c.fillStyle=fill;c.fill()}
    if(line){c.lineWidth=w;c.strokeStyle=line;c.stroke()}
  }
  line(x,y,a,b,color=ink,w=2){this.path([[x,y],[a,b]],null,color,w)}
  rect(x,y,w,h,fill,line=null,weight=2){
    const c=this.c;c.fillStyle=fill;c.fillRect(x,y,w,h);
    if(line){c.strokeStyle=line;c.lineWidth=weight;c.strokeRect(x,y,w,h)}
  }
  dot(x,y,w,h,color,line=null,weight=2){
    const c=this.c;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=color;c.fill();
    if(line){c.strokeStyle=line;c.lineWidth=weight;c.stroke()}
  }
  text(label,x,y,size,color=ink,max=400){
    const c=this.c;c.fillStyle=color;c.font='1000 '+size+'px Arial';c.textAlign='center';c.fillText(label,x,y,max);
  }
  // Faces are drawn in their own local coordinate systems. y increases downward.
  face(side,x,y,z,draw){
    const c=this.c;c.save();
    c.transform(U,side?-V:V,0,1,(x-y)*U,(x+y)*V-z);
    draw();c.restore();
  }
  flat(z,draw){
    const c=this.c;c.save();c.transform(U,V,-U,V,0,-z);draw();c.restore();
  }
  box(x,y,z,w,d,h,top,front,side,stroke=ink,weight=2){
    this.face(false,x,y+d,z+h,()=>this.rect(0,0,w,h,front,stroke,weight));
    this.face(true,x+w,y+d,z+h,()=>this.rect(0,0,d,h,side,stroke,weight));
    this.flat(z+h,()=>this.rect(x,y,w,d,top,stroke,weight));
  }
  crack(x,y,n=5,color='#584638aa'){
    const a=[[x,y]];
    for(let j=0;j<n;j++){
      x+=this.rand(15)-6;y+=4+this.rand(8);a.push([x,y]);
      if(j%2)this.line(x,y,x-5-this.rand(10),y+5,color,1.3);
    }
    this.path(a,null,color,2);
  }
  vine(x,y,n){
    for(let i=0;i<n;i++){
      const a=x+this.rand(7)-3;
      this.line(x,y,a,y+6,'#465a32',2);
      const s=i%2?1:-1;
      this.path([[a,y+4],[a+9*s,y+1],[a+6*s,y+10],[a+2*s,y+9]],['#628240','#8ca743','#adca5c'][this.rand(3)],'#48542f',1);
      x=a;y+=6;
    }
  }
  hazard(x,y,w,h){
    this.rect(x,y,w,h,gold,ink);
    for(let i=0;i<w-14;i+=19)this.path([[x+i,y+h],[x+i+6,y],[x+i+14,y],[x+i+8,y+h]],ink,null);
  }
  board(x,y,w,dir){
    const c=this.c;c.save();c.translate(x,y);c.rotate(dir);
    this.rect(-w/2,-5,w,10,'#c98e52',ink,1.6);
    this.line(-w/2+2,-3,w/2-2,-3,'#f5c27b',1.8);
    for(const a of [-1,1])this.dot(a*(w/2-6),0,1.6,1.6,ink);
    c.restore();
  }
}
