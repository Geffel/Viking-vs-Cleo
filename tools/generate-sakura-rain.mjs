// Deterministic rain texture: broad patter and individual drops. Sakura's
// weather timeline controls the volume, so the file itself stays steady.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const sampleRate = 22_050;
const seconds = 8;
const count = sampleRate * seconds;
const destination = fileURLToPath(new URL('../public/assets/audio/weather/sakura_rain.wav', import.meta.url));
let seed = 0x5241494e;
function random() {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
}

const noise = Float64Array.from({ length: count }, () => random() * 2 - 1);
function circularAverage(input, width) {
  const output = new Float64Array(count);
  const half = Math.floor(width / 2);
  let sum = 0;
  for (let j = -half; j < width - half; j++) sum += input[(j + count) % count];
  for (let i = 0; i < count; i++) {
    output[i] = sum / width;
    sum += input[(i + width - half) % count] - input[(i - half + count) % count];
  }
  return output;
}

const fine = circularAverage(noise, 3);
const middle = circularAverage(noise, 17);
const low = circularAverage(noise, 120);
const samples = new Float64Array(count);
for (let i = 0; i < count; i++) {
  samples[i] = 0.65 * (fine[i] - middle[i]) + 0.4 * (middle[i] - low[i]);
}

for (let drop = 0; drop < 1450; drop++) {
  const start = Math.floor(random() * count);
  const frequency = 850 + random() * 1900;
  const strength = 0.05 + random() * 0.12;
  const length = Math.floor(sampleRate * (0.012 + random() * 0.025));
  for (let j = 0; j < length; j++) {
    const age = j / sampleRate;
    const attack = Math.min(1, age / 0.002);
    const envelope = attack * Math.exp(-age * 115);
    const phase = 2 * Math.PI * frequency * (age - 8 * age * age);
    samples[(start + j) % count] += strength * envelope * Math.sin(phase);
  }
}

let peak = 0;
for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
const dataSize = count * 2;
const wav = Buffer.alloc(44 + dataSize);
wav.write('RIFF', 0);
wav.writeUInt32LE(36 + dataSize, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(sampleRate, 24);
wav.writeUInt32LE(sampleRate * 2, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(dataSize, 40);
for (let i = 0; i < count; i++) {
  wav.writeInt16LE(Math.round(samples[i] / peak * 0.78 * 32767), 44 + i * 2);
}

mkdirSync(dirname(destination), { recursive: true });
writeFileSync(destination, wav);
console.log(`Generated ${destination} (${seconds}s, ${sampleRate} Hz mono)`);
