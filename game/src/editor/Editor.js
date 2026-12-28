import { Painter } from '../render/Painter.js';
import { MapDocument } from './Document.js';
import { $,pressed,groups,thumbnail,label,addIcons } from './Palette.js';
import { WORLD,GAME,SURFACES,EDITOR } from '../config/rules.js';
import { clamp,dist } from '../core/math.js';
import { Layout,stockCity,catalog,canTransform,district,dimensions,footprint,placement } from '../world/layout.js';

export class Editor {
  constructor(app,sheet,store){
    this.app=app;this.store=store;this.sheet=sheet;
    this.canvas=$('#plan');this.r=new Painter(this.canvas,sheet);
    this.snap=true;this.radius=0;this.space=false;
    this.thumbs=new Map();
    addIcons();this.bind();this.bindBoard();
  }
  get map(){return this.doc.map}
  get dims(){return dimensions(this.map.size)}
  get brush(){return Object.hasOwn(SURFACES,this.tool)}
  open(id,blank=false){
    if(blank)id=this.store.add(Layout.empty());
    const same=id&&this.id===id&&this.store.maps.has(id);
    this.source=id;this.id=this.store.maps.has(id)?id:'';
    if(!same){
      const layout=id?this.store.get(id):{...stockCity,name:'Мой город'};
      this.doc=new MapDocument(layout,m=>this.changed(m));
      this.camera={x:0,y:0,zoom:1};
      this.group='Город';this.tool=blank?'home':'move';
      this.turn=0;this.scale=1;
    }
    if(!same)$('#waveTest').value=1;
    this.space=false;this.drag=this.cursor=this.selected=null;
    this.message='';this.app.mode='editor';this.app.clearInput();
    $('section').hidden=true;$('#editor').hidden=false;
    this.status();this.refresh();this.palette();this.paint();
  }
  changed(map){
    if(!this.id){
      this.id=this.store.add(map);
      this.doc.map=this.store.get(this.id);
    }else this.store.update(this.id,map);
    this.status();this.refresh();this.paint();
  }
  status(){
    $('#saved').textContent=!this.id?'Копия '+(this.source?this.map.name:'Stick City'):this.store.ok?'✓  Сохранено':'Скачайте копию';
    $('#saved').classList.toggle('warn',!this.store.ok);
  }
  refresh(){
    if(document.activeElement!==$('#mapName'))$('#mapName').value=this.map.name;
    $('#size').value=this.map.size;
    for(const key of Object.keys(this.map.settings))$(key==='count'?'#population':'#'+key).value=this.map.settings[key];
    $('#bossEvery').max=this.map.settings.waves;
    $('#bossHp').disabled=!this.map.settings.bossEvery;
    $('#waveTest').max=this.map.settings.waves;
    $('#waveTest').value=clamp(Number($('#waveTest').value)||1,1,this.map.settings.waves);
  }
  choose(tool){
    this.tool=tool;this.message='';this.selected=this.drag=this.cursor=null;
    this.turn=0;this.scale=1;this.palette();this.paint();
  }
  palette(){
    const tabs=$('#groups'),list=$('#palette');
    tabs.replaceChildren();list.replaceChildren();
    for(const key of Object.keys(groups)){
      const b=document.createElement('button');b.textContent=key;
      pressed(b,this.group===key);
      b.onclick=()=>{this.group=key;this.choose(groups[key][0]||'move')};
      tabs.append(b);
    }
    $('#matchOptions').hidden=this.group!=='Матч';
    list.hidden=this.group==='Матч';
    $('#brushOptions').hidden=this.group!=='Кисть';
    for(const t of groups[this.group]){
      if(t==='tile-block'){
        const divider=document.createElement('div');divider.className='divider';divider.textContent='Квартал целиком';
        list.append(divider);
      }
      const b=document.createElement('button');
      if(!this.thumbs.has(t))this.thumbs.set(t,thumbnail(t,this.sheet));
      b.title={barricade:'Подойдите вплотную, чтобы стрелять поверх мешков',nest:'Точка появления зомби',fence:'Разрушаемый забор',crate:'Разрушаемый ящик'}[t]||catalog[t]?.title||label(t);
      b.append(this.thumbs.get(t),label(t));pressed(b,t===this.tool);
      b.onclick=()=>this.choose(t);list.append(b);
    }
    pressed($('#moveTool'),this.tool==='move');pressed($('#eraseTool'),this.tool==='erase');
  }
  warn(message){
    clearTimeout(this.timer);this.message=message;
    this.timer=setTimeout(()=>{this.message='';if(this.app.mode==='editor')this.paint()},EDITOR.messageMs);
    this.paint();
  }
  point(e){
    const b=this.canvas.getBoundingClientRect(),{x,y,zoom}=this.camera,{width,height}=this.dims;
    return {x:x+clamp((e.clientX-b.left)/b.width,0,.999999)*width/zoom,
      y:y+clamp((e.clientY-b.top)/b.height,0,.999999)*height/zoom};
  }
  hit(pos){
    if(!pos)return null;
    let picked=null,best=Infinity;
    for(const a of this.map.items){
      const {w,h}=footprint(a),min=EDITOR.hitTolerance/this.camera.zoom;
      const d=Math.max(Math.abs(pos.x-a.x)/Math.max(min,w),Math.abs(pos.y-a.y+(a.t==='lamp'?38:0))/Math.max(min,h));
      if(d<=1&&d<best){best=d;picked=a}
    }
    return picked;
  }
  preview(){
    const cursor=this.cursor,drag=this.drag;
    if(!cursor||drag?.pan)return;
    const from=drag?.obj||(this.tool==='start'?this.map.items.find(a=>a.t==='start'):null);
    if(!from&&!catalog[this.tool])return;
    const step=this.snap?WORLD.grid:1,round=v=>Math.round(v/step)*step;
    const obj={t:from?.t||this.tool,x:round(cursor.x-(drag?.dx||0)),y:round(cursor.y-(drag?.dy||0)),
      turn:from?.turn??this.turn,scale:from?.scale??this.scale};
    return {obj,from,error:placement(this.map,obj,from)};
  }
  transform(rotate){
    if(this.drag)return;
    const o=this.selected||this;
    if(!canTransform(this.selected?.t||this.tool))return;
    const turn=rotate?(o.turn+1)%4:o.turn;
    const scale=rotate?o.scale:WORLD.scales[(WORLD.scales.indexOf(o.scale)+1)%WORLD.scales.length];
    if(this.selected){
      const next={...o,turn,scale},error=this.doc.put(next,o);
      if(error)return this.warn(error);
      this.selected=next;
    }else{this.turn=turn;this.scale=scale}
    this.paint();
  }
  outline(a,color){
    const {w,h}=footprint(a);
    this.r.rect(a.x-w-10,a.y-h-10-(a.t==='lamp'?38:0),w*2+20,h*2+20,12,color+'20',color,9/this.camera.zoom);
  }
  paint(){
    const {canvas,r,map,camera,drag,cursor}=this,c=r.c;
    const {width,height}=this.dims,{x,y,zoom}=camera,k=canvas.width/width*zoom;
    const ghost=this.preview(),hover=!ghost&&!drag&&!this.brush&&!this.tool.startsWith('tile-')&&this.hit(cursor);
    c.save();c.scale(k,k);c.translate(-x,-y);
    r.view={x,y,w:width/zoom,h:height/zoom};
    r.ground(drag?.ground?{...map,ground:drag.ground}:map);
    if(this.snap){
      c.fillStyle='#344a3328';
      const gap=this.brush?WORLD.cell:zoom>=3?WORLD.grid:zoom>=2?40:100;
      for(let i=gap;i<width;i+=gap)for(let j=gap;j<height;j+=gap){
        if(r.inView(i,j,2))c.fillRect(i-1/k,j-1/k,2/k,2/k);
      }
    }
    for(const a of map.items){
      if(!r.inView(a.x,a.y,310))continue;
      if(a===ghost?.from)c.globalAlpha=.25;
      r.object(a);c.globalAlpha=1;
    }
    let hint=this.tool==='move'?'Выберите и перетащите объект':this.tool==='erase'?'Нажмите на объект для удаления':
      this.brush?'Ведите кисть по карте':this.tool.startsWith('tile-')?'Выберите квартал':
      this.tool==='start'?'Укажите место старта игрока':this.tool==='nest'?'Укажите точку появления орды':'ЛКМ — поставить объект';
    if(this.selected&&!ghost)this.outline(this.selected,'#1474f8');
    if(drag?.pan)hint='Перемещение по карте';
    else if(ghost){
      c.globalAlpha=.72;r.object(ghost.obj);c.globalAlpha=1;
      this.outline(ghost.obj,ghost.error?'#ea4436':'#148545');
      if(ghost.error)hint=ghost.error;
    }else if(cursor&&this.brush){
      const size=WORLD.cell*(1+2*this.radius);
      r.rect((Math.floor(cursor.x/WORLD.cell)-this.radius)*WORLD.cell,
        (Math.floor(cursor.y/WORLD.cell)-this.radius)*WORLD.cell,size,size,3,'#ffffff38','#19421d',3/k);
    }else if(cursor&&this.tool.startsWith('tile-')){
      const i=district(cursor.x,cursor.y,map.size);
      r.rect(i%map.size*WORLD.districtW+9,Math.floor(i/map.size)*WORLD.districtH+9,WORLD.districtW-18,WORLD.districtH-18,20,'#9ddd3624','#70a52d',10/zoom);
    }else if(hover){
      this.outline(hover,this.tool==='erase'?'#dc3f24':'#146def');
      hint=label(hover.t)+(this.tool==='erase'?'  ·  Удалить':'  ·  Перетащите для перемещения');
    }
    c.restore();
    canvas.style.cursor=drag?.pan||drag?.obj?'grabbing':this.tool==='move'?(hover||zoom>1?'grab':'default'):this.tool==='erase'?'pointer':'crosshair';
    $('#hint').textContent=this.message||hint;$('#hint').classList.toggle('error',!!(this.message||ghost?.error));
    $('#tip').textContent=zoom>1?'Пробел + мышь — сдвиг　·　ПКМ — удалить':'ПКМ — удалить　·　Колесо — масштаб';
    $('#count').textContent=map.items.length+' / '+WORLD.maxObjects;
    $('#minus').disabled=zoom<=EDITOR.minZoom;$('#plus').disabled=zoom>=EDITOR.maxZoom;$('#scale').textContent=Math.round(zoom*100)+'%';
    $('#undo').disabled=!this.doc.undo.length;$('#redo').disabled=!this.doc.redo.length;
    const adjustable=canTransform(this.selected?.t||this.tool);
    $('#rotate').disabled=$('#resize').disabled=!adjustable;
    $('#rotate').textContent='↻  '+90*(this.selected?.turn??this.turn)+'°';
    $('#resize').textContent='Размер '+Math.round((this.selected?.scale??this.scale)*100)+'%';
    pressed($('#grid'),this.snap);
  }
  bound(){
    const a=this.camera,{width,height}=this.dims;
    a.x=clamp(a.x,0,width-width/a.zoom);a.y=clamp(a.y,0,height-height/a.zoom);
  }
  zoom(z,pos){
    if(this.drag)return;
    const a=this.camera,{width,height}=this.dims,before=a.zoom;
    pos??={x:a.x+width/(2*before),y:a.y+height/(2*before)};
    a.zoom=clamp(z,EDITOR.minZoom,EDITOR.maxZoom);
    a.x=pos.x-(pos.x-a.x)*before/a.zoom;a.y=pos.y-(pos.y-a.y)*before/a.zoom;
    this.bound();this.cursor=null;this.paint();
  }
  bindBoard(){
    const el=this.canvas;
    el.oncontextmenu=e=>e.preventDefault();
    el.onwheel=e=>{e.preventDefault();this.zoom(this.camera.zoom*(e.deltaY>0?1/EDITOR.zoomStep:EDITOR.zoomStep),this.point(e))};
    el.onpointerleave=()=>{if(!this.drag){this.cursor=null;this.paint()}};
    el.onpointerdown=e=>{
      if(this.drag||!e.isPrimary)return;
      this.message='';const pos=this.cursor=this.point(e),a=this.hit(pos);
      const pan=this.space||e.button===1||this.tool==='move'&&!a&&e.button===0;
      if(pan&&this.camera.zoom===EDITOR.minZoom){this.selected=null;this.paint();return}
      if(pan||this.tool==='move'&&a&&e.button===0){
        el.setPointerCapture(e.pointerId);
        if(!pan)this.selected=a;
        this.drag=pan?{pan:true,anchor:pos}:{obj:a,dx:pos.x-a.x,dy:pos.y-a.y,anchor:pos};
      }else if(this.brush){
        el.setPointerCapture(e.pointerId);
        const ground={...this.map.ground},key=e.button===2?'clear':this.tool;
        this.drag={ground,key,anchor:pos};
        this.doc.stroke(ground,pos,pos,key,this.radius);
      }else if(e.button===2||this.tool==='erase'){
        if(!a)return;
        if(!this.doc.remove(a))return this.warn('Старт можно только переместить');
        this.selected=null;
      }else if(this.tool.startsWith('tile-')){
        const tiles=this.map.tiles.slice(),i=district(pos.x,pos.y,this.map.size);
        tiles[i]=this.tool.slice(5);this.doc.commit({tiles});
      }else{
        const g=this.preview();
        if(g.error)return this.warn(g.error);
        this.doc.put(g.obj,g.from);this.cursor=null;
      }
      this.paint();
    };
    el.onpointermove=e=>{
      if(!e.isPrimary)return;
      const point=this.cursor=this.point(e),d=this.drag;
      if(d?.pan){
        this.camera.x+=d.anchor.x-point.x;this.camera.y+=d.anchor.y-point.y;this.bound();
      }else if(d?.ground){
        this.doc.stroke(d.ground,d.anchor,point,d.key,this.radius);d.anchor=point;
      }
      if(!this.pending){
        this.pending=true;
        requestAnimationFrame(()=>{this.pending=false;if(this.app.mode==='editor')this.paint()});
      }
    };
    el.onpointerup=e=>{
      if(!this.drag||!e.isPrimary)return;
      const d=this.drag,point=this.cursor=this.point(e);
      if(d.ground){
        this.doc.stroke(d.ground,d.anchor,point,d.key,this.radius);this.doc.commit({ground:d.ground});
      }else if(d.obj&&dist(d.anchor,point)>EDITOR.clickTolerance){
        const g=this.preview();
        if(g.error)this.warn(g.error);
        else{this.doc.put(g.obj,g.from);this.selected=g.obj}
      }
      this.drag=this.cursor=null;this.paint();
    };
    el.onpointercancel=()=>{this.drag=this.cursor=null;this.paint()};
  }
  history(back){
    this.drag=this.cursor=this.selected=null;
    this.doc.history(back);this.bound();this.paint();
  }
  key(e){
    if(['INPUT','SELECT'].includes(e.target?.tagName)){
      if(e.code==='Escape'||e.code==='Enter')e.target.blur();
      return;
    }
    if(e.code==='Escape'){
      if(this.drag||this.selected||this.tool!=='move')this.choose('move');
      else this.app.menu(this.id||this.source);
    }else if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){
      e.preventDefault();this.history(e.code==='KeyZ'&&!e.shiftKey);
    }else if(e.code==='Space'){e.preventDefault();this.space=true}
    else if(!e.ctrlKey&&!e.metaKey&&e.code==='KeyR')this.transform(true);
  }
  bind(){
    $('#leave').onclick=()=>this.app.menu(this.id||this.source);
    $('#testMap').onclick=()=>{
      if(!this.id)this.changed(this.map);
      this.app.start(this.id,Number($('#waveTest').value)||1);
    };
    $('#mapName').oninput=e=>{this.doc.map={...this.map,name:e.target.value.trim()||'Моя карта'};this.changed(this.map)};
    $('#mapName').onblur=e=>e.target.value=this.map.name;
    $('#emptyMap').onclick=()=>this.open('',true);
    $('#saveMap').onclick=()=>this.store.download(this.map);
    $('#loadMap').onclick=()=>$('#filePick').click();
    $('#filePick').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';
      if(!file)return;
      try{const id=await this.store.importFile(file);if(this.app.mode==='editor')this.open(id)}
      catch{this.warn('Не удалось открыть карту. Проверьте файл JSON.')}
    };
    $('#moveTool').onclick=()=>this.choose('move');$('#eraseTool').onclick=()=>this.choose('erase');
    $('#undo').onclick=()=>this.history(true);$('#redo').onclick=()=>this.history(false);
    $('#grid').onclick=()=>{this.snap=!this.snap;this.paint()};
    $('#minus').onclick=()=>this.zoom(this.camera.zoom/EDITOR.zoomStep);$('#plus').onclick=()=>this.zoom(this.camera.zoom*EDITOR.zoomStep);
    $('#scale').onclick=()=>this.zoom(1);
    $('#rotate').onclick=()=>this.transform(true);$('#resize').onclick=()=>this.transform(false);
    $('#brushSize').onchange=e=>this.radius=Number(e.target.value);
    $('#size').onchange=e=>{
      try{this.camera={x:0,y:0,zoom:1};this.doc.resize(Number(e.target.value))}
      catch(err){this.warn(err.message);this.refresh()}
    };
    for(const key of ['waves','count','bossEvery','bossHp']){
      $(key==='count'?'#population':'#'+key).onchange=e=>{
        const el=e.target;
        let value=clamp(Math.round(Number(el.value)),Number(el.min),Number(el.max));
        if(key==='count'&&value>0)value=Math.max(GAME.minCount,value);
        const settings={...this.map.settings,[key]:value};
        if(key==='waves'&&settings.bossEvery===this.map.settings.waves)settings.bossEvery=value;
        settings.bossEvery=Math.min(settings.bossEvery,settings.waves);
        this.doc.commit({settings});
      };
    }
  }
}
