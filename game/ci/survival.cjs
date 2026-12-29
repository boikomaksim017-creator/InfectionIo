// Run from GitHub Actions only. Use real HTTP/WS sessions and restart the
// sandboxed workerd instance on the same isolated storage directory.
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
module.exports=async function survival(browser,file){
  const {Miniflare}=require(process.env.RUNNER_TEMP+'/arena-runtime/node_modules/miniflare');
  const {RemoteSession}=await import('../src/network/RemoteSession.js');
  const source=fs.readFileSync('dist/arena/index.js','utf8');
  const script=source.replace('new GameApp(document.querySelector','window.fixture=new GameApp(document.querySelector');
  const path=fs.mkdtempSync(process.env.RUNNER_TEMP+'/life-');
  const open=()=>new Miniflare({modules:true,script,compatibilityDate:'2025-10-01',d1Databases:['DB'],
    durableObjects:{ARENAS:{className:'MatchActor',useSQLite:true}},durableObjectsPersist:path});
  const errors=[];
  let mf=open(),clients=[],code;
  const connect=async (action,i)=>{
    const s=new RemoteSession(new URL('/api',await mf.ready).href);
    await s.connect({action,code,profile:String(i).repeat(48),name:'Тест'+i});clients.push(s);
    return s;
  };
  const play=async ms=>{
    const start=performance.now();let last=start;
    while(performance.now()-start<ms){
      const now=performance.now();
      for(const s of clients){
        assert(!s.error,s.error);
        s.advance((now-last)/1000,()=>({dx:0,dy:0,angle:0}),()=>{});
      }
      last=now;await wait(16);
    }
  };
  const close=async()=>{
    await Promise.all(clients.map(s=>s.close()));clients=[];await mf.dispose();
  };
  try{
    const host=await connect('survival',1);code=host.code;
    assert(/^S[A-F0-9]{5}$/.test(code));
    assert(host.frame().survival);assert.equal(host.frame().players.length,1);
    host.pending={task:'build.chest.0'};await host.poll();
    await wait(100);
    const guest=await connect('join',2);
    assert.equal(guest.frame().survival.blocks.length,1);
    await play(1050);
    for(const s of clients)assert.equal(s.transport,'WS');
    host.pending={task:'pin.112400.189800'};await host.poll();await play(320);
    assert.deepEqual(host.frame().p.basePin,{x:112400,y:189800});
    assert.equal(guest.frame().p.basePin,null);
    assert(Number.isFinite(host.frame().survival.savedTick));
    assert.equal(host.frame().p.bag.wood,1);assert.equal(guest.frame().p.bag.wood,6);
    await host.close();clients.shift();await play(320);
    assert.equal(guest.frame().players.length,1);
    const tick=guest.decoder.tick;
    await close();mf=open();
    const back=await connect('join',1);
    assert(back.decoder.tick>=tick);
    assert.equal(back.frame().p.bag.wood,1);
    assert.deepEqual(back.frame().p.basePin,{x:112400,y:189800});
    await require('./field-mobile.cjs')(browser,(await mf.ready).href);
    assert.equal(back.frame().survival.blocks[0].kind,'chest');
    assert.equal(back.frame().players.length,1);
    console.log('SURVIVAL shared HTTP + WS, host departure, world and inventory after workerd restart OK');
    const page=await browser.newPage({viewport:{width:1400,height:840}});
    page.setDefaultTimeout(7500);page.on('pageerror',e=>{errors.push(e.message);console.log('SURVIVAL UI error',e.message)});
    try{
      await page.goto(pathToFileURL(file).href);
      await page.waitForSelector('#launch:enabled');
      await page.click('#longPlay');await page.click('#lifeSolo');
      await page.waitForSelector('#lifeStats:visible');
      await page.keyboard.press('l');await page.click('[data-field="track.depot"]');
      await page.waitForFunction(()=>document.querySelector('#lifeRoute').textContent.includes('B построить'));
      await page.keyboard.press('b');
      await page.waitForSelector('[data-field="choose.chest"]');
      await page.screenshot({path:'diagnostics/survival-build.png'});
      await page.click('[data-field="choose.chest"]');
      await page.mouse.move(1040,480);await page.keyboard.press('g');
      await page.waitForFunction(()=>document.querySelector('#lifeNotice').textContent.includes('готово'));
      await page.waitForFunction(()=>document.querySelector('#lifeRoute').textContent.includes('Склад'));
      await page.keyboard.press('i');
      await page.waitForSelector('#lifePanel:visible');
      await page.click('#lifeTabs [data-field="route"]');
      await page.click('[data-field="track.meds"]');
      await page.waitForFunction(()=>document.querySelector('#lifeRoute').textContent.includes('Лекарство'));
      await page.keyboard.press('Escape');
      await page.waitForSelector('#launch:visible');
      assert(await page.evaluate(()=>JSON.parse(localStorage.getItem('infection-long-v1')).world.blocks.length===1));
      await page.reload();await page.waitForSelector('#launch:enabled');await page.click('#longPlay');
      assert((await page.textContent('#lifeSolo')).includes('Продолжить'));
      await page.click('#lifeSolo');await page.waitForSelector('#lifeRoute:visible');
      assert((await page.textContent('#lifeRoute')).includes('Лекарство'));
      await page.screenshot({path:'diagnostics/survival-world.png'});
      await page.goto((await mf.ready).href);await page.waitForSelector('#launch:enabled');
      await page.click('#longPlay');await page.click('#lifeHost');
      await page.waitForFunction(()=>window.fixture.session?.transport==='WS'&&!!fixture.session.frame().survival);
      await page.keyboard.press('i');await page.waitForSelector('#lifePanel:visible');
      await page.screenshot({path:'diagnostics/survival-bag.png'});
      // Use a separate, local simulation in the instrumented web build.
      await page.reload();await page.waitForSelector('#launch:enabled');
      await page.click('#longPlay');await page.click('#lifeSolo');
      await page.waitForFunction(()=>window.fixture.session?.match?.survival);
      await page.keyboard.press('l');await page.click('[data-field="track.fort"]');
      await page.waitForFunction(()=>fixture.session.frame().p.guide==='fort');
      await page.evaluate(()=>{
        const g=fixture.session.match,s=g.survival.view(g.p).to;
        g.p.x=s.x;g.p.y=s.y+2220;g.follow();
      });
      await page.waitForFunction(()=>fixture.session.match.foes.some(z=>z.post));
      await page.evaluate(()=>{
        const g=fixture.session.match,s=g.survival.view(g.p).to;
        g.p.x=s.x;g.p.y=s.y+24;g.follow();
      });
      await page.waitForSelector('#lifeSite:visible');await page.waitForTimeout(210);
      assert(await page.evaluate(()=>{
        const site=document.querySelector('#lifeSite').getBoundingClientRect();
        const compass=document.querySelector('#lifeRoute').getBoundingClientRect();
        return site.top>compass.bottom&&site.bottom<window.innerHeight;
      }));
      await page.screenshot({path:'diagnostics/frontier-fort.png'});
      await page.evaluate(()=>{
        const g=fixture.session.match,e=g.survival.expeditions;
        const a=g.arena.start;
        g.p.x=a.x;g.p.y=a.y;g.follow();e.update();
      });
      await page.keyboard.press('l');await page.click('[data-field="track.wood"]');
      await page.waitForFunction(()=>fixture.session.frame().p.guide==='wood');
      await page.evaluate(()=>{
        const g=fixture.session.match,e=g.survival.expeditions,p=g.p;
        for(const a of e.live)if(a.kind==='wood'&&Math.hypot(a.x-g.arena.start.x,a.y-g.arena.start.y)<1050)
          for(const j of [1,-1]){
            p.x=a.x+76*j;p.y=a.y;
            if(!g.arena.solid(p.x,p.y)&&e.target(p)?.id===a.id&&!g.survival.nearItem(p)){g.follow();return}
          }
        throw Error('No usable pine near start');
      });
      await page.waitForFunction(()=>document.querySelector('#lifeAction').textContent.includes('Рубить'));
      await page.keyboard.press('g');await page.waitForFunction(()=>fixture.session.frame().p.bag.wood===10);
      await page.screenshot({path:'diagnostics/frontier-tools.png'});
      console.log('OUTPOST Chrome: guided expedition, guards, field gathering OK');
      await page.keyboard.press('l');await page.click('[data-field="track.camp"]');
      await page.waitForFunction(()=>fixture.session.frame().p.guide==='camp');
      await page.evaluate(()=>{
        const g=fixture.session.match,d=g.survival.view(g.p).to;
        g.p.x=d.x;g.p.y=d.y;g.p.bag={wood:42,stone:3,cloth:3};
        g.follow();g.survival.expeditions.update();
      });
      const project=async k=>{
        await page.keyboard.press('b');
        await page.click('[data-field="choose.'+k+'"]');
      };
      let total=0;
      const place=async(x,y)=>{
        const pos=await page.evaluate(([dx,dy])=>{
          const p=fixture.session.frame().p,q=fixture.scene.screen({x:p.x+dx,y:p.y+dy});
          const b=fixture.canvas.getBoundingClientRect();
          return [b.left+q.x*b.width/1400,b.top+(80+q.y)*b.height/840];
        },[x,y]);
        await page.mouse.move(...pos);await page.keyboard.press('g');
        await page.waitForFunction(n=>fixture.session.match.survival.base.all.length===n,++total);
      };
      await project('timber');await place(0,-168);await place(168,-168);await place(-168,-168);
      await page.keyboard.press('t');
      for(const s of [-1,1]){await place(236*s,-68);await place(236*s,100)}
      await page.keyboard.press('t');await place(-168,200);await place(168,200);
      await project('hatch');await place(0,200);await page.keyboard.press('Escape');
      await page.screenshot({path:'diagnostics/frontier-base.png'});
      await page.evaluate(()=>{fixture.session.match.p.y+=112;fixture.session.match.follow()});
      await page.waitForFunction(()=>document.querySelector('#lifeAction').textContent.includes('Открыть'));
      await page.keyboard.press('g');await page.waitForFunction(()=>fixture.session.match.survival.base.all.at(-1).open);
      await page.keyboard.press('g');await page.waitForFunction(()=>!fixture.session.match.survival.base.all.at(-1).open);
      console.log('OUTPOST Chrome: closed ten-panel perimeter, door opens and closes using G');
      // Leave enough room to close the door before the walker reaches the threshold.
      await page.evaluate(()=>{
        const g=fixture.session.match,b=g.survival.base.all.at(-1);
        const z=g.horde.create('normal',b.x,b.y+190);
        Object.assign(z,{heading:-Math.PI/2,roam:120,born:g.clock});
        g.foes=[z];
      });
      await page.keyboard.press('v');
      await page.waitForFunction(()=>fixture.field.sight&&fixture.session.match.foes[0].roam<119.7);
      assert(await page.evaluate(()=>{
        const g=fixture.session.match,z=g.foes[0],door=g.survival.base.all.at(-1);
        return !z.sees&&!z.target&&door.hp===78;
      }));
      await page.screenshot({path:'diagnostics/sight-closed.png'});
      await page.keyboard.press('g');
      await page.waitForFunction(()=>fixture.session.match.foes[0].sees);
      await page.screenshot({path:'diagnostics/sight-open.png'});
      await page.keyboard.press('g');
      await page.waitForFunction(()=>!fixture.session.match.survival.base.all.at(-1).open);
      await page.waitForFunction(()=>!fixture.session.match.foes[0].sees);
      // Reach the door while the last sighting is still fresh. No damage until a shot.
      await page.waitForFunction(()=>{
        const g=fixture.session.match,z=g.foes[0],door=g.survival.base.all.at(-1);
        return z.y-door.y<54&&z.cue==='sight';
      });
      await page.waitForTimeout(330);
      assert.equal(await page.evaluate(()=>fixture.session.match.survival.base.all.at(-1).hp),78);
      await page.mouse.click(1070,330);
      await page.waitForFunction(()=>fixture.session.match.foes[0].cue==='shot'&&fixture.session.match.survival.base.all.at(-1).hp<78);
      await page.keyboard.press('v');await page.waitForFunction(()=>!fixture.field.sight);
      await page.evaluate(()=>{fixture.session.match.foes=[]});
      console.log('SIGHT Chrome: closed door, open door, lost sight, actual gunshot, breach and V preview OK');
      // Set up a local expedition with three pickups, then use real keys and the transfer UI.
      await page.evaluate(()=>{
        const g=fixture.session.match,site=g.survival.view(g.p).to;
        g.p.x=site.x;g.p.y=site.y;
        g.p.bag={wood:18,stone:7,scrap:6,water:3,cloth:3,food:2,rounds:2};
        g.follow();
      });
      await project('box');await place(-105,-90);
      await project('chest');await place(105,-90);
      for(const [gun,ammo] of [[1,84],[2,22],[4,13]]){
        await page.evaluate(([gun,ammo])=>{
          const g=fixture.session.match;
          g.loot.push({x:g.p.x,y:g.p.y,gun,ammo});
        },[gun,ammo]);
        await page.waitForSelector('#takeGun:enabled');
        await page.keyboard.press('e');
        await page.waitForFunction(gun=>!fixture.session.match.loot.some(q=>q.gun===gun&&q.x===fixture.session.match.p.x&&q.y===fixture.session.match.p.y),gun);
      }
      await page.keyboard.press('3');await page.waitForFunction(()=>fixture.session.match.p.gun===2);
      await page.keyboard.press('2');await page.waitForFunction(()=>fixture.session.match.p.ammo===84);
      await page.keyboard.press('i');
      const gear=page.locator('[data-side="player"] .gearCell');
      await gear.nth(0).locator('.armSlot').dragTo(gear.nth(3));
      await page.waitForFunction(()=>fixture.session.match.p.slot===4&&fixture.session.match.p.ammo===84);
      await gear.nth(3).locator('.armSlot').dragTo(gear.nth(0));
      await page.waitForFunction(()=>fixture.session.match.p.slot===1);
      await page.keyboard.press('Escape');
      await page.evaluate(()=>{const g=fixture.session.match;g.p.x-=84;g.follow()});
      await page.waitForFunction(()=>document.querySelector('#lifeAction').textContent.includes('Сундук'));
      await page.screenshot({path:'diagnostics/armory-camp.png'});
      await page.keyboard.press('g');await page.waitForSelector('.trade [data-side="store"]');
      await page.click('[data-field^="stash."]');
      await page.waitForFunction(()=>fixture.session.frame().survival.block.rack.length===1);
      await page.click('[data-field="put.stone"]');
      await page.waitForSelector('[data-field="get.stone"]');
      await page.click('[data-field="quantity"]');await page.click('[data-field="getOne.stone"]');
      await page.waitForFunction(()=>fixture.session.frame().survival.block.store.stone===6);
      await page.screenshot({path:'diagnostics/armory-box.png'});
      const fits=()=>page.evaluate(()=>['#lifePanel',...['player','store'].map(k=>'[data-side="'+k+'"]')].every(sel=>{
        const el=document.querySelector(sel);
        return el&&el.scrollWidth<=el.clientWidth+1;
      }));
      assert(await fits(),'trade panel overflow');
      await page.setViewportSize({width:390,height:844});
      await page.waitForFunction(()=>window.innerWidth===390&&fixture.controls.layout===fixture.controls.size());
      await page.waitForSelector('.trade [data-side="player"]');
      assert(await page.evaluate(()=>document.querySelector('#lifePanel').clientHeight>=400),'trade panel too short');
      await page.screenshot({path:'diagnostics/armory-narrow.png'});
      assert(await fits(),'narrow trade panel overflow');
      await page.setViewportSize({width:1400,height:840});
      await page.waitForFunction(()=>window.innerWidth===1400&&fixture.controls.layout===fixture.controls.size());
      await page.locator('[data-side="store"] .armSlot').first().dragTo(page.locator('[data-side="player"] .carryTitle'));
      await page.waitForFunction(()=>fixture.session.frame().survival.block.rack.length===0);
      await page.keyboard.press('Escape');
      await page.evaluate(()=>{const g=fixture.session.match;g.p.x+=168;g.follow()});
      await page.waitForFunction(()=>document.querySelector('#lifeAction').textContent.includes('Склад'));
      await page.keyboard.press('g');await page.click('[data-field^="stash."]');
      await page.waitForFunction(()=>fixture.session.frame().survival.block.rack[0]?.ammo===84);
      await page.keyboard.press('Escape');await page.keyboard.press('Escape');
      await page.reload();await page.waitForSelector('#launch:enabled');
      await page.click('#longPlay');await page.click('#lifeSolo');
      await page.waitForFunction(()=>fixture.session.frame().survival?.block?.rack[0]?.ammo===84);
      await page.keyboard.press('g');await page.click('.moveArm[data-field^="draw."]');
      await page.waitForFunction(()=>fixture.session.frame().p.arms.some(a=>a?.ammo===84));
      console.log('ARMORY Chrome pickup, belt reordering, narrow layout, stack splitting, chest drag, warehouse reload and withdrawal OK');
      assert.deepEqual(errors,[]);
      console.log('SURVIVAL Chrome file:// solo, build, compass, save, reload, online lobby and WS OK');
    }catch(error){
      console.log('SURVIVAL failed at',await page.evaluate(()=>[document.querySelector('#lifeHint')?.textContent,document.querySelector('#lifeNotice')?.textContent]));
      await page.screenshot({path:'diagnostics/survival-error.png'});throw error;
    }finally{await page.close()}
  }finally{await close();fs.rmSync(path,{recursive:true,force:true})}
};
