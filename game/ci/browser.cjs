const {chromium}=require(process.env.RUNNER_TEMP+'/qa/node_modules/playwright-core');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {version}=require('../package.json');
const {pathToFileURL}=require('node:url');
async function run(){
  const {gameServer}=await import('../server/http.js');
  const file='dist/InfectionIo-'+version+'.html';
  const server=gameServer(fs.readFileSync(file));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  const pages=[],errors=[];
  fs.mkdirSync('diagnostics',{recursive:true});
  try{
    browser=await chromium.launch({channel:'chrome',headless:true});
    for(let i=0;i<2;i++){
      const p=await browser.newPage({viewport:{width:1400,height:840}});
      pages.push(p);p.setDefaultTimeout(10000);
      p.on('pageerror',err=>{errors.push(err.message);console.error(err)});
    }
    const [a,b]=pages;
    await a.goto(pathToFileURL(file).href);
    await a.click('#coopOpen');
    assert(await a.isVisible('#offlineHelp'));
    await a.click('#couch');
    await a.keyboard.down('ArrowLeft');
    await a.waitForTimeout(300);
    await a.keyboard.up('ArrowLeft');
    await a.keyboard.press('Escape');
    await a.waitForSelector('#mainMenu');
    for(const p of pages){
      await p.goto('http://127.0.0.1:'+server.address().port);
      await p.click('#coopOpen');
    }
    await a.click('#host');
    await a.waitForFunction(()=>document.querySelector('#coopStatus').textContent.includes('Код комнаты'));
    const code=(await a.textContent('#coopStatus')).match(/[A-F0-9]{6}/)[0];
    await b.fill('#roomCode',code);await b.click('#join');
    for(const p of pages)await p.waitForSelector('#coop',{state:'hidden'});
    const packet=async p=>(await (await p.waitForResponse(r=>r.url().endsWith('/api')&&r.ok())).json()).packet;
    const start=await packet(b);
    assert.equal(start.players.length,2);
    await b.keyboard.down('KeyW');await b.mouse.move(930,418);await b.mouse.down();
    await b.waitForTimeout(420);
    const frame=await packet(a);
    await b.mouse.up();await b.keyboard.up('KeyW');
    assert(frame.tick>start.tick);
    assert(frame.players[1].y<start.players[1].y);
    await b.keyboard.press('Escape');
    await b.waitForSelector('#mainMenu');
    assert.equal(await b.textContent('h1'),'МАТЧ ИДЁТ');
    assert.deepEqual(errors,[]);
  }finally{
    for(const [i,p] of pages.entries())await p.screenshot({path:'diagnostics/player-'+i+'.png'}).catch(console.error);
    await browser?.close();server.closeAllConnections();server.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
