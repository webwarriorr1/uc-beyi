import React, { useEffect, useRef } from 'react';
import { GameState } from '../types/game';
import { getRankDef } from '../data/worldData';

interface DivanSceneCanvasProps {
  state: GameState;
  speakerName: string;
  speakerRole: string;
  guestTag?: string;
}

function getGuestPalette(speakerName: string, speakerRole: string): {
  robe: string;
  trim: string;
  turban: string;
  hasBeard: boolean;
  banner: string;
} {
  const txt = `${speakerName} ${speakerRole}`.toLocaleLowerCase('tr-TR');
  if (txt.includes('bizans') || txt.includes('tekfur') || txt.includes('konstantiniyye')) {
    return { robe: '#581c87', trim: '#facc15', turban: '#7e22ce', hasBeard: true, banner: '#7e22ce' };
  }
  if (txt.includes('moğol') || txt.includes('ilhanlı') || txt.includes('noyan')) {
    return { robe: '#27272a', trim: '#fbbf24', turban: '#3f3f46', hasBeard: true, banner: '#3f3f46' };
  }
  if (txt.includes('pir') || txt.includes('umur') || txt.includes('edebali') || txt.includes('şeyh') || txt.includes('derviş') || txt.includes('alim')) {
    return { robe: '#065f46', trim: '#ecfdf5', turban: '#f5f5f4', hasBeard: true, banner: '#059669' };
  }
  if (txt.includes('ahi') || txt.includes('lonca') || txt.includes('selçuklu')) {
    return { robe: '#0f766e', trim: '#fde68a', turban: '#fef3c7', hasBeard: true, banner: '#0d9488' };
  }
  if (txt.includes('germiyan') || txt.includes('karaman') || txt.includes('bey')) {
    return { robe: '#9a3412', trim: '#fde047', turban: '#fef3c7', hasBeard: true, banner: '#c2410c' };
  }
  return { robe: '#6b4f35', trim: '#e7dcc5', turban: '#e7e5e4', hasBeard: true, banner: '#92400e' };
}

