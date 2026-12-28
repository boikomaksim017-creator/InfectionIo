const assert=require('node:assert/strict');
module.exports=async function heavy(browser,base){
  for(const mobile of [false,true]){
    const ctx=await browser.newContext({viewport:mobile?{width:375,height:812}:{width:1280,height:840},isMobile:mobile,hasTouch:mobile});
    const p=await ctx.newPage(),errors=[];
    p.on('pageerror',err=>{errors.push(err.message);console.error(err.message)});
    p.setDefaultTimeout(9000);
    try{
      await p.goto(base+'/?juggernaut');
      await p.waitForSelector('#heavyPanel');
      assert.equal(await p.textContent('#skinName'),'Кузня');
      await p.click('#heavyMode');
      assert(await p.isVisible('#suits'));
      await p.click('#heavyMode');
      assert.equal(await p.locator('#heavyLooks button').count(),2);
      if(mobile)await p.locator('#heavyLooks button').last().click();
      assert(await p.evaluate(()=>{const d=document.querySelector('#closet');return d.scrollWidth<=d.clientWidth+1}));
      await p.screenshot({path:'diagnostics/heavy'+(mobile?'-mobile':'')+'.png'});
      await p.click('#saveSuit');await p.waitForSelector('#closet',{state:'hidden'});
      assert.equal(await p.evaluate(()=>localStorage.getItem('infectionSkin')),mobile?'1002':'1001');
      await p.click('#launch');
      if(mobile){
        await p.waitForTimeout(500);
        assert(!await p.isVisible('#touchSwap'));
      }else{
        await p.mouse.move(860,410);await p.mouse.down();await p.waitForTimeout(1400);
        await p.screenshot({path:'diagnostics/heavy-play.png'});await p.mouse.up();
      }
      assert.deepEqual(errors,[]);
    }finally{await ctx.close()}
  }
  console.log('HEAVY desktop and phone OK');
};
