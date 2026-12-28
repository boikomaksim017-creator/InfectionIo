// For an existing installation only. No schema writes or credential files.
import { readFileSync,writeFileSync,existsSync,unlinkSync,mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { randomUUID } from 'node:crypto';

const read=file=>readFileSync(file,'utf8').replace(/^\uFEFF/,'');
const fail=msg=>{throw Error(msg)};
const idOK=id=>/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);
export function configFor(model,databases,previous){
  if(model.name!=='infection-io-arena'||model.main!=='dist/arena/index.js'||
      model.build?.command!=='npm run build:arena'||model.d1_databases?.length!==1||
      model.d1_databases[0].binding!=='DB'||model.d1_databases[0].database_name!=='infection-io'||
      model.durable_objects?.bindings?.[0]?.class_name!=='MatchActor')fail('Неверный шаблон сервера.');
  const found=databases.filter(d=>d.name==='infection-io');
  const id=found[0]?.uuid??found[0]?.id;
  if(found.length!==1||!idOK(id))fail('Не найдена единственная существующая база infection-io.');
  if(previous&&(previous.name!==model.name||previous.d1_databases?.[0]?.database_id!==id))
    fail('Другая база или другой Worker в прежней установке. Проверьте аккаунт.');
  const config=structuredClone(model);
  config.d1_databases[0].database_id=id;
  return config;
}
export function reportQuery(name){
  if(!['summary','spikes'].includes(name))fail('Неверное имя отчёта.');
  const sql=read(new URL('./cloudflare-'+name+'.sql',import.meta.url)).trim().replace(/\s+/g,' ');
  if(!/^(SELECT|WITH) /i.test(sql)||/["%\r\n!]/.test(sql)||sql.indexOf(';')!==sql.length-1)
    fail('Некорректный отчёт.');
  return sql;
}
function wrangler(command,json=false){
  const npx=process.platform==='win32'?'npx.cmd':'npx';
  const r=spawnSync(npx+' --yes wrangler@4.177.0 '+command,{
    shell:true,encoding:'utf8',stdio:json?['ignore','pipe','inherit']:'inherit',
    env:{...process.env,NO_COLOR:'1',WRANGLER_SEND_METRICS:'false'}
  });
  if(r.error||r.status!==0)fail('Wrangler завершился с ошибкой. Проверьте сообщение выше.');
  if(json){
    try{return JSON.parse(r.stdout)}
    catch{fail('Не удалось прочитать ответ Wrangler.')}
  }
}
async function run(action){
  if(!['stats','update'].includes(action))fail('Выберите stats или update.');
  process.chdir(join(dirname(fileURLToPath(import.meta.url)),'..'));
  const model=JSON.parse(read('wrangler.arena.example.jsonc'));
  const old=['wrangler.arena.jsonc',join(homedir(),'Documents','InfectionIo-main','game','wrangler.arena.jsonc')].find(existsSync);
  const previous=old?JSON.parse(read(old)):null;
  const accounts=wrangler('whoami --json',true).accounts||[];
  const eligible=accounts.filter(a=>!process.env.CLOUDFLARE_ACCOUNT_ID||a.id===process.env.CLOUDFLARE_ACCOUNT_ID);
  if(eligible.length!==1||!/^[a-f0-9]{32}$/i.test(eligible[0].id))
    fail('Нужен токен одного аккаунта с правом Account Settings Read или выбор CLOUDFLARE_ACCOUNT_ID.');
  process.env.CLOUDFLARE_ACCOUNT_ID=eligible[0].id;
  const config=configFor(model,wrangler('d1 list --json',true),previous);
  const tmp='wrangler.session-'+randomUUID()+'.jsonc';
  writeFileSync(tmp,JSON.stringify(config,null,2),{flag:'wx',mode:0o600});
  try{
    if(action==='stats'){
      const reports={created:new Date().toISOString()};
      for(const report of ['summary','spikes']){
        console.log(report==='summary'?'Матчи за час (UTC)':'Медленные команды за час (UTC)');
        const data=wrangler('d1 execute DB --remote --config '+tmp+' --json --command "'+reportQuery(report)+'"',true);
        if(!Array.isArray(data?.[0]?.results))fail('Неизвестный формат ответа D1.');
        const rows=reports[report]=data[0].results;
        if(rows.length)console.table(rows,report==='summary'?
          ['game','p','build','utc','fps','ping','peak','slow','ram','journal','errors']:
          ['game','p','seq','ms','path','srv','wait_ms','read_ms','claim_ms','journal_ms','gap']);
        else console.log('Нет записей за этот период.');
      }
      mkdirSync('diagnostics',{recursive:true});
      const file=join('diagnostics','cloudflare-'+Date.now()+'.json');
      writeFileSync(file,JSON.stringify(reports,null,2),{flag:'wx'});
      console.log('Полный отчёт без токена и имён игроков — '+join(process.cwd(),file));
      return;
    }
    await import('./verify.mjs');
    const {checkTarget,confirmRelease}=await import('./target.mjs');
    if(!await checkTarget(config))return;
    const version=JSON.parse(read('package.json')).version;
    console.log('Infection.io '+version+'  ·  '+eligible[0].name+'  ·  '+config.name+'  ·  D1 infection-io');
    console.log(old?'База совпадает с локальной настройкой.':'Локальная настройка не найдена. Проверьте аккаунт и имя базы.');
    const rl=createInterface({input:process.stdin,output:process.stdout});
    let ok;
    try{ok=await rl.question('Обновить публичный Worker? [y/N] ')}finally{rl.close()}
    if(!/^y(es)?$/i.test(ok.trim()))return console.log('Отменено.');
    wrangler('deploy --config '+tmp);
    console.log('Проверяю версию на workers.dev…');
    await confirmRelease();
  }finally{unlinkSync(tmp)}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])
  run(process.argv[2]).catch(e=>{console.error(e.message);process.exitCode=1});
