const path = require('node:path');
const fs = require('node:fs/promises');

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const source = path.resolve(__dirname, '../../.runtime/node-v24.22.2-win-x64/node_modules/npm');
  const target = path.join(context.appOutDir, 'resources/runtime/node_modules/npm');
  await fs.cp(source, target, { recursive: true, force: true });
};
