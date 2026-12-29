import { LIFE,STRUCTURES,loadout } from '../config/survival.js';
import { guns } from '../config/weapons.js';
import { juggernaut } from '../config/classes.js';

function equip(p,index){
  if(p.slot===index)return;
  const slots=loadout(p),next=index?slots[index-1]:null;
  if(index)slots[index-1]=null;
  p.arms=slots;p.slot=index;p.heldId=next?.uid||0;
  p.gun=next?.gun||0;p.ammo=next?.ammo||0;p.load=next?.load||0;
  p.wait=Math.max(p.wait||0,LIFE.drawTime);
  p.spin=p.reload=p.kick=p.slow=p.wind=p.rotor=0;
}
function remove(p,at){
  if(p.slot===at+1)equip(p,0);
  p.arms[at]=null;
}
export class Armory {
  constructor(world,serial=0){this.world=world;this.serial=serial}
  enter(p){
    p.arms??=Array(LIFE.weaponSlots).fill(null);
    if(p.gun&&!juggernaut(p)){
      p.slot||=1;
      p.heldId||=++this.serial;
    }else{p.slot=0;p.heldId=0}
  }
  collect(p,item){
    if(juggernaut(p)||!p.hp)return 'Секиру нельзя сменить';
    const loot=this.world.g.loot,at=loot.indexOf(item),i=loadout(p).indexOf(null);
    if(at<0)return 'Оружие уже подобрали';
    if(i<0)return 'Все слоты заняты · I открыть рюкзак';
    const {gun,ammo,load=0}=item;
    loot.splice(at,1);
    p.arms[i]={uid:++this.serial,gun,ammo,load};
    if(!p.slot)equip(p,i+1);
    return guns[gun].name+' · слот '+(i+2);
  }
  action(p,op,uid,target){
    if(juggernaut(p))return 'Джаггернаут использует секиру';
    if(op==='equip'&&!uid){equip(p,0);return 'Пистолет'}
    const slots=loadout(p),i=slots.findIndex(a=>a&&a.uid===uid);
    if(op==='draw'||op==='stash'){
      const b=this.world.nearBlock(p);
      if(!b?.store||b.id!==target)return 'Подойди к выбранному хранилищу';
      const def=STRUCTURES[b.kind];
      if(op==='draw'){
        // Match a unique item, never a shifting array index from the client.
        const j=b.rack.findIndex(a=>a.uid===uid),to=slots.indexOf(null);
        if(j<0)return 'Оружие уже забрали';
        if(to<0)return 'Нет места для оружия';
        p.arms[to]=b.rack.splice(j,1)[0];
        return guns[p.arms[to].gun].name+' · слот '+(to+2);
      }
      if(i<0)return 'Оружие уже перемещено';
      if(b.rack.length>=def.rack)return 'В хранилище нет места для оружия';
      remove(p,i);b.rack.push(slots[i]);
      return def.label+' · '+guns[slots[i].gun].name;
    }
    if(i<0)return 'Нет такого оружия';
    if(op==='move'){
      // The active gun's reserved entry is null. Move its slot without re-equipping.
      const j=target-1;
      [p.arms[i],p.arms[j]]=[p.arms[j],p.arms[i]];
      if(p.slot===i+1)p.slot=target;
      else if(p.slot===target)p.slot=i+1;
      return guns[slots[i].gun].name+' · слот '+(target+1);
    }
    if(op==='equip'){equip(p,i+1);return guns[p.gun].name}
    const {gun,ammo,load}=slots[i];
    remove(p,i);
    this.world.g.loot.push({x:p.x,y:p.y,gun,ammo,load});
    return 'На земле · '+guns[gun].name;
  }
  recover(p,bag){
    if(juggernaut(p)||!bag.arms?.length)return 0;
    let n=0;
    for(const [i,item] of loadout(p).entries()){
      if(item||!bag.arms.length)continue;
      p.arms[i]=bag.arms.shift();n++;
    }
    return n;
  }
}
