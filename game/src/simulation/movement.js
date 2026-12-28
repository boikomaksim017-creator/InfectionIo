import { GAME } from '../config/rules.js';
import { guns } from '../config/weapons.js';

// The server and client replay must use the same stride, even for an old
// snapshot where the pistol inherited a heavy weapon's slowdown timer.
export function movementFactor(p,{dx,dy},dt){
  const mobility=p.slow>0?(guns[p.lastShot]?.mobility??1):1;
  return GAME.speed*(p.energy>0?GAME.boost:1)*mobility*dt/Math.max(1,Math.hypot(dx,dy));
}
