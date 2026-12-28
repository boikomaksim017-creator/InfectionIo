import { nickname,skinId } from '../src/config/skins.js';

// Only the managed Sites ingress supplies trusted identity. Never interpret
// these headers on the standalone Cloudflare Worker or a local server.
export function identity(request,url){
  if(url.origin!=='https://infection-io-coop.alikemeerkat256.chatgpt.site')return null;
  const h=request.headers;
  return (h.get('oai-authenticated-user-email')&&h.get('oai-authenticated-user-id'))||'';
}
export function profileRequest(request,url,db){
  const owner=identity(request,url);
  const reply=(status,data={})=>Response.json(data,{status,headers:{
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
  }});
  async function handle(){
    if(owner===null)return reply(404);
    if(!owner)return reply(401);
    if(request.method==='GET'){
      const row=await db.prepare('SELECT nickname, skin FROM player_profiles WHERE owner_id=?').bind(owner).first();
      return reply(200,row?{name:nickname(row.nickname),skin:skinId(row.skin)}:{name:'',skin:0});
    }
    if(request.method!=='PUT')return reply(405);
    if(request.headers.get('Origin')!==url.origin)return reply(403);
    if(request.headers.get('Content-Type')!=='application/json')return reply(415);
    if(Number(request.headers.get('Content-Length'))>1024)return reply(413);
    let data;
    try{
      const body=await request.text();
      if(body.length>1024)return reply(413);
      data=JSON.parse(body);
    }catch{return reply(400)}
    if(typeof data?.name!=='string'||data.name.length>64||skinId(data.skin)!==data.skin)return reply(400);
    const name=nickname(data.name);
    await db.prepare('INSERT INTO player_profiles(owner_id,nickname,skin) VALUES(?,?,?) ON CONFLICT(owner_id) DO UPDATE SET nickname=excluded.nickname,skin=excluded.skin')
      .bind(owner,name,data.skin).run();
    return reply(200,{name,skin:data.skin});
  }
  return handle().catch(()=>reply(503));
}
