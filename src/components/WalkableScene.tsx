import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GameState, MapNode } from '../types/game';
import { SCENE_ASSETS } from '../data/worldData';
import { drawAnimatedWarrior, drawTownNPC } from '../engine/warriorRenderer';
import { drawClimateAtmosphere } from '../engine/weatherRenderer';
import { buildPainterlyCityCanvas } from '../engine/cityArtRenderer';
import { getTotalObaLevel } from '../engine/gameLogic';
import { sound } from '../engine/sound';
import { ArrowLeft, ChevronLeft, ChevronRight, MessageSquare } from 'lucide-react';

export type InteriorAction =
  | 'talk_lord'
  | 'talk_bilge'
  | 'talk_turgut'
  | 'talk_crier'
  | 'open_oba'
  | 'open_market'
  | 'open_camp'
  | 'open_diplomacy'
  | 'open_squad';

interface Hotspot {
  id: string;
  x: number;
  label: string;
  actionLabel: string;
  action: InteriorAction;
  npc: {
    robeColor: string;
    trimColor: string;
    hasBeard?: boolean;
    hasTurban?: boolean;
    questIcon?: '!' | '?' | null;
  };
}

interface AmbientWalker {
  x: number;
  dir: 1 | -1;
  speed: number;
  robe: string;
  trim: string;
  bark: string;
}

interface WalkableSceneProps {
  state: GameState;
  node: MapNode;
  onAction: (action: InteriorAction) => void;
  onExit: () => void;
}

