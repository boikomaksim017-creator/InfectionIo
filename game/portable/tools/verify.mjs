// Confirm that the Worker is the original prebuilt arena artifact, not a local build.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const worker=readFileSync(new URL('../dist/arena/index.js',import.meta.url));
if(createHash('sha256').update(worker).digest('hex')!=='45d23938e6d1100f6cbbe2ac5746f82b71c77c4c2489578105b0f3bdad13e58f'){
  throw Error('Файл сервера повреждён. Распакуйте архив заново.');
}
console.log('Infection.io 0.6.1  ·  GitHub Actions #52378736809  ·  SHA-256 OK');
