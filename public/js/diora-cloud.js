// Shared by all renderers, including split screen. Gradients and paths are
// rasterized once: each active cloud costs one drawImage, with no particles,
// live blur/filter passes or canvases allocated during animation.
const WIDTH = 256;
const HEIGHT = 128;
const FRAMES = 16;
const COLUMNS = 4;
const CYCLE_MS = 1600;
let atlas;

export function dioraCloudAtlas() {
  if (atlas) return atlas;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * COLUMNS;
  canvas.height = HEIGHT * FRAMES / COLUMNS;
  const ctx = canvas.getContext('2d');
  for (let frame = 0; frame < FRAMES; frame++) {
    ctx.save();
    ctx.translate(frame % COLUMNS * WIDTH, Math.floor(frame / COLUMNS) * HEIGHT);
    const phase = frame / FRAMES * Math.PI * 2;

    // Contact glow and broken rim keep the area legible on dark/light maps.
    const ground = ctx.createRadialGradient(128, 94, 8, 128, 94, 110);
    ground.addColorStop(0, 'rgba(184,221,136,0.4)');
    ground.addColorStop(0.75, 'rgba(53,78,49,0.28)');
    ground.addColorStop(1, 'rgba(210,205,127,0)');
    ctx.save();
    ctx.translate(128, 94);
    ctx.scale(1, 0.24);
    ctx.translate(-128, -94);
    ctx.fillStyle = ground;
    ctx.fillRect(12, -20, 232, 232);
    ctx.restore();
    for (let arc = 0; arc < 3; arc++) {
      ctx.beginPath();
      ctx.ellipse(128, 94, 104, 22, 0, arc * Math.PI * 2 / 3 + 0.12, arc * Math.PI * 2 / 3 + 1.7);
      ctx.strokeStyle = 'rgba(34,54,32,0.55)';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,235,166,0.72)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Overlapping wisps move in a seamless cycle, rather than replaying a
    // formation/explosion/dissolve sequence throughout the ten seconds.
    for (let puff = 0; puff < 9; puff++) {
      const offset = phase + puff * 2.4;
      const x = 43 + puff * 21 + Math.sin(offset) * 5;
      const y = 81 - Math.sin(puff * 1.7) * 10 + Math.cos(offset) * 4;
      const radius = 30 + Math.sin(offset + 0.8) * 3;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, 0.64);
      const mist = ctx.createRadialGradient(-5, -5, 2, 0, 0, radius);
      mist.addColorStop(0, 'rgba(238,244,183,0.48)');
      mist.addColorStop(0.48, 'rgba(158,194,132,0.38)');
      mist.addColorStop(0.76, 'rgba(48,77,43,0.22)');
      mist.addColorStop(1, 'rgba(126,168,113,0)');
      ctx.fillStyle = mist;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.restore();
    }
    for (let mote = 0; mote < 6; mote++) {
      const offset = phase + mote * Math.PI / 3;
      const x = 48 + mote * 32 + Math.sin(offset) * 7;
      const y = 65 + Math.cos(offset) * 14;
      ctx.fillStyle = `rgba(255,235,166,${0.3 + (Math.sin(offset) + 1) * 0.17})`;
      ctx.fillRect(Math.round(x), Math.round(y), 2, 3);
    }
    ctx.restore();
  }
  atlas = canvas;
  return atlas;
}

export function drawDioraCloud(ctx, effect, elapsedMs) {
  const sprite = dioraCloudAtlas();
  const frame = Math.floor(Math.max(0, elapsedMs) / CYCLE_MS * FRAMES) % FRAMES;
  const fade = Math.max(0, Math.min(1, elapsedMs / 250, (effect.life - elapsedMs) / 650));
  const width = (effect.r ?? 105) * 2 * WIDTH / 208;
  const height = width * HEIGHT / WIDTH;
  ctx.globalAlpha *= fade;
  ctx.drawImage(sprite, frame % COLUMNS * WIDTH, Math.floor(frame / COLUMNS) * HEIGHT,
    WIDTH, HEIGHT, effect.x - width / 2, effect.y - height * 94 / HEIGHT, width, height);
}
