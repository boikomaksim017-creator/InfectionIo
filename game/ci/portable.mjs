// Release-only packaging after the regular build. Ship exactly the tested assets.
import { readFileSync,writeFileSync,mkdirSync,cpSync,copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const {version}=JSON.parse(readFileSync('package.json','utf8'));
const folder='InfectionIo-Cloudflare-'+version;
const dest='dist/'+folder;
cpSync('portable',dest,{recursive:true});
mkdirSync(dest+'/dist/arena',{recursive:true});
copyFileSync('dist/arena/index.js',dest+'/dist/arena/index.js');
const html='InfectionIo-'+version+'.html';
copyFileSync('dist/'+html,dest+'/'+html);
const digest=createHash('sha256').update(readFileSync('dist/arena/index.js')).digest('hex');
const check=dest+'/tools/verify.mjs';
writeFileSync(check,readFileSync(check,'utf8').replace('{{WORKER_DIGEST}}',digest).replace('{{RUN}}',process.env.GITHUB_RUN_ID||'local'));
execFileSync('zip',['-qr',folder+'.zip',folder],{cwd:'dist'});
execFileSync('unzip',['-tq',folder+'.zip'],{cwd:'dist',stdio:'inherit'});
console.log(folder+' · '+digest);
