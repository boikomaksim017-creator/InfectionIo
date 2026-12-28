const assert=require('node:assert/strict');
module.exports=async function wardrobe(browser,base,live=false){
  const ctx=await browser.newContext({viewport:{width:393,height:748},isMobile:true,hasTouch:true});
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',err=>{errors.push(err.message);console.error(err.message)});
  p.setDefaultTimeout(7500);
  try{
    await p.goto(base);
    await p.waitForSelector('#launch:enabled');
    await p.tap('#openSkins');
    await p.waitForSelector('#closet[open]');
    assert.equal(await p.locator('#suits button').count(),12);
    if(live){
      assert(await p.isVisible('#login'));
      assert.equal(await p.getAttribute('#login','target'),'_top');
      assert.equal(await p.getAttribute('#login','href'),'/signin-with-chatgpt?return_to=%2F%3Fwardrobe');
      assert.equal((await ctx.request.get(base+'/profile')).status(),401);
    }
    const pick=i=>p.locator('#suits button').nth(i).tap();
    const unique=await p.evaluate(()=>new Set([...document.querySelectorAll('#suits canvas')].map(c=>c.toDataURL())).size);
    assert.equal(unique,12);
    await pick(4);
    await p.fill('#skinNick','Нора');
    await p.screenshot({path:'diagnostics/wardrobe.png'});
    await p.tap('#secondSuit');await pick(8);
    await p.tap('#saveSuit');await p.waitForSelector('#closet',{state:'hidden'});
    await p.reload();await p.waitForSelector('#launch:enabled');
    assert.equal(await p.inputValue('#nickname'),'Нора');
    assert.match(await p.textContent('#suitLabel'),/Химзащита/);
    await p.tap('#openSkins');await p.waitForSelector('#closet[open]');await p.tap('#secondSuit');
    assert.equal(await p.textContent('#skinName'),'Пожарный');
    await p.tap('#closeSkins');
    await p.tap('#coopOpen');await p.tap('#couch');
    await p.waitForSelector('#touchControls');
    await p.screenshot({path:'diagnostics/suits-play.png'});
    console.log('SUITS guest '+(live?'live':'runner')+' mobile, 12 portraits, both couch choices persist');
    if(!live){
      // Emulate identity dispatch locally. No credentials or real accounts are involved.
      const member=await ctx.newPage();
      member.on('pageerror',e=>errors.push(e.message));
      let saved={name:'Рысь',skin:5};
      await member.route(base+'/**',async route=>{
        const url=new URL(route.request().url());
        if(url.pathname==='/profile'){
          if(route.request().method()==='PUT')saved=route.request().postDataJSON();
          return route.fulfill({json:saved});
        }
        if(url.pathname!=='/')return route.continue();
        const response=await route.fetch();
        return route.fulfill({response,body:(await response.text()).replace('id="identity" content="off"','id="identity" content="member"')});
      });
      await member.goto(base+'/?wardrobe');
      await member.waitForSelector('#closet[open] #saveSuit:enabled');
      assert(await member.isVisible('#logout'));
      assert.equal(await member.inputValue('#skinNick'),'Рысь');
      await member.locator('#suits button').nth(7).tap();
      await member.fill('#skinNick','Пульс');await member.tap('#saveSuit');
      await member.waitForSelector('#closet',{state:'hidden'});
      assert.deepEqual(saved,{name:'Пульс',skin:7});
      await member.reload();await member.waitForFunction(()=>document.querySelector('#nickname').value==='Пульс');
      assert.equal(await member.evaluate(()=>localStorage.getItem('infectionName')),'Нора');
      console.log('SUITS mock signed-in load, change, reload, guest data isolated');
    }
    assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
};
