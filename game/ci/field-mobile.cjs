const assert=require('node:assert/strict');

module.exports=async function fieldMobile(browser,url){
  const ctx=await browser.newContext({viewport:{width:393,height:844},deviceScaleFactor:1.5,isMobile:true,hasTouch:true});
  const page=await ctx.newPage(),errors=[];
  page.setDefaultTimeout(7500);
  page.on('pageerror',err=>{errors.push(err.message);if(errors.length<4)console.log('TOUCH error',err.message)});
  const cdp=await ctx.newCDPSession(page);
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const tap=sel=>page.tap(sel);
  const shot=name=>page.screenshot({path:'diagnostics/touch-'+name+'.png'});
  const start=async()=>{
    await page.waitForSelector('#launch:enabled');await tap('#longPlay');await tap('#lifeSolo');
    await page.waitForSelector('#field.touch #lifeRadar:visible');
    await page.waitForFunction(()=>fixture.scene.mobile&&fixture.controls.size()===fixture.controls.layout);
  };
  const button=async sel=>{
    const {x,y,width,height}=await page.locator(sel).boundingBox();
    return {x:x+width/2,y:y+height/2,id:1};
  };
  const fits=()=>page.evaluate(()=>{
    const keys=['#movePad','#firePad','#touchMenu','#touchSwap','#touchAction','#lifeMapBtn','#lifeBtns [data-field=bag]','#lifeBtns [data-field=build]','#lifeRoute','#lifeRadar','#lifeBelt'];
    const a=keys.map(k=>document.querySelector(k).getBoundingClientRect());
    const notice=document.querySelector('#lifeNotice').getBoundingClientRect();
    const scene=fixture.scene,q=scene.screen(scene.g.p),b=fixture.canvas.getBoundingClientRect();
    const x=b.left+q.x*b.width/scene.view.w,y=b.top+q.y*b.height/scene.view.h;
    if(notice.width&&notice.left<x+12&&notice.right>x-12&&notice.bottom>y-35&&notice.top<y+10)
      return 'notice covers player';
    for(const [i,b] of a.entries()){
      if(b.width<30||b.height<28||b.left<0||b.top<0||b.right>innerWidth+1||b.bottom>innerHeight+1)return keys[i]+' beyond screen';
      for(let j=0;j<i;j++){
        const d=a[j];
        if(Math.min(b.right,d.right)-Math.max(b.left,d.left)>1&&Math.min(b.bottom,d.bottom)-Math.max(b.top,d.top)>1)
          return keys[i]+' overlaps '+keys[j];
      }
    }
    return '';
  });
  const waitTask=async()=>page.waitForFunction(()=>!fixture.field.queue.length);
  try{
    await page.goto(url);await start();
    await page.evaluate(()=>{
      const g=fixture.session.match;g.foes=[];g.survival.next=999;
      const e=g.survival.expeditions,p=g.p,a=g.arena.start;
      for(const q of e.live)if(q.kind==='wood'&&Math.hypot(q.x-a.x,q.y-a.y)<1050)
        for(const j of [1,-1]){
          p.x=q.x+76*j;p.y=q.y;
          const w=g.survival.view(p);
          if(!g.arena.solid(p.x,p.y)&&e.target(p)?.id===q.id&&!g.survival.nearItem(p)&&!w.gate){g.follow();return}
        }
      throw Error('missing tree');
    });
    await page.waitForFunction(()=>document.querySelector('#touchAction').textContent.includes('Рубить'));
    await shot('survival-portrait');assert.equal(await fits(),'');
    await touch('touchStart',await button('#touchAction'));
    await page.waitForFunction(()=>fixture.session.match.p.bag.wood===18);
    await touch('touchEnd');
    await tap('#lifeRoute');await tap('[data-field="track.camp"]');await waitTask();
    await page.evaluate(()=>{
      const g=fixture.session.match,p=g.p,q=g.survival.view(p).to;
      p.x=q.x;p.y=q.y;g.survival.expeditions.update(true);g.follow();
      window.touchTestOrigin={x:p.x,y:p.y};
    });
    await page.waitForTimeout(150);
    await tap('#lifeBtns [data-field="build"]');await shot('blueprints');
    await tap('[data-field="choose.timber"]');
    await tap('[data-field="turn"]');
    const stick=await button('#firePad');
    await touch('touchStart',stick);
    await touch('touchMove',{...stick,x:stick.x+60});
    await page.waitForFunction(()=>fixture.controls.shot?.dragged&&fixture.field.preview?.turn===1);
    assert(await page.evaluate(()=>!fixture.mouse.down&&!fixture.tap&&fixture.session.match.p.wait<=0));
    await touch('touchEnd');
    const target=await page.evaluate(()=>{
      const s=fixture.scene,p=s.g.p,q=s.screen({x:p.x+168,y:p.y}),b=fixture.canvas.getBoundingClientRect();
      return {x:b.left+q.x*b.width/s.view.w,y:b.top+q.y*b.height/s.view.h};
    });
    await page.touchscreen.tap(target.x,target.y);
    await page.waitForFunction(()=>fixture.field.preview&&!fixture.field.preview.problem&&fixture.field.preview.turn===1);
    await shot('placement');
    await tap('#touchAction');await page.waitForFunction(()=>fixture.session.match.survival.base.all.length===1);
    await tap('#lifeBtns [data-field="cancel"]');
    assert(await page.evaluate(()=>{
      const g=fixture.session.match,b=g.survival.base.all[0];
      return b.x===g.p.x+168&&b.y===g.p.y&&b.turn===1&&!fixture.mouse.down&&!fixture.tap&&g.p.wait<=0;
    }));
    await tap('#lifeRadar');await tap('[data-map="here"]');
    await page.waitForFunction(()=>fixture.session.match.p.basePin&&JSON.parse(localStorage.getItem('infection-long-v1')).hero.basePin);
    await shot('map');
    const pin=await page.evaluate(()=>fixture.session.match.p.basePin);
    assert.deepEqual(pin,await page.evaluate(()=>touchTestOrigin));
    await tap('[data-map="me"]');await tap('[data-map="in"]');
    const m=await page.locator('#atlasCanvas').boundingBox();
    await page.touchscreen.tap(m.x+m.width*.7,m.y+m.height*.6);
    await tap('[data-map="mark"]');await waitTask();
    assert.notDeepEqual(await page.evaluate(()=>fixture.session.match.p.basePin),pin);
    await tap('[data-map="remove"]');await waitTask();
    assert.equal(await page.evaluate(()=>fixture.session.match.p.basePin),null);
    await tap('[data-map="here"]');await waitTask();
    await tap('[data-map="save"]');await page.waitForFunction(()=>document.querySelector('#saveStatus').textContent.includes('Сохранено'));
    await page.setViewportSize({width:844,height:390});
    await page.waitForFunction(()=>innerWidth===844&&fixture.controls.size()===fixture.controls.layout);
    await page.waitForSelector('#lifeAtlas:visible');
    await shot('map-wide');
    await tap('[data-map="guide"]');await waitTask();
    await page.waitForFunction(()=>document.querySelector('#lifeRoute').textContent.includes('Моя база · ты здесь'));
    await shot('landscape');assert.equal(await fits(),'');
    await page.evaluate(()=>{
      const g=fixture.session.match;
      g.loot.push({x:g.p.x,y:g.p.y,gun:1,ammo:84});
    });
    await page.waitForFunction(()=>document.querySelector('#touchSwap').textContent.includes('В руки'));
    await shot('pickup');assert.equal(await fits(),'');
    await tap('#touchSwap');
    await page.waitForFunction(()=>fixture.session.match.p.slot===1);
    await tap('#lifeBtns [data-field="bag"]');
    await shot('pack');
    await tap('[data-side="player"] .sortArm');
    await tap('[data-side="player"] .gearCell:nth-child(4) .sortTo');
    await page.waitForFunction(()=>fixture.session.match.p.slot===4&&fixture.session.match.p.ammo===84);
    await tap('#lifeTabs [data-field="make"]');
    await page.waitForSelector('[data-field="make.bandage"]');
    await tap('#lifeTabs [data-field="close"]');
    await tap('#touchSwap');
    await page.waitForSelector('[data-field="make.bandage"]');
    await tap('#lifeTabs [data-field="close"]');
    await tap('#touchMenu');await page.waitForSelector('#launch:visible');
    assert((await page.textContent('#result')).includes('Сохранено'));
    await page.reload();await start();
    assert.deepEqual(await page.evaluate(()=>fixture.session.match.p.basePin),pin);
    assert(await page.evaluate(()=>{
      const g=fixture.session.match;
      return g.survival.base.all[0].kind==='timber'&&g.p.bag.wood===14&&g.p.guide==='base'&&g.p.slot===4&&g.p.ammo===84;
    }));
    for(const [width,height] of [[320,568],[667,375]]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h&&fixture.controls.size()===fixture.controls.layout,[width,height]);
      await page.waitForSelector('#lifeBelt:visible');
      await shot('small-'+width);assert.equal(await fits(),'');
      await tap('#lifeMapBtn');
      await page.waitForSelector('#atlasCanvas:visible');
      await shot('atlas-'+width);
      await tap('#lifeTabs [data-field="close"]');
    }
    assert.deepEqual(errors,[]);
    console.log('TOUCH survival portrait and landscape, hold harvest, placement, map, marker, weapon pickup and slots, save, pause and reload OK');
  }catch(e){
    console.log('TOUCH state',await page.evaluate(()=>[window.fixture?.mode,window.fixture?.field?.tab,window.fixture?.field?.kind,document.querySelector('#lifeNotice')?.textContent]));
    await shot('error');throw e;
  }finally{await ctx.close()}
};
