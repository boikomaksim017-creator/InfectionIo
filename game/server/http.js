import { createServer } from 'node:http';
import { Rooms } from './Rooms.js';
import { GAME,WORLD } from '../src/config/rules.js';
import { NET } from '../src/config/coop.js';

export function gameServer(html){
  const rooms=new Rooms();
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    if(req.method==='GET'&&(req.url==='/'||req.url==='/?atlas')){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      res.end(html.replace('id="regionHost" hidden','id="regionHost"'));return;
    }
    if(req.method!=='POST'||req.url!=='/api'){
      res.writeHead(404);res.end();return;
    }
    res.setHeader('Content-Type','application/json; charset=utf-8');
    try{
      if(req.headers['content-type']!=='application/json'||
        (req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host))throw Error('Недопустимый запрос');
      const chunks=[];
      let bytes=0;
      for await(const chunk of req){
        bytes+=chunk.length;
        if(bytes>WORLD.maxBytes+NET.bodyExtra)throw Error('Слишком большая карта');
        chunks.push(chunk);
      }
      const data=JSON.parse(Buffer.concat(chunks).toString());
      res.end(JSON.stringify(rooms.handle(data,performance.now())));
    }catch(error){
      res.statusCode=400;
      res.end(JSON.stringify({error:error instanceof SyntaxError?'Ошибка JSON':error.message}));
    }
  });
  const dt=1000/GAME.hz;
  let timer;
  server.on('listening',()=>{
    let last=performance.now(),lag=0;
    timer=setInterval(()=>{
      const now=performance.now();
      lag+=Math.min(now-last,GAME.maxFrame*1000);last=now;
      while(lag>=dt){rooms.tick(now);lag-=dt}
    },dt);
  });
  server.on('close',()=>clearInterval(timer));
  return server;
}
