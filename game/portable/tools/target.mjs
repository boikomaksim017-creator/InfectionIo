const url='https://infection-io-arena.infection-games.workers.dev/';
const fail=message=>{throw Error(message)};
async function get(path){
  const res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+process.env.CLOUDFLARE_ACCOUNT_ID+'/workers/'+path,{
    headers:{Authorization:'Bearer '+process.env.CLOUDFLARE_API_TOKEN},redirect:'error',signal:AbortSignal.timeout(20000)
  });
  const reply=await res.json().catch(()=>null);
  if(!res.ok||!reply?.success)fail('Не удалось проверить настройки Worker. HTTP '+res.status+'. Проверьте доступ Workers Scripts Read.');
  return reply.result;
}
async function liveVersion(){
  const res=await fetch(url+'?release='+Date.now(),{redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'});
  if(!res.ok)fail('Не удалось проверить игру. HTTP '+res.status);
  const title=(await res.text()).match(/<title>Infection\.io • (\d+\.\d+\.\d+)<\/title>/);
  if(!title)fail('Не удалось определить версию игры.');
  return title[1];
}
export async function checkTarget(config){
  if(!process.env.CLOUDFLARE_API_TOKEN)fail('Запустите Update-Cloudflare.cmd в Windows.');
  if((await get('subdomain')).subdomain!=='infection-games')fail('Другой адрес workers.dev. Операция отменена.');
  const settings=await get('scripts/infection-io-arena/settings');
  const db=settings.bindings?.find(b=>b.type==='d1'&&b.name==='DB');
  const actor=settings.bindings?.find(b=>b.name==='ARENAS'&&b.type==='durable_object_namespace'&&b.class_name==='MatchActor');
  if(!db||db.id!==config.d1_databases[0].database_id||!actor||settings.bindings.length!==2)
    fail('Привязки Worker отличаются от ожидаемых DB и ARENAS. Операция отменена.');
  const before=await liveVersion();
  console.log(url+'  ·  '+before+'  ·  D1 и ARENAS проверены.');
  if(before==='0.8.4'){console.log('Сервер уже отдаёт 0.8.4. Обновление не требуется.');return false}
  if(!['0.5.0','0.6.0','0.6.1','0.6.2','0.7.0','0.8.0','0.8.1','0.8.2','0.8.3'].includes(before))fail('Исходная версия изменилась. Публикация отменена.');
  return true;
}
export async function confirmRelease(){
  for(let i=0;i<8;i++){
    await new Promise(resolve=>setTimeout(resolve,3000));
    if(await liveVersion().catch(()=>null)==='0.8.4'){
      console.log('ГОТОВО. Сервер отдаёт Infection.io 0.8.4.\n'+url);
      return;
    }
  }
  fail('Публикация отправлена, но сайт пока не подтвердил версию 0.8.4. Проверьте через минуту '+url);
}
