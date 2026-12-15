import { Season, TimeOfDay, WeatherType } from '../types/game';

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

  // 1. Time-of-day atmospheric color grade
  if (timeOfDay === 'gece') {
    ctx.fillStyle = 'rgba(10, 18, 42, 0.44)';
    ctx.fillRect(0, 0, w, h);
    // Subtle crescent moon & stars in upper sky
    ctx.fillStyle = 'rgba(255, 252, 230, 0.55)';
    for (let i = 0; i < 16; i++) {
      const sx = ((i * 79.3) % 1) * w;
      const sy = ((i * 37.1) % 1) * (h * 0.24);
      ctx.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(t * 1.4 + i));
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;
  } else if (timeOfDay === 'aksam') {
    const sunsetG = ctx.createLinearGradient(0, 0, 0, h * 0.6);
    sunsetG.addColorStop(0, 'rgba(194, 65, 12, 0.22)');
    sunsetG.addColorStop(1, 'rgba(234, 88, 12, 0.04)');
    ctx.fillStyle = sunsetG;
    ctx.fillRect(0, 0, w, h);
  } else if (timeOfDay === 'sabah') {
    const dawnG = ctx.createLinearGradient(0, 0, 0, h * 0.45);
    dawnG.addColorStop(0, 'rgba(254, 240, 138, 0.12)');
    dawnG.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = dawnG;
    ctx.fillRect(0, 0, w, h);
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
