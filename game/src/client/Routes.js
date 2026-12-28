import { places,floors } from '../config/places.js';
import { sprite } from '../render/iso/Pack.js';
import { $ } from '../editor/Palette.js';

function postcard(p,index){
  const pic=document.createElement('canvas');
  pic.width=600;pic.height=284;pic.setAttribute('aria-hidden','true');
  const c=pic.getContext('2d');
  c.fillStyle=p.tint;c.fillRect(0,0,600,284);
  c.save();c.translate(300,85);c.transform(.86,.43,-.86,.43,0,0);
  c.fillStyle=c.createPattern(sprite('biomes',floors.indexOf(p.floor)+6).img,'repeat');
  c.fillRect(-142,-142,800,800);c.lineWidth=5;c.strokeStyle='#283e39';c.strokeRect(-142,-142,800,800);c.restore();
  const frames=[
    [[268,178,.80],[464,212,.73],[110,197,.84]],
    [[213,157,.95],[401,209,.78],[81,214,1]],
    [[278,157,1.22],[88,208,1.15],[468,213,1.02]],
    [[292,181,1.24],[479,217,1.24],[112,210,.91]],
    [[265,171,1.02],[103,215,1.2],[482,188,1.14]],
    [[209,188,.95],[438,183,.92],[96,228,.97]]
  ];
  const entries=p.kit.map(([key],j)=>({key,point:frames[index][j],n:(index*3+j)%8}));
  for(const {key,point:[x,y,k],n} of entries.sort((a,b)=>a.point[1]-b.point[1])){
    const {img,width,height,foot}=sprite(key,n);
    c.drawImage(img,x-width*k/2,y-foot*k,width*k,height*k);
  }
  return pic;
}
export function browse(app){
  const dialog=$('#routes'),list=$('#itinerary'),current=$('#mapSelect').value;
  const choose=id=>{
    dialog.close();app.menu(id);$('#browse').focus();
  };
  $('#cityMap').onclick=()=>choose('');
  $('#closeMap').onclick=()=>dialog.close();
  if(!list.children.length)places.forEach((p,i)=>{
    const card=document.createElement('button'),title=document.createElement('strong');
    card.dataset.map=p.id;
    title.textContent=p.name;
    const size=document.createElement('small');size.textContent=p.size+' × '+p.size;
    const description=document.createElement('span');description.textContent=p.tip;
    card.append(postcard(p,i),size,title,description);
    card.onclick=()=>choose(p.id);
    list.append(card);
  });
  for(const button of list.children)button.setAttribute('aria-pressed',String(button.dataset.map===current));
  dialog.showModal();
}
