// The quality gate (NFR-DONE-4). The checks do not depend on each other, so they run together.
import { spawn } from 'node:child_process';

const checks = {
  'App types': ['node_modules/typescript/bin/tsc', '--noEmit', '-p', '.'],
  'Worker types': ['node_modules/typescript/bin/tsc', '--noEmit', '-p', 'worker'],
  'Worker tests': ['--test', '--disable-warning=ExperimentalWarning', 'test/worker.test.mjs'],
  'Build and size': ['scripts/bundle-size.mjs'],
  'Licence list': ['scripts/third-party.mjs', '--check'],
  'Secret scan': ['scripts/secret-scan.mjs'],
};
const failed = [];
await Promise.all(Object.entries(checks).map(([name, args]) => new Promise((done) => {
  const start = Date.now();
  let output = '';
  const child = spawn(process.execPath, args);
  child.stdout.on('data', (data) => { output += data; });
  child.stderr.on('data', (data) => { output += data; });
  child.on('close', (code) => {
    console.log(`${code ? 'FAILED' : 'ok    '} ${name} (${((Date.now() - start) / 1000).toFixed(1)}s)`);
    if (code) failed.push(`\n--- ${name} ---\n${output}`);
    done();
  });
})));
console.log(failed.join('\n'));
if (failed.length) process.exitCode = 1;
