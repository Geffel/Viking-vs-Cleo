import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BIND_SLOTS, GAMEPAD_BINDS, KEYBIND_CATEGORIES, PAD_BUTTONS } from '../shared/constants.js';

globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
};

const path = new URL('../public/js/keybinds.js', import.meta.url);
const original = await readFile(path, 'utf8');
const constants = Object.entries({ BIND_SLOTS, GAMEPAD_BINDS, KEYBIND_CATEGORIES, PAD_BUTTONS })
  .map(([name, value]) => `const ${name} = ${JSON.stringify(value)};`).join('\n');
const source = original.replace(/^import .*?;$/m, constants);
const moduleUrl = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const { canBind, codeMap, keyLabel, mouseCode, saveBindings } = await import(moduleUrl);

assert.equal(mouseCode(0), 'Mouse0');
assert.equal(mouseCode(31), 'Mouse31');
assert.equal(mouseCode(32), null);
assert.equal(canBind('Mouse0'), true);
assert.equal(canBind('Mouse31'), true);
assert.equal(canBind('Mouse32'), false);
assert.equal(canBind('Mouse999'), false);
assert.equal(keyLabel('Mouse0'), 'LMB');
assert.equal(keyLabel('Mouse2'), 'RMB');
assert.equal(keyLabel('Mouse4'), 'Mouse 5');

const saved = saveBindings({
  left: { primary: 'Mouse0', pad: null },
  right: { primary: 'Mouse2', pad: null },
  a1: { primary: 'Mouse32', pad: null },
});
assert.equal(saved.left.primary, 'Mouse0');
assert.equal(saved.right.primary, 'Mouse2');
assert.equal(saved.a1.primary, null);
assert.equal(codeMap(saved).Mouse0, 'left');
assert.equal(codeMap(saved).Mouse2, 'right');
assert.deepEqual(saved.dioraSelfCast, { primary: 'ShiftLeft', pad: 1 });
assert.deepEqual(saved.dioraCycleLink, { primary: 'KeyR', pad: 12 });

const existing = saveBindings({
  a1: { primary: 'KeyR', pad: 1 },
  dioraCycleLink: { primary: null, pad: null },
});
assert.deepEqual(existing.a1, { primary: 'KeyR', pad: 1 });
assert.deepEqual(existing.dioraSelfCast, { primary: 'ShiftLeft', pad: null });
assert.deepEqual(existing.dioraCycleLink, { primary: null, pad: null });

console.log('KEYBIND TESTS OK: keyboard and mouse bindings');
