import React, { useEffect, useRef, useState } from 'react';
import { drawAnimatedWarrior } from '../engine/warriorRenderer';
import { sound } from '../engine/sound';

export type ActivityKind =
  | 'hunt'
  | 'train'
  | 'rest'
  | 'feast'
  | 'build'
  | 'caravan'
  | 'promote'
  | 'diplomacy';

export interface ActiveVignette {
  kind: ActivityKind;
  title: string;
  subtitle: string;
  resultHint: string;
  durationMs: number;
  onComplete: () => void;
}

interface ActionVignetteModalProps {
  vignette: ActiveVignette;
  onDone: () => void;
}

export const ActionVignetteModal: React.FC<ActionVignetteModalProps> = ({
  vignette,
  onDone,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishedRef = useRef(false);
  const [progress, setProgress] = useState(0);

  const finishOnce = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    vignette.onComplete();
    onDone();
  };

  // Activity-specific sequenced SFX choreography
  useEffect(() => {
    const timers: number[] = [];
    const schedule = (ms: number, fn: () => void) => {
      timers.push(window.setTimeout(fn, ms));
    };

    if (vignette.kind === 'hunt') {
      sound.playBow();
      schedule(680, () => sound.playBuild());
      schedule(1450, () => sound.playBow());
      schedule(2050, () => sound.playBuild());
    } else if (vignette.kind === 'train') {
      sound.playSword();
      schedule(550, () => sound.playShieldBlock());
      schedule(1150, () => sound.playBow());
      schedule(1750, () => sound.playSword());
    } else if (vignette.kind === 'rest') {
      sound.playCamp();
      schedule(1200, () => sound.playSave());
    } else if (vignette.kind === 'feast') {
      sound.playCoin();
      schedule(550, () => sound.playCamp());
      schedule(1500, () => sound.playSave());
    } else if (vignette.kind === 'build') {
      sound.playBuild();
      schedule(700, () => sound.playBuild());
      schedule(1450, () => sound.playBuild());
      schedule(2000, () => sound.playSave());
    } else if (vignette.kind === 'caravan') {
      sound.playCoin();
      schedule(300, () => sound.startMarchLoop());
      schedule(Math.max(900, vignette.durationMs - 200), () => sound.stopMarchLoop());
    } else if (vignette.kind === 'promote') {
      sound.playEquip();
      schedule(900, () => sound.playVictory());
    } else if (vignette.kind === 'diplomacy') {
      sound.playSave();
      schedule(850, () => sound.playCamp());
    }

    return () => {
      timers.forEach((id) => clearTimeout(id));
      sound.stopMarchLoop();
    };
  }, [vignette]);

  // Live 2D Canvas animation loop + progress bar
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const start = performance.now();
    let raf = 0;

    const render = (now: number) => {
      const elapsed = now - start;
      const u = Math.min(1, elapsed / vignette.durationMs);
      setProgress(Math.round(u * 100));

      const t = elapsed * 0.001;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w > 0 && h > 0) {
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.max(1, Math.floor(w * dpr));
          canvas.height = Math.max(1, Math.floor(h * dpr));
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        drawVignetteScene(ctx, w, h, t, u, vignette.kind);
      }

      if (u >= 1) {
        finishOnce();
        return;
      }
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [vignette]);

  return (
    <div className="modal-backdrop vignette-backdrop">
      <div className="sheet-card vignette-card">
        <div className="vignette-head">
          <span className="vignette-eyebrow">{vignette.subtitle}</span>
          <h3>{vignette.title}</h3>
        </div>

        <div className="vignette-stage">
          <canvas ref={canvasRef} className="vignette-canvas" />
          <div className="vignette-badge">{vignette.resultHint}</div>
        </div>

        <div className="vignette-bar-wrap">
          <div className="vignette-bar-track">
            <div className="vignette-bar-fill" style={{ width: `${progress}%` }} />
          </div>
          <div className="vignette-foot">
            <span>{progress < 100 ? `Sürdürülüyor... %${progress}` : 'Tamamlandı!'}</span>
            <button className="vignette-skip" onClick={finishOnce}>
              Hızlı Geç ▸
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ================= HANDCRAFTED 2D CANVAS ANIMATION SCENES ================= */

function drawVignetteScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  u: number,
  kind: ActivityKind
) {
  ctx.save();
  const groundY = h * 0.77;

  if (kind === 'hunt') {
    // Pine forest clearing — archer shooting arrows & Alp chopping timber
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#4f7a68');
    sky.addColorStop(0.55, '#9db98e');
    sky.addColorStop(1, '#3d5434');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Distant pine silhouettes
    for (let i = 0; i < 9; i++) {
      const tx = (i + 0.4) * (w / 9);
      const th = 52 + (i % 3) * 16;
      ctx.fillStyle = i % 2 === 0 ? '#24402a' : '#2d4f33';
      ctx.beginPath();
      ctx.moveTo(tx, groundY - th);
      ctx.lineTo(tx - 18, groundY);
      ctx.lineTo(tx + 18, groundY);
      ctx.closePath();
      ctx.fill();
    }

    // Forest floor
    ctx.fillStyle = '#4a3b26';
    ctx.fillRect(0, groundY - 4, w, h - groundY + 4);
    ctx.fillStyle = '#5c7238';
    ctx.fillRect(0, groundY - 6, w, 6);

    // Stacked firewood logs on right
    const logCount = Math.min(5, Math.floor(u * 6));
    for (let i = 0; i < logCount; i++) {
      const lx = w * 0.78 + (i % 3) * 11;
      const ly = groundY - 5 - Math.floor(i / 3) * 8;
      ctx.fillStyle = '#7c4a21';
      ctx.beginPath();
      ctx.arc(lx, ly, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d4a373';
      ctx.beginPath();
      ctx.arc(lx, ly, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Archer on left loosing flying arrows
    const arrowCycle = (t * 1.4) % 1;
    drawAnimatedWarrior(ctx, {
      x: w * 0.22,
      y: groundY + 2,
      scale: 1.35,
      facing: 1,
      ranged: true,
      isHero: true,
      primaryColor: '#991b1b',
      trimColor: '#fbbf24',
      walkPhase: t * 2,
      attackSwing: arrowCycle < 0.25 ? 1 - arrowCycle * 4 : 0,
      hitFlash: 0,
    });

    // Flying arrow streak across clearing
    const ax = w * (0.28 + arrowCycle * 0.56);
    const ay = groundY - 26 - Math.sin(arrowCycle * Math.PI) * 18;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ax - 14, ay + 2);
    ctx.lineTo(ax, ay);
    ctx.stroke();

    // Woodsman Alp chopping near stump on right
    const chopCycle = (t * 2.2) % 1;
    drawAnimatedWarrior(ctx, {
      x: w * 0.63,
      y: groundY + 4,
      scale: 1.25,
      facing: 1,
      primaryColor: '#6b4226',
      trimColor: '#d97706',
      walkPhase: 0,
      attackSwing: chopCycle < 0.3 ? 1 - chopCycle * 3.3 : 0,
      hitFlash: 0,
    });

    // Flying wood chips on chop impact
    if (chopCycle > 0.22 && chopCycle < 0.55) {
      const p = (chopCycle - 0.22) / 0.33;
      for (let c = 0; c < 5; c++) {
        ctx.fillStyle = '#e6b980';
        ctx.fillRect(
          w * 0.72 + (c - 2) * 8 * p,
          groundY - 12 - Math.sin(p * Math.PI) * (14 + c * 3),
          3.5,
          2.5
        );
      }
    }
  } else if (kind === 'train') {
    // Sunlit Training Yard — sparring swordsmen with sparks + straw archery target
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#c2854b');
    sky.addColorStop(0.55, '#e8c48e');
    sky.addColorStop(1, '#7a5837');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Fence & sandy ground
    ctx.fillStyle = '#4a2e19';
    ctx.fillRect(0, groundY - 26, w, 4);
    for (let x = 16; x < w; x += 38) {
      ctx.fillRect(x, groundY - 32, 5, 32);
    }
    ctx.fillStyle = '#8b6843';
    ctx.fillRect(0, groundY, w, h - groundY);

    // Straw archery target on right
    const tx = w * 0.84;
    ctx.strokeStyle = '#4a2e19';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx - 8, groundY + 2);
    ctx.lineTo(tx, groundY - 34);
    ctx.lineTo(tx + 8, groundY + 2);
    ctx.stroke();
    [13, 8.5, 4].forEach((r, idx) => {
      ctx.fillStyle = idx === 0 ? '#e6c587' : idx === 1 ? '#b91c1c' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(tx, groundY - 28, r, 0, Math.PI * 2);
      ctx.fill();
    });

    // Two sparring warriors clashing swords in center
    const clash = (t * 2.1) % 1;
    const swing = clash < 0.35 ? Math.sin((clash / 0.35) * Math.PI) : 0;
    drawAnimatedWarrior(ctx, {
      x: w * 0.31 + swing * 10,
      y: groundY + 4,
      scale: 1.4,
      facing: 1,
      isHero: true,
      primaryColor: '#b91c1c',
      trimColor: '#fbbf24',
      walkPhase: t * 5,
      attackSwing: swing,
      hitFlash: 0,
    });
    drawAnimatedWarrior(ctx, {
      x: w * 0.54 - swing * 10,
      y: groundY + 4,
      scale: 1.35,
      facing: -1,
      primaryColor: '#7c2d12',
      trimColor: '#e2e8f0',
      walkPhase: t * 5 + 1.5,
      attackSwing: swing,
      hitFlash: clash > 0.14 && clash < 0.3 ? 0.6 : 0,
    });

    // Golden steel sparks on clash!
    if (clash > 0.12 && clash < 0.42) {
      const p = (clash - 0.12) / 0.3;
      for (let s = 0; s < 7; s++) {
        const ang = (s / 7) * Math.PI * 2 + t;
        ctx.fillStyle = s % 2 === 0 ? '#fef08a' : '#fb923c';
        ctx.beginPath();
        ctx.arc(
          w * 0.425 + Math.cos(ang) * p * 22,
          groundY - 24 + Math.sin(ang) * p * 18,
          2.2 * (1 - p),
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
  } else if (kind === 'rest' || kind === 'feast') {
    // Cozy twilight campfire (rest) or warm lantern-lit Seljuk Han table (feast)
    const isFeast = kind === 'feast';
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, isFeast ? '#3b1e14' : '#162038');
    sky.addColorStop(0.55, isFeast ? '#6b341e' : '#352d42');
    sky.addColorStop(1, '#261912');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    if (!isFeast) {
      // Dynamic time-passing sky transition: dusk -> starry midnight -> warm golden dawn!
      const dawnBlend = Math.max(0, (u - 0.55) / 0.45);
      if (dawnBlend > 0) {
        const dawnSky = ctx.createLinearGradient(0, 0, 0, h);
        dawnSky.addColorStop(0, `rgba(45, 58, 108, ${dawnBlend * 0.75})`);
        dawnSky.addColorStop(0.55, `rgba(180, 92, 48, ${dawnBlend * 0.65})`);
        dawnSky.addColorStop(1, `rgba(60, 32, 18, ${dawnBlend * 0.5})`);
        ctx.fillStyle = dawnSky;
        ctx.fillRect(0, 0, w, h);
      }

      // Crescent moon arcs across night sky, then golden morning sun rises!
      const moonX = w * (0.18 + u * 0.65);
      const moonY = h * (0.28 - Math.sin(Math.min(1, u * 1.4) * Math.PI) * 0.16);
      const moonAlpha = Math.max(0, 1 - dawnBlend * 1.3);
      if (moonAlpha > 0.05) {
        ctx.save();
        ctx.globalAlpha = moonAlpha;
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(moonX, moonY, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1b243b';
        ctx.beginPath();
        ctx.arc(moonX + 4, moonY - 2, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (dawnBlend > 0.1) {
        const sunX = w * 0.82;
        const sunY = h * (0.52 - dawnBlend * 0.28);
        const sunGlow = ctx.createRadialGradient(sunX, sunY, 3, sunX, sunY, 34);
        sunGlow.addColorStop(0, `rgba(254, 240, 138, ${dawnBlend * 0.9})`);
        sunGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = sunGlow;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
        ctx.fill();
      }

      // Twinkling stars & white yurt silhouette
      ctx.fillStyle = `rgba(255, 250, 220, ${Math.max(0.12, 0.78 - dawnBlend * 0.65)})`;
      for (let i = 0; i < 14; i++) {
        const sx = ((i * 53 + 19) % 100) * 0.01 * w;
        const sy = ((i * 29 + 11) % 38) * 0.01 * h;
        ctx.fillRect(sx, sy, 1.8, 1.8);
      }
      // Yurt dome
      ctx.fillStyle = '#dcd0b8';
      ctx.beginPath();
      ctx.arc(w * 0.24, groundY - 6, 36, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(w * 0.24 - 36, groundY - 12, 72, 5);
    } else {
      // Hanging warm Seljuk brass lanterns
      [0.24, 0.5, 0.76].forEach((rx, i) => {
        const lx = w * rx;
        const glow = 26 + Math.sin(t * 6 + i) * 4;
        const g = ctx.createRadialGradient(lx, h * 0.24, 2, lx, h * 0.24, glow);
        g.addColorStop(0, 'rgba(255, 228, 130, 0.85)');
        g.addColorStop(1, 'rgba(245, 130, 20, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lx, h * 0.24, glow, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(lx - 4, h * 0.21, 8, 11);
      });
    }

    ctx.fillStyle = '#332318';
    ctx.fillRect(0, groundY, w, h - groundY);

    // Crackling campfire / copper cauldron in center
    const fx = w * 0.5;
    const fl = 1 + Math.sin(t * 14) * 0.14;
    const fg = ctx.createRadialGradient(fx, groundY - 8, 4, fx, groundY - 8, 56 * fl);
    fg.addColorStop(0, 'rgba(255, 200, 70, 0.7)');
    fg.addColorStop(0.55, 'rgba(234, 88, 12, 0.22)');
    fg.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(fx, groundY - 8, 56 * fl, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(fx - 12, groundY + 2);
    ctx.quadraticCurveTo(fx - 2, groundY - 28 * fl, fx, groundY - 24 * fl);
    ctx.quadraticCurveTo(fx + 6, groundY - 30 * fl, fx + 12, groundY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(fx, groundY - 6, 6 * fl, 0, Math.PI * 2);
    ctx.fill();

    // Resting/feasting warriors + rising healing/morale sparkles
    drawAnimatedWarrior(ctx, {
      x: w * 0.34,
      y: groundY + 4,
      scale: 1.25,
      facing: 1,
      isHero: true,
      primaryColor: '#b91c1c',
      trimColor: '#fbbf24',
      walkPhase: 0,
      attackSwing: 0,
      hitFlash: 0,
    });
    drawAnimatedWarrior(ctx, {
      x: w * 0.67,
      y: groundY + 4,
      scale: 1.2,
      facing: -1,
      primaryColor: '#7c2d12',
      trimColor: '#fde047',
      walkPhase: 0,
      attackSwing: 0,
      hitFlash: 0,
    });

    for (let i = 0; i < 8; i++) {
      const cyc = (t * 0.9 + i * 0.19) % 1;
      const ex = w * (0.3 + ((i * 19) % 42) * 0.01) + Math.sin(t * 3 + i) * 6;
      const ey = groundY - 12 - cyc * 64;
      ctx.fillStyle = isFeast
        ? `rgba(251, 191, 36, ${(1 - cyc) * 0.85})`
        : `rgba(74, 222, 128, ${(1 - cyc) * 0.85})`;
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isFeast ? '🔥' : '+', ex, ey);
    }
  } else if (kind === 'build') {
    // Rising wooden & stone Oba structure + hammering sparks + rising red banner
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#c89b62');
    sky.addColorStop(0.6, '#e8cfa4');
    sky.addColorStop(1, '#7a5c3a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#6f5336';
    ctx.fillRect(0, groundY, w, h - groundY);

    // Rising building silhouette grows cleanly with progress u!
    const buildH = Math.round(18 + u * 54);
    const bx = w * 0.52;
    ctx.fillStyle = '#a89174';
    ctx.fillRect(bx - 42, groundY - buildH, 84, buildH);
    ctx.strokeStyle = '#4a321d';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(bx - 42, groundY - buildH, 84, buildH);
    // Timber roof beams appearing after u > 0.45
    if (u > 0.45) {
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.moveTo(bx - 50, groundY - buildH);
      ctx.lineTo(bx, groundY - buildH - 26 * Math.min(1, (u - 0.45) / 0.45));
      ctx.lineTo(bx + 50, groundY - buildH);
      ctx.closePath();
      ctx.fill();
    }
    // Red banner unfurling at peak
    if (u > 0.72) {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(bx + 2, groundY - buildH - 42, 22, 11);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(bx, groundY - buildH - 44, 2.5, 22);
    }

    const hammer = (t * 2.8) % 1;
    drawAnimatedWarrior(ctx, {
      x: w * 0.28,
      y: groundY + 4,
      scale: 1.3,
      facing: 1,
      primaryColor: '#57534e',
      trimColor: '#f59e0b',
      walkPhase: 0,
      attackSwing: hammer < 0.35 ? 1 - hammer * 2.8 : 0,
      hitFlash: 0,
    });

    // Sawdust & hammer sparks
    for (let i = 0; i < 6; i++) {
      const p = (t * 2.2 + i * 0.2) % 1;
      ctx.fillStyle = `rgba(253, 224, 71, ${(1 - p) * 0.85})`;
      ctx.beginPath();
      ctx.arc(bx - 30 + (i - 3) * 14 * p, groundY - buildH * 0.5 - p * 22, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'caravan') {
    // Golden Silk Road caravan marching right with escort horseman & shimmering coins
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#c27b3c');
    sky.addColorStop(0.55, '#f2ca85');
    sky.addColorStop(1, '#8c6239');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Warm sun & distant hills
    ctx.fillStyle = 'rgba(255, 245, 195, 0.7)';
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.26, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8b6540';
    ctx.fillRect(0, groundY, w, h - groundY);

    const cx = w * (0.12 + u * 0.72);
    // Escort mounted horseman leading the caravan
    drawAnimatedWarrior(ctx, {
      x: cx + 38,
      y: groundY + 2,
      scale: 1.25,
      facing: 1,
      mounted: true,
      isHero: true,
      primaryColor: '#991b1b',
      trimColor: '#fbbf24',
      walkPhase: t * 10,
      attackSwing: 0,
      hitFlash: 0,
      hasBanner: true,
    });

    // Two loaded merchant camels trailing behind
    [-22, -62].forEach((off, idx) => {
      const mx = cx + off;
      const bob = Math.abs(Math.sin(t * 7 + idx)) * 3;
      ctx.font = '26px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🐪', mx, groundY + 2 - bob);
    });

    // Dust puffs behind hooves
    for (let i = 0; i < 6; i++) {
      const p = (t * 2 + i * 0.22) % 1;
      ctx.fillStyle = `rgba(235, 208, 165, ${(1 - p) * 0.5})`;
      ctx.beginPath();
      ctx.arc(cx - 25 - p * 45, groundY + 2 - p * 10, 4 + p * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'promote') {
    // Heroic promotion ceremony — golden light pillar descending on warrior
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#2c1512');
    sky.addColorStop(0.55, '#59231b');
    sky.addColorStop(1, '#241410');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#331d16';
    ctx.fillRect(0, groundY, w, h - groundY);

    // Golden beam of honor
    const beamW = 36 + Math.sin(t * 6) * 8;
    const bg = ctx.createLinearGradient(w * 0.5 - beamW, 0, w * 0.5 + beamW, 0);
    bg.addColorStop(0, 'rgba(251, 191, 36, 0)');
    bg.addColorStop(0.5, `rgba(251, 191, 36, ${0.22 + u * 0.28})`);
    bg.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(w * 0.5 - beamW, 0, beamW * 2, groundY + 6);

    drawAnimatedWarrior(ctx, {
      x: w * 0.5,
      y: groundY + 4,
      scale: 1.5 + u * 0.15,
      facing: 1,
      isHero: true,
      primaryColor: '#b91c1c',
      trimColor: '#fde047',
      walkPhase: 0,
      attackSwing: u > 0.65 ? Math.sin(((u - 0.65) / 0.35) * Math.PI) : 0,
      hitFlash: 0,
      hasBanner: true,
    });

    // Rising golden honor stars
    for (let i = 0; i < 12; i++) {
      const p = (t * 1.1 + i * 0.14) % 1;
      const sx = w * 0.5 + Math.sin(i * 2.3 + t * 2) * 44;
      const sy = groundY - p * (h * 0.72);
      ctx.fillStyle = `rgba(253, 224, 71, ${(1 - p) * 0.9})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Diplomacy / Alliance / Toy — Two Bey banners & glowing sealed parchment scroll
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#2a3449');
    sky.addColorStop(0.55, '#594233');
    sky.addColorStop(1, '#261b14');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#38271b';
    ctx.fillRect(0, groundY, w, h - groundY);

    // Two approaching Beys meeting in honor
    const stepIn = Math.min(1, u * 1.4);
    drawAnimatedWarrior(ctx, {
      x: w * (0.22 + stepIn * 0.14),
      y: groundY + 4,
      scale: 1.35,
      facing: 1,
      isHero: true,
      primaryColor: '#b91c1c',
      trimColor: '#fbbf24',
      walkPhase: stepIn < 1 ? t * 7 : 0,
      attackSwing: 0,
      hitFlash: 0,
      hasBanner: true,
    });
    drawAnimatedWarrior(ctx, {
      x: w * (0.78 - stepIn * 0.14),
      y: groundY + 4,
      scale: 1.35,
      facing: -1,
      primaryColor: '#0f766e',
      trimColor: '#fde68a',
      walkPhase: stepIn < 1 ? t * 7 : 0,
      attackSwing: 0,
      hitFlash: 0,
      hasBanner: true,
    });

    // Radiant golden seal emblem rising between them
    const glow = 24 + Math.sin(t * 7) * 5;
    const rg = ctx.createRadialGradient(w * 0.5, h * 0.36, 3, w * 0.5, h * 0.36, glow);
    rg.addColorStop(0, 'rgba(253, 224, 71, 0.7)');
    rg.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.36, glow, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '26px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🤝', w * 0.5, h * 0.41);
  }

  ctx.restore();
}
