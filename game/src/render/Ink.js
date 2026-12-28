// Original two-tone shapes, in local drawing units. No external atlas required.
export const ink='#17202a';
export function brush(c,weight=2.2){
  c.lineCap=c.lineJoin='round';
  function paint(f,s,w){
    if(f){c.fillStyle=f;c.fill()}
    if(s){c.lineWidth=w;c.strokeStyle=s;c.stroke()}
  }
  function box(x,y,w,h,r,f,s=ink,l=weight){
    c.beginPath();c.roundRect(x,y,w,h,r);paint(f,s,l);
  }
  function oval(x,y,w,h,f,s=ink,l=weight){
    c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);paint(f,s,l);
  }
  function poly(p,f,s=ink,w=weight){
    c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
    if(f)c.closePath();paint(f,s,w);
  }
  function line(a,b,x,y,w,s=ink){poly([a,b,x,y],null,s,w)}
  return {box,oval,poly,line};
}
