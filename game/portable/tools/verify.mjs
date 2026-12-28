// Confirm that the Worker is the original prebuilt arena artifact, not a local build.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const worker=readFileSync(new URL('../dist/arena/index.js',import.meta.url));
if(createHash('sha256').update(worker).digest('hex')!=='2f37a7aefb0a5e781eed2c4237ad314c1bdb27f36b64fa512e3517af8c71befc'){
  throw Error('Файл сервера повреждён. Распакуйте архив заново.');
}
console.log('Infection.io 0.6.0  ·  GitHub Actions #52364534277  ·  SHA-256 OK');
