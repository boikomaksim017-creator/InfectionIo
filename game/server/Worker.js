import { Realtime } from './Realtime.js';
import { channel } from './Channel.js';
import { HostedRooms } from './HostedRooms.js';
import { NET } from '../src/config/coop.js';
import { WORLD } from '../src/config/rules.js';

const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
export function worker(html){
  const geometry={},realtime=new Realtime();
  return {
    async fetch(request,env,ctx){
      const url=new URL(request.url);
      if(request.method==='GET'&&url.pathname==='/'){
        return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
      }
      if(request.method==='GET'&&url.pathname==='/stream'&&typeof WebSocketPair!=='undefined'){
        const origin=request.headers.get('Origin');
        if(origin&&origin!==url.origin)return new Response('Forbidden',{status:403});
        if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('Upgrade required',{status:426});
        const [client,socket]=Object.values(new WebSocketPair());
        socket.accept();
        const service=new HostedRooms(env.DB,geometry,ctx);
        channel(socket,{
          handle:(data,now)=>realtime.handle(service,data,now),
          disconnect:seat=>realtime.disconnect(service,seat)
        });
        return new Response(null,{status:101,webSocket:client});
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
        const start=Date.now();
        const result=await new HostedRooms(env.DB,geometry,ctx).handle(data,start);
        if(data.action==='poll')result.serverMs=Date.now()-start;
        if(result.token&&typeof WebSocketPair!=='undefined')result.stream=1;
        return Response.json(result,{headers});
      }catch(error){
        const internal=error instanceof TypeError||error.message.startsWith('D1_');
        if(internal)console.error('Storage or room failure',error.name);
        const reason=internal?'Ошибка сервера':error instanceof SyntaxError?'Ошибка JSON':error.message;
        return Response.json({error:reason},{status:internal?500:400,headers});
      }
    }
  };
}
