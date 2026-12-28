import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { highlands } from '../src/world/Region.js';
import { stockCity } from '../src/world/layout.js';
import { PROTOCOL,command } from '../src/network/protocol.js';

// Opt-in after publication. Use a short-lived private room, never the public queue.
const event=process.env.GITHUB_ACTIONS&&process.env.GITHUB_EVENT_NAME==='push'&&
  JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
if(event?.head_commit?.message?.includes('[check-live]')){
  test('published Sites Worker: two real clients, input acknowledgements and latency',async()=>{
    const origin='https://infection-io-coop.alikemeerkat256.chatgpt.site';
    const page=await fetch(origin+'/',{signal:AbortSignal.timeout(6000)});
    assert(page.ok);
    const {version}=JSON.parse(readFileSync(new URL('../package.json',import.meta.url)));
    assert((await page.text()).includes('Infection.io • '+version));
    async function post(data){
      const res=await fetch(origin+'/api',{method:'POST',redirect:'error',
        signal:AbortSignal.timeout(6000),headers:{'Content-Type':'application/json',Origin:origin},
        body:JSON.stringify({version:PROTOCOL,...data})});
      if(!res.ok)throw Error(data.action+' HTTP '+res.status);
      return res.json();
    }
    const clients=[],times=[];
    try{
      const host=await post({action:'create',layout:stockCity,name:'Test A',first:1});
      clients.push(host);
      clients.push(await post({action:'join',code:host.code,name:'Test B'}));
      assert.match(host.reportId,/^[0-9A-F]{12}$/);
      assert.equal(clients[1].reportId,host.reportId);
      assert(!('reportId' in clients[1].packet));
      const last=[-1,-1],ack=[0,0],start=clients[1].packet.tick;
      for(let seq=1;seq<=14;seq++){
        await Promise.all(clients.map(async({code,token},i)=>{
          const at=performance.now();
          const {packet}=await post({action:'poll',code,token,since:last[i],
            input:command(seq,{trigger:true,angle:i*Math.PI,dy:seq%4<2?1:-1})});
          times.push(performance.now()-at);
          assert.equal(packet.players.length,2);
          assert(packet.tick>=last[i]);
          last[i]=packet.tick;ack[i]=packet.ack;
        }));
      }
      times.sort((a,b)=>a-b);
      console.log('LIVE clients=2 requests='+times.length+' p50='+Math.round(times[14])+
        'ms p95='+Math.round(times[26])+'ms ticks='+last.join('/')+' ack='+ack.join('/'));
      assert(last.every(t=>t>start));assert(ack.every(n=>n>=12));
    }finally{
      for(const {code,token} of clients.reverse())await post({action:'leave',code,token}).catch(()=>{});
    }
  });
  test('published Sites Worker: two clients share an 8 km region',async()=>{
    const { RemoteSession }=await import('../src/network/RemoteSession.js');
    const endpoint='https://infection-io-coop.alikemeerkat256.chatgpt.site/api';
    const a=new RemoteSession(endpoint),b=new RemoteSession(endpoint);
    try{
      const map=highlands(80);
      await a.connect({action:'create',layout:map,name:'Region A',skin:1001,first:1});
      await b.connect({action:'join',code:a.code,name:'Region B',skin:1002});
      await a.poll();
      for(const s of [a,b]){
        const f=s.frame();
        assert.equal(f.arena.width,336000);
        assert.equal(f.activeGun,27);
        assert.equal(f.p.hp,150);
        assert.deepEqual(f.players.map(p=>p.skin),[1001,1002]);
        assert.equal(f.players.length,2);
        assert.deepEqual(f.arena.layout.tiles,map.tiles);
        assert(Math.abs(f.p.x-map.items[0].x)<200);
      }
      console.log('REGION LIVE 8 km, two clients, '+map.items.length+' objects');
    }finally{await a.close();await b.close()}
  });
  test('published Sites Worker: continuous predicted input with real transport',async()=>{
    const { RemoteSession }=await import('../src/network/RemoteSession.js');
    const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const endpoint='https://infection-io-coop.alikemeerkat256.chatgpt.site/api';
    const a=new RemoteSession(endpoint),b=new RemoteSession(endpoint);
    try{
      await a.connect({action:'create',layout:stockCity,name:'Input A',first:1});
      await b.connect({action:'join',code:a.code,name:'Input B'});
      await a.poll();
      const started=performance.now(),gaps=[];
      let previous=started,updated=started,seen=a.decoder.tick;
      const startX=a.frame().p.x;
      let displayTime=a.frame().clock;
      while(performance.now()-started<3500){
        const now=performance.now(),dt=(now-previous)/1000;
        previous=now;
        const dy=Math.floor((now-started)/600)%2?1:-1;
        a.advance(dt,()=>({dx:1,dy,angle:0,trigger:true}),()=>{});
        b.advance(dt,()=>({dx:-1,dy,angle:3,trigger:true}),()=>{});
        assert(a.frame().clock>=displayTime,'presentation clock rewound during live input');
        displayTime=a.frame().clock;
        if(a.decoder.tick>seen){
          gaps.push(now-updated);
          seen=a.decoder.tick;updated=now;
        }
        assert(!a.error&&!b.error);
        await pause(16);
      }
      gaps.sort((a,b)=>a-b);
      console.log('LIVE pair transport='+[a,b].map(s=>s.channel?.ready?(s.channel.memory?'RAM':'WS '+s.channel.incremental+'/'+s.channel.updates):'HTTP').join('/'));
      console.log('LIVE pipeline frames='+gaps.length+' median update gap='+Math.round(gaps[Math.floor(gaps.length/2)])+
        'ms server ticks='+seen+' rtt='+Math.round(a.rtt)+'ms');
      assert(gaps.length>=4);
      assert(seen>0);
      assert(a.frame().p.x>startX);
    }finally{
      await a.close();await b.close();
    }
  });
  test('published Sites Worker: three shooters, reconnect and clean departure',async()=>{
    const {RemoteSession}=await import('../src/network/RemoteSession.js');
    const endpoint='https://infection-io-coop.alikemeerkat256.chatgpt.site/api';
    const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const sessions=Array.from({length:3},()=>new RemoteSession(endpoint));
    const [a,b,c]=sessions;
    const profile=Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('');
    const back=new RemoteSession(endpoint);
    try{
      await a.connect({action:'create',layout:stockCity,name:'A',first:1});
      await b.connect({action:'join',code:a.code,name:'B'});
      await c.connect({action:'join',code:a.code,name:'C',profile});
      await Promise.all([a.poll(),b.poll()]);
      const start=performance.now(),gaps=[];
      let previous=start,seen=a.decoder.tick,updated=start;
      while(performance.now()-start<4600){
        const now=performance.now(),dt=(now-previous)/1000;
        previous=now;
        sessions.forEach((s,i)=>{
          s.advance(dt,()=>({dx:0,dy:Math.floor((now-start)/650)%2?1:-1,trigger:true,angle:i*2}),()=>{});
          assert(!s.error);
          assert.equal(s.frame().players.length,3);
        });
        if(a.decoder.tick>seen){
          gaps.push(now-updated);seen=a.decoder.tick;updated=now;
        }
        await pause(16);
      }
      gaps.sort((x,y)=>x-y);
      console.log('LIVE trio transport='+sessions.map(s=>s.channel?.ready?(s.channel.memory?'RAM':'WS '+s.channel.incremental+'/'+s.channel.updates):'HTTP').join('/'));
      console.log('LIVE trio frames='+gaps.length+' median gap='+Math.round(gaps[Math.floor(gaps.length/2)])+
        'ms p95 gap='+Math.round(gaps[Math.floor(gaps.length*.95)])+'ms rtt='+sessions.map(s=>Math.round(s.rtt)).join('/')+'ms');
      assert(gaps.length>=5);
      await back.connect({action:'join',code:a.code,name:'C',profile});
      assert.equal(back.id,c.id);
      assert.equal(back.frame().players.length,3);
      await c.close();
      await pause(80);
      await back.poll();
      assert.equal(back.frame().players.length,3);
      await back.close();
      await pause(100);
      await a.poll();
      assert.equal(a.frame().players.length,2);
    }finally{
      for(const s of [back,c,b,a])await s.close();
    }
  });
}

