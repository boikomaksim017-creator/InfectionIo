import { Arena } from '../world/Arena.js';
import { clamp,variation } from '../core/math.js';
import { finishes } from '../config/finishes.js';
import { project } from './iso/Projection.js';

const unit=x=>clamp(x,0,1);
const smooth=x=>x*x*(3-2*x);
const arc=x=>4*x*(1-x);

// A seeded pose depends on the victim and simulation tick, never on the order
// of visible particles. The viewer can play the same pose at any speed.
export function planFinish(event,arena,scale,born,light=false,take){
  const human=event.kind==='wound',id=human?event.serial:event.id;
  const seed=Math.imul(event.tick||0,1597334677)^Math.imul(id||0,73856093);
  const random=variation(seed>>>0);
  const variant=take??((seed>>>0)%3);
  const weapon=event.weapon??(event.explosive||event.cause==='blast'?'barrel':
    human?event.cause:event.scatter?2:0);
  const spec=finishes[weapon]||finishes[0],{kind,travel,lift,delay,scatter}=spec;
  const yaw=human?event.dir:event.dx||event.dy?Math.atan2(event.dy,event.dx):random()*Math.PI*2;
  const tone=human?(event.cause==='acid'?'acid':event.cause==='blast'?'blast':event.cause==='contact'?'cut':'heavy'):event.type;
  const head=!!event.head,mask=spec.masks[variant]|Number(head),mass=Math.sqrt(scale),amount=light?.77:1;
  const length=travel*[.8,1,1.18][variant]*amount/mass;
  const x=event.x,y=event.y,dir=yaw+[.04,-.16,.13][variant];
  const vx=Math.cos(dir)*length,vy=Math.sin(dir)*length;
  const body={x,y,scale,human,tone,skin:event.skin||0,held:event.held,air:event.air||0,
    born,weapon,variant,head,light,kind,delay,yaw,mask,pieces:[],life:light?1.18:human?2.45:3.15};
  for(let i=0;i<6;i++){
    const loose=i>0&&!!(mask&(1<<(i-1))),side=i%2?1:-1;
    let a=yaw+(i-1)*1.256+random()*.65;
    if(kind==='saw')a=yaw+side*(1.15+random()*.65);
    if(kind==='rail'||kind==='buck')a=yaw+side*(.14+i*.14);
    if(kind==='bolt')a=yaw+Math.PI+side*.4;
    if(head&&i===1)a=yaw+side*.21;
    const spread=loose?((head&&i===1)?128:scatter)*(.53+random()*.66)*amount/mass:0;
    const dx=vx+Math.cos(a)*spread,dy=vy+Math.sin(a)*spread;
    const clip=Arena.traceWalls(arena.walls||[],event,dx,dy,1,7);
    const ex=clamp(x+dx*clip.limit,0,arena.width),ey=clamp(y+dy*clip.limit,0,arena.height);
    const height=lift*(.72+variant*.19)*amount/mass+(loose?random()*44:0)+(head&&i===1?52:0);
    const flight=Math.min(.59,.265+height*.0022+(loose?.042:0)+variant*.027);
    const start=head&&i===1?0:delay+(loose?i*.009:0);
    body.pieces.push({i,loose,dx:ex-x,dy:ey-y,wall:!!clip.wall,height,flight,start,
      spin:(random()>.5?1:-1)*(3.1+random()*8.8),land:start+flight});
  }
  return body;
}

// Position in screen-aligned coordinates relative to the projected foot point.
// Project only planar travel. Gravity acts along the vertical in both views.
export function pose(body,piece,age,iso){
  const {variant:v,kind,scale,yaw,air}=body;
  const {i,loose,dx,dy,height,flight,start,spin,wall}=piece;
  const axis=iso?project(Math.cos(yaw),Math.sin(yaw)):{x:Math.cos(yaw),y:Math.sin(yaw)};
  const side=axis.x<0?-1:1,angle=Math.atan2(axis.y,axis.x);
  const u=unit((age-start)/flight),fall=smooth(u);
  const hop=unit((age-start-flight)/.18),second=unit((age-start-flight-.18)/.11);
  const progress=1-(1-u)**2;
  const travel=wall?progress:progress*.87+.1*hop+.03*second;
  const slide=iso?project(dx*travel,dy*travel):{x:dx*travel,y:dy*travel};
  const bounce=height*(.18*arc(hop)+.045*arc(second));
  let lift=(1-fall)*(26*scale+air)+height*arc(u)+bounce;
  const pin=kind==='bolt'&&wall&&!loose;
  let roll=side*(v===0?1.38:v===1?-1.57:1.75);
  if(v===2&&height>30)roll+=side*Math.PI*2;
  if(kind==='slam')roll=side*4.68;
  if(pin){roll=side*.19;lift+=fall*scale*24*(1-.5*unit((age-.6)*2))}
  let twist=roll*fall+side*.21*Math.sin(Math.PI*unit(age/.16));
  if(loose)twist+=spin*(progress+.08*hop);
  let squish=1-.39*fall-.2*arc(hop);
  if(pin)squish=.96;
  if(kind==='tesla'&&age<start){
    slide.x+=Math.sin(age*86)*5;lift+=6*Math.abs(Math.sin(age*37));twist+=.19*Math.sin(age*66);
  }else if(kind==='burst'||kind==='pair'){
    twist+=side*.24*Math.sin(age*(kind==='pair'?51:94))*(1-u);
  }else if(kind==='bite'||kind==='drop'){
    lift-=12*scale*arc(unit(age/.34));twist-=side*.45*arc(unit(age/.31));
  }else if(kind==='pounce')twist-=side*.6*arc(u);
  else if(kind==='acid')squish*=1-.88*smooth(unit(age/.8));
  else if(kind==='fire')twist+=Math.sin(34*age)*.24*(1-fall);
  else if(kind==='saw')twist-=side*.52*arc(u);
  return {x:slide.x,y:slide.y-lift,ground:slide.y,angle,twist,squish,side,u,i,loose};
}
