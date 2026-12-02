// Deterministic, seamless wind texture. The game controls its loudness from
// sakuraWeather.wind; this file supplies only the texture, not the storm curve.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const sampleRate = 22_050;
const seconds = 8;
const count = sampleRate * seconds;
const destination = fileURLToPath(new URL('../public/assets/audio/weather/sakura_wind.wav', import.meta.url));
let seed = 0x5a4b5552;
const noise = new Float64Array(count);
for (let i = 0; i < count; i++) {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  noise[i] = (seed >>> 0) / 0x80000000 - 1;
}

function circularAverage(input, width) {
  const output = new Float64Array(count);
  let sum = 0;
  const half = Math.floor(width / 2);
  for (let j = -half; j < width - half; j++) sum += input[(j + count) % count];
  for (let i = 0; i < count; i++) {
    output[i] = sum / width;
    sum += input[(i + width - half) % count] - input[(i - half + count) % count];
  }
  return output;
}

const hiss = circularAverage(noise, 7);
const body = circularAverage(noise, 42);
const rumble = circularAverage(noise, 320);
const samples = new Float64Array(count);
let peak = 0;
for (let i = 0; i < count; i++) {
  const t = i / sampleRate;
  const movement = 0.91 + 0.055 * Math.sin(2 * Math.PI * t * 0.375)
    + 0.035 * Math.sin(2 * Math.PI * t * 0.875);
  const value = movement * (0.53 * hiss[i] + 0.8 * body[i] + 0.55 * rumble[i]);
  samples[i] = value;
  peak = Math.max(peak, Math.abs(value));
}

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
