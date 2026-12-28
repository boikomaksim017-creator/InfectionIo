import { WORLD } from '../config/rules.js';
import { place } from '../config/places.js';
import { Layout,stockCity,dimensions,placement } from './layout.js';
import { variation } from '../core/math.js';

// All public rooms are built from these plans on the server. No client layout
// or client seed is accepted in quick play.
export function expedition(id){
  if(id===''||id===undefined)return stockCity;
  const zone=place(id);
  if(!zone)throw Error('Неизвестная локация');
  const map=Layout.empty(zone.size);
  map.name=zone.name;map.tiles.fill('road');
  const {width,height}=dimensions(zone.size),cx=width/2,cy=height/2;
  const cols=width/WORLD.cell,rows=height/WORLD.cell;
  const rng=variation(71227+id.charCodeAt(1)*266+id.length);
  const [big,small,special]=zone.kit.map(k=>k[0]);
  const put=(t,x,y,turn=0,scale=1)=>{
    const item={t,x:Math.round(cx+x),y:Math.round(cy+y),turn,scale};
    if(placement(map,item))return false;
    map.items.push(item);return true;
  };
  function ground(x,y){
    const u=Math.abs(x),v=Math.abs(y),r=Math.hypot(x,y*1.25);
    switch(id){
      case 'port':
        if(v>1050||u>1890||v>700&&Math.abs(u-1050)<210)return 'water';
        return u<90||v<90||Math.abs(u-1470)<80?'road':'pier';
      case 'rail':
        return v<70||Math.abs(v-420)<70?'rails':u>1180?'grass':'road';
      case 'polar':
        if(Math.abs(y-310*Math.sin(x/370))<92&&u>340)return 'water';
        return Math.abs(v-u*.52)<58?'road':'snow';
      case 'canyon':
        return Math.abs(x%920-195*Math.cos(y/210))<130||v<84?'sand':'clay';
      case 'garden':
        if(Math.abs(r-640)<80||u<73||v<75)return 'pier';
        return r<180?'mosaic':Math.abs(u-1030)<95&&v>330?'water':'moss';
      case 'fair':
        return r<350||Math.abs(r-770)<145||u<105||v<100?'mosaic':'grass';
    }
  }
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const t=ground((i+.5)*WORLD.cell-cx,(j+.5)*WORLD.cell-cy);
    if(t!=='road')map.ground[j*cols+i]=t;
  }
  const mirror=[-1,1];
  // Each plan leaves a route around the outside. All placements, including
  // decorative details, respect the editor's spacing and collision rules.
  if(id==='port'){
    put(big,-340,5);put(special,380,-170);
    for(const a of mirror){
      for(const b of mirror){
        put(big,a*1650,b*920);
        put(special,a*760,b*810);
        for(let lane=0;lane<4;lane++){
          const x=a*(230+lane*340);
          put(small,x,b*(lane%2?470:330),lane%2);
          if(lane!==1)put(small,x,b*590);
        }
        put('depot',a*1650,b*438);
        put('car1',a*925,b*116);
        put('barricade',a*552,b*85,1);
      }
    }
  }else if(id==='rail'){
    for(const a of mirror){
      put(big,a*390,0);put(small,a*740,0);put(special,a*160,-a*122);
      put('shop',a*940,-a*240);put('barricade',a*1060,a*55,1);
      for(const j of [-3,-2,-1,0,1,2,3]){
        if(j===a||j===-2*a)continue;
        put(j===-a?big:small,j*330,a*420);
      }
      put('depot',a*480,a*665,0,.75);put('car2',-a*450,a*650);
      put(special,a*1140,a*495);put(special,-a*710,a*315);
      put('barricade',a*240,a*219);
    }
  }else if(id==='polar'){
    put(special,-335,20);put(big,240,-233);put(small,260,150);
    for(const a of mirror)for(const b of mirror){
      const x=a*(a===b?1310:1000),y=b*647;
      put(big,x,y,0,1.25);put(big,x+a*338,y);
      put(special,x-a*263,y+b*160);put('barricade',x,y-b*221);
      put('car2',a*710,b*195);put('fence',a*450,b*480,1);
      for(let j=0;j<7;j++)put(small,a*(260+j*220),b*(870+106*Math.sin(j*1.83)),0,j%2?1:1.25);
      put(small,a*1780,b*250);put(small,a*1655,b*132);
    }
  }else if(id==='canyon'){
    put(special,-290,-130);put(special,320,350);
    for(const a of mirror)for(const b of mirror){
      for(let j=0;j<5;j++){
        const y=b*(210+j*192),shift=Math.cos(y/210)*186;
        for(const x of [425,1390])if((j+(a===b?1:0)+(x===425?1:0))%4!==0)
          put(big,a*x+shift,y,0,j%2?1:.75);
      }
      put(special,a*985,b*747);put('car1',a*1050,b*138);
      put('barricade',a*735,b*352,1);
      for(let j=0;j<6;j++)put(small,a*(160+rng()*1680),b*(100+rng()*930),0,j%2?1:1.25);
    }
    put(small,200,-50);
  }else if(id==='garden'){
    for(const a of mirror)for(const b of mirror){
      put(big,a*380,b*249,a===b?1:0);
      put(big,a*873,b*464,0,1.25);
      put(special,a*183,b*160);put(special,a*660,b*450);
      put('fence',a*920,b*150);put('barricade',a*598,b*140,1);
      for(const x of [250,460,655,1030])put(small,a*x,b*(562+x%96));
      for(const y of [145,365,550])put(small,a*1190,b*y);
    }
  }else{
    put(big,-334,55);put(big,955,-212);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      put(i%2?small:special,537*Math.cos(a),420*Math.sin(a));
      if(i%3===0)put('barricade',283*Math.cos(a),216*Math.sin(a),i%2);
    }
    for(const a of mirror)for(const b of mirror){
      put(small,a*1090,b*535,0,1.25);
      put(special,a*757,b*598);
      put('fence',a*845,b*53,1);put(special,a*224,b*106);
      put('fountain',a*1143,b*182);
    }
  }
  // Deterministic nearby fallback for equipment if a footprint blocks a slot.
  function supply(t,x,y){
    for(let j=0;j<180;j++){
      const radius=32*Math.sqrt(j),angle=j*2.39996;
      if(put(t,x+Math.cos(angle)*radius,y+Math.sin(angle)*radius))return;
    }
    throw Error('Нет места для '+t);
  }
  // Three extra pickups per district, independent of the existing starting kit.
  const extras={port:[14,17,19],rail:[15,20,22],polar:[16,23,21],canyon:[18,24,25],garden:[19,26,17],fair:[20,23,14]}[id];
  const first={port:1,rail:4,polar:3,canyon:2,garden:8,fair:5}[id];
  supply('gun'+first,-94,32);supply('ammo',103,-65);supply('armor',25,115);
  for(const a of mirror){
    supply('nest',a*(cx-155),0);supply('nest',0,a*(cy-118));
    for(const b of mirror){
      supply('nest',a*(cx-186),b*(cy-148));
      supply('med',a*cx*.67,b*cy*.45);
      supply('ammo',a*cx*.38,b*cy*.6);
      supply(a===b?'armor':'energy',a*cx*.45,b*cy*.23);
      supply('barrel',a*cx*.42,b*cy*.37);
      supply('barrel',a*cx*.62,b*cy*.71);
      supply('gun'+(a===b?a<0?6:9:a<0?12:7),a*cx*.74,b*cy*.76);
      supply('gun'+(a===b?2:1),a*cx*.17,b*cy*.42);
      for(let j=0;j<18;j++){
        const x=a*rng()*(cx-80),y=b*rng()*(cy-80);
        if(ground(x,y)==='water')continue;
        put(j%6===0?'lamp':j%4===0?'prop38':id==='polar'||id==='rail'||id==='port'?'prop41':'prop40',x,y);
      }
    }
  }
  extras.forEach((gun,i)=>supply('gun'+gun,[-.27,.3,.05][i]*cx,[.16,-.18,.56][i]*cy));
  return Layout.read(map);
}
