import { heavySkin } from './skins.js';
import { GAME,HEAVY } from './rules.js';

export function juggernaut(p){return !!heavySkin(p?.skin)}
export function maxHealth(p){return juggernaut(p)?HEAVY.hp:GAME.health}
export function extraRadius(p){return juggernaut(p)?HEAVY.extraRadius:0}
export function startKit(p){
  p.hp=maxHealth(p);
  p.gun=juggernaut(p)?HEAVY.axe:0;
  p.ammo=0;
  p.wind=0;
}
