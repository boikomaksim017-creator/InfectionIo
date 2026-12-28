import { COOP } from './coop.js';

// Stable wire IDs. A costume carries no gameplay properties.
export const skins=[
  ['Классика','#e6e9df','#fffefa'],
  ['Курьер','#ffe0aa','#ff9236'],
  ['Медик','#ffd8cf','#fff9e3'],
  ['Дозор','#c0e0ff','#5095e8'],
  ['Химзащита','#ffef95','#ffcc1a'],
  ['Разведчик','#cae7bc','#7ab268'],
  ['Механик','#ffcdac','#dc5943'],
  ['Призрак','#dad5fa','#7668c7'],
  ['Пожарный','#ffd4c7','#fa4930'],
  ['Пилот','#beeae8','#3abdbb'],
  ['Киберпанк','#f5ccec','#e451a9'],
  ['Север','#cde7f7','#ecf6ff']
];
export function skinId(value){
  return Number.isInteger(value)&&value>=0&&value<skins.length?value:0;
}
export function nickname(value){
  return (typeof value==='string'?value:'').slice(0,64).normalize('NFKC').replace(/[^\p{L}\p{N} _-]/gu,'')
    .trim().replace(/ +/g,' ').slice(0,COOP.nickLength).trim();
}
