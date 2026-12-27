import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
      while(performance.now()-started<3500){
        const now=performance.now(),dt=(now-previous)/1000;
        previous=now;
        const dy=Math.floor((now-started)/600)%2?1:-1;
        a.advance(dt,()=>({dx:1,dy,angle:0,trigger:true}),()=>{});
        b.advance(dt,()=>({dx:-1,dy,angle:3,trigger:true}),()=>{});
        if(a.decoder.tick>seen){
          gaps.push(now-updated);
          seen=a.decoder.tick;updated=now;
        }
        assert(!a.error&&!b.error);
        await pause(16);
      }
      gaps.sort((a,b)=>a-b);
      console.log('LIVE pipeline frames='+gaps.length+' median update gap='+Math.round(gaps[Math.floor(gaps.length/2)])+
        'ms server ticks='+seen+' rtt='+Math.round(a.rtt)+'ms');
      assert(gaps.length>=4);
      assert(seen>0);
      assert(a.frame().p.x>startX);
    }finally{
      await a.close();await b.close();
    }
  });
}
