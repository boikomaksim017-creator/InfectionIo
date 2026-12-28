import { $ } from '../editor/Palette.js';
import { FEEL } from '../config/feedback.js';

export class Preferences {
  constructor(){
    const reduced=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.slow=0;this.nextPulse=0;
    this.vibrator=typeof globalThis.navigator?.vibrate==='function';
    $('#hapticRow').hidden=!this.vibrator;
    for(const [key,initial] of [['iso',true],['shake',!reduced],['vibration',false],['reduced',reduced],['showPerf',false]]){
      const input=$('#'+key),name='infection-'+key;
      this[key]=initial;
      try{
        const saved=localStorage.getItem(name);
        if(saved!==null)this[key]=saved==='1';
      }catch{}
      input.checked=this[key];
      input.onchange=()=>{
        this[key]=input.checked;
        try{localStorage.setItem(name,input.checked?'1':'0')}catch{}
        if(key==='vibration')this.pulse(input.checked?18:0);
      };
    }
  }
  get light(){return this.reduced||this.slow>=FEEL.slowLimit}
  sample(dt){
    if(dt<=0||dt>.25)return;
    this.slow=Math.min(FEEL.slowLimit*2,Math.max(0,this.slow+(dt>FEEL.slowFrame?1:-.2)));
  }
  pulse(ms){
    if(!this.vibrator||document.hidden||ms&&(!this.vibration||performance.now()<this.nextPulse))return;
    this.nextPulse=performance.now()+FEEL.pulseMs;
    try{navigator.vibrate(ms)}catch{}
  }
}