if(event?.head_commit?.message?.includes('[check-live]')){
  test('published WebSocket path and delta delivery',async()=>{
    const origin='https://infection-io-coop.alikemeerkat256.chatgpt.site';
    const socket=new WebSocket(origin.replace('https:','wss:')+'/stream');
    const clients=[];
    const post=async data=>{
      const r=await fetch(origin+'/api',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},
        body:JSON.stringify({version:PROTOCOL,...data}),signal:AbortSignal.timeout(6000)});
      assert(r.ok);return r.json();
    };
    const next=type=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Stream timeout')),5000);
      socket['on'+type]=e=>{clearTimeout(timer);resolve(e)};
      socket.onerror=e=>{clearTimeout(timer);reject(Error('WebSocket '+(e.message||'error')))};
      socket.onclose=e=>{clearTimeout(timer);reject(Error('Socket closed '+e.code))};
    });
    try{
      await next('open');
      console.log('SOCKET upgrade accepted');
      const {Delta}=await import('../src/network/Delta.js');
      const decoder=new Delta();
      const a=await post({action:'create',layout:stockCity,name:'WS A',first:1});clients.push(a);
      clients.push(await post({action:'join',code:a.code,name:'WS B'}));
      let since=-1,bytes=0,full=0;
      const times=[];
      for(let seq=1;seq<=14;seq++){
        const at=performance.now(),reply=next('message');
        socket.send(JSON.stringify({version:PROTOCOL,stream:1,code:a.code,token:a.token,input:command(seq,{dy:1}),since}));
        const {data}=await reply;
        times.push(performance.now()-at);
        const frame=decoder.decode(JSON.parse(data));
        assert.equal(frame.players.length,2);
        assert(frame.tick>since);since=frame.tick;
        bytes+=data.length;full+=JSON.stringify(frame).length;
      }
      times.sort((a,b)=>a-b);
      console.log('SOCKET p50='+Math.round(times[7])+'ms p95='+Math.round(times[13])+'ms size='+Math.round(bytes/full*100)+'%');
    }finally{
      socket.close();
      for(const {code,token} of clients.reverse())await post({action:'leave',code,token}).catch(()=>{});
    }
  });
}

