import { existsSync, readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const required = readFileSync(path.join(root, '.nvmrc'), 'utf8').trim();
let executable = process.execPath;
if (process.versions.node !== required) {
  const archivePlatform = process.platform === 'win32' ? 'win' : process.platform;
  const directory = path.join(root, '.runtime', `node-v${required}-${archivePlatform}-${process.arch}`);
  const local = process.platform === 'win32' ? path.join(directory, 'node.exe') : path.join(directory, 'bin', 'node');
  if (!existsSync(local)) {
    console.error(`Tests require Node.js ${required}; current version is ${process.versions.node}. Select the version from .nvmrc or install the project's private runtime.`);
    process.exit(1);
  }
  try {
    const version = execFileSync(local, ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
    if (version !== `v${required}`) throw new Error(`expected v${required}, got ${version}`);
  } catch (error) {
    console.error(`The private Node.js runtime failed validation: ${error.message}`);
    process.exit(1);
  }
  executable = local;
  console.log(`Using private Node.js ${required} for the test suite.`);
}
const pathKey = Object.keys(process.env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
const result = spawnSync(executable, ['test/run-all.mjs', ...process.argv.slice(2)], {
  cwd: root, stdio: 'inherit', windowsHide: true,
  env: { ...process.env, [pathKey]: `${path.dirname(executable)}${path.delimiter}${process.env[pathKey] ?? ''}` },
});
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
