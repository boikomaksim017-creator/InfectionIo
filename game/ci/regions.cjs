const assert=require('node:assert/strict');
module.exports=async function regions(browser,base){
  const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
  p.setDefaultTimeout(9000);
  p.on('pageerror',err=>{errors.push(err.message);console.error(err.stack)});
  const capture=s=>p.screenshot({path:'diagnostics/regions'+s+'.png'});
  try{
    await p.goto(base+'/?region');await p.waitForSelector('#navRegion');
    assert.equal(await p.textContent('#regionScale'),'8 × 8 км');
    await capture('');
    await p.click('#atStart');await capture('-start');
    await p.click('#overview');
    await p.click('#groups button:text-is("Кисть")');await p.click('[data-tool=water]');
    const b=await p.locator('#plan').boundingBox();
    await p.mouse.click(b.x+.46*b.width,b.y+.49*b.height);
    const map=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('infectionio.maps.v3')).at(-1));
    const first=await map();assert.equal(first.size,80);
    await p.click('#undo');assert.notDeepEqual((await map()).tiles,first.tiles);
    await p.click('#redo');assert.deepEqual((await map()).tiles,first.tiles);
    await p.click('#testMap');await p.waitForSelector('#editor',{state:'hidden'});
    await p.waitForTimeout(600);await capture('-play');
    await p.keyboard.press('Escape');await p.click('#editMap');
    await p.click('#addRegion');await capture('-dialog');
    await p.click('[data-side="20"]');await p.click('#meadow');
    assert.equal(await p.textContent('#regionScale'),'2 × 2 км');
    await p.click('#atStart');await p.click('#editorIso');await capture('-blank');
    assert.deepEqual(errors,[]);
    console.log('REGION browser overview, zoom, brush, undo, redo, play, pause and 2 km blank OK');
  }catch(e){await capture('-error');throw e}
  finally{await p.close()}
};
