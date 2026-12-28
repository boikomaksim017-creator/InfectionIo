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
  // Feed the real remote client a nearby weapon without entering a public match.
  player.hp=14;player.score=7120;
  player.nearItem={x:player.x+22,y:player.y,gun:1,ammo:120};
  data.packet.frame.loot=[player.nearItem];
  await touchControls(browser,base,data);
  await lastRoundOnPhone(browser,base);
};

// Real Chrome touch events, with the network isolated from public matchmaking.
async function touchControls(browser,base,data){
  const ctx=await browser.newContext({viewport:{width:393,height:748},deviceScaleFactor:2.4,isMobile:true,hasTouch:true});
  const page=await ctx.newPage();
  const cdp=await ctx.newCDPSession(page);
  await page.addInitScript(()=>{
    const draw=CanvasRenderingContext2D.prototype.fillText;
    // This suite verifies exact unrotated protocol values in classic mode.
    localStorage.setItem('infection-iso','0');
    window.signals=new Set();
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){
      if(text==='КРИТИЧНО'||text==='7120'||text==='ОЧКИ')window.signals.add(text);
      return draw.call(this,text,...args);
    };
  });
  const errors=[],commands=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(8000);
  await page.route('**/api',route=>{
    const {action,input}=route.request().postDataJSON();
    if(input)commands.push(input);
    return route.fulfill({json:action==='quick'?data:{}});
  });
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const point=async(selector,id)=>{
    const b=await page.locator(selector).boundingBox();
    assert(b&&b.y>=0&&b.y+b.height<=page.viewportSize().height,selector+' must fit');
    return {x:b.x+b.width/2,y:b.y+b.height/2,id};
  };
  async function expectInput(label,check){
    const from=commands.length;
    for(let i=0;i<35;i++){
      await page.waitForTimeout(40);
      if(commands.length>=from+2&&check(commands.at(-1)))return;
    }
    const {dx,dy,trigger}=commands.at(-1)||{};
    console.log('MOBILE events',await page.evaluate(()=>window.observed));
    assert.fail(label+' '+JSON.stringify({dx,dy,trigger}));
  }
  try{
    await page.goto(base);
    await page.tap('#quick');
    await page.waitForSelector('#coop',{state:'hidden'});
    await expectInput('idle',c=>!c.trigger&&!c.dx);
    assert(await page.evaluate(()=>window.signals.size===3),'missing critical health or score in online HUD');
    console.log('MOBILE remote frame shows critical health and score');
    const from=commands.length;
    await page.tap('#takeGun');
    for(let i=0;i<35&&!commands.slice(from).some(c=>c.swap);i++)await page.waitForTimeout(40);
    await expectInput('pickup released',c=>!c.trigger&&!c.swap);
    assert.equal(commands.slice(from).filter(c=>c.swap).length,1);
    assert(!commands.slice(from).some(c=>c.trigger));
    console.log('MOBILE card sent exactly one swap without firing');
    await page.screenshot({path:'diagnostics/online-pickup.png',scale:'css'});
    await page.evaluate(()=>{
      window.observed=[];
      for(const type of ['pointerup','pointerdown','pointercancel','lostpointercapture']){
        document.addEventListener(type,e=>window.observed.push([type,e.pointerId,e.target.id,e.clientX]));
      }
    });
    const center=await point('main > canvas',1);
    const arena=await page.locator('main > canvas').boundingBox();
    console.log('DISPLAY portrait 393x748 field='+Math.round(arena.width)+'x'+Math.round(arena.height));
    const aim={...center,x:center.x+70};
    await touch('touchStart',aim);
    await expectInput('first finger fires',c=>c.trigger);
    const extra={...center,id:2,x:center.x-65};
    await touch('touchStart',aim,extra);
    await touch('touchEnd',extra);
    const lifted=await page.evaluate(()=>window.observed.find(e=>e[0]==='pointerup'));
    assert(Math.abs(lifted[3]-extra.x)<2,'second contact must be lifted');
    await expectInput('lifting another finger must not break held fire',c=>c.trigger&&Math.cos(c.angle)>.8);
    await touch('touchMove',{...aim,y:aim.y-50});
    await expectInput('canvas drag stays active',c=>c.trigger&&c.angle<-.25);
    await touch('touchCancel');
    await expectInput('cancel stops fire',c=>!c.trigger);
    const left=await point('#movePad',3),right=await point('#firePad',4);
    await page.screenshot({path:'diagnostics/touch-portrait.png'});
    await page.evaluate(()=>{
      const draw=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(text,...args){
        if(text==='ИГРОК')window.rankSeen=true;
        return draw.call(this,text,...args);
      };
    });
    await page.tap('#touchRank');
    await page.waitForFunction(()=>window.rankSeen);
    await page.tap('#touchRank');
    await page.evaluate(()=>window.rankSeen=false);
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(()=>window.rankSeen),false);
    await touch('touchStart',aim);
    await touch('touchMove',{...aim,y:24});
    await expectInput('drag outside canvas',c=>c.trigger&&c.angle<-.8);
    await touch('touchEnd');
    await expectInput('release outside canvas',c=>!c.trigger);
    const diameter=(await page.locator('#firePad').boundingBox()).width;
    console.log('MOBILE default portrait stick='+Math.round(diameter));
    assert(diameter>=138);
    const walk={...left,x:left.x+diameter*.39},fire={...right,y:right.y-diameter*.39};
    const partial={...right,y:right.y-diameter*.27};
    const noShotsFrom=commands.length;
    await touch('touchStart',fire);
    await expectInput('no shot on outer tap',c=>!c.trigger);
    await touch('touchEnd');
    await touch('touchStart',right);
    await expectInput('no shot on center tap',c=>!c.trigger);
    await touch('touchMove',partial);
    await expectInput('aim before full extension',c=>!c.trigger&&Math.sin(c.angle)<-.9);
    assert(!commands.slice(noShotsFrom).some(c=>c.trigger));
    await touch('touchMove',fire);
    await expectInput('full extension starts fire',c=>c.trigger);
    await page.screenshot({path:'diagnostics/stick-fire.png',scale:'css'});
    await touch('touchMove',partial);
    await expectInput('return inside stops fire',c=>!c.trigger);
    await touch('touchEnd');
    console.log('MOBILE no tap fire, aim only, full travel, return to idle');
    await touch('touchStart',walk);
    await touch('touchStart',walk,right);
    await touch('touchMove',walk,fire);
    await expectInput('two sticks',c=>c.dx>.65&&c.trigger&&Math.sin(c.angle)<-.9);
    await touch('touchEnd',walk);
    await expectInput('release movement only',c=>!c.dx&&c.trigger);
    await touch('touchStart',walk,fire);
    await expectInput('recover movement',c=>c.dx>.65&&c.trigger);
    await touch('touchCancel');
    await expectInput('two releases',c=>!c.dx&&!c.dy&&!c.trigger);
    await touch('touchStart',walk);
    await expectInput('move again',c=>c.dx>.65&&!c.trigger);
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await expectInput('blur',c=>!c.dx&&!c.trigger);
    await touch('touchEnd');
    await page.tap('#touchMenu');
    await page.waitForSelector('#mainMenu');
    await page.tap('#launch');
    await page.waitForSelector('#touchControls');
    await page.setViewportSize({width:748,height:393});
    const stick=await point('#movePad',5);
    await touch('touchStart',{...stick,y:stick.y+45});
    await expectInput('landscape',c=>c.dy>.65&&!c.trigger);
    await touch('touchEnd');
    await expectInput('landscape release',c=>!c.dy);
    // Keep both contacts down while the embedded game switches layouts.
    const shot=await point('#firePad',6);
    const down={...stick,y:stick.y+45};
    await touch('touchStart',down,shot);
    await touch('touchMove',down,{...shot,x:shot.x-60});
    await expectInput('held before resize',c=>c.dy>.65&&c.trigger&&Math.cos(c.angle)<-.9);
    await page.setViewportSize({width:393,height:748});
    const idle=c=>!c.dx&&!c.dy&&!c.trigger&&!c.swap;
    await expectInput('resize must stop stale commands',idle);
    assert(await page.evaluate(()=>['movePad','firePad'].every(id=>{
      const el=document.getElementById(id);
      return !el.firstElementChild.style.transform&&window.observed.every(([,pid])=>!el.hasPointerCapture(pid));
    })));
    await touch('touchEnd');
    const again=await point('#movePad',7);
    await touch('touchStart',{...again,x:again.x-45});
    await expectInput('fresh drag after resize',c=>c.dx<-.65&&!c.trigger);
    await page.setViewportSize({width:393,height:608});
    await expectInput('height change',idle);
    await touch('touchEnd');
    const target=await point('main > canvas',8);
    await touch('touchStart',{...target,x:target.x+70});
    await expectInput('direct aim before container resize',c=>c.trigger);
    await page.evaluate(()=>document.querySelector('main').style.width='83vw');
    await expectInput('container resize',idle);
    await touch('touchEnd');
    const current=await point('main > canvas',9);
    await touch('touchStart',{...current,x:current.x-65});
    await expectInput('direct aim in resized canvas',c=>c.trigger&&Math.cos(c.angle)<-.85);
    await touch('touchEnd');
    await expectInput('release after resize',idle);
    await page.keyboard.down('KeyD');
    await page.mouse.move(current.x-60,current.y);
    await page.mouse.down();
    await expectInput('held keyboard and mouse',c=>c.dx===1&&c.trigger);
    await page.setViewportSize({width:430,height:440});
    await expectInput('keyboard and mouse resize',idle);
    await page.mouse.up();
    await page.keyboard.up('KeyD');
    await point('#firePad',10);
    await point('#movePad',11);
    await page.keyboard.down('KeyA');
    await expectInput('fresh keyboard after resize',c=>c.dx===-1&&!c.trigger);
    await page.keyboard.up('KeyA');
    await expectInput('fresh key release',idle);
    console.log('MOBILE active resize, height change, container, fresh gestures, keyboard and mouse');
    assert.deepEqual(errors,[]);
    console.log('MOBILE independent pointers and cancelled drag');
  }finally{
    await page.screenshot({path:'diagnostics/touch.png'}).catch(()=>{});
    await ctx.close();
  }
}

