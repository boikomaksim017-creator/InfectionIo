// Exercise a real workerd/D1 runtime in the GitHub runner. No remote account or credentials.
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
module.exports=async function arena(){
  const target=process.env.RUNNER_TEMP+'/arena-runtime';
  execFileSync('npm',['install','--prefix',target,'--ignore-scripts','--no-audit','--no-fund',
    'miniflare@4.20251011.0'],{stdio:'inherit'});
  const {Miniflare}=require(target+'/node_modules/miniflare');
  await require('./region-load.cjs')();
  const {RemoteSession}=await import('../src/network/RemoteSession.js');
  const {FrameMonitor}=await import('../src/client/Performance.js');
  const mf=new Miniflare({modules:true,scriptPath:'dist/arena/index.js',compatibilityDate:'2025-10-01',
    d1Databases:['DB'],durableObjects:{ARENAS:{className:'MatchActor',useSQLite:true}}});
  const clients=[];
  try{
    const address=await mf.ready;
    const db=await mf.getD1Database('DB');
    for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()){
      for(const sql of fs.readFileSync('drizzle/'+f,'utf8').split(';'))
        if(sql.trim())await db.prepare(sql).run();
    }
    for(let i=0;i<6;i++){
      const s=new RemoteSession(new URL('/api',address).href);
      await s.connect({action:'quick'});clients.push(s);
      assert(s.actor&&s.reportId===clients[0].reportId);
      s.metrics=new FrameMonitor(true);s.metrics.active=true;
    }
    async function play(ms,players){
      const start=performance.now();let last=start;
      while(performance.now()-start<ms){
        const now=performance.now();
        for(const s of players){
          assert(!s.error,s.error);
          s.advance((now-last)/1000,()=>({dx:0,dy:0,trigger:false,angle:0}),()=>{});
        }
        last=now;await wait(16);
      }
    }
    // All seats have been admitted, but no socket has sent gameplay yet.
    // Wait only in the fixture, to exercise the asynchronous preparation deterministically.
    await wait(150);
    await play(3600,clients);
    const warm=clients.reduce((n,s)=>n+s.metrics.warm,0);
    console.log('ARENA successful prepared claims='+warm);
    assert(warm>0,'no prepared snapshot claimed through the object binding');
    const m=clients[0].metrics;
    m.queue.push({clientTick:clients[0].decoder.tick,frames:240,avg:60,ms:4000,spikeCount:1,
      spikes:[[14,201.3,1,167,0,5,12,50,100,2,2,.5,.5,184,3700,1]]});
    await play(500,clients);
    const diagnostic=await db.prepare(fs.readFileSync('tools/cloudflare-spikes.sql','utf8')).first();
    assert.equal(diagnostic.ms,201.3);assert.equal(diagnostic.srv,167);
    await db.prepare(fs.readFileSync('tools/cloudflare-summary.sql','utf8')).all();
    console.log('ARENA D1 slow command and summary queries OK');
    const report=clients.map(s=>[s.metrics.actor,s.metrics.ram,s.metrics.pushes,s.decoder.tick]);
    console.log('ARENA six sockets [actor, RAM, pushed, tick] '+JSON.stringify(report));
    assert(report.every(([a,m,p,t])=>a>=10&&m>=8&&p>0&&t>50));
    assert(clients.every(s=>s.frame().players.length===6));
    // A valid seat must not be usable on an unrelated actor, even with its full token.
    const {PROTOCOL,command}=await import('../src/network/protocol.js');
    const original=clients[0];
    const other=original.reportId.replace(/^./,d=>d==='0'?'1':'0');
    await new Promise((resolve,reject)=>{
      const socket=new WebSocket(address.href.replace('http:','ws:')+'stream','arena.'+other);
      const timer=setTimeout(()=>{socket.close();reject(Error('misrouted connection was not closed'))},2500);
      socket.onopen=()=>socket.send(JSON.stringify({version:PROTOCOL,stream:1,code:original.code,
        token:original.token,input:command(original.seq+1),since:0}));
      socket.onmessage=()=>reject(Error('wrong actor returned a game frame'));
      socket.onclose=()=>{clearTimeout(timer);resolve()};
    });
    console.log('ARENA cross-match request rejected');
    const s=clients[0],id=s.frame().p.serial,tick=s.decoder.tick;
    s.channel.socket.close();
    await play(4200,clients);
    assert(s.metrics.http>0&&s.channel?.memory&&s.decoder.tick>tick&&s.frame().p.serial===id);
    assert.equal(s.frame().players.length,6);
    console.log('ARENA reconnect via HTTP and back to the same actor');

    // The full first arena stays allocated. Two fresh profiles meet in a new one.
    const add=async()=>{
      const session=new RemoteSession(new URL('/api',address).href);
      await session.connect({action:'quick'});
      clients.push(session);
      session.metrics=new FrameMonitor(true);session.metrics.active=true;
      return session;
    };
    const host=await add();
    assert.notEqual(host.reportId,original.reportId);
    await play(650,[host]);
    assert(host.channel?.memory);
    const before=host.decoder.tick,serial=host.frame().p.serial;
    const [guest]=await Promise.all([add(),play(450,[host])]);
    assert.equal(host.reportId,guest.reportId);
    await play(1400,[host,guest]);
    for(const c of [host,guest]){
      assert(c.channel?.memory&&c.decoder.tick>before);
      assert.equal(c.frame().players.length,2);
      assert.equal(c.metrics.errors,0);
    }
    assert.equal(host.frame().p.serial,serial);
    console.log('ARENA late join [actor, RAM, journal, HTTP, warm] '+JSON.stringify(
      [host,guest].map(({metrics:m})=>[m.actor,m.ram,m.ws-m.ram,m.http,m.warm])));
  }finally{
    await Promise.allSettled(clients.map(s=>s.close()));
    await mf.dispose();
  }
};
