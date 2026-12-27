// Bundle static named imports in isolated scopes. Source files also run directly under Node.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const {version}=JSON.parse(read('package.json'));
const compiled=new Set(),pending=new Set(),lines=["'use strict';","const modules=Object.create(null);"];
function bundle(file){
  if(compiled.has(file))return;
  if(pending.has(file))throw Error('Circular dependency '+file);
  pending.add(file);
  const names=[];
  const js=read(file).replace(/^import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"];?/gm,(_,bindings,ref)=>{
    const dep=path.posix.join(path.posix.dirname(file),ref);
    if(!dep.startsWith('src/')&&!dep.startsWith('server/'))throw Error('Only local source imports allowed');
    bundle(dep);
    return 'const {'+bindings+'}=modules['+JSON.stringify(dep)+'];';
  }).replace(/^export (const|class|function) ([\w$]+)/gm,(_,kind,name)=>{
    names.push(name);return kind+' '+name;
  });
  if(/^\s*(import |export )/m.test(js))throw Error('Unsupported module syntax in '+file);
  lines.push('modules['+JSON.stringify(file)+']=(()=>{',js,'return {'+names.join(',')+'};','})();');
  pending.delete(file);compiled.add(file);
}
bundle('src/main.js');
const atlas='data:image/webp;base64,'+fs.readFileSync(path.join(root,'assets/atlas.webp')).toString('base64');
const code='(()=>{\n'+lines.join('\n').replace('{{ATLAS}}',atlas)+'\n})();';
const html=read('ui/index.html').replaceAll('{{VERSION}}',version)
  .replace('{{CSS}}',()=>read('ui/game.css')+read('ui/editor.css')).replace('{{BUNDLE}}',()=>code);
const out=path.join(root,'dist','InfectionIo-'+version+'.html');
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,html);
console.log(compiled.size+' modules → '+out);

// Embed the same offline build in a dependency-free Worker entry point.
compiled.clear();
lines.length=2;
bundle('server/Worker.js');
const worker=lines.join('\n').replaceAll('{{BUILD}}',version)+'\nexport default modules["server/Worker.js"].worker('+JSON.stringify(html)+');\n';
fs.mkdirSync(path.join(root,'dist/server'),{recursive:true});
fs.mkdirSync(path.join(root,'dist/.openai'),{recursive:true});
fs.writeFileSync(path.join(root,'dist/server/index.js'),worker);
fs.copyFileSync(path.join(root,'.openai/hosting.json'),path.join(root,'dist/.openai/hosting.json'));
fs.cpSync(path.join(root,'drizzle'),path.join(root,'dist/.openai/drizzle'),{recursive:true});

// Standalone Worker deployments can bind one SQLite Durable Object per match.
// This alternate bundle is never required by the Sites deployment.
if(process.argv.includes('--arena')){
  bundle('server/MatchActor.js');
  const actor=lines.join('\n').replaceAll('{{BUILD}}',version)+
    '\nexport const MatchActor=modules["server/MatchActor.js"].MatchActor;\n'+
    'export default modules["server/Worker.js"].worker('+JSON.stringify(html)+');\n';
  fs.mkdirSync(path.join(root,'dist/arena'),{recursive:true});
  fs.writeFileSync(path.join(root,'dist/arena/index.js'),actor);
}
