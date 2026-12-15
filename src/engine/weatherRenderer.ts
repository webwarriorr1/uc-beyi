import { Season, TimeOfDay, WeatherType } from '../types/game';

// Smoothly interpolated RGBA tint state so Sabah -> Gündüz -> Akşam -> Gece never flashes abruptly!
const smoothTint = { r: 254, g: 240, b: 138, a: 0.08, stars: 0 };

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
    g.addColorStop(0, `rgba(${Math.round(smoothTint.r)}, ${Math.round(smoothTint.g)}, ${Math.round(smoothTint.b)}, ${smoothTint.a.toFixed(3)})`);
    g.addColorStop(1, `rgba(${Math.round(smoothTint.r)}, ${Math.round(smoothTint.g)}, ${Math.round(smoothTint.b)}, ${(smoothTint.a * 0.72).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  if (smoothTint.stars > 0.05) {
    ctx.fillStyle = 'rgba(255, 252, 230, 0.6)';
    for (let i = 0; i < 16; i++) {
      const sx = ((i * 79.3) % 1) * w;
      const sy = ((i * 37.1) % 1) * (h * 0.24);
      ctx.globalAlpha = smoothTint.stars * (0.25 + 0.45 * Math.abs(Math.sin(t * 1.4 + i)));
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;
  }

  // 2. Weather-specific color wash & live precipitation/particles
  if (weather === 'kar' || weather === 'tipi' || season === 'kis') {
    const isBlizzard = weather === 'tipi';
    // Cool frosty sky/ground wash
    ctx.fillStyle = isBlizzard ? 'rgba(205, 225, 248, 0.28)' : 'rgba(210, 230, 250, 0.16)';
    ctx.fillRect(0, 0, w, h);

    // Falling snow / diagonal blizzard flakes
    const flakeCount = isBlizzard ? 85 : weather === 'kar' ? 52 : 26;
    for (let i = 0; i < flakeCount; i++) {
      const seed = i * 97.13;
      const windX = isBlizzard ? -135 : -24;
      const speedY = isBlizzard ? 115 + (i % 5) * 22 : 42 + (i % 5) * 12;
      const px = (((seed * 13.7 + t * windX) % w) + w) % w;
      const py = ((seed * 29.3 + t * speedY) % h);
      const r = isBlizzard ? 1.5 + (i % 3) * 0.9 : 1.4 + (i % 3) * 0.8;
      ctx.fillStyle = `rgba(248, 252, 255, ${0.42 + (i % 4) * 0.14})`;
      ctx.beginPath();
      ctx.arc(px + Math.sin(t * 2 + i) * (isBlizzard ? 3 : 8), py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle frosted screen vignette during blizzard
    if (isBlizzard) {
      const frost = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, h * 0.72);
      frost.addColorStop(0, 'rgba(255,255,255,0)');
      frost.addColorStop(1, 'rgba(215,235,255,0.28)');
      ctx.fillStyle = frost;
      ctx.fillRect(0, 0, w, h);
    }
  } else if (weather === 'yagmur') {
    // Cool overcast wash
    ctx.fillStyle = 'rgba(30, 48, 68, 0.22)';
    ctx.fillRect(0, 0, w, h);

    // Slanted rain streaks
    ctx.strokeStyle = 'rgba(195, 225, 250, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 64; i++) {
      const seed = i * 73.1;
      const rx = (((seed * 19.3 - t * 90) % w) + w) % w;
      const ry = ((seed * 41.7 + t * 340) % h);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 16);
    }
    ctx.stroke();
  } else if (weather === 'sis') {
    // Soft drifting mist layers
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
    // Warm golden heat shimmer
    const heatG = ctx.createLinearGradient(0, 0, 0, h);
    heatG.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
    heatG.addColorStop(1, 'rgba(217, 119, 6, 0.08)');
    ctx.fillStyle = heatG;
    ctx.fillRect(0, 0, w, h);
  } else if (season === 'sonbahar') {
    // Drifting autumn leaves
    for (let i = 0; i < 20; i++) {
      const seed = i * 53.7;
      const lx = (((seed * 17 + t * 28) % w) + w) % w;
      const ly = ((seed * 31 + t * 34) % h);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(217, 119, 6, 0.6)' : 'rgba(180, 83, 9, 0.55)';
      ctx.fillRect(lx + Math.sin(t * 2 + i) * 10, ly, 4, 2.5);
    }
  }

  ctx.restore();
}
