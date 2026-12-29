import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkTarget, confirmRelease } from '../portable/tools/target.mjs';
import { configFor } from '../portable/tools/cloudflare.mjs';
test('portable 0.8.4 update accepts the actual GitHub arena file',async()=>{
  const offline=readFileSync('dist/InfectionIo-0.8.4.html');
  assert.deepEqual(readFileSync('dist/InfectionIo-Cloudflare-0.8.4/InfectionIo-0.8.4.html'),offline);
  assert.deepEqual(readFileSync('dist/InfectionIo-Cloudflare-0.8.4/dist/arena/index.js'),readFileSync('dist/arena/index.js'));
  const data=readFileSync('dist/InfectionIo-Cloudflare-0.8.4/dist/arena/index.js','utf8');
  assert(data.includes('Infection.io • 0.8.4'));
  assert(data.includes('Северный рубеж'));assert(data.includes('Джаггернаут'));
  assert.equal(JSON.parse(readFileSync('dist/InfectionIo-Cloudflare-0.8.4/package.json')).version,'0.8.4');
  await import('../dist/InfectionIo-Cloudflare-0.8.4/tools/verify.mjs');
});
test('portable update verifies domain, D1, object, version and token separation',async t=>{
  const id='00000000-0000-0000-0000-000000000001';
  const config=configFor(JSON.parse(readFileSync('wrangler.arena.example.jsonc')),[{name:'infection-io',uuid:id}]);
  const actor={name:'ARENAS',type:'durable_object_namespace',class_name:'MatchActor'};
  const db={name:'DB',type:'d1',id};
  let bindings=[actor,db],domain='infection-games',version='0.5.0';
  process.env.CLOUDFLARE_API_TOKEN='test-only';
  process.env.CLOUDFLARE_ACCOUNT_ID='test-account';
  let publicCalls=0;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert(!options.method||options.method==='GET');
    assert.equal(options.redirect,'error');
    if(url.startsWith('https://infection-io-arena.infection-games.workers.dev/?release=')){
      publicCalls++;
      assert(!options.headers);
      return new Response('<title>Infection.io • '+version+'</title>');
    }
    const root='https://api.cloudflare.com/client/v4/accounts/test-account/workers/';
    assert(url===root+'subdomain'||url===root+'scripts/infection-io-arena/settings');
    assert.equal(options.headers.Authorization,'Bearer test-only');
    return Response.json({success:true,result:url.endsWith('subdomain')?{subdomain:domain}:{bindings}});
  });
  assert.equal(await checkTarget(config),true);
  version='0.6.0';assert.equal(await checkTarget(config),true);
  version='0.6.1';assert.equal(await checkTarget(config),true);
  version='0.6.2';assert.equal(await checkTarget(config),true);
  version='0.7.0';assert.equal(await checkTarget(config),true);
  version='0.8.0';assert.equal(await checkTarget(config),true);
  version='0.8.1';assert.equal(await checkTarget(config),true);
  version='0.8.2';assert.equal(await checkTarget(config),true);
  version='0.8.3';assert.equal(await checkTarget(config),true);
  domain='elsewhere';await assert.rejects(checkTarget(config),/адрес/);domain='infection-games';
  bindings=[db];await assert.rejects(checkTarget(config),/Привязки/);
  bindings=[actor,{...db,id:'other'}];await assert.rejects(checkTarget(config),/Привязки/);
  bindings=[db,actor,{name:'extra'}];await assert.rejects(checkTarget(config),/Привязки/);
  bindings=[db,actor];version='0.6.3';await assert.rejects(checkTarget(config),/версия/);
  version='0.8.4';assert.equal(await checkTarget(config),false);
  await confirmRelease();assert.equal(publicCalls,12);
});