// Use the real room simulation with an isolated, deterministic last magazine.
// Never change the inventory of anyone playing in a live arena.
async function lastRoundOnPhone(browser,base){
  const {Room}=await import('../server/Rooms.js');
  const {Layout}=await import('../src/world/layout.js');
  const room=new Room('Q00001',Layout.empty(),5),g=room.game;
  room.started=true;
  g.foes=[];g.packs=[];g.horde.nextSpawn=60;
  Object.assign(g.p,{gun:5,ammo:1,energy:6});
  const initial=room.join(0,'Runner'),peer=room.peers.get(initial.token),x=g.p.x;
  const ctx=await browser.newContext({viewport:{width:852,height:393},isMobile:true,hasTouch:true});
  try{
    const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
    page.setDefaultTimeout(8000);
    const errors=[],shots=[],inputs=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/api',route=>{
      const {action,input}=route.request().postDataJSON();
      if(action==='quick')return route.fulfill({json:initial});
      if(action!=='poll')return route.fulfill({json:{}});
      if(input.trigger)inputs.push(input);
      peer.accept(input,g.tick*17);
      for(let i=0;i<2;i++){
        room.step(g.tick*17);
        for(const e of g.events)if(e.kind==='sound'&&e.owner===g.p.serial)shots.push(e.key);
      }
      return route.fulfill({json:room.state(peer)});
    });
    await page.addInitScript(()=>{
      const draw=CanvasRenderingContext2D.prototype.fillText;
      window.positions=[];
      CanvasRenderingContext2D.prototype.fillText=function(label,x,y,...args){
        if(label==='Runner')window.positions.push(x);
        return draw.call(this,label,x,y,...args);
      };
    });
    await page.goto(base);
    await page.tap('#quick');
    await page.waitForFunction(()=>window.positions.length>1);
    const point=async(selector,id)=>{
      const b=await page.locator(selector).boundingBox();
      return {id,x:b.x+b.width/2,y:b.y+b.height/2};
    };
    const left=await point('#movePad',1),right=await point('#firePad',2);
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    await touch('touchStart',left,right);
    await touch('touchMove',{...left,x:left.x+65},{...right,y:right.y-65});
    for(let i=0;i<60&&shots.length<2;i++)await page.waitForTimeout(50);
    assert.deepEqual(shots.slice(0,2),[5,0]);
    assert(inputs.some(i=>i.dx>.65&&i.dy<-.65&&Math.abs(i.angle+Math.PI*.75)<.05));
    const after=g.p.x;
    assert(after>x);
    await page.waitForFunction(start=>window.positions.at(-1)>start+15,after);
    // The projected pose is predicted locally and may lead the next room poll.
    // Keep the stick held until the authoritative simulation advances too.
    for(let i=0;i<60&&g.p.x<=after;i++)await page.waitForTimeout(25);
    await touch('touchEnd');
    assert(g.p.x>after);
    assert(await page.evaluate(start=>window.positions.every(x=>Number.isFinite(x)&&x>=start-1),x));
    assert.deepEqual(errors,[]);
    console.log('MOBILE wave 5, held both sticks through last machine gun round and pistol, kept moving');
  }finally{await ctx.close()}
}
