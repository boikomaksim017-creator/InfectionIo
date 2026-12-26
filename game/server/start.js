import { readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { NET } from '../src/config/coop.js';
import { gameServer } from './http.js';

const {version}=JSON.parse(readFileSync(new URL('../package.json',import.meta.url)));
const html=readFileSync(new URL('../dist/InfectionIo-'+version+'.html',import.meta.url));
const port=Number(process.env.PORT||NET.port);
const server=gameServer(html);
server.listen(port,'0.0.0.0',()=>{
  console.log('Infection.io '+version+'  •  http://localhost:'+port);
  for(const a of Object.values(networkInterfaces()).flat()){
    if(!a.internal&&a.family==='IPv4')console.log('Для друзей в вашей сети   http://'+a.address+':'+port);
  }
  console.log('Оставьте это окно открытым до конца матча. Ctrl+C для остановки.');
});
