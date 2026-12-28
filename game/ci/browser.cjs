const {chromium}=require(process.env.RUNNER_TEMP+'/qa/node_modules/playwright-core');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {version}=require('../package.json');
const {pathToFileURL}=require('node:url');
async function run(){
  await require('./arena.cjs')();
  const file='dist/InfectionIo-'+version+'.html';
  const server=await require('./hosted.cjs')();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  const pages=[],errors=[];
  fs.mkdirSync('diagnostics',{recursive:true});
  try{
    browser=await chromium.launch({channel:'chrome',headless:true});
    await require('./survival.cjs')(browser,file);
    await require('./region-chrome.cjs')(browser);
    await require('./editor.cjs')(browser,'http://127.0.0.1:'+server.address().port);
    await require('./places.cjs')(browser,'http://127.0.0.1:'+server.address().port);
    await require('./wardrobe.cjs')(browser,'http://127.0.0.1:'+server.address().port);
    await require('./iso.cjs')(browser,'http://127.0.0.1:'+server.address().port);
    for(let i=0;i<2;i++){
      const context=await browser.newContext({viewport:{width:1400,height:840}});
      const p=await context.newPage();
      pages.push(p);p.setDefaultTimeout(10000);
      p.on('pageerror',err=>{errors.push(err.message);console.error(err)});
    }
    const [a,b]=pages;
    await a.goto(pathToFileURL(file).href);
    assert(await a.isHidden('#quick'));
    await a.click('#coopOpen');
    assert(await a.isVisible('#offlineHelp'));
    await a.click('#couch');
    await a.keyboard.press('f');
    await a.waitForFunction(()=>!!document.fullscreenElement);
    await a.click('#expand');
    await a.waitForFunction(()=>!document.fullscreenElement);
    assert(await a.isHidden('#perfPanel'));
    await a.keyboard.press('F3');
    await a.waitForFunction(()=>document.querySelector('#perfPanel').textContent.includes('1%'));
    assert(await a.isVisible('#perfPanel'));
    await a.keyboard.press('F3');
    await a.waitForSelector('#perfPanel',{state:'hidden'});
    await a.keyboard.down('ArrowLeft');
    await a.waitForTimeout(300);
    await a.keyboard.up('ArrowLeft');
    await a.keyboard.press('Escape');
    await a.waitForSelector('#mainMenu');
    assert(await a.evaluate(()=>JSON.parse(localStorage.getItem('infection-performance')).some(m=>m.avg>0&&m.frames>0)));
    console.log('PERF Chrome offline panel and local samples');
    await a.keyboard.press('r');
    await a.waitForSelector('section',{state:'hidden'});
    await a.keyboard.press('Escape');
    a.once('dialog',d=>d.accept());await a.click('#mainMenu');
    await a.click('#editMap');await a.fill('#mapName','Тест арены');
    const download=a.waitForEvent('download');
    await a.click('#saveMap');
    const saved=await (await download).path();
    await a.fill('#mapName','Другая');
    const chooser=a.waitForEvent('filechooser');
    await a.click('#loadMap');
    await (await chooser).setFiles({name:'arena.json',mimeType:'application/json',buffer:fs.readFileSync(saved)});
    await a.waitForFunction(()=>document.querySelector('#mapName').value.startsWith('Тест арены'));
    await a.click('#testMap');await a.waitForSelector('#editor',{state:'hidden'});
    await a.keyboard.press('Escape');await a.click('#editMap');
    await a.waitForSelector('#editor');
    console.log('EDITOR Chrome export, import, test match, pause, return and restart OK');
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
    const sample=b.waitForRequest(r=>r.url().endsWith('/api')&&r.postDataJSON()?.perf?.http>0);
    await b.keyboard.press('Escape');
    const stats=(await sample).postDataJSON().perf;
    assert(stats.frames>0&&stats.down>0&&stats.up>0&&stats.players===2&&stats.decode>=0);
    console.log('PERF Chrome two-player HTTP metrics');
    await b.waitForSelector('#mainMenu');
    assert.equal(await b.textContent('h1'),'МАТЧ ИДЁТ');
    assert.match(await b.textContent('#result'),/Матч № [0-9A-F]{12} · Игрок 2/);
    const base='http://127.0.0.1:'+server.address().port;
    const enter=async p=>{
      await p.goto(base);
      await p.waitForSelector('#quick');
      await p.fill('#nickname',p===a?'Стрелок':'Mira');
      const response=p.waitForResponse(r=>r.url().endsWith('/api')&&r.request().postDataJSON().action==='quick');
      await p.click('#quick');
      const reply=await response;
      assert(reply.ok());
      await p.waitForSelector('#coop',{state:'hidden'});
      return reply.json();
    };
    const first=await enter(a);
    assert.equal(first.packet.players.length,1);
    assert.equal(first.packet.players[0].name,'Стрелок');
    // A poll can finish within the same simulation tick as quick join.
    let next=await packet(a);
    for(let i=0;i<4&&next.tick===first.packet.tick;i++)next=await packet(a);
    assert(next.tick>first.packet.tick,'public match must advance after joining');
    const second=await enter(b);
    assert.equal(first.code,second.code);
    assert.equal(second.packet.players.length,2);
    assert(second.packet.tick>0);
    let joined;
    for(let i=0;i<8;i++){
      joined=await packet(a);
      if(joined.players.length===2)break;
    }
    assert.equal(joined.players.length,2);
    assert.deepEqual(joined.players.map(p=>p.name),['Стрелок','Mira']);
    await a.keyboard.down('Tab');
    await a.waitForTimeout(140);
    await a.screenshot({path:'diagnostics/ranking.png'});
    await a.keyboard.up('Tab');
    await a.keyboard.press('Escape');
    a.once('dialog',d=>d.accept());
    await a.click('#mainMenu');
    await a.waitForSelector('#quick');
    let after;
    for(let i=0;i<8;i++){
      after=await packet(b);
      if(after.players.length===1)break;
    }
    assert.equal(after.players.length,1);
    assert.equal(after.players[0].id,second.id);
    assert(after.tick>joined.tick);
    // A second tab takes over even while the old page is polling.
    const tab=await b.context().newPage();
    tab.setDefaultTimeout(10000);
    tab.on('pageerror',err=>errors.push(err.message));
    const back=await enter(tab);
    assert.equal(back.code,second.code);
    assert.equal(back.id,second.id);
    assert.equal(back.packet.players.length,1);
    assert.notEqual(back.token,second.token);
    await b.waitForSelector('#quick');
    assert.equal((await packet(tab)).players.length,1);
    await tab.close();
    // Delay the test server's replies after the Worker has measured its own work.
    const lag=await browser.newPage({viewport:{width:1200,height:720}});
    lag.setDefaultTimeout(10000);
    lag.on('pageerror',err=>errors.push(err.message));
    server.delayMs=140;
    try{
      await enter(lag);
      await lag.keyboard.press('F3');
      await lag.waitForFunction(()=>document.querySelector('#perfPanel').textContent.includes('Последний №'));
      assert.match(await lag.textContent('#perfPanel'),/HTTP .*мс/);
      await lag.screenshot({path:'diagnostics/latency.png'});
      console.log('PERF Chrome F3 reports delayed HTTP command');
    }finally{
      server.delayMs=0;
      await lag.close();
    }
    await require('./mobile.cjs')(browser,base);
    await require('./display.cjs')(browser,base);
    await require('./feedback.cjs')(browser,base,file);
    await require('./finishes.cjs')(browser,base,file);
    if(process.env.GITHUB_EVENT_NAME==='push'&&
        JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')).head_commit?.message?.includes('[check-live]')){
      await require('./editor.cjs')(browser,'https://infection-io-coop.alikemeerkat256.chatgpt.site');
      await require('./places.cjs')(browser,'https://infection-io-coop.alikemeerkat256.chatgpt.site');
      await require('./wardrobe.cjs')(browser,'https://infection-io-coop.alikemeerkat256.chatgpt.site',true);
      await require('./iso.cjs')(browser,'https://infection-io-coop.alikemeerkat256.chatgpt.site');
      await require('./mobile.cjs')(browser,'https://infection-io-coop.alikemeerkat256.chatgpt.site');
      await require('./display.cjs')(browser,'https://infection-io-coop.alikemeerkat256.chatgpt.site');
      await require('./finishes.cjs')(browser,'https://infection-io-coop.alikemeerkat256.chatgpt.site');
      await require('./socket.cjs')(browser,'https://infection-io-coop.alikemeerkat256.chatgpt.site');
    }
    assert.deepEqual(errors,[]);
  }finally{
    for(const [i,p] of pages.entries())await p.screenshot({path:'diagnostics/player-'+i+'.png'}).catch(console.error);
    await browser?.close();server.closeAllConnections();server.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
