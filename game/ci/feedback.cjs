const assert=require('node:assert/strict');
const fs=require('node:fs');

// The probe is injected only into this in-memory copy, never into the shipped HTML.
module.exports=async function feedback(browser,base,file){
  const {Layout}=await import('../src/world/layout.js');
  const html=fs.readFileSync(file,'utf8').replace('new GameApp(document.querySelector','window.fixture=new GameApp(document.querySelector');
  const ctx=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const p=await ctx.newPage(),errors=[];
  p.setDefaultTimeout(7500);
  p.on('pageerror',e=>errors.push(e.message));
  const shot=name=>p.screenshot({path:'diagnostics/feel-'+name+'.png',scale:'css'});
  try{
    await p.route(base+'/feel',route=>route.fulfill({contentType:'text/html',body:html}));
    await p.goto(base+'/feel');
    await p.waitForSelector('#launch:enabled');
    await p.tap('#touchSettings summary');
    await p.uncheck('#shake');await p.check('#reduced');
    await p.reload();await p.waitForSelector('#launch:enabled');
    assert(!await p.isChecked('#shake')&&await p.isChecked('#reduced'));
    await p.tap('#touchSettings summary');
    await p.check('#shake');await p.uncheck('#reduced');
    await p.evaluate(layout=>{
      const app=window.fixture;
      app.store.get=()=>layout;
      app.frame=()=>{};
    },Layout.empty(4));
    await p.tap('#launch');
    await p.waitForSelector('#touchControls');
    await p.evaluate(()=>{
      const a=window.fixture,g=a.session.match,{p}=g;
      window.paint=(time,events=[])=>{
        g.clock=time;
        const frame=a.session.frame();
        a.scene.effects.step(events,time);a.scene.feedback.step(events,frame);a.scene.draw(frame);
      };
      g.foes=[];g.packs=[];g.waveNotice=0;
      const add=(type,x,y)=>g.horde.create(type,p.x+x,p.y+y);
      for(const [type,x,y] of [['normal',-278,-120],['tank',-52,-150],['spitter',204,-125],
        ['small',-170,142],['boss',186,150]]){
        g.combat.hit(add(type,x,y),500,1,0,1,false,0,p.serial);
      }
      g.combat.hurt(22,p,'contact',{x:p.x+50,y:p.y});
      window.paint(1,g.events);g.events=[];
      window.paint(1.69);
      p.gun=2;p.ammo=32;p.hurt=0;
      const z=add('tank',287,0);g.foes.push(z);
      g.combat.fire(0,320);
      a.mouse.x=a.scene.view.w/2+287;a.mouse.y=a.scene.view.h/2+80;
      a.controls.hideCursor=false;
      window.paint(1.71,g.events);
    });
    await shot('blast');
    await p.evaluate(()=>window.paint(1.765));
    await shot('flash');
    const data=await p.evaluate(()=>{
      const a=window.fixture,g=a.session.match;
      const result={streak:a.scene.feedback.streak.count,sounds:a.audio.soundBank.size,
        stains:a.scene.effects.art.size,masks:a.scene.feedback.masks.size};
      g.fx=[];window.paint(2.4);
      return result;
    });
    await shot('stains');
    console.log('FEEL Chrome '+JSON.stringify(data));
    assert(data.streak===5&&data.sounds>=5&&data.stains>=6&&data.masks>=1);
    await p.setViewportSize({width:393,height:748});
    await p.evaluate(()=>window.paint(2.6));await shot('phone');
    await p.setViewportSize({width:844,height:390});
    const stress=await p.evaluate(()=>{
      const a=window.fixture;
      a.start('',10);
      const g=a.session.match,p=g.p;
      p.gun=7;p.ammo=300;p.hurt=10;
      let max=0,drawMs=0;
      const start=performance.now();
      for(let i=0;i<120;i++){
        const events=g.step({dx:0,dy:0,angle:i*.02,distance:250,trigger:true});
        const t=performance.now();
        window.paint(g.clock,events);
        drawMs+=performance.now()-t;
        max=Math.max(max,a.scene.effects.spray.length);
      }
      return {boss:!!g.boss,foes:g.foes.length,frames:120,ms:Math.round(performance.now()-start),
        renderSubmitMs:Math.round(drawMs),maxSpray:max};
    });
    console.log('FEEL wave 10 '+JSON.stringify(stress));
    assert(stress.boss&&stress.foes>50&&stress.maxSpray<=420);
    await shot('boss');assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
};