if(event?.head_commit?.message?.includes('[check-live]')){
  test('private match continues in memory after teammate leaves, then resumes over HTTP',async()=>{
    const {RemoteSession}=await import('../src/network/RemoteSession.js');
    const endpoint='https://infection-io-coop.alikemeerkat256.chatgpt.site/api';
    const a=new RemoteSession(endpoint),b=new RemoteSession(endpoint);
    const delay=ms=>new Promise(r=>setTimeout(r,ms));
    try{
      // A dead player intentionally stops reconnecting. Keep the full stock
      // scene and enemy count but spawn this transport fixture's wave far away.
      const {Arena}=await import('../src/world/Arena.js');
      const layout=structuredClone(stockCity),arena=new Arena(layout);
      const far=arena.sites.filter(q=>Math.hypot(q.x-arena.start.x,q.y-arena.start.y)>1600);
      assert(far.length>=8);
      for(let i=0;i<8;i++)layout.items.push({t:'nest',...far[Math.floor(i*far.length/8)]});
      await a.connect({action:'create',layout,first:1});
      await b.connect({action:'join',code:a.code});
      await a.poll();
      await b.close();
      let previous=performance.now(),seen=a.decoder.tick,at=previous;
      let watch,extra=0,compact=0;
      const start=previous,times=[],gaps=[];
      while(performance.now()-start<4200){
        const now=performance.now();
        a.advance((now-previous)/1000,()=>({dx:0,dy:Math.sin(now/500),trigger:true,angle:0}),()=>{});
        previous=now;
        if(a.channel&&watch!==a.channel){
          watch=a.channel;
          watch.socket.addEventListener('close',event=>console.log('LIVE channel closed code='+event.code+
            ' after ms='+Math.round(performance.now()-start)+' pushed='+extra+' compact='+compact));
          watch.socket.addEventListener('message',event=>{
            const msg=JSON.parse(event.data);
            if(msg.push)extra++;
            if(msg.horde)compact++;
          });
        }
        if(a.decoder.tick>seen){
          if(a.channel?.memory){times.push(a.rtt);gaps.push(now-at)}
          at=now;seen=a.decoder.tick;
        }
        assert(!a.error);
        await delay(16);
      }
      const median=arr=>Math.round(arr.sort((x,y)=>x-y)[Math.floor(arr.length/2)]);
      console.log('LIVE solo RAM frames='+times.length+' median smoothed rtt='+median(times)+'ms gap='+median(gaps)+'ms connected='+!!a.channel?.ready);
      assert(times.length>4);
      const id=a.id;
      assert(a.channel?.ready,'WebSocket dropped before requested disconnect');
      a.channel.socket.close();
      await delay(200);
      await a.poll();
      assert.equal(a.id,id);assert.equal(a.frame().players.length,1);assert(a.decoder.tick>seen);
      const old=a.channel,atFallback=a.decoder.tick,serial=a.frame().p.serial;
      const retry=performance.now();
      while(performance.now()-retry<8000){
        const now=performance.now();
        a.advance((now-previous)/1000,()=>({dx:0,dy:0,trigger:true,angle:0}),()=>{});
        previous=now;
        if(a.channel!==old&&a.channel?.memory&&a.channel.updates>=5)break;
        assert(!a.error);
        await delay(16);
      }
      console.log('LIVE solo reconnect transport='+a.transport+' memory='+!!a.channel?.memory+
        ' ticks gained='+(a.decoder.tick-atFallback)+' rtt='+Math.round(a.rtt)+'ms');
      assert(!a.frame().over,'match ended before completing socket recovery');
      assert(a.channel!==old&&a.channel?.memory&&a.channel.updates>=5);
      assert.equal(a.transport,'WS');
      assert(a.decoder.tick>atFallback&&a.frame().p.serial===serial&&a.frame().players.length===1);
    }finally{await a.close();await b.close()}
  });
}
