// Confirm that the Worker is the original prebuilt arena artifact, not a local build.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const worker=readFileSync(new URL('../dist/arena/index.js',import.meta.url));
if(createHash('sha256').update(worker).digest('hex')!=='4dbc3f20a1a586c45a8e4a5dc88eb5d53e8830a50dd4ae29d735bc86b380d55c'){
  throw Error('Файл сервера повреждён. Распакуйте архив заново.');
}
console.log('Infection.io 0.5.0  ·  GitHub Actions #52348618165  ·  SHA-256 OK');
