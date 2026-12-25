import React, { useEffect, useRef } from 'react';
import { GameState } from '../types/game';
import { getRankDef, SCENE_ASSETS } from '../data/worldData';

interface DivanSceneCanvasProps {
  state: GameState;
  speakerName: string;
  speakerRole: string;
  guestTag?: string;
  fullscreen?: boolean;
}

/**
 * Realistic, Atmospheric Bey Otağı Interior Canvas
 * Renders the hand-painted Anatolian Bey Otağı background with live flickering hearth fire,
 * rising warm embers, swaying brass lantern halos, and sunlit tündük dust motes.
 */
export const DivanSceneCanvas: React.FC<DivanSceneCanvasProps> = ({
  state,
  speakerName,
  speakerRole,
  guestTag,
  fullscreen = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.src = SCENE_ASSETS.otagInterior;
    img.onload = () => {
      imgRef.current = img;
    };
    return () => {
      img.onload = null;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const p = canvas.parentElement;
      if (!p) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(p.clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(p.clientHeight * dpr));
      canvas.style.width = `${p.clientWidth}px`;
      canvas.style.height = `${p.clientHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const rankDef = getRankDef(state.rank);
    let raf = 0;

    const render = (now: number) => {
      const t = now * 0.001;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) {
        raf = requestAnimationFrame(render);
        return;
      }

      // 1. Hand-painted Bey Otağı interior (cover-fitted with gentle breathing warmth)
      const bg = imgRef.current;
      if (bg && bg.complete && bg.naturalWidth > 0) {
        const imgAspect = bg.naturalWidth / bg.naturalHeight;
        const boxAspect = w / h;
        let dw = w;
        let dh = h;
        let dx = 0;
        let dy = 0;
        if (boxAspect > imgAspect) {
          dw = w;
          dh = w / imgAspect;
          dy = (h - dh) * (fullscreen ? 0.38 : 0.48);
        } else {
          dh = h;
          dw = h * imgAspect;
          dx = (w - dw) * 0.5;
        }
        ctx.drawImage(bg, dx, dy, dw, dh);
      } else {
        const fallback = ctx.createRadialGradient(w * 0.5, h * 0.25, 16, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
        fallback.addColorStop(0, '#5a2e18');
        fallback.addColorStop(0.55, '#2b150c');
        fallback.addColorStop(1, '#120805');
        ctx.fillStyle = fallback;
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Subtle atmospheric skylight shaft from the circular tündük dome
      const beamAlpha = 0.09 + Math.sin(t * 0.7) * 0.025;
      const beam = ctx.createLinearGradient(w * 0.5, h * 0.08, w * 0.5, h * 0.72);
      beam.addColorStop(0, `rgba(255, 240, 200, ${beamAlpha * 1.45})`);
      beam.addColorStop(0.55, `rgba(255, 224, 165, ${beamAlpha * 0.65})`);
      beam.addColorStop(1, 'rgba(255, 210, 140, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(w * 0.34, 0);
      ctx.lineTo(w * 0.66, 0);
      ctx.lineTo(w * 0.82, h * 0.76);
      ctx.lineTo(w * 0.18, h * 0.76);
      ctx.closePath();
      ctx.fill();

      // 3. Soft flickering brass lantern warm glows (left & right hanging lanterns)
      const lanternPulse = 0.85 + Math.sin(t * 5.4) * 0.12 + Math.sin(t * 9.1) * 0.04;
      const lanterns = [
        { x: w * 0.28, y: h * (fullscreen ? 0.44 : 0.46), r: Math.min(w, h) * 0.14 },
        { x: w * 0.95, y: h * (fullscreen ? 0.43 : 0.45), r: Math.min(w, h) * 0.13 },
      ];
      for (const ln of lanterns) {
        const lg = ctx.createRadialGradient(ln.x, ln.y, 2, ln.x, ln.y, ln.r * lanternPulse);
        lg.addColorStop(0, 'rgba(255, 210, 115, 0.34)');
        lg.addColorStop(0.5, 'rgba(245, 140, 30, 0.12)');
        lg.addColorStop(1, 'rgba(245, 130, 20, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(ln.x, ln.y, ln.r * lanternPulse, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Warm flickering sunken hearth firelight + slow rising embers
      const hearthX = w * 0.46;
      const hearthY = h * (fullscreen ? 0.76 : 0.82);
      const firePulse = 0.86 + Math.sin(t * 7.8) * 0.11 + Math.cos(t * 13.4) * 0.05;
      const fg = ctx.createRadialGradient(
        hearthX,
        hearthY,
        4,
        hearthX,
        hearthY,
        Math.min(w, h) * 0.26 * firePulse
      );
      fg.addColorStop(0, 'rgba(255, 195, 85, 0.38)');
      fg.addColorStop(0.45, 'rgba(234, 88, 12, 0.18)');
      fg.addColorStop(1, 'rgba(180, 40, 8, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(hearthX, hearthY, Math.min(w, h) * 0.26 * firePulse, 0, Math.PI * 2);
      ctx.fill();

      // Gentle rising hearth sparks/embers
      for (let i = 0; i < 12; i++) {
        const phase = (t * 0.28 + i * 0.19) % 1;
        const ex = hearthX + Math.sin(t * 1.9 + i * 2.4) * (w * 0.06);
        const ey = hearthY - phase * (h * 0.28);
        const alpha = Math.sin(phase * Math.PI) * 0.72;
        ctx.fillStyle = i % 2 === 0 ? `rgba(254, 215, 102, ${alpha})` : `rgba(251, 146, 60, ${alpha})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 1.3 + (1 - phase) * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Floating sunlit dust motes in the skylight beam (serene, alive)
      for (let m = 0; m < 16; m++) {
        const mx = w * (0.26 + ((m * 0.071 + t * 0.008) % 0.48));
        const my = h * (0.14 + ((m * 0.097 + Math.sin(t * 0.6 + m) * 0.03) % 0.56));
        const ma = 0.16 + 0.24 * Math.abs(Math.sin(t * 1.4 + m * 1.7));
        ctx.fillStyle = `rgba(255, 243, 205, ${ma})`;
        ctx.beginPath();
        ctx.arc(mx, my, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. Soft cinematic top & bottom vignette so floating council text is effortlessly readable
      const vig = ctx.createLinearGradient(0, 0, 0, h);
      if (fullscreen) {
        vig.addColorStop(0, 'rgba(12, 6, 4, 0.58)');
        vig.addColorStop(0.22, 'rgba(12, 6, 4, 0.08)');
        vig.addColorStop(0.55, 'rgba(12, 6, 4, 0.14)');
        vig.addColorStop(0.84, 'rgba(12, 6, 4, 0.76)');
        vig.addColorStop(1, 'rgba(10, 5, 3, 0.94)');
      } else {
        vig.addColorStop(0, 'rgba(12, 6, 4, 0.45)');
        vig.addColorStop(0.35, 'rgba(12, 6, 4, 0.05)');
        vig.addColorStop(0.85, 'rgba(12, 6, 4, 0.48)');
        vig.addColorStop(1, 'rgba(12, 6, 4, 0.78)');
      }
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // 7. Crisp royal crest ribbon at top of canvas (compact, never blocks the painting)
      const badgeText = guestTag || `🏛️ ${rankDef.title.toLocaleUpperCase('tr-TR')} OTAĞI • ${speakerName}`;
      ctx.font = '700 10.5px Inter, sans-serif';
      const tw = ctx.measureText(badgeText).width;
      const bw = Math.min(w - 24, tw + 22);
      const bx = (w - bw) / 2;
      const by = fullscreen ? 14 : 8;
      ctx.fillStyle = 'rgba(18, 10, 6, 0.76)';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, 22, 999);
      ctx.fill();
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.58)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center';
      ctx.fillText(badgeText, w / 2, by + 14.5, bw - 14);

      if (!fullscreen && speakerRole) {
        ctx.font = '600 10px Inter, sans-serif';
        ctx.fillStyle = 'rgba(254, 243, 199, 0.86)';
        ctx.fillText(`${speakerName} • ${speakerRole}`, w / 2, h - 10, w - 24);
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [state.rank, speakerName, speakerRole, guestTag, fullscreen]);

  return (
    <div className={fullscreen ? 'divan-fullscreen-canvas-wrap' : 'divan-stage-box'}>
      <canvas ref={canvasRef} className="divan-stage-canvas" />
    </div>
  );
};
