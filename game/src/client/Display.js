import { $ } from '../editor/Palette.js';

export class Display {
  constructor(app){
    this.app=app;
    this.button=$('#expand');
    this.menu=$('#fullMenu');
    this.button.onclick=this.menu.onclick=e=>{e.currentTarget.blur();this.toggle()};
    const changed=()=>{
      this.update();
      if(app.mode==='play'){app.clearInput();app.controls.show()}
    };
    document.onfullscreenchange=changed;
    document.onwebkitfullscreenchange=changed;
    this.update();
  }
  get active(){return !!(document.fullscreenElement||document.webkitFullscreenElement)}
  update(){
    const label=this.active?'Выйти из полного экрана':'На весь экран';
    this.menu.textContent=label;
    this.button.title=label+' (F)';
    this.button.setAttribute('aria-label',label);
    this.button.setAttribute('aria-pressed',String(this.active));
  }
  async toggle(){
    if(this.busy)return;
    const root=document.documentElement;
    const notice=$('#displayNotice');
    this.busy=true;
    notice.hidden=true;
    try{
      if(this.active)await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
      else if(root.requestFullscreen)await root.requestFullscreen({navigationUI:'hide'});
      else await root.webkitRequestFullscreen();
      this.update();
    }catch{
      notice.textContent=window.top!==window?'Открой игру в отдельной вкладке для полного экрана':'Полный экран недоступен в этом браузере';
      notice.hidden=false;
      clearTimeout(this.timer);
      this.timer=setTimeout(()=>notice.hidden=true,3600);
    }finally{this.busy=false}
  }
}
