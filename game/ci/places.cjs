const assert=require('node:assert/strict');
module.exports=async function locations(browser,base){
  const {places}=await import('../src/config/places.js');
  const p=await browser.newPage({viewport:{width:1366,height:840}}),errors=[];
  p.setDefaultTimeout(9000);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  try{
    await p.goto(base+'/?maps');await p.waitForSelector('#routes[open]');
    assert.equal(await p.locator('#itinerary button').count(),6);
    await p.screenshot({path:'diagnostics/maps.png'});
    for(const [i,z] of places.entries()){
      if(i)await p.click('#browse');
      await p.click('[data-map="'+z.id+'"]');
      assert.equal(await p.inputValue('#mapSelect'),z.id);
      assert((await p.textContent('#quickMap')).includes(z.name));
      assert(await p.isHidden('#deleteMap'));
      await p.click('#launch');await p.waitForSelector('section',{state:'hidden'});
      await p.waitForTimeout(170);await p.screenshot({path:'diagnostics/map-'+z.id+'.png'});
      await p.keyboard.press('Escape');
      p.once('dialog',d=>d.accept());await p.click('#mainMenu');
    }
    await p.goto(base+'/?map=polar');await p.waitForSelector('#launch:enabled');
    assert.equal(await p.inputValue('#mapSelect'),'polar');
    await p.click('#editMap');await p.click('#groups button:text-is("Локации")');
    assert.equal(await p.locator('#palette button').count(),18);
    await p.click('#leave');assert.equal(await p.inputValue('#mapSelect'),'polar');
    await p.setViewportSize({width:390,height:844});await p.click('#browse');
    assert(await p.locator('#routes').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    await p.click('[data-map="fair"]');assert.equal(await p.inputValue('#mapSelect'),'fair');
    // Check client → Worker map selection only on the runner, never enter public live games.
    if(base.startsWith('http://127.0.0.1:')){
      await p.setViewportSize({width:1200,height:750});
      const joined=p.waitForResponse(r=>r.url().endsWith('/api')&&r.request().postDataJSON().action==='quick');
      await p.click('#quick');
      const data=await (await joined).json();
      assert.equal(data.layout?.name,places.find(z=>z.id==='fair').name);
      await p.waitForSelector('#coop',{state:'hidden'});
      await p.waitForTimeout(350);
    }
    assert.deepEqual(errors,[]);
    console.log('MAPS six playable presets, cards, editor, direct links, narrow viewport');
  }finally{await p.close()}
};
