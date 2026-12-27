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
    await p.check('#showPerf');
    await p.uncheck('#shake');await p.check('#reduced');
    await p.reload();await p.waitForSelector('#launch:enabled');
    assert(await p.isChecked('#showPerf'));
    assert(!await p.isChecked('#shake')&&await p.isChecked('#reduced'));
    await p.tap('#touchSettings summary');
    await p.uncheck('#showPerf');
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
    await shot('boss');await checkInterface(p,shot);assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
};

async function checkInterface(page,shot){
  await page.evaluate(()=>{
    const a=window.fixture;
    a.start('',1);
    a.controls.panel.dataset.size='large';
    const g=a.session.match,p=g.p;
    g.foes=[];g.packs=[];g.waveNotice=0;
    p.gun=0;p.ammo=0;
    window.paintHud=(hp,distance,gun=1)=>{
      p.hp=hp;
      g.loot=distance?[{x:p.x+distance,y:p.y,gun,ammo:gun===1?120:32}]:[];
      g.clock+=.1;
      a.scene.draw(a.session.frame());
      a.controls.pickup.update(a.scene);
    };
  });
  const button=page.locator('#takeGun');
  for(const [width,height,name] of [[320,290,'mini'],[375,320,'tiny'],[568,320,'small'],[748,393,'wide'],[844,390,'critical'],[320,568,'narrow'],[393,748,'pickup']]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(140);
    await page.evaluate(()=>{
      const g=window.fixture.session.match;
      g.clock+=2;g.score=1200;
      window.paintHud(100,0);g.clock+=2;
      window.paintHud(100,85);
    });
    assert(await button.isDisabled());
    assert.equal(await button.textContent(),'Подойди ближе');
    await page.evaluate(hp=>{
      window.fixture.session.match.score+=25;
      window.paintHud(hp,31);
    },width>height?12:26);
    await shot(name);
    assert.equal(await button.textContent(),'Взять');
    if(width<=400&&width>height)assert(await page.locator('#pickupTitle').evaluate(el=>el.offsetHeight<18),'mini title wraps');
    assert(await button.isEnabled());
    assert(await button.evaluate(b=>{
      const r=b.getBoundingClientRect();
      return r.height>=44&&[.1,.5,.9].every(x=>[.1,.5,.9].every(y=>
        document.elementFromPoint(r.left+x*r.width,r.top+y*r.height)===b));
    }),name+' pickup target obstructed');
  }
  await button.tap();
  const result=await page.evaluate(()=>{
    const a=window.fixture,i=a.readInput();
    a.session.advance(1/60,()=>i,()=>{});
    const p=a.session.match.p;
    a.scene.draw(a.session.frame());a.controls.pickup.update(a.scene);
    return [i.swap,!!i.trigger,p.gun,p.ammo,document.querySelector('#pickupCard').hidden,!!a.readInput().swap];
  });
  assert.deepEqual(result,[true,false,1,120,true,false]);
  await page.evaluate(()=>window.paintHud(80,20,2));
  assert.equal(await button.textContent(),'Сменить');
  await page.tap('#touchSwap');
  assert(await page.evaluate(()=>window.fixture.readInput().swap));
  await page.evaluate(()=>window.fixture.stop());
  assert(await button.isHidden());
  console.log('FEEL HUD 7 sizes with large sticks, distance gate, one swap without firing, alternate control, pause');
}
