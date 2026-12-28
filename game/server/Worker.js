import { identity,profileRequest } from './Profile.js';
import { Timing } from './Timing.js';
import { Realtime } from './Realtime.js';
import { openStream } from './Stream.js';
import { HostedRooms } from './HostedRooms.js';
import { newRegionCode } from './Rooms.js';
import { NET,regionCode } from '../src/config/coop.js';
import { WORLD } from '../src/config/rules.js';

const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
export function worker(html){
  const geometry={},realtime=new Realtime();
  return {
    async fetch(request,env,ctx){
      const url=new URL(request.url);
      if(url.pathname==='/profile')return profileRequest(request,url,env.DB);
      if(request.method==='GET'&&url.pathname==='/'){
        const user=identity(request,url);
        const page=user===null?html:html.replace('id="identity" content="off"','id="identity" content="'+(user?'member':'guest')+'"');
        const served=env.ARENAS?page.replace('id="regionHost" hidden','id="regionHost"'):page;
        return new Response(served,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
      }
      if(request.method==='GET'&&url.pathname==='/stream'&&typeof WebSocketPair!=='undefined'){
        const origin=request.headers.get('Origin');
        if(origin&&origin!==url.origin)return new Response('Forbidden',{status:403});
        if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('Upgrade required',{status:426});
        const zone=request.headers.get('Sec-WebSocket-Protocol')?.match(/^region\.([RS][A-F0-9]{5})$/)?.[1];
        if(zone&&env.ARENAS)return env.ARENAS.get(env.ARENAS.idFromName('region.'+zone)).fetch(request);
        const route=request.headers.get('Sec-WebSocket-Protocol')?.match(/^arena\.([A-F0-9]{12})$/)?.[1];
        if(env.ARENAS&&route)return env.ARENAS.get(env.ARENAS.idFromName(route)).fetch(request);
        return openStream(env,ctx,geometry,realtime);
      }
      if(request.method!=='POST'||url.pathname!=='/api')return new Response('Not found',{status:404});
      try{
        const origin=request.headers.get('Origin');
        if((origin&&origin!==url.origin)||request.headers.get('Content-Type')!=='application/json')
          throw Error('Недопустимый запрос');
        const limit=WORLD.maxBytes+NET.bodyExtra;
        if(Number(request.headers.get('Content-Length'))>limit)throw Error('Карта слишком большая');
        const raw=await request.arrayBuffer();
        if(raw.byteLength>limit)throw Error('Карта слишком большая');
        const data=JSON.parse(new TextDecoder().decode(raw));
        if(data?.action==='region'||data?.action==='survival'||regionCode(data?.code)){
          if(!env.ARENAS)throw Error('Для большой карты нужен сервер ARENAS');
          if(raw.byteLength>NET.bodyExtra)throw Error('Слишком большой запрос');
          const code=data.action==='region'||data.action==='survival'?newRegionCode(data.action==='survival'):data.code;
          if(code.startsWith('S')&&(data.action==='survival'||data.action==='join')){
            if(typeof data.profile!=='string'||!/^[a-f0-9]{48}$/.test(data.profile))throw Error('Нужен профиль устройства');
            const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code+':'+data.profile));
            data.profile=Array.from(new Uint8Array(digest).slice(0,24),n=>n.toString(16).padStart(2,'0')).join('');
          }
          const actor=env.ARENAS.get(env.ARENAS.idFromName('region.'+code));
          return actor.fetch('https://arena.internal/region',{method:'POST',body:JSON.stringify({...data,code})});
        }
        const service=new HostedRooms(env.DB,geometry,ctx);
        if(env.ARENAS)service.onAdmission=async(route,payload)=>{
          const actor=env.ARENAS.get(env.ARENAS.idFromName(route));
          const ack=await actor.fetch('https://arena.internal/prepare',{
            method:'POST',body:JSON.stringify({route,...payload})});
          if(!ack.ok)throw Error('Arena unavailable');
        };
        const timer=new Timing();
        const result=await service.handle(data,timer.start);
        if(data.action==='poll')Object.assign(result,timer.finish());
        if(result.token&&typeof WebSocketPair!=='undefined'){
          result.stream=1;
          if(env.ARENAS)result.actor=1;
        }
        return Response.json(result,{headers});
      }catch(error){
        const internal=error instanceof TypeError||error.message.startsWith('D1_');
        if(internal)console.error('Storage or room failure',error.name);
        const reason=internal?'Ошибка сервера':error instanceof SyntaxError?'Ошибка JSON':error.message;
        const retry=error.transient===true;
        return Response.json({error:reason,retry:retry||undefined},{status:retry?503:internal?500:400,headers});
      }
    }
  };
}
