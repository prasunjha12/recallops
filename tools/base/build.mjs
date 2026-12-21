import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { compile } from './production.mjs';

const frontend = await compile('src/frontend/index.jsx', 'browser');
const resolver = await compile('src/index.js', 'node');
const id = createHash('sha256')
  .update(readFileSync('manifest.yml')).update(readFileSync('package-lock.json'))
  .update(frontend).update(resolver).digest('hex');

mkdirSync('dist', { recursive: true });
writeFileSync('dist/frontend.mjs', frontend);
writeFileSync('dist/resolver.cjs', resolver);
writeFileSync('dist/build-id.txt', id + '\n');
console.log('Forge UI Kit and resolver compiled. Build ID', id);
