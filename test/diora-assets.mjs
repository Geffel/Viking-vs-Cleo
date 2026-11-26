import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import sharp from 'sharp';
const dir = 'public/assets/diora';
const audioDir = 'public/assets/audio/diora';
const m = JSON.parse(await fs.readFile(`${dir}/manifest.json`, 'utf8'));
assert.deepEqual(m.equipmentHands, { staff: 'right', scepter: 'left', reference: 'approved idle, 2026-11-26' });
const body = [...new Set([m.idle, m.stunned.file, ...m.run.files, ...Object.values(m.attack).flatMap(s => s.files), ...Object.values(m.polish).flat()])];
assert.equal(body.length, 40);
assert.equal(Object.keys(m.fx).length, 21);
assert.equal(Object.keys(m.icons).length, 7);
assert.deepEqual(m.attack.a2.files, m.attack.a3.files, 'Barrier and tonic share the same cast');
assert.deepEqual(m.channel.files, ['panacea2.png', 'panacea3.png']);
for (const file of [...body, ...Object.values(m.fx), ...Object.values(m.icons), 'showcase.png']) {
  const { data, info } = await sharp(`${dir}/${file}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], body.includes(file) ? [480, 240] : [256, 256], file);
  let transparent = 0, opaque = 0;
  for (let p = 3; p < data.length; p += 4) {
    assert.ok(data[p] === 0 || data[p] === 255, `${file}: no matte or partial alpha`);
    if (data[p]) opaque++; else transparent++;
  }
  assert.ok(transparent > (transparent + opaque) * (body.includes(file) ? 0.5 : 0.05), `${file}: transparent margins and gaps`);
  assert.ok(opaque > 30, `${file}: nonempty art`);
  if (body.includes(file)) {
    for (let y = 0; y < info.height; y++) assert.equal(data[(y * info.width) * 4 + 3] + data[(y * info.width + info.width - 1) * 4 + 3], 0, `${file}: no side clipping`);
  }
}

const audioFiles = [
  'diora_barrier_blend.wav',
  'diora_life_serum.wav',
  ...[1, 2, 3].map((n) => `diora_melee_scepter-0${n}.wav`),
  ...[1, 2].map((n) => `diora_melee_staff-0${n}.wav`),
  ...[1, 2, 3, 4, 5, 6].map((n) => `diora_panacea_ball-0${n}.wav`),
  'diora_panacea_channeling.wav',
  'diora_shockampule_burst.wav',
  'diora_shockampule_cast.wav',
].sort();
assert.deepEqual((await fs.readdir(audioDir)).sort(), audioFiles, 'all imported Diora audio lives in the public Diora audio folder');
const audioSource = await fs.readFile('public/js/audio.js', 'utf8');
for (const file of audioFiles) assert.ok(audioSource.includes(`/assets/audio/diora/${file}`), `${file} is registered for playback`);
assert.match(audioSource, /dioraMeleeStaff:\s*{[\s\S]*?staff-01\.wav[\s\S]*?staff-02\.wav[\s\S]*?\n  },/);
assert.match(audioSource, /dioraMeleeScepter:\s*{[\s\S]*?scepter-01\.wav[\s\S]*?scepter-02\.wav[\s\S]*?scepter-03\.wav[\s\S]*?\n  },/);
assert.match(audioSource, /dioraPanaceaBall:\s*{[\s\S]*?ball-01\.wav[\s\S]*?ball-06\.wav[\s\S]*?\n  },/);
assert.match(audioSource, /dioraPanaceaChannel:\s*{[\s\S]*?loop: true/);
console.log('DIORA ASSETS OK: 40 body frames, 21 FX, 7 icons, 16 audio files, showcase, alpha, shared cast, channel loop. Hand ownership also requires visual review.');
