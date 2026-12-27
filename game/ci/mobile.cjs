const assert=require('node:assert/strict');

// Run the release bundle with a deterministic network gap in a portrait Chrome context.
module.exports=async function mobile(browser,base){
  const {Rooms}=await import('../server/Rooms.js');
  const {PROTOCOL}=await import('../src/network/protocol.js');
  const data=new Rooms().handle({version:PROTOCOL,action:'quick'},0);
  data.token='fixture';
  const player=data.packet.players[0];
  data.packet.events=[{kind:'blood',tick:0,type:'normal',x:player.x-90,y:player.y-170,
    lethal:true,explosive:true,dx:1,dy:0}];
  const ctx=await browser.newContext({viewport:{width:393,height:748},deviceScaleFactor:2.4,isMobile:true,hasTouch:true});
  const page=await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  try{
    await page.addInitScript(initial=>{
      const callbacks=[],waiting=[];
      let hud=0,labels=0;
      const write=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(text,...args){
        if(String(text).startsWith('ВОЛНА'))hud++;
        if(text==='Игрок 1')labels++;
        return write.call(this,text,...args);
      };
      window.requestAnimationFrame=cb=>callbacks.push(cb);
      window.drawAt=ms=>{
        const batch=callbacks.splice(0);
        const before=hud,people=labels;
        for(const callback of batch)callback(ms);
        if(hud<=before||labels<=people)throw Error('Missing HUD or survivor at '+ms+' ms');
      };
      const original=window.fetch;
      window.fetch=(url,options)=>{
        if(url!=='/api')return original(url,options);
        const {action}=JSON.parse(options.body);
        if(action==='quick')return Promise.resolve(Response.json(initial));
        if(action==='poll')return new Promise(resolve=>waiting.push(resolve));
        return Promise.resolve(Response.json({}));
      };
      window.deliver=tick=>{
        const packet={...initial.packet,tick,events:[]};
        waiting.shift()(Response.json({packet}));
      };
    },data);
    await page.goto(base);
    await page.waitForFunction(()=>!document.querySelector('#launch').disabled,null,{polling:40});
    await page.evaluate(()=>document.querySelector('#quick').click());
    await page.waitForFunction(()=>document.querySelector('section').hidden&&document.querySelector('#coop').hidden,null,{polling:40});
    await page.evaluate(()=>{
      // Drops have landed by 450 ms, but the next valid packet is only one tick ahead.
      for(let ms=0;ms<=450;ms+=50)window.drawAt(ms);
      window.deliver(1);
    });
    await page.evaluate(()=>{
      for(let ms=466;ms<800;ms+=16)window.drawAt(ms);
      window.deliver(55);
    });
    await page.evaluate(()=>window.drawAt(805));
    assert.deepEqual(errors,[]);
    console.log('MOBILE complete frames after delayed blood impact and recovery');
  }finally{
    await page.screenshot({path:'diagnostics/mobile-impact.png'}).catch(()=>{});
    await ctx.close();
  }
};
