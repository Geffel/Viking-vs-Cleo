import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const root = path.dirname(fileURLToPath(import.meta.url));
const runtime = path.resolve(root, '../../tmp/server-manager-dist/win-unpacked/resources/runtime');
for (const name of ['node.exe', 'node_modules/npm/bin/npm-cli.js', 'node_modules/npm/package.json']) {
  await access(path.join(runtime, name));
}
const result = execFileSync(path.join(runtime, 'node.exe'),
  [path.join(runtime, 'node_modules/npm/bin/npm-cli.js'), '--version'], { encoding: 'utf8' }).trim();
if (!/^\d+\.\d+\.\d+$/.test(result)) throw new Error(`Bundled npm did not start: ${result}`);
console.log('Packaged Node and npm runtime verified.');
