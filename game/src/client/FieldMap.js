import { GAME,REGION,sector } from '../config/rules.js';
import { LIFE } from '../config/survival.js';
import { clamp,dist } from '../core/math.js';
import { mapView,mapPoint,drawAtlas } from '../render/FieldMap.js';
import { savedTime } from './SaveSlot.js';
import { $ } from '../editor/Palette.js';

const metres=(p,q)=>Math.round(dist(p,q)/REGION.metre)+' м';
export class FieldMap {
  constructor(field){
    this.field=field;this.box=$('#lifeAtlas');this.canvas=$('#atlasCanvas');
    this.button=k=>this.box.querySelector('[data-map="'+k+'"]');
    this.box.onclick=e=>{
      const op=e.target.closest('button')?.dataset.map;
      if(op)this.select(op);
    };
    const c=this.canvas;
    c.onpointerdown=e=>{
      if(this.gesture||e.button!==0)return;
      e.preventDefault();c.setPointerCapture(e.pointerId);
      this.gesture={id:e.pointerId,x:e.clientX,y:e.clientY,view:this.view};
    };
    c.onpointermove=e=>{
      const a=this.gesture;
      if(!a||e.pointerId!==a.id)return;
      const dx=e.clientX-a.x,dy=e.clientY-a.y;
      if(Math.hypot(dx,dy)<6&&!a.moved)return;
      a.moved=true;
      const n=a.view.span/c.getBoundingClientRect().width;
      this.center={x:a.view.x+a.view.span/2-dx*n,y:a.view.y+a.view.span/2-dy*n};
      this.paint();
    };
    c.onpointercancel=c.onlostpointercapture=e=>{if(this.gesture?.id===e.pointerId)this.gesture=null};
    c.onpointerup=e=>{
      const a=this.gesture;if(!a||e.pointerId!==a.id)return;
      this.gesture=null;
      if(a.moved)return;
      const b=c.getBoundingClientRect();
      this.pick=mapPoint(this.view,(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height,this.width);
      this.paint();
    };
  }
  open(g){
    this.width=g.arena.width;this.pick=this.gesture=null;this.zoom=1;
    this.center={x:g.p.x,y:g.p.y};this.last='';this.savedUntil=0;
  }
  select(op){
    const f=this.field,s=f.app.session,g=s.frame(),p=g.p;
    if(op==='in'||op==='out'){
      this.center=this.pick||this.center;
      this.zoom=clamp(this.zoom*(op==='in'?2:.5),1,256);
    }
    if(op==='world'){this.zoom=1;this.center={x:p.x,y:p.y};this.pick=null}
    if(op==='me'){this.center={x:p.x,y:p.y};this.zoom=64;this.pick=null}
    if(op==='save'&&!s.remote){this.savedUntil=f.save()?performance.now()+2200:0}
    if(op==='guide'&&p.basePin){f.select('track.base');return}
    if(op==='here'||op==='mark'&&this.pick){
      const task=op==='here'?'pin':'pin.'+this.pick.x+'.'+this.pick.y;
      this.pick=null;
      if(op==='here')this.center={x:p.x,y:p.y};
      f.select(task);
    }
    if(op==='remove'){this.pick=null;f.select('unpin')}
    this.paint();
  }
  paint(g=this.field.app.session.frame()){
    const s=this.field.app.session,p=g.p,b=p.basePin,q=this.pick;
    this.view=mapView(this.width,this.center,this.zoom);
    const v=this.view;
    const mark=q?sector(q.x,q.y)+' · '+metres(p,q):'Коснись карты для выбора точки';
    const base=b?'База '+sector(b.x,b.y)+' · '+metres(p,b):'База не отмечена';
    const guide=$('#atlasReadout');
    const readout='Ты в '+sector(p.x,p.y)+'   ·   '+base+'\n'+(q?'Выбрано '+mark:mark);
    if(guide.textContent!==readout)guide.textContent=readout;
    this.button('in').disabled=this.zoom===256;
    this.button('out').disabled=this.zoom===1;
    this.button('mark').disabled=!q;
    $('#atlasHome').hidden=!b;
    this.button('save').hidden=s.remote;
    const time=savedTime(s.savedAt),status=$('#saveStatus');
    const note=s.remote?(g.survival.savedTick!=null?'Мир '+s.code+' · Сервер сохранил день '+(1+Math.floor(g.survival.savedTick/(GAME.hz*LIFE.day))):
      s.region?'Автосохранение мира '+s.code:'Мир '+s.code+' · До остановки сервера'):
      this.field.storageError?'Не удалось сохранить. Проверь хранилище браузера.':
      performance.now()<this.savedUntil?'Сохранено в '+time:time?'Последняя запись · '+time:'Автосохранение каждые '+LIFE.saveSeconds+' с';
    if(note!==status.textContent)status.textContent=note;
    const key=[v.x,v.y,v.span,q?.x,q?.y,b?.x,b?.y,Math.round(p.x*512/v.span),Math.round(p.y*512/v.span),
      p.guide,g.survival.to?.x,g.survival.to?.y,g.survival.blocks.length].join('/');
    if(this.last!==key){drawAtlas(this.canvas,g,v,q);this.last=key}
  }
}
