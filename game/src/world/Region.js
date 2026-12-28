import { REGION,regional } from '../config/rules.js';
import { Layout,placement } from './layout.js';
import { variation } from '../core/math.js';

// Original, deterministic starting document. All terrain, buildings and pickups stay editable.
export function highlands(size){
  if(!regional(size))throw Error('Размер региона недоступен');
  const map=Layout.empty(size),n=REGION.district,r=variation(4821+size);
  map.name='Северный рубеж · '+size/10+' км';
  const towns=[[.5,.5],[.17,.23],[.76,.18],[.79,.65],[.38,.8],[.27,.48],[.54,.32],[.55,.65],[.7,.83],[.4,.15],[.19,.67],[.65,.43]];
  const nodes=towns.map(([x,y])=>[Math.floor(x*size),Math.floor(y*size)]);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size;
    const a=Math.sin(u*19+v*11)+Math.cos(v*20-u*8)+Math.sin(v*28+u*30)*.4;
    const coast=u-.095+.054*Math.sin(v*17)+.02*Math.cos(v*23);
    const river=Math.abs(u-.61-.075*Math.sin(v*9)-.022*Math.cos(v*21));
    const lake=Math.hypot((u-.34)*.85,v-.36)+a*.009;
    map.tiles[y*size+x]=coast<0||river<.012||lake<.061?'water':
      coast<.025||lake<.083?'sand':v<.10+a*.046?'snow':v>.79+a*.09?'clay':a>.4?'moss':'grass';
  }
  for(const [i,[x,y]] of nodes.entries()){
    if(!i)continue;
    const [u,v]=nodes.slice(0,i).sort(([a,b],[c,d])=>Math.hypot(a-x,b-y)-Math.hypot(c-x,d-y))[0];
    for(let a=Math.min(x,u);a<=Math.max(x,u);a++)map.tiles[y*size+a]='road';
    for(let b=Math.min(y,v);b<=Math.max(y,v);b++)map.tiles[b*size+u]='road';
  }
  const start=map.items[0];
  start.x=(nodes[0][0]+.5)*n;start.y=(nodes[0][1]+.5)*n;
  const put=(t,x,y,turn=0)=>{
    const o={t,x:Math.round(x),y:Math.round(y),scale:1,turn};
    if(!placement(map,o))map.items.push(o);
  };
  const features=['radar','beacon','dome','engine','derrick','gantry','glasshouse','wheel','mesa','wagon','freight','circus'];
  nodes.forEach(([x,y],i)=>{
    const cx=(x+.5)*n,cy=(y+.5)*n;
    map.tiles[y*size+x]='block';
    put(features[i],cx-410,cy-320);put('depot',cx+425,cy-330);
    put('car3',cx-395,cy+180);put('barricade',cx+360,cy+195);
    put('gun'+(1+i*2),cx-144,cy);put('gun'+(2+i*2),cx+174,cy-70);
    put('med',cx+60,cy+195);put('armor',cx-120,cy-214);
    put('barrel',cx+635,cy+55);put('lamp',cx+190,cy+320);
    for(let row=-2;row<=2;row++)for(let col=-3;col<=3;col++){
      if(!row||!col||Math.max(Math.abs(row),Math.abs(col))<2)continue;
      const X=cx+col*535,Y=cy+row*632;
      put(['home','home','shop','depot','spruce'][Math.floor(r()*5)],X,Y);
      put('prop42',X+180,Y+117);
      if(r()<.3)put('ammo',X,Y+183);
    }
    for(let j=0;j<20;j++){
      const a=r()*Math.PI*2,d=2150+r()*3300;
      put('spruce',cx+Math.cos(a)*d,cy+Math.sin(a)*d);
    }
  });
  return Layout.read(map);
}
