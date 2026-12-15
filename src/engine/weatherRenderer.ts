import { Season, TimeOfDay, WeatherType } from '../types/game';

// Smoothly interpolated RGBA tint state so Sabah -> Gündüz -> Akşam -> Gece never flashes abruptly!
const smoothTint = { r: 254, g: 240, b: 138, a: 0.08, stars: 0 };

/** Deterministic non-linear hash in [0, 1) — prevents diagonal lattice/striped rain artifacts! */
function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function getTargetTimeTint(timeOfDay: TimeOfDay) {
  if (timeOfDay === 'gece') return { r: 10, g: 18, b: 44, a: 0.44, stars: 1 };
  if (timeOfDay === 'aksam') return { r: 196, g: 72, b: 22, a: 0.2, stars: 0.15 };
  if (timeOfDay === 'sabah') return { r: 254, g: 235, b: 155, a: 0.11, stars: 0 };
  return { r: 255, g: 250, b: 230, a: 0.0, stars: 0 };
}

/**
 * Shared atmospheric lighting & live weather particle renderer across World Map,
 * Walkable Oba/City scenes, and Live Battle Arena.
 */
export function drawClimateAtmosphere(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  season: Season,
  timeOfDay: TimeOfDay,
  weather: WeatherType = 'acik'
) {
  ctx.save();

  // 1. Smoothly interpolated Time-of-day color grade (glides gently over ~2 seconds)
  const target = getTargetTimeTint(timeOfDay);
  const lerp = 0.028;
  smoothTint.r += (target.r - smoothTint.r) * lerp;
  smoothTint.g += (target.g - smoothTint.g) * lerp;
  smoothTint.b += (target.b - smoothTint.b) * lerp;
  smoothTint.a += (target.a - smoothTint.a) * lerp;
  smoothTint.stars += (target.stars - smoothTint.stars) * lerp;

  if (smoothTint.a > 0.005) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(
      0,
      `rgba(${Math.round(smoothTint.r)}, ${Math.round(smoothTint.g)}, ${Math.round(smoothTint.b)}, ${smoothTint.a.toFixed(3)})`
    );
    g.addColorStop(
      1,
      `rgba(${Math.round(smoothTint.r)}, ${Math.round(smoothTint.g)}, ${Math.round(smoothTint.b)}, ${(smoothTint.a * 0.72).toFixed(3)})`
    );
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  if (smoothTint.stars > 0.05) {
    ctx.fillStyle = 'rgba(255, 252, 230, 0.6)';
    for (let i = 0; i < 18; i++) {
      const sx = hash01(i * 3.1 + 1) * w;
      const sy = hash01(i * 7.3 + 5) * (h * 0.24);
      ctx.globalAlpha = smoothTint.stars * (0.25 + 0.45 * Math.abs(Math.sin(t * 1.4 + i)));
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;
  }

  // 2. Weather-specific color wash & natural non-striped precipitation/particles
  if (weather === 'kar' || weather === 'tipi' || season === 'kis') {
    const isBlizzard = weather === 'tipi';
    ctx.fillStyle = isBlizzard ? 'rgba(205, 225, 248, 0.26)' : 'rgba(210, 230, 250, 0.15)';
    ctx.fillRect(0, 0, w, h);

    const flakeCount = isBlizzard ? 88 : weather === 'kar' ? 54 : 26;
    for (let i = 0; i < flakeCount; i++) {
      const x0 = hash01(i * 11.3 + 2) * w;
      const y0 = hash01(i * 19.7 + 9) * h;
      const depth = 0.55 + hash01(i * 5.9 + 3) * 0.85;
      const windX = (isBlizzard ? -135 : -20) * depth;
      const speedY = (isBlizzard ? 115 : 44) * depth;
      const sway = Math.sin(t * (1.4 + depth) + i * 2.1) * (isBlizzard ? 4 : 9);
      const px = (((x0 + t * windX + sway) % w) + w) % w;
      const py = (((y0 + t * speedY) % h) + h) % h;
      const r = (isBlizzard ? 1.3 : 1.2) + depth * 1.1;

      ctx.fillStyle = `rgba(248, 252, 255, ${(0.35 + depth * 0.35).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isBlizzard) {
      const frost = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, h * 0.72);
      frost.addColorStop(0, 'rgba(255,255,255,0)');
      frost.addColorStop(1, 'rgba(215,235,255,0.28)');
      ctx.fillStyle = frost;
      ctx.fillRect(0, 0, w, h);
    }
  } else if (weather === 'yagmur') {
    // Cool overcast sky wash + soft top cloud shadow
    const rainGrad = ctx.createLinearGradient(0, 0, 0, h);
    rainGrad.addColorStop(0, 'rgba(22, 36, 54, 0.28)');
    rainGrad.addColorStop(0.5, 'rgba(28, 44, 62, 0.18)');
    rainGrad.addColorStop(1, 'rgba(20, 32, 46, 0.22)');
    ctx.fillStyle = rainGrad;
    ctx.fillRect(0, 0, w, h);

    // Layer 1: Background fine mist rain (soft, thinner, slightly slower — creates real depth)
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(200, 226, 248, 0.24)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let i = 0; i < 48; i++) {
      const x0 = hash01(i * 13.7 + 1.1) * (w + 120);
      const y0 = hash01(i * 29.3 + 4.7) * (h + 60);
      const vy = 410 + hash01(i * 7.1 + 9.2) * 110;
      const vx = -vy * 0.17; // exact wind-angle match!
      const len = 11 + hash01(i * 3.9 + 2.4) * 6;
      const rx = (((x0 + t * vx) % (w + 120)) + (w + 120)) % (w + 120) - 60;
      const ry = (((y0 + t * vy) % (h + 60)) + (h + 60)) % (h + 60) - 30;
      const dx = (vx / vy) * len;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + dx, ry + len);
    }
    ctx.stroke();

    // Layer 2: Foreground crisp rain streaks (varied speeds & lengths, perfectly aligned with travel vector)
    ctx.strokeStyle = 'rgba(218, 238, 255, 0.48)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let i = 0; i < 42; i++) {
      const k = i + 100;
      const x0 = hash01(k * 17.3 + 6.4) * (w + 140);
      const y0 = hash01(k * 31.9 + 2.8) * (h + 80);
      const vy = 560 + hash01(k * 9.7 + 5.1) * 150;
      const vx = -vy * 0.17;
      const len = 15 + hash01(k * 5.3 + 8.6) * 9;
      const rx = (((x0 + t * vx) % (w + 140)) + (w + 140)) % (w + 140) - 70;
      const ry = (((y0 + t * vy) % (h + 80)) + (h + 80)) % (h + 80) - 40;
      const dx = (vx / vy) * len;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + dx, ry + len);
    }
    ctx.stroke();

    // Layer 3: Subtle raindrop impact ripples on terrain / river / street
    for (let i = 0; i < 12; i++) {
      const cycle = (t * 2.1 + hash01(i * 41.3 + 3.2) * 3.0) % 1.0;
      const epoch = Math.floor(t * 2.1 + hash01(i * 41.3 + 3.2) * 3.0);
      const sx = hash01(i * 19.1 + epoch * 7.3) * w;
      const sy = h * (0.44 + hash01(i * 23.7 + epoch * 11.9) * 0.5);
      const rad = 1.5 + cycle * 6.5;
      const alpha = (1 - cycle) * 0.32;
      ctx.strokeStyle = `rgba(215, 238, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rad, rad * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (weather === 'sis') {
    ctx.fillStyle = 'rgba(220, 228, 235, 0.24)';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      const fx = ((t * (10 + i * 3) + i * 130) % (w + 260)) - 130;
      const fy = h * (0.28 + i * 0.14);
      const fg = ctx.createRadialGradient(fx, fy, 10, fx, fy, 130);
      fg.addColorStop(0, 'rgba(235, 242, 248, 0.28)');
      fg.addColorStop(1, 'rgba(235, 242, 248, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fx, fy, 130, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (weather === 'sicak') {
    const heatG = ctx.createLinearGradient(0, 0, 0, h);
    heatG.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
    heatG.addColorStop(1, 'rgba(217, 119, 6, 0.08)');
    ctx.fillStyle = heatG;
    ctx.fillRect(0, 0, w, h);
  } else if (season === 'sonbahar') {
    for (let i = 0; i < 20; i++) {
      const x0 = hash01(i * 15.1 + 4) * w;
      const y0 = hash01(i * 27.9 + 8) * h;
      const lx = (((x0 + t * (22 + hash01(i * 3.3) * 16)) % w) + w) % w;
      const ly = (((y0 + t * (26 + hash01(i * 6.7) * 18)) % h) + h) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(217, 119, 6, 0.6)' : 'rgba(180, 83, 9, 0.55)';
      ctx.fillRect(lx + Math.sin(t * 2 + i) * 10, ly, 4, 2.5);
    }
  }

  ctx.restore();
}
