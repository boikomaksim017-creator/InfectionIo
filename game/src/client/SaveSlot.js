import { GAME } from '../config/rules.js';
import { LIFE } from '../config/survival.js';

const slot='infection-long-v1';
export function savedTime(at){
  if(!Number.isFinite(at))return '';
  return new Date(at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
}
export function readProgress(){
  const raw=localStorage.getItem(slot);
  if(raw==null)return null;
  let saved;
  try{saved=JSON.parse(raw)}catch{}
  if(!saved?.world||!saved?.hero?.bag||!Number.isFinite(saved.world.tick))
    throw Error('Не удалось прочитать сохранение. Данные не изменены.');
  return saved;
}
export function progressSummary(saved){
  if(!saved)return 'Автосохранение в этом браузере каждые '+LIFE.saveSeconds+' с.';
  const day=1+Math.floor(saved.world.tick/(GAME.hz*LIFE.day));
  const when=Number.isFinite(saved.at)?' · '+new Date(saved.at).toLocaleDateString('ru-RU')+' '+savedTime(saved.at):'';
  return 'День '+day+' · Построек '+saved.world.blocks.length+when;
}
export function writeProgress(s){
  const g=s.match;
  const at=Date.now();
  // Timestamp and all gameplay data commit together or the previous slot stays intact.
  localStorage.setItem(slot,JSON.stringify({world:g.survival.save(),hero:g.p,at}));
  s.savedAt=at;
}