function drawSeatedFigure(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  opts: {
    robe: string;
    trim: string;
    headwear: 'turban' | 'bork' | 'crown';
    headColor?: string;
    beard?: boolean;
    breath: number;
    label?: string;
  }
) {
  ctx.save();
  ctx.translate(x, y + opts.breath);
  ctx.scale(scale, scale);

  // Kilim cushion
  ctx.fillStyle = '#5c1d18';
  ctx.beginPath();
  ctx.ellipse(0, 12, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Seated cross-legged kaftan body
  ctx.fillStyle = opts.robe;
  ctx.beginPath();
  ctx.moveTo(-14, 11);
  ctx.quadraticCurveTo(-13, -10, -7, -14);
  ctx.lineTo(7, -14);
  ctx.quadraticCurveTo(13, -10, 14, 11);
  ctx.closePath();
  ctx.fill();

  // Kaftan gold trim sash
  ctx.strokeStyle = opts.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(0, 10);
  ctx.stroke();
  ctx.fillStyle = opts.trim;
  ctx.fillRect(-10, 1, 20, 3);

  // Head
  ctx.fillStyle = '#e7c39c';
  ctx.beginPath();
  ctx.arc(0, -21, 7.2, 0, Math.PI * 2);
  ctx.fill();

  if (opts.beard) {
    ctx.fillStyle = opts.headColor === '#f5f5f4' ? '#e7e5e4' : '#3b2416';
    ctx.beginPath();
    ctx.arc(0, -18, 6.2, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.fill();
  }

  // Headwear
  if (opts.headwear === 'crown') {
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.ellipse(0, -26, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-7, -28, 14, 3);
    // Feather plume (sorguç)
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -29);
    ctx.quadraticCurveTo(4, -36, 7, -38);
    ctx.stroke();
  } else if (opts.headwear === 'turban') {
    ctx.fillStyle = opts.headColor || '#f5f5f4';
    ctx.beginPath();
    ctx.ellipse(0, -26, 8.8, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = opts.trim;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-7, -25);
    ctx.lineTo(7, -25);
    ctx.stroke();
  } else {
    // Turkmen börk
    ctx.fillStyle = '#3f2a1d';
    ctx.beginPath();
    ctx.moveTo(-8, -24);
    ctx.lineTo(-6, -32);
    ctx.lineTo(6, -32);
    ctx.lineTo(8, -24);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = opts.trim;
    ctx.fillRect(-7, -25, 14, 2);
  }

  if (opts.label) {
    ctx.font = '700 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 245, 220, 0.88)';
    ctx.fillText(opts.label, 0, 24);
  }

  ctx.restore();
}

export const DivanSceneCanvas: React.FC<DivanSceneCanvasProps> = ({
  state,
  speakerName,
  speakerRole,
  guestTag,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rankDef = getRankDef(state.rank);
  const companions = state.companions || ['turgut'];
  const allyTribes = Object.values(state.tribes).filter((t) => t.relation >= 60);
  const attendeeCount = 2 + companions.length + allyTribes.length;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const sparks = Array.from({ length: 18 }, (_, i) => ({
      x: (Math.random() - 0.5) * 24,
      y: Math.random() * 65,
      speed: 14 + (i % 5) * 6,
      drift: (Math.random() - 0.5) * 10,
      size: 1.2 + (i % 3) * 0.7,
    }));

    const guest = getGuestPalette(speakerName, speakerRole);

    const councilSeats: {
      robe: string;
      trim: string;
      headwear: 'turban' | 'bork';
      headColor?: string;
      beard?: boolean;
      label: string;
    }[] = [
      { robe: '#3f6212', trim: '#e7e5e4', headwear: 'turban', headColor: '#f5f5f4', beard: true, label: 'Aksakallı' },
      { robe: '#7c2d12', trim: '#fbbf24', headwear: 'bork', beard: true, label: 'Demirkan' },
    ];

    if (companions.includes('lokman')) {
      councilSeats.push({ robe: '#115e59', trim: '#99f6e4', headwear: 'turban', headColor: '#e7e5e4', beard: true, label: 'Lokman' });
    }
    if (companions.includes('yunus')) {
      councilSeats.push({ robe: '#92400e', trim: '#fde047', headwear: 'turban', headColor: '#fef3c7', beard: true, label: 'Yunus' });
    }
    if (companions.includes('kaya')) {
      councilSeats.push({ robe: '#1e3a5f', trim: '#cbd5e1', headwear: 'bork', beard: false, label: 'Kaya' });
    }
    if (companions.includes('balaban')) {
      councilSeats.push({ robe: '#44403c', trim: '#f59e0b', headwear: 'bork', beard: true, label: 'Balaban' });
    }
    if (companions.includes('gokce')) {
      councilSeats.push({ robe: '#7f1d1d', trim: '#fde68a', headwear: 'bork', beard: false, label: 'Gökçe' });
    }
    for (const tr of allyTribes.slice(0, 2)) {
      councilSeats.push({
        robe: tr.bannerColor,
        trim: '#fde047',
        headwear: 'bork',
        beard: true,
        label: tr.name.split(' ')[0],
      });
    }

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

      const flicker = 0.9 + Math.sin(t * 7.2) * 0.06 + Math.sin(t * 13.4) * 0.04;

      // 1. Grand Otağ Yurt Dome Background with Open Tündük Skylight Beam
      const wallG = ctx.createRadialGradient(w * 0.5, h * 0.62, 18, w * 0.5, h * 0.45, w * 0.72);
      wallG.addColorStop(0, '#683219');
      wallG.addColorStop(0.52, '#34180e');
      wallG.addColorStop(1, '#120806');
      ctx.fillStyle = wallG;
      ctx.fillRect(0, 0, w, h);

      // Soft warm light cone descending from the Otağ dome skylight (Tündük)
      const beamG = ctx.createLinearGradient(w * 0.5, 0, w * 0.5, h * 0.72);
      beamG.addColorStop(0, 'rgba(254, 240, 138, 0.14)');
      beamG.addColorStop(0.55, 'rgba(251, 191, 36, 0.05)');
      beamG.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = beamG;
      ctx.beginPath();
      ctx.moveTo(w * 0.4, 0);
      ctx.lineTo(w * 0.6, 0);
      ctx.lineTo(w * 0.78, h * 0.72);
      ctx.lineTo(w * 0.22, h * 0.72);
      ctx.closePath();
      ctx.fill();

      // Curved Yurt Wooden Lattice Ribs (Tündük & Uuk)
      ctx.strokeStyle = 'rgba(217, 155, 76, 0.26)';
      ctx.lineWidth = 1.5;
      for (let i = -6; i <= 6; i++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + i * 10, 0);
        ctx.quadraticCurveTo(w * 0.5 + i * 42, h * 0.24, w * 0.5 + i * 62, h * 0.52);
        ctx.stroke();
      }
      // Horizontal felt-yurt rim band
      ctx.strokeStyle = 'rgba(245, 185, 66, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.48);
      ctx.lineTo(w, h * 0.48);
      ctx.stroke();

      // Hanging Seljuk Turquoise & Crimson Royal Tapestry behind the Bey's Throne
      const tapW = Math.min(148, w * 0.4);
      const tapX = w * 0.5 - tapW * 0.5;
      const tapG = ctx.createLinearGradient(tapX, 24, tapX, h * 0.52);
      tapG.addColorStop(0, '#0f5c57');
      tapG.addColorStop(0.48, '#7f1d1d');
      tapG.addColorStop(1, '#3f0a0a');
      ctx.fillStyle = tapG;
      ctx.fillRect(tapX, 26, tapW, h * 0.44);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(tapX + 3, 29, tapW - 6, h * 0.4);

      // Ceremonial Crossed Swords & Round Turkmen Shield mounted on the Tapestry!
      const crestY = 48;
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.75)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - 18, crestY + 12);
      ctx.lineTo(w * 0.5 + 18, crestY - 12);
      ctx.moveTo(w * 0.5 + 18, crestY + 12);
      ctx.lineTo(w * 0.5 - 18, crestY - 12);
      ctx.stroke();
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.arc(w * 0.5, crestY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(w * 0.5, crestY, 3, 0, Math.PI * 2);
      ctx.fill();

      // Swaying Hanging Brass Oil Lanterns (Left & Right)
      const lanternSway = Math.sin(t * 1.6) * 2.5;
      [w * 0.24, w * 0.76].forEach((lx) => {
        const ly = 56;
        ctx.strokeStyle = 'rgba(217, 155, 76, 0.6)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(lx, 26);
        ctx.lineTo(lx + lanternSway, ly - 8);
        ctx.stroke();
        const lg = ctx.createRadialGradient(lx + lanternSway, ly, 2, lx + lanternSway, ly, 36 * flicker);
        lg.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
        lg.addColorStop(0.45, 'rgba(245, 158, 11, 0.24)');
        lg.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx + lanternSway, ly, 36 * flicker, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#b45309';
        ctx.beginPath();
        ctx.roundRect(lx + lanternSway - 4.5, ly - 7, 9, 13, 3);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(lx + lanternSway - 2.2, ly - 4, 4.4, 7);
      });

      // Side fluttering banners (left & right)
      const sway = Math.sin(t * 2.1) * 3;
      const drawBanner = (bx: number, col: string) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(bx - 12, 30);
        ctx.lineTo(bx + 12, 30);
        ctx.lineTo(bx + 12 + sway * 0.4, 82);
        ctx.lineTo(bx + sway * 0.6, 94);
        ctx.lineTo(bx - 12 + sway * 0.4, 82);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      };
      drawBanner(w * 0.11, rankDef.primaryColor);
      drawBanner(w * 0.89, guest.banner);

      // 2. Woven Anatolian Carpet Floor with Geometric Medallions
      const floorY = h * 0.49;
      const floorG = ctx.createLinearGradient(0, floorY, 0, h);
      floorG.addColorStop(0, '#542119');
      floorG.addColorStop(0.55, '#3b1511');
      floorG.addColorStop(1, '#1b0907');
      ctx.fillStyle = floorG;
      ctx.fillRect(0, floorY, w, h - floorY);

      // Concentric ornate kilim carpet borders on floor
      ctx.strokeStyle = 'rgba(245, 185, 66, 0.34)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.74, w * 0.45, h * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.25)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.74, w * 0.34, h * 0.15, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 3. Seated Council Members arranged in a majestic semicircle on left & right wings
      const leftSeats = councilSeats.filter((_, i) => i % 2 === 0).slice(0, 3);
      const rightSeats = councilSeats.filter((_, i) => i % 2 === 1).slice(0, 3);

      leftSeats.forEach((m, idx) => {
        const sx = w * (0.3 - idx * 0.095);
        const sy = h * (0.58 + idx * 0.08);
        const breath = Math.sin(t * 2.2 + idx * 1.3) * 0.9;
        drawSeatedFigure(ctx, sx, sy, 0.96 + idx * 0.05, {
          ...m,
          breath,
        });
      });

      rightSeats.forEach((m, idx) => {
        const sx = w * (0.7 + idx * 0.095);
        const sy = h * (0.58 + idx * 0.08);
        const breath = Math.sin(t * 2.1 + idx * 1.7 + 0.8) * 0.9;
        drawSeatedFigure(ctx, sx, sy, 0.96 + idx * 0.05, {
          ...m,
          breath,
        });
      });

      // 4. The Player (Bey) seated prominently on the elevated center throne cushion
      drawSeatedFigure(ctx, w * 0.5, h * 0.54, 1.16, {
        robe: rankDef.primaryColor,
        trim: rankDef.trimColor,
        headwear: rankDef.tier >= 3 ? 'crown' : 'bork',
        beard: true,
        breath: Math.sin(t * 1.9) * 0.7,
        label: state.playerName,
      });

      // 5. Central Glowing Brass Mangal (Brazier) & Live Dancing Fire!
      const fireX = w * 0.5;
      const fireY = h * 0.76;

      // Warm radial firelight pool
      const glowG = ctx.createRadialGradient(fireX, fireY - 8, 4, fireX, fireY - 4, 88 * flicker);
      glowG.addColorStop(0, 'rgba(255, 200, 90, 0.36)');
      glowG.addColorStop(0.5, 'rgba(234, 88, 12, 0.14)');
      glowG.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = glowG;
      ctx.fillRect(0, 0, w, h);

      // Brazier bowl
      ctx.fillStyle = '#3f2e21';
      ctx.beginPath();
      ctx.ellipse(fireX, fireY + 4, 17, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Animated flames
      for (let f = -1; f <= 1; f++) {
        const fh = (14 + Math.sin(t * 9.5 + f * 2.1) * 4) * (f === 0 ? 1.15 : 0.85);
        ctx.fillStyle = f === 0 ? '#fde047' : '#f97316';
        ctx.beginPath();
        ctx.moveTo(fireX + f * 6 - 5, fireY + 2);
        ctx.quadraticCurveTo(fireX + f * 6 + Math.sin(t * 8 + f) * 3, fireY - fh, fireX + f * 6 + 5, fireY + 2);
        ctx.closePath();
        ctx.fill();
      }

      // Rising ember sparks
      sparks.forEach((sp, i) => {
        const age = ((t * sp.speed + i * 11) % 68) / 68;
        const sx = fireX + sp.x + Math.sin(t * 3 + i) * 5 + sp.drift * age;
        const sy = fireY - 4 - age * 64;
        ctx.fillStyle = `rgba(253, 224, 71, ${(1 - age) * 0.85})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sp.size * (1 - age * 0.5), 0, Math.PI * 2);
        ctx.fill();
      });

      // 6. Standing Petitioner / Envoy addressing the Divan in front-left of brazier
      const gx = w * 0.36;
      const gy = h * 0.88;
      const gesture = Math.sin(t * 3.4) * 2.6;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.scale(1.14, 1.14);
      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 15, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Standing robe (seen slightly from 3/4 back-side facing the Bey)
      ctx.fillStyle = guest.robe;
      ctx.beginPath();
      ctx.moveTo(-11, 5);
      ctx.lineTo(-9, -22);
      ctx.lineTo(9, -22);
      ctx.lineTo(12, 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = guest.trim;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -21);
      ctx.lineTo(0, 4);
      ctx.stroke();
      // Gesturing arm toward Bey
      ctx.strokeStyle = guest.robe;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(7, -17);
      ctx.lineTo(17, -22 + gesture);
      ctx.stroke();
      // Head & turban
      ctx.fillStyle = '#e7c39c';
      ctx.beginPath();
      ctx.arc(0, -28, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = guest.turban;
      ctx.beginPath();
      ctx.ellipse(0, -33, 8, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
      // Speaker nameplate under envoy
      ctx.font = '700 7.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.fillText(speakerName.split(' ')[0], 0, 15);
      ctx.restore();

      // Top atmospheric ribbon
      ctx.fillStyle = 'rgba(14, 10, 8, 0.72)';
      ctx.fillRect(8, 8, w - 16, 20);
      ctx.strokeStyle = 'rgba(245, 185, 66, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(8, 8, w - 16, 20);
      ctx.font = '700 9.5px Cinzel, Georgia, serif';
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center';
      ctx.fillText(
        guestTag || `📜 ${rankDef.title.toLocaleUpperCase('tr-TR')} DİVANI • ${attendeeCount} BEY & YOLDAŞ HAZIR`,
        w * 0.5,
        21
      );

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [state.playerName, state.rank, speakerName, speakerRole, guestTag, attendeeCount]);

  return (
    <div className="divan-stage-box">
      <canvas ref={canvasRef} className="divan-stage-canvas" />
    </div>
  );
};
