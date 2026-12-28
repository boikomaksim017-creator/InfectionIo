import { survivor,infected } from './Survivor.js';
import { weaponIcon } from './Arsenal.js';
import { sprite,variant } from './iso/Pack.js';
import { vector,Textures } from './art.js';
import { regionTerrain } from './RegionTerrain.js';
import { WORLD,regional } from '../config/rules.js';
import { catalog,dimensions } from '../world/layout.js';
import { visible } from '../core/math.js';

export class Painter {
  constructor(canvas,sheet){
    this.c=canvas.getContext('2d');this.sheet=sheet;
    this.textures=new Textures();
    this.view={x:0,y:0,w:canvas.width,h:canvas.height};
  }
  inView(x,y,r){return visible(this.view,x,y,r)}
  sprite(i,x,y,s,flip=false,angle=0,ctx=this.c){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);if(flip)ctx.scale(-1,1);
    if(i===0||i===4){
      ctx.scale(s/100,s/100);
      if(i===0)survivor(ctx,0,-12,4,false,0,{angle:.3,weapon:0});else infected(ctx,'normal',0);
      ctx.restore();return;
    }
    ctx.save();ctx.scale(s/100,s/100);
    const custom=weaponIcon(ctx,i);ctx.restore();
    if(custom){ctx.restore();return}
    if(typeof i==='string'){
      ctx.scale(s/100,s/100);vector(ctx,i);ctx.restore();return;
    }
    ctx.drawImage(this.sheet,i%8*256,Math.floor(i/8)*256,256,256,-s/2,-s/2,s,s);ctx.restore();
  }
  text(str,x,y,size,color='#151716',align='center'){
    this.c.textAlign=align;this.c.font='italic 900 '+size+'px Arial';this.c.fillStyle=color;this.c.fillText(str,x,y);
  }
  rect(x,y,w,h,r,fill,line='#171914',width=3){
    this.c.beginPath();this.c.roundRect(x,y,w,h,r);this.c.fillStyle=fill;this.c.fill();
    this.c.strokeStyle=line;this.c.lineWidth=width;this.c.stroke();
  }
  oval(x,y,w,h,color){
    this.c.beginPath();this.c.ellipse(x,y,w,h,0,0,Math.PI*2);this.c.fillStyle=color;this.c.fill();
  }
  drawBuilding({x,y,w,h,kind,tint=0}){
    this.c.save();this.c.translate(x,y);
    const ink='#1c211e';
    if(kind==='fountain'){
      this.oval(0,7,63,42,'#202824');this.oval(0,5,59,39,'#fff');this.oval(0,5,50,31,'#86ddff');
      this.oval(0,0,18,11,ink);this.oval(0,-2,14,9,'white');
      this.c.lineWidth=5;this.c.strokeStyle='#32a8e7';this.c.lineCap='round';
      for(const a of [-33,0,33]){this.c.beginPath();this.c.moveTo(0,-7);this.c.quadraticCurveTo(a/3,-65,a,-24);this.c.stroke()}
    }else{
      this.rect(-w+5,-h+9,2*w,2*h,9,'#17191520','transparent');
      this.rect(-w,-h,2*w,2*h,8,'#fffefa',ink,4);
    for(let row=8;row<h-5;row+=13){this.c.fillStyle='#efe9dc';this.c.fillRect(-w+3,row,w*2-6,2)}
      const accent=['#ff8366','#7bc1ff','#ffdb51','#b3dc66'][Math.floor(tint/139)%4];
      if(kind==='depot'){
        this.rect(-w,-h,2*w,h-8,6,'#bbc7a5');
        for(let i=-w+26;i<w;i+=25){this.c.fillStyle='#809172';this.c.fillRect(i,-h+5,3,h-18)}
        this.rect(-82,6,164,h-7,3,'#454e50');
        for(let i=12;i<h-8;i+=11){this.c.fillStyle='#adb8b9';this.c.fillRect(-78,i,156,3)}
        for(const a of [-111,111])this.rect(a-10,23,20,34,2,'#ffcb35');
      }else{
        for(const dir of [-1,1]){
          const u=dir*w*.63;
          this.rect(u-25,17,50,38,3,'#cae8ef');
          this.c.fillStyle=ink;this.c.fillRect(u-1,18,3,37);
          this.rect(u-29,53,58,6,1,'#fafbf5',ink,2);
        }
        this.rect(-21,18,42,h-19,2,'#ead3ae');this.oval(11,51,3,3,ink);
        if(kind==='home'){
          this.c.beginPath();this.c.moveTo(-w-5,0);this.c.lineTo(-w+24,-h);this.c.lineTo(w-24,-h);this.c.lineTo(w+5,0);
          this.c.closePath();this.c.fillStyle=accent;this.c.fill();this.c.lineWidth=4;this.c.strokeStyle=ink;this.c.stroke();
          for(let j=1;j<5;j++){
            const inset=26-j*5;
            this.c.fillStyle='#1717151a';this.c.fillRect(-w+inset,-h+j*h/5,2*(w-inset),3);
          }
          this.rect(-w+34,-h-4,24,34,3,'white');
        }else{
          this.rect(-w+8,-h+8,2*w-16,h-25,4,'#e6e7df','#81847c',2);
          this.rect(-w+24,-h+18,42,26,2,'white');this.oval(-w+45,-h+31,9,8,ink);
          for(let i=0;i<9;i++)this.rect(-w+i*w*2/9,-27,w*2/9,39,6,i%2?'white':accent,ink,2.5);
        }
      }
    }
    this.c.restore();
  }
  furniture(id,x,y,s){
    if(typeof id==='number')return this.sprite(id,x,y,s);
    this.c.save();this.c.translate(x,y);
    if(id==='bench'){
      this.oval(0,12,43,9,'#1719141c');
      for(const a of [-28,28])this.rect(a-3,-16,6,36,2,'#859391','#1d2224',2);
      for(const a of [-19,-8,5])this.rect(-42,a,84,10,3,'#ecb566','#1d2224',2);
    }else{
      this.rect(-2,-13,4,43,2,'#cbd7d6','#1b1e20',2);
      this.rect(-18,-31,36,35,6,'#4187f2');
      this.text('P',0,-5,24,'white');
    }
    this.c.restore();
  }
  glow(x,y,r,center){
    const light=this.c.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,center);light.addColorStop(1,'rgba(255,215,100,0)');
    this.c.fillStyle=light;this.c.fillRect(x-r,y-r,2*r,2*r);
  }
  drawLamp(x,y,night=0){
      this.oval(x,y+2,17,5,'#0002');
      this.rect(x-3,y-59,6,56,2,'#848f92','#17181a',2);
      this.rect(x-9,y-9,18,11,3,'#54585a','#17181a',2);
      this.rect(x-11,y-76,22,23,4,'#fffff8','#17181a',3);
      this.c.fillStyle='#222526';this.c.beginPath();
      this.c.moveTo(x-17,y-74);this.c.lineTo(x,y-88);this.c.lineTo(x+17,y-74);this.c.fill();
      this.c.globalAlpha=night;
      this.glow(x,y-63,54,'#ffd442c0');
      this.c.fillStyle='#fff9ab';this.c.fillRect(x-9,y-72,18,17);
      this.c.globalAlpha=1;
  }

  object(o,thumb=false){
    const c=this.c,d=catalog[o.t];
    c.save();c.translate(o.x,o.y);c.rotate((o.turn||0)*Math.PI/2);
    c.scale(o.scale||1,o.scale||1);
    if(d.rise){
      const n=o.texture??variant(o.t,o.x,o.y),id=o.t+n;
      this.pins??=new Map();
      if(!this.pins.has(id))this.pins.set(id,sprite(o.t,n).img);
      const img=this.pins.get(id),s=Math.min(d.w*2.35/img.width,d.h*2.55/img.height);
      this.rect(-d.w,-d.h,d.w*2,d.h*2,9,'#f8f2cd','#293734',4);
      c.drawImage(img,-img.width*s/2,-img.height*s/2,img.width*s,img.height*s);
    }else if(d.kind)this.drawBuilding({...d,x:0,y:0,tint:o.x});
    else if(d.prop!==undefined)this.furniture(d.prop,0,0,d.size);
    else if(o.t==='lamp')this.drawLamp(0,thumb?40:0);
    else if(o.t==='start'||o.t==='nest'){
      const player=o.t==='start',color=player?'#1764db':'#cc392b';
      this.oval(0,0,62,62,color);this.oval(0,0,52,52,player?'#d7f0ff':'#fff1c1');
      this.sprite(d.icon,0,-2,108);
      if(!thumb){
        this.rect(-96,-124,192,62,16,color,'#fff',6);
        this.text(player?'СТАРТ':'ОРДА',0,-77,45,'white');
      }
    }else{
      if(o.t.startsWith('car'))this.oval(0,38,79,16,'#0002');
      this.sprite(d.icon,0,0,d.size);
      if(d.hp&&o.hp<d.hp){
        this.sprite(41,0,0,50);
        this.rect(-28,-d.h-13,56,7,3,'white');
        c.fillStyle='#fb7442';c.fillRect(-27,-d.h-12,54*o.hp/d.hp,5);
      }
    }
    c.restore();
  }
  ground(layout){
    if(regional(layout.size))return regionTerrain(this,layout);
    const {c,view}=this,{size,tiles,ground}=layout,{width,height}=dimensions(size);
    const {cell,districtW:dw,districtH:dh}=WORLD;
    const patterns={};
    const surface=key=>patterns[key]??(patterns[key]=this.textures.get(c,key));
    c.fillStyle='#e3ead7';c.fillRect(view.x,view.y,view.w,view.h);
    this.rect(0,0,width,height,30,surface('road'),'#252924',5);
    c.fillStyle='#fff';
    for(let i=1;i<size;i++){
      for(let y=42;y<height;y+=87)c.fillRect(i*dw-4,y,8,46);
      for(let x=45;x<width;x+=87)c.fillRect(x,i*dh-4,46,8);
    }
    tiles.forEach((tile,i)=>{
      const x=i%size*dw+120,y=Math.floor(i/size)*dh+120;
      if(tile==='road'||!this.inView(x+580,y+300,this.cam?920:675))return;
      this.rect(x,y,1160,600,36,surface(tile==='park'?'grass':this.cam&&tile==='parking'?'parking':'block'),'#a4ada3',3);
      if(tile==='parking'){
        c.fillStyle='#dedfd8';
        for(let j=1;j<=10;j++)for(const d of [15,455])c.fillRect(x+j*105,y+d,4,130);
        this.text('P',x+580,y+340,112,'#edf0e9');
      }
      if(tile==='park'){
        c.fillStyle=surface('sand');c.fillRect(x+520,y+2,120,596);c.fillRect(x+2,y+250,1156,100);
      }
      c.fillStyle='white';
      if(i%size!==size-1)for(let k=0;k<8;k++)c.fillRect(x+1179+k*27,y+72,15,88);
      if(i<size*(size-1))for(let k=0;k<8;k++)c.fillRect(x+950,y+619+k*27,88,15);
    });
    const cols=width/cell,rows=height/cell;
    for(let j=Math.max(0,Math.floor(view.y/cell));j<Math.min(rows,(view.y+view.h)/cell);j++){
      for(let i=Math.max(0,Math.floor(view.x/cell));i<Math.min(cols,(view.x+view.w)/cell);i++){
        const key=ground[j*cols+i];
        if(key){c.fillStyle=surface(key);c.fillRect(i*cell,j*cell,cell+.25,cell+.25)}
      }
    }
  }
}
