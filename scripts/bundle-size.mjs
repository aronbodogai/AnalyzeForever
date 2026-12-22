// Builds the site and checks the JavaScript a visitor downloads (NFR-PERF-3).
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

const LIMIT_KB = 300;
await build({ logLevel: 'warn', build: { chunkSizeWarningLimit: 1000 } });
const dir = new URL('../dist/assets/', import.meta.url);
const total = readdirSync(dir).filter((name) => name.endsWith('.js'))
  .reduce((sum, name) => sum + gzipSync(readFileSync(new URL(name, dir))).length, 0) / 1000;
console.log(`JavaScript: ${total.toFixed(0)} KB gzip of ${LIMIT_KB} KB allowed.`);
if (total > LIMIT_KB) process.exitCode = 1;