export const WalkableScene: React.FC<WalkableSceneProps> = ({
  state,
  node,
  onAction,
  onExit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const obaImgRef = useRef<HTMLImageElement | null>(null);
  const cityCanvasCacheRef = useRef<{ w: number; h: number; canvas: HTMLCanvasElement } | null>(null);

  const playerXRef = useRef(0.18);
  const targetXRef = useRef(0.18);
  const facingRef = useRef<1 | -1>(1);
  const walkPhaseRef = useRef(0);
  const moveDirRef = useRef<-1 | 0 | 1>(0);
  const pendingActionRef = useRef<InteriorAction | null>(null);
  const walkersRef = useRef<AmbientWalker[]>([]);

  const [nearHotspot, setNearHotspot] = useState<Hotspot | null>(null);

  const lordQuestIcon = useMemo<'!' | '?' | null>(() => {
    const turnIn = state.quests.find(
      (q) =>
        q.accepted &&
        !q.claimed &&
        q.completed &&
        (q.giverNodeId === node.id || (q.kind === 'deliver_letter' && q.targetNodeId === node.id))
    );
    if (turnIn) return '?';
    const avail = state.quests.find(
      (q) => q.category === 'npc' && q.giverNodeId === node.id && !q.accepted && !q.claimed
    );
    if (avail) return '!';
    return null;
  }, [state.quests, node.id]);

  const hotspots = useMemo<Hotspot[]>(() => {
    if (node.type === 'oba') {
      return [
        {
          id: 'campfire',
          x: 0.14,
          label: 'Turgut (Kamp Ateşi)',
          actionLabel: 'Dinlen & Kamp',
          action: 'open_camp',
          npc: { robeColor: '#7c2d12', trimColor: '#fbbf24' },
        },
        {
          id: 'otag',
          x: 0.37,
          label: 'Bey Otağı (İnşa)',
          actionLabel: 'Obayı Geliştir',
          action: 'open_oba',
          npc: { robeColor: '#991b1b', trimColor: '#f59e0b', questIcon: state.buildings.otag === 0 ? '!' : null },
        },
        {
          id: 'forge',
          x: 0.62,
          label: 'Demirci & Tedarik',
          actionLabel: 'Pazar & Asker Al',
          action: 'open_market',
          npc: { robeColor: '#44403c', trimColor: '#d97706' },
        },
        {
          id: 'bilge',
          x: 0.86,
          label: 'Aksakallı Dede',
          actionLabel: 'Bilge ile Konuş',
          action: 'talk_bilge',
          npc: { robeColor: '#3f6212', trimColor: '#e7e5e4', hasBeard: true, hasTurban: true },
        },
      ];
    }

    if (node.type === 'tribe') {
      const tColor = node.tribeId ? state.tribes[node.tribeId].bannerColor : '#d97706';
      return [
        {
          id: 'tribe_market',
          x: 0.20,
          label: 'Oba Pazarı',
          actionLabel: 'Ticaret & Asker',
          action: 'open_market',
          npc: { robeColor: '#78350f', trimColor: '#fbbf24', hasTurban: true },
        },
        {
          id: 'tribe_lord',
          x: 0.50,
          label: node.lordName || 'Oba Beyi',
          actionLabel: `${node.lordName || 'Bey'} ile Konuş`,
          action: 'talk_lord',
          npc: { robeColor: tColor, trimColor: '#fde047', questIcon: lordQuestIcon },
        },
        {
          id: 'tribe_diplo',
          x: 0.80,
          label: 'Toy Meydanı',
          actionLabel: 'Diplomasi & İttifak',
          action: 'open_diplomacy',
          npc: { robeColor: '#1e3a5f', trimColor: '#34d399', hasBeard: true },
        },
      ];
    }

    return [
      {
        id: 'bazaar',
        x: 0.14,
        label: 'Çarşı Tüccarı',
        actionLabel: 'Çarşı & Ticaret',
        action: 'open_market',
        npc: { robeColor: '#9a3412', trimColor: '#fbbf24', hasTurban: true },
      },
      {
        id: 'crier',
        x: 0.34,
        label: 'Meydan Tellalı',
        actionLabel: 'Haber & Piyasa Sor',
        action: 'talk_crier',
        npc: { robeColor: '#0f766e', trimColor: '#fde68a', hasTurban: true },
      },
      {
        id: 'inn',
        x: 0.54,
        label: 'Kervan Hancısı',
        actionLabel: 'Han (Dinlen & Aş)',
        action: 'open_camp',
        npc: { robeColor: '#365314', trimColor: '#d6d3d1', hasBeard: true },
      },
      {
        id: 'smith',
        x: 0.72,
        label: 'Usta Demirci',
        actionLabel: 'Silah, Zırh & Asker',
        action: 'open_market',
        npc: { robeColor: '#44403c', trimColor: '#f59e0b' },
      },
      {
        id: 'lord',
        x: 0.89,
        label: node.lordName || 'Şehir Beyi',
        actionLabel: `${node.lordName || 'Bey'} ile Konuş`,
        action: 'talk_lord',
        npc: {
          robeColor: '#1e3a8a',
          trimColor: '#fbbf24',
          hasBeard: true,
          hasTurban: true,
          questIcon: lordQuestIcon,
        },
      },
    ];
  }, [node, state.tribes, state.buildings.otag, lordQuestIcon]);

  const hotspotsRef = useRef(hotspots);
  hotspotsRef.current = hotspots;

  useEffect(() => {
    if (node.type === 'city') {
      walkersRef.current = [
        { x: 0.24, dir: 1, speed: 0.022, robe: '#6b4423', trim: '#e5c185', bark: 'Kervan Han-ı Kebir’den yeni geldi!' },
        { x: 0.58, dir: -1, speed: 0.02, robe: '#1e40af', trim: '#f59e0b', bark: 'Çarşı bugün pek bereketli Beyim.' },
        { x: 0.79, dir: -1, speed: 0.017, robe: '#7f1d1d', trim: '#cbd5e1', bark: 'Surlar ve meydan güvende!' },
      ];
    } else {
      walkersRef.current = [
        { x: 0.28, dir: 1, speed: 0.02, robe: '#7c2d12', trim: '#fbbf24', bark: 'Atlar hazır, emrini bekleriz Beyim!' },
        { x: 0.72, dir: -1, speed: 0.018, robe: '#365314', trim: '#e7cba0', bark: 'Sancağımız daim olsun!' },
      ];
    }
  }, [node.type, node.id]);

  useEffect(() => {
    const imgOba = new Image();
    imgOba.src = SCENE_ASSETS.obaScene;
    imgOba.onload = () => {
      obaImgRef.current = imgOba;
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

    const drawPainterlyCityCourtyard = (worldW: number, h: number, t: number) => {
      const groundY = h * 0.78;

      if (
        !cityCanvasCacheRef.current ||
        Math.abs(cityCanvasCacheRef.current.w - worldW) > 10 ||
        Math.abs(cityCanvasCacheRef.current.h - h) > 10
      ) {
        cityCanvasCacheRef.current = {
          w: worldW,
          h,
          canvas: buildPainterlyCityCanvas(worldW, h),
        };
      }
      ctx.drawImage(cityCanvasCacheRef.current.canvas, 0, 0, worldW, h);

      // Live animated Şadırvan fountain water jets (x = 0.34)
      const fx = worldW * 0.34;
      const splash = Math.sin(t * 9) * 3;
      ctx.strokeStyle = 'rgba(224, 244, 255, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(fx, groundY - 62);
      ctx.quadraticCurveTo(fx - 13, groundY - 66 + splash, fx - 19, groundY - 39);
      ctx.moveTo(fx, groundY - 62);
      ctx.quadraticCurveTo(fx + 13, groundY - 66 - splash, fx + 19, groundY - 39);
      ctx.stroke();

      // Live fluttering Bey flags outside Bey Konağı (x = 0.89)
      const lx = worldW * 0.89;
      [-62, 62].forEach((off, i) => {
        const wv = Math.sin(t * 4.5 + i) * 3;
        ctx.strokeStyle = '#4a2b14';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(lx + off, groundY - 6);
        ctx.lineTo(lx + off, groundY - 122);
        ctx.stroke();
        ctx.fillStyle = '#a82424';
        ctx.beginPath();
        ctx.moveTo(lx + off, groundY - 122);
        ctx.lineTo(lx + off + 24, groundY - 116 + wv);
        ctx.lineTo(lx + off, groundY - 103);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f5c556';
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      // Live warm flickering lanterns at Bazaar, Han & Smithy forge
      const glowPulse = 0.85 + Math.sin(t * 7) * 0.14;
      [
        { rx: 0.14, yOff: 68, rad: 34 },
        { rx: 0.54, yOff: 56, rad: 44 },
        { rx: 0.745, yOff: 34, rad: 30 },
      ].forEach(({ rx, yOff, rad }) => {
        const gx = worldW * rx;
        const gy = groundY - yOff;
        const lg = ctx.createRadialGradient(gx, gy, 2, gx, gy, rad * glowPulse);
        lg.addColorStop(0, 'rgba(255, 226, 130, 0.55)');
        lg.addColorStop(0.55, 'rgba(245, 145, 30, 0.18)');
        lg.addColorStop(1, 'rgba(245, 130, 20, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(gx, gy, rad * glowPulse, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    let last = performance.now();
    let checkTimer = 0;
    let stepCooldown = 0.05;
    let stepLeft = true;
    let raf = 0;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now * 0.001;

      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) {
        raf = requestAnimationFrame(render);
        return;
      }

      const worldW = node.type === 'city' ? Math.max(w * 2.4, 1040) : Math.max(w * 2.2, 920);
      const groundY = h * 0.78;

      let isMoving = false;
      if (moveDirRef.current !== 0) {
        playerXRef.current = Math.max(0.06, Math.min(0.94, playerXRef.current + moveDirRef.current * dt * 0.2));
        targetXRef.current = playerXRef.current;
        facingRef.current = moveDirRef.current;
        walkPhaseRef.current += dt * 11;
        pendingActionRef.current = null;
        isMoving = true;
      } else {
        const diff = targetXRef.current - playerXRef.current;
        if (Math.abs(diff) > 0.005) {
          const dir = diff > 0 ? 1 : -1;
          facingRef.current = dir;
          playerXRef.current += dir * Math.min(Math.abs(diff), dt * 0.22);
          walkPhaseRef.current += dt * 11;
          isMoving = true;
        } else {
          walkPhaseRef.current = 0;
          if (pendingActionRef.current) {
            const act = pendingActionRef.current;
            pendingActionRef.current = null;
            onAction(act);
          }
        }
      }

      if (isMoving) {
        stepCooldown -= dt;
        if (stepCooldown <= 0) {
          sound.playFootstep(node.type === 'city' ? 'stone' : 'dirt', stepLeft);
          stepLeft = !stepLeft;
          stepCooldown = node.type === 'city' ? 0.31 : 0.35;
        }
      } else {
        stepCooldown = 0.05;
      }

      for (const wk of walkersRef.current) {
        wk.x += wk.dir * wk.speed * dt;
        if (wk.x > 0.91) wk.dir = -1;
        if (wk.x < 0.09) wk.dir = 1;
      }

      const desiredCam = playerXRef.current * worldW - w * 0.5;
      const camX = Math.max(0, Math.min(worldW - w, desiredCam));

      ctx.save();
      ctx.translate(-camX, 0);

      if (node.type === 'city') {
        drawPainterlyCityCourtyard(worldW, h, t);
      } else {
        const bg = obaImgRef.current;
        if (bg && bg.complete && bg.naturalWidth > 0) {
          ctx.drawImage(bg, 0, 0, worldW, h);
        } else {
          ctx.fillStyle = '#2d241c';
          ctx.fillRect(0, 0, worldW, h);
        }

        const obaLv = getTotalObaLevel(state);
        if (node.type === 'oba') {
          for (let b = 0; b < Math.min(4, obaLv); b++) {
            const bx = worldW * (0.28 + b * 0.14);
            ctx.strokeStyle = '#451a03';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(bx, groundY - 12);
            ctx.lineTo(bx, groundY - 82);
            ctx.stroke();
            const wave = Math.sin(t * 4 + b) * 3;
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.moveTo(bx, groundY - 82);
            ctx.lineTo(bx + 24, groundY - 76 + wave);
            ctx.lineTo(bx, groundY - 64);
            ctx.closePath();
            ctx.fill();
          }

          const extraSoldiers = state.soldiers.filter((s) => !s.isHero).slice(0, 5);
          extraSoldiers.forEach((sol, idx) => {
            const sx = worldW * (0.23 + idx * 0.13);
            drawAnimatedWarrior(ctx, {
              x: sx,
              y: groundY - 8,
              scale: 1.02,
              facing: idx % 2 === 0 ? 1 : -1,
              mounted: false,
              ranged: sol.role === 'kemankes' || sol.role === 'akinci',
              isHero: false,
              primaryColor: '#991b1b',
              trimColor: '#fbbf24',
              walkPhase: t * 1.8 + idx,
              attackSwing: 0,
              hitFlash: 0,
            });
          });
        }
      }

      // Ambient walkers + single closest speech bubble (prevents overlapping bubbles!)
      let talkingWalker: (typeof walkersRef.current)[number] | null = null;
      let talkingDist = 0.085;
      for (const wk of walkersRef.current) {
        const wx = wk.x * worldW;
        drawAnimatedWarrior(ctx, {
          x: wx,
          y: groundY + 4,
          scale: 0.96,
          facing: wk.dir,
          mounted: false,
          ranged: false,
          isHero: false,
          primaryColor: wk.robe,
          trimColor: wk.trim,
          walkPhase: t * 6.5,
          attackSwing: 0,
          hitFlash: 0,
        });

        const dist = Math.abs(wk.x - playerXRef.current);
        if (dist < talkingDist) {
          talkingDist = dist;
          talkingWalker = wk;
        }
      }
      if (talkingWalker) {
        const wx = talkingWalker.x * worldW;
        ctx.font = '600 10.5px Inter, sans-serif';
        const tw = ctx.measureText(talkingWalker.bark).width;
        const bw = tw + 16;
        const by = groundY - 54;
        ctx.fillStyle = 'rgba(255, 250, 238, 0.95)';
        ctx.beginPath();
        ctx.roundRect(wx - bw / 2, by, bw, 20, 8);
        ctx.fill();
        ctx.fillStyle = '#1c1917';
        ctx.textAlign = 'center';
        ctx.fillText(talkingWalker.bark, wx, by + 13.5);
      }

      // Standing Interactive NPCs
      let closest: Hotspot | null = null;
      let closestDist = 0.075;
      for (const hs of hotspotsRef.current) {
        const d = Math.abs(playerXRef.current - hs.x);
        if (d < closestDist) {
          closestDist = d;
          closest = hs;
        }
        drawTownNPC(ctx, hs.x * worldW, groundY - 2, t, {
          ...hs.npc,
          label: hs.label,
          isNear: d < 0.075,
        });
      }

      // Player Character
      drawAnimatedWarrior(ctx, {
        x: playerXRef.current * worldW,
        y: groundY + 15,
        scale: 1.38,
        facing: facingRef.current,
        mounted: false,
        ranged: false,
        isHero: true,
        isEnemy: false,
        primaryColor: '#b91c1c',
        trimColor: '#fbbf24',
        walkPhase: walkPhaseRef.current,
        attackSwing: 0,
        hitFlash: 0,
      });

      ctx.restore();

      // Live screen-space weather & time-of-day effects (rain, snowstorm, fog, night!)
      drawClimateAtmosphere(ctx, w, h, t, state.season, state.timeOfDay, state.weather);

      checkTimer += dt;
      if (checkTimer > 0.1) {
        checkTimer = 0;
        setNearHotspot(closest);
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [node.type, state, onAction]);

  const handleCanvasTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const worldW = node.type === 'city' ? Math.max(w * 2.4, 1040) : Math.max(w * 2.2, 920);
    const camX = Math.max(0, Math.min(worldW - w, playerXRef.current * worldW - w * 0.5));
    const tapWorldX = (e.clientX - rect.left + camX) / worldW;

    const hit = hotspots.find((hs) => Math.abs(hs.x - tapWorldX) < 0.06);
    if (hit) {
      sound.playClick();
      targetXRef.current = hit.x;
      pendingActionRef.current = hit.action;
    } else {
      targetXRef.current = Math.max(0.06, Math.min(0.94, tapWorldX));
      pendingActionRef.current = null;
    }
  };

  return (
    <div className="walkable-overlay">
      <canvas ref={canvasRef} className="walkable-canvas" onClick={handleCanvasTap} />

      <div className={`walk-top-bar ${state.pipMode ? 'shifted-for-pip' : ''}`}>
        <button className="walk-back-btn" onClick={onExit}>
          <ArrowLeft size={16} /> Haritaya Dön
        </button>
        <div className="walk-title-pill">
          <strong>{node.name}</strong>
          <small>{node.type === 'city' ? 'Şehir Meydanı & Çarşı' : 'Oba İçi — Yürümek için dokun'}</small>
        </div>
      </div>

      <div className="walk-shortcuts">
        {hotspots.map((hs) => (
          <button
            key={hs.id}
            className={`shortcut-pill ${nearHotspot?.id === hs.id ? 'active' : ''}`}
            onClick={() => {
              sound.playClick();
              targetXRef.current = hs.x;
              pendingActionRef.current = null;
            }}
          >
            {hs.npc.questIcon && <span className="q-mark">{hs.npc.questIcon}</span>}
            {hs.label.split(' ')[0]}
          </button>
        ))}
      </div>

      <div className="walk-controls">
        <button
          className="walk-dir-btn"
          onPointerDown={() => (moveDirRef.current = -1)}
          onPointerUp={() => (moveDirRef.current = 0)}
          onPointerLeave={() => (moveDirRef.current = 0)}
        >
          <ChevronLeft size={22} />
        </button>

        {nearHotspot ? (
          <button
            className="btn-primary walk-interact-btn"
            onClick={() => {
              sound.playClick();
              onAction(nearHotspot.action);
            }}
          >
            <MessageSquare size={16} /> {nearHotspot.actionLabel}
          </button>
        ) : (
          <div className="walk-idle-hint">Yürüyüp dükkanlara veya beylerin yanına yaklaş</div>
        )}

        <button
          className="walk-dir-btn"
          onPointerDown={() => (moveDirRef.current = 1)}
          onPointerUp={() => (moveDirRef.current = 0)}
          onPointerLeave={() => (moveDirRef.current = 0)}
        >
          <ChevronRight size={22} />
        </button>
      </div>
    </div>
  );
};
