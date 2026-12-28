const assert=require('node:assert/strict');

// Only use the private lobby. Do not retain request payloads or the room code in logs.
module.exports=async function checkSocket(browser,url){
  const pages=[],errors=[],ticks=[-1,-1],frames=[0,0],memory=[0,0],changes=[0,0];
  const departed=new Set(),measured=new Set();
  function sample(i,m){
    if(m?.wave===7&&m.ms>=4500&&m.playersMax===2&&m.frames>0&&m.avg>0&&m.low>0&&
       m.ram+m.split+m.conflict+m.handoff===m.ws&&m.pushes===0&&m.actor===0&&
       m.ws>0&&m.up>0&&m.down>0&&m.decode>=0&&m.jitter>=0&&m.draw>=0&&m.server>=0)
      measured.add(i);
  }
  const packed=[0,0],packedBytes=[0,0];
  const reports=[new Set(),new Set()];
  let initialRoster,restored=false,reconnectedFrames=0,cut=false,httpReplies=0;
  try{
    for(let i=0;i<2;i++){
      const page=await browser.newPage({viewport:{width:1200,height:720}});
      pages.push(page);
      page.setDefaultTimeout(10000);
      page.on('pageerror',err=>errors.push(err.message));
      page.on('response',res=>{
        if(!res.url().endsWith('/api')||!res.ok())return;
        const {action,observation,perf}=res.request().postDataJSON();
        sample(i,perf);
        if(action==='leave'&&Number.isInteger(observation?.shownTick)&&Number.isFinite(observation.shownHp))
          departed.add(i);
      });
      if(!i){
        await page.addInitScript(()=>{
          window.WebSocket=class extends WebSocket{
            constructor(...args){super(...args);window.gameSocket=this}
          };
        });
        page.on('response',res=>{
          if(cut&&res.url().endsWith('/api')&&res.ok()&&res.request().postDataJSON().action==='poll')httpReplies++;
        });
      }
      page.on('websocket',socket=>{
        if(!socket.url().endsWith('/stream'))return;
        const recovered=!i&&cut;
        socket.on('framesent',({payload})=>sample(i,JSON.parse(String(payload)).perf));
        socket.on('framereceived',({payload})=>{
          const msg=JSON.parse(String(payload)),packet=msg.packet||msg.changes;
          if(!packet)return;
          if(Array.isArray(msg.horde)){
            packed[i]++;
            packedBytes[i]+=Buffer.byteLength(payload);
            if(msg.changes?.foes)errors.push('duplicate foe payload');
          }
          for(const e of packet.events||[]){
            if(e.kind==='sound'&&typeof e.key==='number'&&Number.isInteger(e.owner)&&Number.isFinite(e.angle)){
              reports[i].add(e.owner+'/'+e.tick);
            }
            if(e.kind==='wound'&&(!Number.isFinite(e.dir)||!e.cause||!e.serial))errors.push('missing wound source');
          }
          if(!i&&msg.packet){
            const roster=packet.players.map(p=>[p.id,p.serial]);
            if(!initialRoster)initialRoster=roster;
            if(recovered&&packet.frame.wave===7&&packet.players.length===2&&
                JSON.stringify(roster)===JSON.stringify(initialRoster))restored=true;
          }
          if(recovered)reconnectedFrames++;
          if(msg.changes&&msg.base!==ticks[i])errors.push('lost delta base');
          ticks[i]=packet.tick;frames[i]++;
          if(msg.memory)memory[i]++;
          if(msg.incremental)changes[i]++;
        });
      });
      await page.goto(url);
      await page.waitForSelector('#launch:enabled');
      assert.equal(await page.locator('#takeGun').count(),1);
      assert(await page.isHidden('#pickupCard'),'no pickup overlay in the online menu');
      assert.equal(await page.title(),'Infection.io • '+require('../package.json').version);
      if(!i)await page.selectOption('#startWave','7');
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
    // Keep the second shooter moving through recovery on the live seventh wave.
    // Leaving both avatars idle can end the private match while the socket reconnects.
    await b.keyboard.down('KeyD');
    await a.waitForTimeout(3600);
    await b.keyboard.up('KeyD');
    await b.keyboard.down('KeyS');
    await a.keyboard.up('KeyW');await b.mouse.up();
    console.log('LIVE Chrome frames='+frames+' RAM='+memory+' incremental='+changes);
    assert(frames.every(n=>n>=10));
    const before=ticks[0],start=Date.now();
    cut=true;
    await a.evaluate(()=>window.gameSocket.close());
    for(let i=0;i<100&&reconnectedFrames<5;i++)await a.waitForTimeout(100);
    console.log('LIVE Chrome wave 7 reconnect ms='+ (Date.now()-start)+' HTTP replies='+httpReplies+
      ' new WS frames='+reconnectedFrames+' same roster='+restored);
    await b.keyboard.up('KeyS');
    assert(httpReplies>0&&restored&&reconnectedFrames>=5&&ticks[0]>before);
    const shared=[...reports[0]].filter(shot=>reports[1].has(shot)).length;
    console.log('FEEL live matching shot events across clients='+shared);
    assert(shared>0);
    for(let n=0;n<40&&measured.size<2;n++)await a.waitForTimeout(100);
    assert.equal(measured.size,2,'missing per-player performance window on wave 7');
    console.log('PERF live wave 7 samples from both players before exit');
    assert(packed.every(n=>n>4),'no compact horde stream');
    console.log('LIVE packed updates='+packed+' average bytes='+packed.map((n,i)=>Math.round(packedBytes[i]/n)));
    const ids=[];
    for(const page of pages){
      await page.keyboard.press('Escape');
      await page.waitForSelector('#result');
      const match=(await page.textContent('#result')).match(/Матч № ([0-9A-F]{12})/);
      assert(match,'match report number missing after reconnect');
      ids.push(match[1]);
    }
    assert.equal(ids[0],ids[1]);
    console.log('LIVE shared diagnostic reference='+ids[0]);
    // A real player returns to the menu before closing the tab. Allow both keepalives to complete.
    for(const [i,page] of pages.entries()){
      page.once('dialog',d=>d.accept());
      // In a private game the same action moves to #launch if the team dies
      // between Escape and the click. Resolve it by its visible name each time.
      if(!departed.has(i))await page.getByRole('button',{name:'В меню',exact:true}).click();
      for(let n=0;n<65&&!departed.has(i);n++)await page.waitForTimeout(100);
      assert(departed.has(i),'exit did not acknowledge a rendered frame');
    }
    console.log('LIVE two client frame observations acknowledged');
    assert.deepEqual(errors,[]);
  }finally{
    for(const page of pages){
      if(departed.has(pages.indexOf(page))){await page.close();continue}
      page.removeAllListeners('dialog');
      page.on('dialog',d=>d.accept());
      await page.keyboard.press('Escape').catch(()=>{});
      await page.click('#mainMenu',{timeout:1400}).catch(()=>{});
      await page.close();
    }
  }
};
