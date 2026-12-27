const assert=require('node:assert/strict');

// Only use the private lobby. Do not retain request payloads or the room code in logs.
module.exports=async function checkSocket(browser,url){
  const pages=[],errors=[],ticks=[-1,-1],frames=[0,0],memory=[0,0],changes=[0,0];
  try{
    for(let i=0;i<2;i++){
      const page=await browser.newPage({viewport:{width:1200,height:720}});
      pages.push(page);
      page.setDefaultTimeout(10000);
      page.on('pageerror',err=>errors.push(err.message));
      page.on('websocket',socket=>{
        if(!socket.url().endsWith('/stream'))return;
        socket.on('framereceived',({payload})=>{
          const msg=JSON.parse(String(payload)),packet=msg.packet||msg.changes;
          if(!packet)return;
          if(msg.changes&&msg.base!==ticks[i])errors.push('lost delta base');
          ticks[i]=packet.tick;frames[i]++;
          if(msg.memory)memory[i]++;
          if(msg.incremental)changes[i]++;
        });
      });
      await page.goto(url);
      await page.click('#coopOpen');
    }
    const [a,b]=pages;
    await a.click('#host');
    await a.waitForFunction(()=>document.querySelector('#coopStatus').textContent.includes('Код комнаты'));
    const code=(await a.textContent('#coopStatus')).match(/[A-F0-9]{6}/)[0];
    await b.fill('#roomCode',code);
    await b.click('#join');
    for(const page of pages)await page.waitForSelector('#coop',{state:'hidden'});
    await a.keyboard.down('KeyW');
    await b.mouse.move(820,364);await b.mouse.down();
    await a.waitForTimeout(3600);
    await a.keyboard.up('KeyW');await b.mouse.up();
    console.log('LIVE Chrome frames='+frames+' RAM='+memory+' incremental='+changes);
    assert(frames.every(n=>n>=10));
    assert.deepEqual(errors,[]);
  }finally{
    for(const page of pages){
      page.on('dialog',d=>d.accept());
      await page.keyboard.press('Escape').catch(()=>{});
      await page.click('#mainMenu',{timeout:1400}).catch(()=>{});
      await page.close();
    }
  }
};
