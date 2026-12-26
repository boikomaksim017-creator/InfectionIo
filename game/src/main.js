import { GameApp } from './client/GameApp.js';
const sheet=new Image();
sheet.onload=()=>{new GameApp(document.querySelector('main > canvas'),sheet)};
sheet.onerror=()=>document.querySelector('#result').textContent='Не удалось загрузить текстуры игры';
sheet.src='{{ATLAS}}';
