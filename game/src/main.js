import { replay } from './client/Replay.js';
import { gallery } from './render/iso/Gallery.js';
import { GameApp } from './client/GameApp.js';
const sheet=new Image();
sheet.onload=()=>{
  if(new URLSearchParams(location.search).has('finishers'))return replay(sheet);
  if(new URLSearchParams(location.search).has('atlas'))return gallery();
  new GameApp(document.querySelector('main > canvas'),sheet)};
sheet.onerror=()=>document.querySelector('#result').textContent='Не удалось загрузить текстуры игры';
sheet.src='{{ATLAS}}';
