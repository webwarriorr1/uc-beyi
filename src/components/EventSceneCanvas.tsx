import React, { useEffect, useRef } from 'react';
import { EventVisualKind } from '../types/game';

interface EventSceneCanvasProps {
  kind: EventVisualKind;
  caption?: string;
}

export const EventSceneCanvas: React.FC<EventSceneCanvasProps> = ({ kind, caption }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const particles = Array.from({ length: 28 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      v: 0.25 + (i % 5) * 0.12,
      s: 1.2 + (i % 3) * 0.9,
    }));

    const render = (now: number) => {
      const t = now * 0.001;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.max(1, Math.floor(w * dpr));
        canvas.height = Math.max(1, Math.floor(h * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      // Sky gradient per event mood
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (kind === 'ambush') {
        sky.addColorStop(0, '#2a1215');
        sky.addColorStop(0.55, '#6b251c');
        sky.addColorStop(1, '#261410');
      } else if (kind === 'storm') {
        sky.addColorStop(0, '#0f172a');
        sky.addColorStop(0.55, '#334155');
        sky.addColorStop(1, '#1e293b');
      } else if (kind === 'mystery') {
        sky.addColorStop(0, '#091926');
        sky.addColorStop(0.55, '#114247');
        sky.addColorStop(1, '#0b191d');
      } else if (kind === 'dervish') {
        sky.addColorStop(0, '#13162b');
        sky.addColorStop(0.58, '#2d2342');
        sky.addColorStop(1, '#1e1510');
      } else if (kind === 'envoy') {
        sky.addColorStop(0, '#311a3b');
        sky.addColorStop(0.55, '#7c3420');
        sky.addColorStop(1, '#2a1c12');
      } else if (kind === 'wreck') {
        sky.addColorStop(0, '#1f2326');
        sky.addColorStop(0.55, '#4b3f35');
        sky.addColorStop(1, '#221c17');
      } else {
        // caravan / wounded warm steppe dusk
        sky.addColorStop(0, '#3b2b20');
        sky.addColorStop(0.55, '#9c6638');
        sky.addColorStop(1, '#362417');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Stars or sun/moon
      if (kind === 'dervish' || kind === 'mystery') {
        for (let i = 0; i < 18; i++) {
          const sx = ((i * 53) % 94 + 3) * 0.01 * w;
          const sy = ((i * 29) % 42 + 6) * 0.01 * h;
          const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i));
          ctx.fillStyle = `rgba(255, 250, 220, ${tw})`;
          ctx.fillRect(sx, sy, 1.8, 1.8);
        }
        // Crescent moon
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(w * 0.82, h * 0.22, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = kind === 'mystery' ? '#0b252e' : '#1b1d35';
        ctx.beginPath();
        ctx.arc(w * 0.82 + 4.5, h * 0.22 - 2, 9.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'storm') {
        // Periodic distant lightning flash
        const flash = Math.sin(t * 2.3) > 0.96 ? 0.35 : 0;
        if (flash > 0) {
          ctx.fillStyle = `rgba(224, 242, 254, ${flash})`;
          ctx.fillRect(0, 0, w, h);
        }
      } else {
        // Low golden/crimson sun
        ctx.fillStyle = kind === 'ambush' ? 'rgba(248, 113, 113, 0.35)' : 'rgba(253, 224, 71, 0.32)';
        ctx.beginPath();
        ctx.arc(w * 0.78, h * 0.34, 24, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distant Anatolian Mountain Ridge
      ctx.fillStyle = 'rgba(18, 14, 12, 0.45)';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.68);
      ctx.lineTo(w * 0.16, h * 0.45);
      ctx.lineTo(w * 0.34, h * 0.58);
      ctx.lineTo(w * 0.54, h * 0.38);
      ctx.lineTo(w * 0.74, h * 0.54);
      ctx.lineTo(w * 0.9, h * 0.43);
      ctx.lineTo(w, h * 0.62);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Ground
      ctx.fillStyle = kind === 'storm' ? '#2c3542' : '#2b1e15';
      ctx.fillRect(0, h * 0.68, w, h * 0.32);

      // Scene-specific animated storytelling elements
      if (kind === 'ambush') {
        // Rocky canyon walls left & right with silhouetted archers + flying arrows
        ctx.fillStyle = '#180d0a';
        ctx.beginPath();
        ctx.moveTo(0, h * 0.72);
        ctx.lineTo(w * 0.28, h * 0.34);
        ctx.lineTo(w * 0.36, h * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(w, h * 0.72);
        ctx.lineTo(w * 0.72, h * 0.36);
        ctx.lineTo(w * 0.64, h * 0.72);
        ctx.closePath();
        ctx.fill();

        // Glinting arrow streaks crossing the pass
        for (let a = 0; a < 4; a++) {
          const prog = (t * 1.4 + a * 0.28) % 1;
          const ax = w * (0.28 + prog * 0.44);
          const ay = h * (0.42 + Math.sin(prog * Math.PI) * -0.14 + a * 0.05);
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(ax - 12, ay + 2);
          ctx.lineTo(ax, ay);
          ctx.stroke();
        }
        // Alert glowing eyes/torches on ridge
        const pulse = 0.6 + 0.4 * Math.sin(t * 7);
        ctx.fillStyle = `rgba(249, 115, 22, ${pulse})`;
        ctx.beginPath();
        ctx.arc(w * 0.25, h * 0.38, 4.5, 0, Math.PI * 2);
        ctx.arc(w * 0.75, h * 0.4, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'caravan') {
        // Muddy track + tilted wooden cart + swaying lantern + camel silhouettes
        ctx.fillStyle = '#3b2618';
        ctx.fillRect(0, h * 0.74, w, h * 0.14);
        const rock = Math.sin(t * 2.2) * 0.06;
        ctx.save();
        ctx.translate(w * 0.46, h * 0.73);
        ctx.rotate(-0.14 + rock);
        // Cart canopy
        ctx.fillStyle = '#e7dcc5';
        ctx.beginPath();
        ctx.arc(0, -14, 24, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#6b4226';
        ctx.fillRect(-26, -14, 52, 14);
        // Broken wheel
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(-14, 4, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(16, 6, 9, 0, Math.PI * 2);
        ctx.stroke();
        // Glowing lantern
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(28, -8 + Math.sin(t * 5) * 2, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (kind === 'wounded' || kind === 'dervish') {
        // Campfire + seated figure + rising golden embers / kopuz notes
        const fx = w * 0.5;
        const fy = h * 0.78;
        const glow = ctx.createRadialGradient(fx, fy - 4, 4, fx, fy - 4, 58);
        glow.addColorStop(0, 'rgba(251, 191, 36, 0.42)');
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);

        // Campfire flames
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(fx - 9, fy + 2);
        ctx.quadraticCurveTo(fx + Math.sin(t * 8) * 3, fy - 18, fx + 9, fy + 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(fx - 4, fy + 2);
        ctx.quadraticCurveTo(fx - Math.sin(t * 9) * 2, fy - 11, fx + 4, fy + 2);
        ctx.fill();

        // Seated silhouette left of fire
        ctx.fillStyle = kind === 'dervish' ? '#0f766e' : '#7f1d1d';
        ctx.beginPath();
        ctx.ellipse(fx - 34, fy - 6, 12, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e7c39c';
        ctx.beginPath();
        ctx.arc(fx - 34, fy - 24, 6.5, 0, Math.PI * 2);
        ctx.fill();
        if (kind === 'dervish') {
          ctx.fillStyle = '#f5f5f4';
          ctx.beginPath();
          ctx.ellipse(fx - 34, fy - 29, 8, 4.5, 0, 0, Math.PI * 2);
          ctx.fill();
          // Floating golden musical motes
          for (let m = 0; m < 4; m++) {
            const p = (t * 0.45 + m * 0.25) % 1;
            ctx.fillStyle = `rgba(253, 224, 71, ${1 - p})`;
            ctx.font = '700 12px serif';
            ctx.fillText('♪', fx - 20 + m * 12 + Math.sin(t * 3 + m) * 4, fy - 18 - p * 34);
          }
        }
      } else if (kind === 'wreck') {
        // Broken tattered banners + chest + circling ravens
        const sway = Math.sin(t * 3) * 6;
        ctx.strokeStyle = '#78716c';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(w * 0.32, h * 0.78);
        ctx.lineTo(w * 0.35, h * 0.38);
        ctx.stroke();
        ctx.fillStyle = '#991b1b';
        ctx.beginPath();
        ctx.moveTo(w * 0.35, h * 0.39);
        ctx.lineTo(w * 0.35 + 26 + sway, h * 0.45);
        ctx.lineTo(w * 0.35 + 16 + sway * 0.6, h * 0.52);
        ctx.lineTo(w * 0.35, h * 0.51);
        ctx.closePath();
        ctx.fill();

        // Glinting treasure chest
        ctx.fillStyle = '#78350f';
        ctx.fillRect(w * 0.54, h * 0.68, 28, 16);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.strokeRect(w * 0.54, h * 0.68, 28, 16);
        const glint = 0.5 + 0.5 * Math.sin(t * 5);
        ctx.fillStyle = `rgba(254, 240, 138, ${glint})`;
        ctx.beginPath();
        ctx.arc(w * 0.54 + 14, h * 0.68 + 6, 4, 0, Math.PI * 2);
        ctx.fill();

        // Gliding ravens
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 1.6;
        for (let b = 0; b < 3; b++) {
          const bx = ((t * 22 + b * 95) % (w + 40)) - 20;
          const by = h * (0.2 + b * 0.08) + Math.sin(t * 4 + b) * 4;
          const flap = Math.sin(t * 8 + b) * 4;
          ctx.beginPath();
          ctx.moveTo(bx - 7, by + flap);
          ctx.quadraticCurveTo(bx - 3, by - 3, bx, by);
          ctx.quadraticCurveTo(bx + 3, by - 3, bx + 7, by + flap);
          ctx.stroke();
        }
      } else if (kind === 'storm') {
        // Slanting heavy snow/rain streaks + bending pines
        const bend = Math.sin(t * 4.5) * 6 + 6;
        for (let p = 0; p < 3; p++) {
          const px = w * (0.18 + p * 0.32);
          ctx.fillStyle = '#14291f';
          ctx.beginPath();
          ctx.moveTo(px + bend, h * 0.42);
          ctx.lineTo(px - 18, h * 0.76);
          ctx.lineTo(px + 18, h * 0.76);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.lineWidth = 1.3;
        particles.forEach((pt, idx) => {
          const rx = ((pt.x * w + t * 140 * pt.v) % (w + 30)) - 15;
          const ry = (pt.y * h + t * 165 * pt.v) % h;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 8, ry + 12 + (idx % 4));
          ctx.stroke();
        });
      } else if (kind === 'mystery') {
        // Ancient Seljuk stone archway + mystical turquoise firelight!
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.72, 34, Math.PI, 0);
        ctx.stroke();
        ctx.fillStyle = '#334155';
        ctx.fillRect(w * 0.5 - 39, h * 0.72, 10, 22);
        ctx.fillRect(w * 0.5 + 29, h * 0.72, 10, 22);

        // Pulsing turquoise aura inside archway
        const aura = 0.65 + 0.35 * Math.sin(t * 3.2);
        const mg = ctx.createRadialGradient(w * 0.5, h * 0.64, 4, w * 0.5, h * 0.64, 46);
        mg.addColorStop(0, `rgba(45, 212, 191, ${0.55 * aura})`);
        mg.addColorStop(0.6, `rgba(251, 191, 36, ${0.18 * aura})`);
        mg.addColorStop(1, 'rgba(15, 118, 110, 0)');
        ctx.fillStyle = mg;
        ctx.fillRect(0, 0, w, h);

        // Rising mystical turquoise motes
        particles.slice(0, 14).forEach((pt, i) => {
          const age = (t * 0.35 * pt.v + i * 0.17) % 1;
          ctx.fillStyle = `rgba(94, 234, 212, ${(1 - age) * 0.85})`;
          ctx.beginPath();
          ctx.arc(w * 0.5 + (pt.x - 0.5) * 64, h * 0.78 - age * 62, pt.s, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (kind === 'envoy') {
        // Imperial herald banners fluttering proudly
        const sway = Math.sin(t * 3.4) * 5;
        const cols = ['#7e22ce', '#b91c1c', '#0f766e'];
        cols.forEach((c, idx) => {
          const bx = w * (0.3 + idx * 0.2);
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(bx, h * 0.8);
          ctx.lineTo(bx, h * 0.3);
          ctx.stroke();
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.moveTo(bx, h * 0.31);
          ctx.lineTo(bx + 26 + sway, h * 0.36);
          ctx.lineTo(bx + 20 + sway * 0.7, h * 0.44);
          ctx.lineTo(bx, h * 0.45);
          ctx.closePath();
          ctx.fill();
        });
      }

      // Ambient warm dust motes for non-storm scenes
      if (kind !== 'storm') {
        particles.slice(0, 12).forEach((pt, i) => {
          const px = (pt.x * w + t * 14 * pt.v) % w;
          const py = h * 0.25 + ((pt.y * h * 0.65 + Math.sin(t + i) * 6) % (h * 0.65));
          ctx.fillStyle = 'rgba(255, 235, 190, 0.28)';
          ctx.beginPath();
          ctx.arc(px, py, pt.s * 0.8, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      if (caption) {
        ctx.fillStyle = 'rgba(12, 9, 7, 0.7)';
        ctx.fillRect(8, h - 24, w - 16, 18);
        ctx.font = '700 9.5px sans-serif';
        ctx.fillStyle = '#fef3c7';
        ctx.textAlign = 'center';
        ctx.fillText(caption, w * 0.5, h - 12);
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [kind, caption]);

  return (
    <div className="event-scene-box">
      <canvas ref={canvasRef} className="event-scene-canvas" />
    </div>
  );
};
