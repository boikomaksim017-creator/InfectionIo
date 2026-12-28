const assert=require('node:assert/strict');
module.exports=async function display(browser,base){
  const ctx=await browser.newContext({viewport:{width:393,height:748},deviceScaleFactor:2.4,isMobile:true,hasTouch:true});
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(err.message));
  p.setDefaultTimeout(6000);
  const shot=name=>p.screenshot({path:'diagnostics/'+name+'.png',scale:'css'});
  const box=q=>p.locator(q).boundingBox();
  try{
    // This test leaves the character idle while capturing eight high-DPI screens.
    // Slow the solo simulation clock to avoid death mid-capture on software renderers.
    // Pointer, multiplayer, stress and feedback tests run in independent contexts.
    await p.addInitScript(()=>{
      const raf=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=callback=>raf(time=>callback(time*.1));
    });
    await p.goto(base);
    assert.equal(await p.title(),'Infection.io • '+require('../package.json').version);
    await p.waitForSelector('#launch:enabled');
    await shot('phone-menu');
    await p.tap('#touchSettings summary');
    await p.selectOption('#padSize','large');
    await p.check('#assist');
    await p.reload();
    await p.waitForSelector('#launch:enabled');
    assert.equal(await p.inputValue('#padSize'),'large');
    assert(await p.isChecked('#assist'));
    await p.tap('#fullMenu');
    await p.waitForFunction(()=>!!document.fullscreenElement);
    await p.tap('#launch');
    await p.waitForSelector('#touchControls');
    await p.waitForTimeout(200);
    await shot('phone-full');
    assert.equal(await p.getAttribute('#expand','aria-pressed'),'true');
    await p.tap('#expand');
    await p.waitForFunction(()=>!document.fullscreenElement);
    for(const [width,height] of [[320,568],[393,748],[430,932],[375,320],[568,320],[748,393],[850,360],[768,1024]]){
      await p.setViewportSize({width,height});
      await p.waitForTimeout(170);
      const [field,left,right,swap,menu,button]=await Promise.all(
        ['main>canvas','#movePad','#firePad','#touchSwap','#touchMenu','#expand'].map(box));
      assert(field.height>height*.7&&field.width>width*.98);
      for(const b of [left,right,swap,menu,button]){
        assert(b.x>=0&&b.y>=0&&b.x+b.width<=width+1&&b.y+b.height<=height+1);
      }
      assert(left.x+left.width<=swap.x&&menu.x+menu.width<=right.x);
      assert(Math.abs(left.width-left.height)<1&&Math.abs(right.width-right.height)<1);
      if(width===393)assert(left.width>145&&right.width>145);
      if(width===748)assert(left.width>160&&right.width>160);
      if(height>width)assert(left.y>=field.y+field.height);
      assert(button.y<55&&button.x>width-68);
      console.log('DISPLAY '+width+'x'+height+' field='+Math.round(field.height)+' stick='+Math.round(left.width));
      await shot('phone-'+width);
    }
    await p.tap('#expand');
    await p.waitForFunction(()=>!!document.fullscreenElement);
    await p.keyboard.press('f');
    await p.waitForFunction(()=>!document.fullscreenElement);
    await p.evaluate(()=>{document.documentElement.requestFullscreen=()=>Promise.reject(Error('Denied'))});
    await p.tap('#expand');
    await p.waitForSelector('#displayNotice');
    await p.waitForSelector('#touchControls');
    assert.deepEqual(errors,[]);
    console.log('DISPLAY fullscreen in menu, in combat, keyboard exit, graceful refusal');
  }finally{await shot('phone-final').catch(()=>{});await ctx.close()}
};
