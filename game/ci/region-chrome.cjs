// A separate run uses the production spawns and client. Only the test page
// holds a reference to GameApp for counting completed draws and checking state.
const fs=require('node:fs');
const assert=require('node:assert/strict');
module.exports=async function regionChrome(browser){
  const {Miniflare}=require(process.env.RUNNER_TEMP+'/arena-runtime/node_modules/miniflare');
  const {command,PROTOCOL}=await import('../src/network/protocol.js');
  const mf=new Miniflare({modules:true,scriptPath:'dist/arena/index.js',compatibilityDate:'2025-10-01',
    d1Databases:['DB'],durableObjects:{ARENAS:{className:'MatchActor',useSQLite:true}}});
  const page=await browser.newPage({viewport:{width:1400,height:840}});
  const clients=[],errors=[];
  let timer;
  page.on('pageerror',e=>{errors.push(e.message);console.log('REGION page error',e.message,e.stack?.slice(0,350))});
  page.on('console',m=>{if(m.type()==='error')console.log('REGION browser error',m.text().slice(0,200))});
  page.on('response',r=>{if(r.status()>=400)console.log('REGION HTTP',r.status(),new URL(r.url()).pathname)});
  page.setDefaultTimeout(11000);
  try{
    const base=await mf.ready;
    await page.route(base.href,async route=>{
      const response=await route.fetch();
      const html=(await response.text()).replace('new GameApp(document.querySelector','window.fixture=new GameApp(document.querySelector');
      await route.fulfill({contentType:'text/html',body:html});
    });
    await page.goto(base.href);await page.waitForSelector('#launch:enabled');
    await page.click('#coopOpen');
    const pending=page.waitForResponse(r=>r.url().endsWith('/api')&&r.request().postDataJSON().action==='region');
    await page.click('#regionHost');
    const host=await (await pending).json();
    assert(host.region,host.error);
    const code=host.code;
    const join=async i=>{
      const response=await fetch(new URL('/api',base),{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({version:PROTOCOL,action:'join',code,name:'P'+i})});
      const {id,token,error,packet}=await response.json();
      assert(token,error);
      const p=packet.players[0],origin=host.layout.items.find(o=>o.t==='start');
      const ws=new WebSocket(new URL('/stream',base).href.replace(/^http/,'ws'),'region.'+code);
      await new Promise((ok,fail)=>{ws.onopen=ok;ws.onerror=()=>fail(Error('bot connect'))});
      clients.push({ws,id,token,seq:0,angle:Math.atan2(p.y-origin.y,p.x-origin.x)});
    };
    for(let i=0;i<99;i+=9)await Promise.all(Array.from({length:9},(_,j)=>join(i+j)));
    timer=setInterval(()=>{
      for(const s of clients){
        if(s.ws.readyState!==1)continue;
        const data={input:command(++s.seq,{trigger:true,angle:s.angle,distance:700,dx:(s.seq+s.id)%2?1:-1})};
        if(s.seq===1)Object.assign(data,{stream:1,compact:1,push:1,version:PROTOCOL,code,token:s.token});
        s.ws.send(JSON.stringify(data));
      }
    },50);
    const probe=()=>page.evaluate(()=>{
      const a=window.fixture,s=a.session;
      return {mode:a.mode,region:s?.region,stream:s?.stream,transport:s?.transport,tick:s?.decoder?.tick,
        players:s?.frame()?.players?.length,error:s?.error,ready:s?.channel?.ready,
        waiting:!!a.lobby.pending,status:document.querySelector('#coopStatus').textContent.split('\\n').at(-1)};
    });
    try{
      await page.waitForFunction(()=>window.fixture.session?.transport==='WS'&&fixture.session.frame().players.length===100);
    }catch(error){
      console.log('REGION failed UI',await probe());
      await page.screenshot({path:'diagnostics/region-debug.png'});
      throw error;
    }
    const measure=await page.evaluate(async()=>{
      const app=window.fixture,s=app.session,draw=app.scene.draw;
      const start=performance.now(),tick=s.decoder.tick;
      let frames=0;
      app.scene.draw=function(...args){draw.apply(this,args);frames++};
      await new Promise(resolve=>setTimeout(resolve,3000));
      app.scene.draw=draw;
      const duration=performance.now()-start;
      return {durationMs:Math.round(duration),fps:Math.round(frames*10000/duration)/10,
        ticks:s.decoder.tick-tick,players:s.frame().players.length,transport:s.transport,crowd:app.scene.crowd};
    });
    console.log('REGION Chrome '+JSON.stringify(measure));
    assert(measure.players===100&&measure.crowd&&measure.fps>0&&measure.ticks>0&&measure.transport==='WS');
    await page.screenshot({path:'diagnostics/region-100.png'});
    await page.keyboard.down('Tab');await page.waitForTimeout(300);
    await page.screenshot({path:'diagnostics/region-scores.png'});await page.keyboard.up('Tab');
    const old=await page.evaluate(()=>{
      const s=fixture.session;
      s.channel.socket.close();
      return {serial:s.frame().p.serial,tick:s.decoder.tick};
    });
    await page.waitForFunction(t=>fixture.session?.decoder?.tick>t+65&&fixture.session.transport==='WS',old.tick);
    assert.equal(await page.evaluate(()=>fixture.session.frame().p.serial),old.serial);
    assert.deepEqual(errors,[]);
    const file='dist/region-load.json',report=JSON.parse(fs.readFileSync(file,'utf8'));
    report.chrome={...measure,others:99,viewport:[1400,840],reconnected:true};
    fs.writeFileSync(file,JSON.stringify(report,null,2));
    console.log('REGION Chrome same seat after reconnect');
  }finally{
    clearInterval(timer);
    await page.close();
    for(const s of clients)s.ws.close();
    await mf.dispose();
  }
};
