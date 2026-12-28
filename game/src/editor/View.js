import { U,V,inverse,project } from '../render/iso/Projection.js';
import { EDITOR,REGION } from '../config/rules.js';
import { clamp } from '../core/math.js';

// Camera coordinates always denote the world position under the viewport centre.
// Art is upright. Only the ground and the bases of objects use the diamond matrix.
export class MapView {
  constructor(canvas,{width,height},iso){
    this.canvas=canvas;this.iso=iso;
    this.width=width;this.height=height;
    this.fit();
  }
  fit(){
    this.zoom=1;this.x=this.width/2;this.y=this.height/2;
  }
  get large(){return this.width===this.height&&this.width>=REGION.district*REGION.sizes[0]}
  get maximum(){return this.large?REGION.maxZoom:EDITOR.maxZoom}
  focus(p){
    this.fit();this.zoom=Math.min(this.maximum,REGION.detailZoom/this.unit);
    this.x=p.x;this.y=p.y;this.bound();
  }
  get unit(){
    const {width:w,height:h}=this.canvas,span=this.width+this.height;
    const base=this.iso?Math.min(w/(U*span+140),h/(V*span+380)):Math.min(w/this.width,h/this.height);
    return base*this.zoom;
  }
  get centerY(){return this.canvas.height/2+(this.iso?this.unit*118/this.zoom:0)}
  point(x,y){
    const u=(x-this.canvas.width/2)/this.unit,v=(y-this.centerY)/this.unit;
    const d=this.iso?inverse(u,v):{x:u,y:v};
    return {x:this.x+d.x,y:this.y+d.y};
  }
  screen(p){
    const x=p.x-this.x,y=p.y-this.y,v=this.iso?project(x,y):{x,y};
    return {x:this.canvas.width/2+v.x*this.unit,y:this.centerY+v.y*this.unit};
  }
  contains(p){
    return p&&p.x>=0&&p.x<this.width&&p.y>=0&&p.y<this.height;
  }
  bound(){
    if(this.large&&this.zoom>1){
      this.x=clamp(this.x,0,this.width);this.y=clamp(this.y,0,this.height);return;
    }
    const x=this.width/2,y=this.height/2;
    const d=this.iso?project(this.x-x,this.y-y):{x:this.x-x,y:this.y-y};
    const limit=(v,span)=>clamp(v,-span,span);
    const u=limit(d.x,(this.zoom-1)*this.canvas.width/(2*this.unit));
    const v=limit(d.y,(this.zoom-1)*this.canvas.height/(2*this.unit));
    const q=this.iso?inverse(u,v):{x:u,y:v};
    this.x=clamp(x+q.x,0,this.width);this.y=clamp(y+q.y,0,this.height);
  }
  magnify(z,p=this){
    const next=clamp(z,EDITOR.minZoom,this.maximum),ratio=this.zoom/next;
    this.x+= (p.x-this.x)*(1-ratio);this.y+=(p.y-this.y)*(1-ratio);
    this.zoom=next;if(next===1)this.fit();this.bound();
  }
  plane(c){
    c.translate(this.canvas.width/2,this.centerY);
    c.scale(this.unit,this.unit);
    if(this.iso)c.transform(U,V,-U,V,0,0);
    c.translate(-this.x,-this.y);
  }
}
