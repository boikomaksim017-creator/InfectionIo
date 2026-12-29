// Confirm that the Worker is the original prebuilt arena artifact, not a local build.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const worker=readFileSync(new URL('../dist/arena/index.js',import.meta.url));
if(createHash('sha256').update(worker).digest('hex')!=='{{WORKER_DIGEST}}'){
  throw Error('Файл сервера повреждён. Распакуйте архив заново.');
}
console.log('Infection.io 0.8.2  ·  GitHub Actions #{{RUN}}  ·  SHA-256 OK');
