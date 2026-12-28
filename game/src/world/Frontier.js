import { LAND,DESTINATIONS } from '../config/survival.js';
import { REGION } from '../config/rules.js';
import { variation } from '../core/math.js';

// Local geometry only. The site codes and positions are part of the survival
// layer, leaving the editable highlands layout and its object indices intact.
export function stockade(site){
  const list=[];
  const piece=(type,x,y,w,h)=>{
    list.push({x:site.x+x,y:site.y+y,w,h,id:-10000-site.id*32-list.length,
      t:'wall',feature:type,site:site.id,theme:site.kind,open:type==='entry'&&!!site.open});
  };
  for(const s of [-1,1]){
    piece('fence',s*440,0,14,316);
    piece('fence',s*277,330,177,14);
    piece('fence',s*277,-330,177,14);
    piece('post',s*386,-262,39,42);
  }
  piece('entry',0,330,100,14);
  piece('station',-252,-120,118,74);
  piece('stack',258,95,90,48);
  piece('stack',-288,168,62,46);
  return list;
}
export function localNature(row){
  const [id,x,y,ore,hits,empty]=row;
  const w=ore?29:19;
  return {x,y,id,w,h:ore?21:w,t:'wall',kind:ore?'stone':'wood',hits,empty:!!empty};
}
export function fieldWalls(arena,field){
  const walls=[];
  const cut=new Set(field.cut);
  for(const o of arena.objects)if(o.t==='spruce')o.felled=cut.has(o.id);
  for(const row of field.nature)if(row[0]<0&&!row[5])walls.push(localNature(row));
  for(const site of field.sites)walls.push(...stockade(site));
  arena.wild=walls;
}
// Stable names for resources and locations allow sparse saves on a 64 km² map.
export function districts(arena,avoid){
  const out=[],d=REGION.district,n=arena.layout.size;
  const kinds=Object.keys(DESTINATIONS),rng=variation(622137);
  const add=(kind,x,y,id)=>{
    x=Math.round(x);y=Math.round(y);
    if(x<900||y<900||x>arena.width-900||y>arena.height-900)return false;
    const tag=arena.layout.tiles[Math.floor(x/d)+Math.floor(y/d)*n];
    if(tag==='water'||tag==='block')return false;
    if(out.some(a=>Math.abs(a.x-x)<1850&&Math.abs(a.y-y)<1850))return false;
    if(avoid.some(o=>Math.abs(o.x-x)<LAND.footprint+(o.w||0)&&Math.abs(o.y-y)<LAND.footprint+(o.h||0)))return false;
    out.push({kind,x,y,id});
    return true;
  };
  const {x,y}=arena.start;
  for(const [i,[dx,dy]] of [[1,0],[0,-1],[-1,0],[0,1]].entries()){
    for(let j=0;j<90;j++){
      const r=3040+Math.floor(j/6)*275,v=j%6===0?0:((j%6)%2?-1:1)*Math.ceil((j%6)/2)*565;
      if(add(kinds[i],x+dx*r-dy*v,y+dy*r+dx*v,i+1))break;
    }
  }
  for(let j=0;j<n;j+=LAND.siteStep)for(let i=0;i<n;i+=LAND.siteStep){
    const u=(i+1.5+(rng()-.5)*1.6)*d,v=(j+1.5+(rng()-.5)*1.6)*d;
    if(Math.hypot(u-x,v-y)<5800)continue;
    add(kinds[(i/LAND.siteStep+2*j/LAND.siteStep)%4],u,v,10+j*n+i);
  }
  return out;
}
export function wildPatch(arena,i,j,posts,reject){
  const k=LAND.patch,n=arena.layout.size,d=REGION.district;
  const x=i*k,y=j*k,tag=arena.layout.tiles[Math.floor(y/d)*n+Math.floor(x/d)];
  if(tag==='water'||x<0||y<0||x>=arena.width||y>=arena.height)return [];
  const seed=j*1024+i,rng=variation(Math.imul(seed+31,9778113));
  const list=[],town=tag==='block',count=town?9:tag==='moss'?23:tag==='road'?12:16;
  const {x:cx,y:cy}=arena.start;
  const add=(u,v,stone,index)=>{
    const a=localNature([-500000-seed*64-index,Math.round(u),Math.round(v),+stone,0,0]);
    if(list.some(q=>Math.hypot(q.x-u,q.y-v)<145)||posts.some(p=>Math.abs(p.x-u)<545&&Math.abs(p.y-v)<438)||
      reject(a)||Math.hypot(u-cx,v-cy)<335||Math.hypot(u-cx,v-cy-LAND.clearing)<510)return;
    list.push(a);
  };
  if(cx>=x&&cx<x+k&&cy>=y&&cy<y+k){
    add(cx-385,cy-28,false,51);add(cx+32,cy-427,true,52);
    add(cx+74,cy+452,false,53);add(cx+451,cy+50,true,54);
  }
  for(let a=0;a<count;a++){
    const u=x+85+rng()*(k-170),v=y+85+rng()*(k-170),stone=rng()<(tag==='clay'||tag==='sand'?.64:.37);
    if((town||tag==='road')&&(Math.abs(u%d-d/2)<162||Math.abs(v%d-d/2)<162))continue;
    add(u,v,stone,a);
  }
  return list;
}
