const assert=require('node:assert/strict');
const fs=require('node:fs');
module.exports=async function finishes(browser,base,file){
  const p=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
  p.setDefaultTimeout(9000);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  try{
    await p.goto(base+'/?finishers');await p.waitForSelector('#movie');
    const seek=ms=>p.evaluate(v=>{
      const s=document.getElementById('seek');
      s.value=v;s.dispatchEvent(new Event('input'));
    },ms);
    assert.equal(await p.locator('#choices button').count(),30);
    await seek(542);
    await p.screenshot({path:'diagnostics/finishers.png'});
    for(const [target,key] of [['normal',9],['normal',27],['boss',11],['tank',8],['human','acid'],['human',13]]){
      await p.selectOption('#subject',target);
      await p.click('[data-source="'+key+'"]');
      const frames=new Set();
      for(const t of [140,416,595,946,1460]){
        await seek(t);
        const frame=await p.evaluate(()=>{
          const c=document.createElement('canvas');c.width=192;c.height=100;
          c.getContext('2d').drawImage(document.querySelector('#movie'),0,0,192,100);
          return c.toDataURL();
        });
        frames.add(frame);
      }
      assert.equal(frames.size,5,target+' '+key);
      await seek(575);await p.locator('#movie').screenshot({path:'diagnostics/hit-'+key+'.png'});
    }
    await p.click('[data-source="0"]');
    await p.click('#headMode');await seek(480);
    assert.equal(await p.textContent('#caption'),'Хедшот ×2');
    await p.locator('#movie').screenshot({path:'diagnostics/headshot.png'});
    await p.click('[data-source="13"]');
    assert(await p.isDisabled('#headMode'));
    await p.setViewportSize({width:375,height:728});
    await p.click('.takes button:nth-of-type(3)');await seek(580);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await p.screenshot({path:'diagnostics/finish-phone.png'});
    if(file){
      const html=fs.readFileSync(file,'utf8').replace('new GameApp(document.querySelector','window.fixture=new GameApp(document.querySelector');
      await p.route(base+'/finale',r=>r.fulfill({contentType:'text/html',body:html}));
      await p.goto(base+'/finale');await p.waitForSelector('#launch:enabled');
      await p.setViewportSize({width:1200,height:750});
      await p.click('#launch');
      await p.evaluate(()=>{
        const a=window.fixture,g=a.session.match,p=g.p;
        p.hp=1;p.hurt=0;p.armor=0;g.foes=[];g.packs=[];
        const z=g.horde.create('normal',p.x+12,p.y);
        g.foes.push(z);g.waveNotice=0;
      });
      await p.waitForFunction(()=>window.fixture.finale!==null);
      const tick=await p.evaluate(()=>window.fixture.session.match.tick);
      await p.waitForTimeout(265);
      await p.screenshot({path:'diagnostics/finale.png'});
      await p.waitForSelector('section');
      assert.equal(await p.evaluate(()=>window.fixture.session.match.tick),tick);
      await p.keyboard.press('r');await p.waitForSelector('section',{state:'hidden'});
      assert(await p.evaluate(()=>window.fixture.mode==='play'&&!window.fixture.finale));
    }
    assert.deepEqual(errors,[]);
    console.log('FINISHES weapon preview, mobile timeline, human and infected frames'+(file?', final death and restart':''));
  }finally{await p.close()}
};
