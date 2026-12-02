// The round key keeps storm timing aligned between the server and every client.
const CLOUD_IN_MS = 7500;
const RAIN_IN_MS = 8500;
const RAIN_OUT_MS = 8000;
const CLOUD_OUT_MS = 10000;
const WIND_LEAD_MS = 3000;
const WIND_IN_MS = 1800;
const FIRST_STORM_MIN_MS = 60_000;
const FIRST_STORM_DELAY_MS = 240_000;
const CLEAR_ROUND_CHANCE = 0.3;

function randomFor(key) {
  let state = 2166136261;
  for (const char of String(key)) {
    state ^= char.charCodeAt(0);
    state = Math.imul(state, 16777619);
  }
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function ramp(value, start, duration) {
  const t = Math.max(0, Math.min(1, (value - start) / duration));
  return t * t * (3 - 2 * t);
}

export function makeSakuraStorms(roundKey) {
  const random = randomFor(roundKey);
  if (random() < CLEAR_ROUND_CHANCE) return [];
  const storms = [];
  let start = FIRST_STORM_MIN_MS + random() * FIRST_STORM_DELAY_MS;
  for (let i = 0; i < 32; i++) {
    const hold = 37000 + random() * 21000;
    storms.push({ start, hold });
    start += hold + 73000 + random() * 55000;
  }
  return storms;
}

export function sakuraWeatherAt(storms, elapsedMs) {
  let wind = 0;
  let cloud = 0;
  let rain = 0;
  for (const { start, hold } of storms) {
    if (elapsedMs < start) break;
    const time = elapsedMs - start;
    wind = Math.max(wind,
      ramp(time, 0, WIND_IN_MS)
      * (1 - ramp(time, hold + RAIN_OUT_MS + 5000, 9000)));
    cloud = Math.max(cloud,
      ramp(time, WIND_LEAD_MS, CLOUD_IN_MS)
      * (1 - ramp(time, hold + RAIN_OUT_MS, CLOUD_OUT_MS)));
    rain = Math.max(rain,
      ramp(time, WIND_LEAD_MS + CLOUD_IN_MS * 0.55, RAIN_IN_MS)
      * (1 - ramp(time, hold, RAIN_OUT_MS)));
    if (time < hold + RAIN_OUT_MS + 14000) break;
  }
  return { wind, cloud, rain };
}
