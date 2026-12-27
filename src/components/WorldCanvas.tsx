import React, { useEffect, useRef } from 'react';
import { GameState, MapNode, RegionId, RoamingEntity } from '../types/game';
import { getEnemyFactionVisuals, getRankDef, REGION_MAP_ASSETS, REGIONS, SCENE_ASSETS } from '../data/worldData';
import { computeQuickSquadPower, getActiveMainQuest, getRegionUnlockRank, getTotalObaLevel, isQuestUnlocked, isRegionUnlocked } from '../engine/gameLogic';
import { drawAnimatedWarrior } from '../engine/warriorRenderer';
import { drawClimateAtmosphere } from '../engine/weatherRenderer';

export interface ActiveMarch {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  targetName: string;
  startTime: number;
  durationMs: number;
  subLabel?: string;
  frozenProgress?: number; // Halts horses mid-road while a 1300s Road Encounter plays!
  targetEntityId?: string; // Dynamic pursuit / approach toward a moving roaming unit!
  speedMult?: number;      // Relative player travel speed (mounts, scout, weather) to scale world proportionally
}

interface WorldCanvasProps {
  state: GameState;
  mapView: 'region' | 'anatolia';
  selectedNodeId: string | null;
  selectedRoamingId?: string | null;
  activeMarch: ActiveMarch | null;
  livePlayerPosRef?: React.MutableRefObject<{ x: number; y: number }>;
  onSelectNode: (node: MapNode) => void;
  onSelectRegion: (regionId: RegionId) => void;
  onTapRoaming?: (entity: RoamingEntity, normX: number, normY: number) => void;
  onReachRoaming?: (entity: RoamingEntity, endX: number, endY: number, startX: number, startY: number) => void;
  onInterceptedByEnemy?: (entity: RoamingEntity, endX: number, endY: number, startX: number, startY: number) => void;
  onPursuitLost?: (entityName: string, stopX: number, stopY: number, startX: number, startY: number) => void;
}

interface RoamerSim {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: 1 | -1;
  goingToB: boolean;
  behavior: 'patrol' | 'chase' | 'flee';
  behaviorLockUntil: number;
  fleeTargetX?: number;
  fleeTargetY?: number;
}

interface WeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

interface DustPuff {
  x: number;
  y: number;
  life: number;
  size: number;
}

export const WorldCanvas: React.FC<WorldCanvasProps> = ({
  state,
  mapView,
  selectedNodeId,
  selectedRoamingId = null,
  activeMarch,
  livePlayerPosRef,
  onSelectNode,
  onSelectRegion,
  onTapRoaming,
  onReachRoaming,
  onInterceptedByEnemy,
  onPursuitLost,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const anatoliaImgRef = useRef<HTMLImageElement | null>(null);
  const regionImgsRef = useRef<Partial<Record<RegionId, HTMLImageElement>>>({});
  const particlesRef = useRef<WeatherParticle[]>([]);
  const dustRef = useRef<DustPuff[]>([]);
  const roamingHitsRef = useRef<{ entity: RoamingEntity; x: number; y: number; normX: number; normY: number }[]>([]);
  const roamerSimRef = useRef<Record<string, RoamerSim>>({});
  const playerPosRef = useRef<{ x: number; y: number; initialized: boolean; lastMarchStart: number }>({
    x: 0.48,
    y: 0.78,
    initialized: false,
    lastMarchStart: 0,
  });
  const encounterGraceUntilRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number>(0);
  const resolvedMarchStartRef = useRef<number>(0);

  const stateRef = useRef(state);
  const viewRef = useRef(mapView);
  const selRef = useRef(selectedNodeId);
  const selRoamRef = useRef(selectedRoamingId);
  const marchRef = useRef(activeMarch);
  const onReachRef = useRef(onReachRoaming);
  const onInterceptRef = useRef(onInterceptedByEnemy);
  const onPursuitLostRef = useRef(onPursuitLost);

  stateRef.current = state;
  viewRef.current = mapView;
  selRoamRef.current = selectedRoamingId;
  selRef.current = selectedNodeId;
  marchRef.current = activeMarch;
  onReachRef.current = onReachRoaming;
  onInterceptRef.current = onInterceptedByEnemy;
  onPursuitLostRef.current = onPursuitLost;

  useEffect(() => {
    const aImg = new Image();
    aImg.src = SCENE_ASSETS.anatoliaMap;
    aImg.onload = () => {
      anatoliaImgRef.current = aImg;
    };
    (Object.keys(REGION_MAP_ASSETS) as RegionId[]).forEach((rid) => {
      const rImg = new Image();
      rImg.src = REGION_MAP_ASSETS[rid];
      rImg.onload = () => {
        regionImgsRef.current[rid] = rImg;
      };
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (particlesRef.current.length === 0) {
      for (let i = 0; i < 34; i++) {
        particlesRef.current.push({
          x: Math.random(),
          y: Math.random(),
          vx: (Math.random() - 0.3) * 0.0006,
          vy: 0.0004 + Math.random() * 0.0009,
          size: 1.5 + Math.random() * 2.3,
          alpha: 0.35 + Math.random() * 0.5,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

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

    const drawCoverImage = (img: HTMLImageElement | null, w: number, h: number, alignTop = false) => {
      if (!img || !img.complete || img.naturalWidth === 0) {
        ctx.fillStyle = '#2a3326';
        ctx.fillRect(0, 0, w, h);
        return;
      }
      const imgR = img.naturalWidth / img.naturalHeight;
      const viewR = w / h;
      let dw = w;
      let dh = h;
      let dx = 0;
      let dy = 0;
      if (viewR > imgR) {
        dw = w;
        dh = w / imgR;
        dy = alignTop ? 0 : (h - dh) * 0.5;
      } else {
        dh = h;
        dw = h * imgR;
        dx = (w - dw) * 0.5;
      }
      ctx.drawImage(img, dx, dy, dw, dh);
    };

    const drawSmoothRoute = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      progress = 1,
      isDanger = false
    ) => {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 - Math.min(32, Math.hypot(x2 - x1, y2 - y1) * 0.16);

      ctx.save();
      ctx.lineCap = 'round';
      // Soft dark shadow under route for crisp readability without clutter
      ctx.strokeStyle = 'rgba(20, 14, 10, 0.45)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();

      // Elegant solid warm golden-parchment line
      ctx.strokeStyle = isDanger ? 'rgba(248, 113, 113, 0.85)' : 'rgba(253, 224, 71, 0.82)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();

      // Travel progress trail highlight if marching
      if (progress > 0 && progress < 1) {
        const steps = 16;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = (i / steps) * progress;
          const px = (1 - u) * (1 - u) * x1 + 2 * (1 - u) * u * mx + u * u * x2;
          const py = (1 - u) * (1 - u) * y1 + 2 * (1 - u) * u * my + u * u * y2;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    };

    const evalQuad = (x1: number, y1: number, x2: number, y2: number, u: number) => {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 - Math.min(32, Math.hypot(x2 - x1, y2 - y1) * 0.16);
      return {
        x: (1 - u) * (1 - u) * x1 + 2 * (1 - u) * u * mx + u * u * x2,
        y: (1 - u) * (1 - u) * y1 + 2 * (1 - u) * u * my + u * u * y2,
      };
    };

    const drawYurtCluster = (x: number, y: number, trim: string, count: number, t: number) => {
      const drawOne = (ox: number, oy: number, r: number) => {
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.ellipse(ox, oy + r * 0.45, r * 1.18, r * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#efe6d2';
        ctx.fillRect(ox - r, oy - r * 0.2, r * 2, r * 0.65);
        ctx.fillStyle = '#faf5e8';
        ctx.beginPath();
        ctx.moveTo(ox - r * 1.08, oy - r * 0.18);
        ctx.quadraticCurveTo(ox, oy - r * 1.25, ox + r * 1.08, oy - r * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = trim;
        ctx.fillRect(ox - r, oy - r * 0.24, r * 2, Math.max(2.2, r * 0.22));
        ctx.fillStyle = '#4a2e1d';
        ctx.fillRect(ox - r * 0.24, oy, r * 0.48, r * 0.45);
      };

      if (count >= 3) {
        drawOne(x - 12, y + 4, 8);
        drawOne(x + 12, y + 4, 8);
        drawOne(x, y - 5, 10.5);
      } else if (count === 2) {
        drawOne(x - 8, y + 3, 8.5);
        drawOne(x + 8, y - 2, 9.5);
      } else {
        drawOne(x, y, 9.5);
      }

      const fl = 0.85 + Math.sin(t * 14 + x) * 0.18;
      const g = ctx.createRadialGradient(x, y + 10, 1, x, y + 10, 14 * fl);
      g.addColorStop(0, 'rgba(255, 180, 60, 0.85)');
      g.addColorStop(1, 'rgba(255, 100, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y + 10, 14 * fl, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawCityIcon = (x: number, y: number, t: number) => {
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      ctx.beginPath();
      ctx.ellipse(x, y + 10, 24, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d6c4a3';
      ctx.fillRect(x - 18, y - 6, 36, 15);
      ctx.fillStyle = '#baa580';
      ctx.fillRect(x - 21, y - 12, 8, 21);
      ctx.fillRect(x + 13, y - 12, 8, 21);
      ctx.fillStyle = '#e5d8bc';
      ctx.beginPath();
      ctx.arc(x - 3, y - 8, 8.5, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#0f766e';
      ctx.beginPath();
      ctx.arc(x - 3, y - 9, 6.5, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#e7dcc5';
      ctx.fillRect(x + 6, y - 22, 4.5, 16);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(x + 5, y - 22);
      ctx.lineTo(x + 8.2, y - 28);
      ctx.lineTo(x + 11.5, y - 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3b2416';
      ctx.beginPath();
      ctx.arc(x - 2, y + 5, 4.5, Math.PI, 0);
      ctx.lineTo(x + 2.5, y + 9);
      ctx.lineTo(x - 6.5, y + 9);
      ctx.closePath();
      ctx.fill();

      const wv = Math.sin(t * 4.5 + x) * 2;
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(x - 17, y - 22);
      ctx.lineTo(x - 7, y - 19 + wv);
      ctx.lineTo(x - 17, y - 15);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#5c3a21';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - 17, y - 12);
      ctx.lineTo(x - 17, y - 22);
      ctx.stroke();
    };

    const drawFortressIcon = (x: number, y: number, bannerCol: string, t: number) => {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(x, y + 10, 22, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8b8378';
      ctx.fillRect(x - 15, y - 9, 30, 18);
      ctx.fillStyle = '#70685f';
      ctx.fillRect(x - 19, y - 15, 8, 24);
      ctx.fillRect(x + 11, y - 15, 8, 24);
      ctx.fillStyle = '#9c9386';
      ctx.fillRect(x - 6, y - 20, 12, 14);
      ctx.fillStyle = '#291e17';
      ctx.beginPath();
      ctx.arc(x, y + 4, 4.5, Math.PI, 0);
      ctx.lineTo(x + 4.5, y + 9);
      ctx.lineTo(x - 4.5, y + 9);
      ctx.closePath();
      ctx.fill();

      const wv = Math.sin(t * 5 + x) * 2;
      ctx.strokeStyle = '#291e17';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y - 20);
      ctx.lineTo(x, y - 31);
      ctx.stroke();
      ctx.fillStyle = bannerCol;
      ctx.beginPath();
      ctx.moveTo(x, y - 31);
      ctx.lineTo(x + 12, y - 28 + wv);
      ctx.lineTo(x, y - 23);
      ctx.closePath();
      ctx.fill();
    };

    let raf = 0;

    const render = (now: number) => {
      const dt = lastFrameTimeRef.current > 0 ? Math.min(0.05, (now - lastFrameTimeRef.current) / 1000) : 0.016;
      lastFrameTimeRef.current = now;
      const t = now * 0.001;
      const st = stateRef.current;
      const view = viewRef.current;
      const selId = selRef.current;
      const march = marchRef.current;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) {
        raf = requestAnimationFrame(render);
        return;
      }

      const activeMain = getActiveMainQuest(st);
      const objectiveNode = activeMain?.targetNodeId
        ? st.nodes.find((n) => n.id === activeMain.targetNodeId) || null
        : null;

      /* ================= ANATOLIA GRAND MAP (NEAR ISTANBUL / MARMARA) ================= */
      if (view === 'anatolia') {
        // Align top so Marmara Sea & Bosphorus (Istanbul) are prominently framed!
        drawCoverImage(anatoliaImgRef.current, w, h, true);

        const vig = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.28, w * 0.5, h * 0.5, h * 0.72);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(12,10,8,0.42)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);

        // Region markers cleanly positioned across Kostantiniye, Marmara, Western Frontier & Central Anatolia!
        const topOffset = h * (st.pipMode ? 0.24 : 0.14);
        const rPos = REGIONS.map((r) => ({
          r,
          sx: r.x * w,
          sy: topOffset + r.y * h * 0.76,
        }));

        // If marching between regions, draw elegant route + rank-scaled hero & retinue!
        if (march) {
          const rDef = getRankDef(st.rank);
          const isMounted = rDef.mapMounted || !!st.equipped.mount;
          const isHalted = march.frozenProgress !== undefined;
          const p = isHalted
            ? march.frozenProgress!
            : Math.min(1, (performance.now() - march.startTime) / march.durationMs);
          const x1 = march.fromX * w;
          const y1 = topOffset + march.fromY * h * 0.76;
          const x2 = march.toX * w;
          const y2 = topOffset + march.toY * h * 0.76;
          drawSmoothRoute(x1, y1, x2, y2, p, false);
          const cur = evalQuad(x1, y1, x2, y2, p);
          if (rDef.tier >= 5) {
            ctx.fillStyle = rDef.tier >= 6 ? 'rgba(45, 212, 191, 0.25)' : 'rgba(251, 191, 36, 0.22)';
            ctx.beginPath();
            ctx.arc(cur.x, cur.y, 20, 0, Math.PI * 2);
            ctx.fill();
          }
          drawAnimatedWarrior(ctx, {
            x: cur.x,
            y: cur.y,
            scale: isMounted ? 0.92 : 0.86,
            facing: x2 >= x1 ? 1 : -1,
            mounted: isMounted,
            isHero: true,
            primaryColor: rDef.primaryColor,
            trimColor: rDef.trimColor,
            walkPhase: isHalted ? 0 : t * (isMounted ? 18 : 11),
            bannerPhase: t * 2.4,
            attackSwing: 0,
            hitFlash: 0,
            hasBanner: rDef.mapHasBanner,
          });
        }

        for (const { r, sx, sy } of rPos) {
          const isHere = st.activeRegionId === r.id;
          const isObjRegion = objectiveNode?.regionId === r.id;
          const unlocked = isRegionUnlocked(st, r.id);
          const isFinalRegion = r.id === 'kostantiniye';
          const regNodes = st.nodes.filter((n) => n.regionId === r.id);
          const enemyLeft = regNodes.filter((n) => n.controlledBy === 'enemy').length;

          if (isObjRegion && unlocked) {
            const pulse = 1 + Math.sin(t * 4.5) * 0.12;
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(sx, sy, 31 * pulse, 0, Math.PI * 2);
            ctx.stroke();
          } else if (isFinalRegion && unlocked && enemyLeft > 0) {
            const pulse = 1 + Math.sin(t * 3.2) * 0.08;
            ctx.strokeStyle = 'rgba(192, 132, 252, 0.78)';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(sx, sy, 29 * pulse, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = !unlocked
            ? 'rgba(24, 20, 24, 0.88)'
            : isHere
              ? 'rgba(153, 27, 27, 0.94)'
              : isFinalRegion
                ? 'rgba(58, 22, 92, 0.92)'
                : 'rgba(26, 20, 16, 0.9)';
          ctx.beginPath();
          ctx.arc(sx, sy, 23, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = !unlocked
            ? 'rgba(161, 161, 170, 0.55)'
            : isHere
              ? '#fde047'
              : isFinalRegion
                ? '#e9d5ff'
                : '#d4af72';
          ctx.lineWidth = isHere || isFinalRegion ? 2.8 : 2;
          ctx.stroke();

          ctx.font = '16px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            !unlocked
              ? '🔒'
              : r.id === 'bati_uc'
                ? '⛺'
                : r.id === 'ic_bozkir'
                  ? '🕌'
                  : r.id === 'kostantiniye'
                    ? '👑'
                    : '🏰',
            sx,
            sy + 5.5
          );

          ctx.font = '700 11px Cinzel, serif';
          const tw = Math.max(ctx.measureText(r.name).width, 118);
          const pw = tw + 16;
          ctx.fillStyle = !unlocked
            ? 'rgba(20, 18, 22, 0.88)'
            : isHere
              ? 'rgba(127, 29, 29, 0.94)'
              : isFinalRegion
                ? 'rgba(38, 18, 60, 0.92)'
                : 'rgba(20, 16, 13, 0.9)';
          ctx.beginPath();
          ctx.roundRect(sx - pw / 2, sy + 27, pw, 30, 8);
          ctx.fill();
          ctx.strokeStyle = !unlocked
            ? 'rgba(161, 161, 170, 0.45)'
            : isHere
              ? '#fde047'
              : isFinalRegion
                ? 'rgba(216, 180, 254, 0.72)'
                : 'rgba(212, 175, 114, 0.5)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.fillStyle = !unlocked ? '#d4d4d8' : '#fef3c7';
          ctx.fillText(r.name, sx, sy + 40);
          ctx.font = '600 9.5px Inter, sans-serif';
          ctx.fillStyle = !unlocked ? '#fbbf24' : enemyLeft === 0 ? '#4ade80' : isFinalRegion ? '#e9d5ff' : '#d6c8b6';
          ctx.fillText(
            !unlocked
              ? `🔒 ${getRankDef(getRegionUnlockRank(r.id)).tier}. Rütbe (${getRankDef(getRegionUnlockRank(r.id)).title})`
              : isHere
                ? `BURADASIN • ${enemyLeft > 0 ? `${enemyLeft} Kale` : 'Fethedildi 👑'}`
                : `${r.difficulty} • ${enemyLeft > 0 ? `${enemyLeft} Kale` : 'Fethedildi 👑'}`,
            sx,
            sy + 52
          );
        }

        raf = requestAnimationFrame(render);
        return;
      }

      /* ================= REGIONAL LIVING MAP (UNIQUE HAND-PAINTED ART PER REGION) ================= */
      const activeRegionImg =
        regionImgsRef.current[st.activeRegionId] || regionImgsRef.current.bati_uc || null;
      drawCoverImage(activeRegionImg, w, h);

      if (st.timeOfDay === 'gece') {
        ctx.fillStyle = 'rgba(12, 22, 46, 0.42)';
        ctx.fillRect(0, 0, w, h);
      } else if (st.timeOfDay === 'aksam') {
        ctx.fillStyle = 'rgba(220, 105, 38, 0.15)';
        ctx.fillRect(0, 0, w, h);
      } else if (st.season === 'kis') {
        ctx.fillStyle = 'rgba(205, 228, 250, 0.24)';
        ctx.fillRect(0, 0, w, h);
      }

      const mapTop = Math.round(h * (st.pipMode ? 0.30 : 0.21));
      const mapHeight = h - mapTop - 22;
      const toScreen = (nx: number, ny: number) => ({
        sx: nx * (w - 48) + 24,
        sy: mapTop + ny * mapHeight,
      });

      const regionNodes = st.nodes.filter((n) => n.regionId === st.activeRegionId);

      // Custom atmospheric Bosphorus Strait, Golden Horn Chain & Imperial Glow on the 4th Region (Kostantiniye)!
      if (st.activeRegionId === 'kostantiniye') {
        ctx.save();
        // Shimmering Bosphorus Strait ribbon separating Asian shore (Üsküdar/Boğaz) from European peninsula (Kostantiniye)
        const straitGrad = ctx.createLinearGradient(w * 0.54, mapTop, w * 0.64, mapTop + mapHeight);
        straitGrad.addColorStop(0, 'rgba(14, 116, 144, 0.42)');
        straitGrad.addColorStop(0.5, 'rgba(30, 64, 175, 0.36)');
        straitGrad.addColorStop(1, 'rgba(14, 116, 144, 0.44)');
        ctx.strokeStyle = straitGrad;
        ctx.lineWidth = Math.max(26, w * 0.08);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(w * 0.66, mapTop - 10);
        ctx.bezierCurveTo(w * 0.62, mapTop + mapHeight * 0.36, w * 0.56, mapTop + mapHeight * 0.65, w * 0.6, mapTop + mapHeight + 18);
        ctx.stroke();

        // Golden Horn (Haliç) inlet curving between Galata & Constantinople
        ctx.strokeStyle = 'rgba(29, 78, 216, 0.34)';
        ctx.lineWidth = Math.max(14, w * 0.042);
        ctx.beginPath();
        ctx.moveTo(w * 0.58, mapTop + mapHeight * 0.46);
        ctx.quadraticCurveTo(w * 0.38, mapTop + mapHeight * 0.34, w * 0.24, mapTop + mapHeight * 0.26);
        ctx.stroke();

        // Heavy Iron Golden Horn Chain (snaps visually once Haliç Zinciri is conquered!)
        const galataN = regionNodes.find((x) => x.id === 'galata_iskelesi');
        const halicN = regionNodes.find((x) => x.id === 'halic_zinciri');
        if (galataN && halicN) {
          const gP = toScreen(galataN.x, galataN.y);
          const hP = toScreen(halicN.x, halicN.y);
          const chainBroken = halicN.controlledBy === 'player';
          ctx.strokeStyle = chainBroken ? 'rgba(148, 163, 184, 0.35)' : 'rgba(251, 191, 36, 0.85)';
          ctx.lineWidth = chainBroken ? 2 : 3.4;
          ctx.setLineDash(chainBroken ? [4, 10] : [6, 4]);
          ctx.beginPath();
          ctx.moveTo(gP.sx, gP.sy);
          ctx.lineTo(hP.sx, hP.sy);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Glowing Şahi Cannon Foundry fire at Üsküdar when Şahi Topu is forged!
        if (st.kostantiniyePrep?.sahi_topu) {
          const usk = regionNodes.find((x) => x.id === 'uskudar_ordugah');
          if (usk) {
            const up = toScreen(usk.x, usk.y);
            const cPulse = 0.85 + Math.sin(t * 9) * 0.16;
            const fg = ctx.createRadialGradient(up.sx - 18, up.sy - 6, 2, up.sx - 18, up.sy - 6, 24 * cPulse);
            fg.addColorStop(0, 'rgba(253, 224, 71, 0.85)');
            fg.addColorStop(0.55, 'rgba(234, 88, 12, 0.38)');
            fg.addColorStop(1, 'rgba(234, 88, 12, 0)');
            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.arc(up.sx - 18, up.sy - 6, 24 * cPulse, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
      const curNode = regionNodes.find((n) => n.id === st.currentNodeId);
      const inOpenField = !!(st.playerMapPos && st.playerMapPos.regionId === st.activeRegionId);
      const stationaryAnchor = inOpenField
        ? { x: st.playerMapPos!.x, y: st.playerMapPos!.y }
        : curNode
          ? { x: curNode.x, y: curNode.y }
          : { x: 0.5, y: 0.5 };

      // Keep live normalized player position updated (supports node-to-node travel, open-field camping, AND live pursuit of moving units!)
      const worldPaused =
        !!st.activeDialogue ||
        !!st.activeBattleNodeId ||
        !!st.activeSkirmish ||
        !!st.lastBattleResult ||
        march?.frozenProgress !== undefined;
      const isPlayerMoving = !!march && !worldPaused;
      const playerSpeedMult = march?.speedMult || 1.0;

      // Sync player normalized coords
      let playerNormX = stationaryAnchor.x;
      let playerNormY = stationaryAnchor.y;
      let marchFacing: 1 | -1 = 1;
      let pursuitTargetPos: { x: number; y: number } | null = null;

      if (march?.targetEntityId) {
        if (playerPosRef.current.lastMarchStart !== march.startTime) {
          playerPosRef.current = {
            x: march.fromX,
            y: march.fromY,
            initialized: true,
            lastMarchStart: march.startTime,
          };
        }
        const targetEntity = (st.roamingEntities || []).find((re) => re.id === march.targetEntityId);
        const targetSim = targetEntity ? roamerSimRef.current[targetEntity.id] : null;
        if (targetEntity && targetSim) {
          pursuitTargetPos = { x: targetSim.x, y: targetSim.y };
          const dx = targetSim.x - playerPosRef.current.x;
          const dy = targetSim.y - playerPosRef.current.y;
          const dist = Math.hypot(dx, dy);
          marchFacing = dx >= 0 ? 1 : -1;

          if (!worldPaused && resolvedMarchStartRef.current !== march.startTime) {
            const heroStep = 0.195 * playerSpeedMult * dt;
            if (dist <= Math.max(0.042, heroStep)) {
              playerPosRef.current.x = targetSim.x;
              playerPosRef.current.y = targetSim.y;
              encounterGraceUntilRef.current = now + 4500;
              resolvedMarchStartRef.current = march.startTime;
              onReachRef.current?.(targetEntity, targetSim.x, targetSim.y, march.fromX, march.fromY);
            } else {
              playerPosRef.current.x += (dx / dist) * heroStep;
              playerPosRef.current.y += (dy / dist) * heroStep;
              if (now - march.startTime > 7600) {
                encounterGraceUntilRef.current = now + 2200;
                resolvedMarchStartRef.current = march.startTime;
                onPursuitLostRef.current?.(
                  targetEntity.name,
                  playerPosRef.current.x,
                  playerPosRef.current.y,
                  march.fromX,
                  march.fromY
                );
              }
            }
          }
          playerNormX = playerPosRef.current.x;
          playerNormY = playerPosRef.current.y;
        } else if (!worldPaused && resolvedMarchStartRef.current !== march.startTime) {
          resolvedMarchStartRef.current = march.startTime;
          onPursuitLostRef.current?.(
            march.targetName,
            playerPosRef.current.x,
            playerPosRef.current.y,
            march.fromX,
            march.fromY
          );
        }
      } else if (march) {
        const prog =
          march.frozenProgress !== undefined
            ? march.frozenProgress
            : Math.min(1, (performance.now() - march.startTime) / march.durationMs);
        const mx = (march.fromX + march.toX) * 0.5;
        const my = (march.fromY + march.toY) * 0.5 - Math.min(0.07, Math.hypot(march.toX - march.fromX, march.toY - march.fromY) * 0.14);
        playerNormX = (1 - prog) * (1 - prog) * march.fromX + 2 * (1 - prog) * prog * mx + prog * prog * march.toX;
        playerNormY = (1 - prog) * (1 - prog) * march.fromY + 2 * (1 - prog) * prog * my + prog * prog * march.toY;
        playerPosRef.current.x = playerNormX;
        playerPosRef.current.y = playerNormY;
        marchFacing = march.toX >= march.fromX ? 1 : -1;
      } else {
        playerPosRef.current.x = stationaryAnchor.x;
        playerPosRef.current.y = stationaryAnchor.y;
        playerPosRef.current.initialized = true;
      }
      if (livePlayerPosRef) {
        livePlayerPosRef.current = { x: playerNormX, y: playerNormY };
      }

      // Draw ONLY a single clean curved route when a destination is selected OR actively marching/pursuing!
      if (march?.targetEntityId && pursuitTargetPos) {
        const p1 = toScreen(playerNormX, playerNormY);
        const p2 = toScreen(pursuitTargetPos.x, pursuitTargetPos.y);
        drawSmoothRoute(p1.sx, p1.sy, p2.sx, p2.sy, 1, true);
      } else if (march) {
        const p1 = toScreen(march.fromX, march.fromY);
        const p2 = toScreen(march.toX, march.toY);
        const prog =
          march.frozenProgress !== undefined
            ? march.frozenProgress
            : Math.min(1, (performance.now() - march.startTime) / march.durationMs);
        drawSmoothRoute(p1.sx, p1.sy, p2.sx, p2.sy, prog, false);
      } else if (selId && (inOpenField || selId !== curNode?.id)) {
        const targetNode = regionNodes.find((n) => n.id === selId);
        if (targetNode) {
          const p1 = toScreen(stationaryAnchor.x, stationaryAnchor.y);
          const p2 = toScreen(targetNode.x, targetNode.y);
          drawSmoothRoute(p1.sx, p1.sy, p2.sx, p2.sy, 1, targetNode.controlledBy === 'enemy');
        }
      } else if (selRoamRef.current) {
        const selRoamEntity = (st.roamingEntities || []).find(
          (re) => re.id === selRoamRef.current && re.regionId === st.activeRegionId
        );
        const selSim = selRoamEntity ? roamerSimRef.current[selRoamEntity.id] : undefined;
        if (selRoamEntity && selSim) {
          const p1 = toScreen(stationaryAnchor.x, stationaryAnchor.y);
          const p2 = toScreen(selSim.x, selSim.y);
          drawSmoothRoute(
            p1.sx,
            p1.sy,
            p2.sx,
            p2.sy,
            1,
            (selRoamEntity.kind === 'patrol' && selRoamEntity.faction !== 'ally') || selRoamEntity.faction === 'enemy'
          );
        }
      }

      // Draw Settlements
      const totalObaLv = getTotalObaLevel(st);
      for (const n of regionNodes) {
        const p = toScreen(n.x, n.y);
        const isCurrent = n.id === st.currentNodeId && !march && !inOpenField;
        const isSelected = n.id === selId;
        const isObj = objectiveNode?.id === n.id;

        // Pulsing Crimson Raid Alert Ring if under enemy raid!
        if (st.activeRaid?.nodeId === n.id) {
          const rPulse = 1 + Math.sin(t * 7) * 0.18;
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, 32 * rPulse, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (isObj) {
          const pulse = 1 + Math.sin(t * 4.5) * 0.14;
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, 29 * pulse, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (isSelected || isCurrent) {
          ctx.fillStyle = isCurrent ? 'rgba(250, 204, 21, 0.26)' : 'rgba(255,255,255,0.22)';
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, 27, 0, Math.PI * 2);
          ctx.fill();
        }

        if (n.type === 'oba') {
          if (st.buildings.sur >= 2 || totalObaLv >= 7) {
            drawFortressIcon(p.sx, p.sy, '#dc2626', t);
          } else {
            drawYurtCluster(p.sx, p.sy, '#dc2626', totalObaLv >= 3 ? 3 : totalObaLv >= 1 ? 2 : 1, t);
          }
        } else if (n.type === 'city' || n.type === 'caravanserai') {
          drawCityIcon(p.sx, p.sy, t);
        } else if (n.type === 'tribe') {
          const col = n.tribeId ? st.tribes[n.tribeId].bannerColor : '#d97706';
          drawYurtCluster(p.sx, p.sy, col, 3, t);
        } else if (n.id === 'kostantiniye_sur') {
          // Grand Imperial Triple-Walled Constantinople Citadel with Golden Domes!
          const conquered = n.controlledBy === 'player';
          const impAura = ctx.createRadialGradient(p.sx, p.sy - 6, 4, p.sx, p.sy - 6, 36);
          impAura.addColorStop(0, conquered ? 'rgba(250, 204, 21, 0.42)' : 'rgba(168, 85, 247, 0.38)');
          impAura.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = impAura;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy - 6, 36, 0, Math.PI * 2);
          ctx.fill();
          // Outer Theodosian Wall Curtain
          ctx.fillStyle = '#c4b59b';
          ctx.fillRect(p.sx - 24, p.sy - 6, 48, 16);
          ctx.fillStyle = '#9c8c72';
          ctx.fillRect(p.sx - 26, p.sy - 14, 9, 24);
          ctx.fillRect(p.sx + 17, p.sy - 14, 9, 24);
          // Grand Imperial Dome (Hagia Sophia silhouette)
          ctx.fillStyle = conquered ? '#b45309' : '#6b21a8';
          ctx.beginPath();
          ctx.arc(p.sx, p.sy - 12, 13, Math.PI, 0);
          ctx.fill();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          // Twin side domes
          ctx.fillStyle = '#d6c5ab';
          ctx.beginPath();
          ctx.arc(p.sx - 12, p.sy - 8, 6, Math.PI, 0);
          ctx.arc(p.sx + 12, p.sy - 8, 6, Math.PI, 0);
          ctx.fill();
          // Imperial Banner atop the Great Dome
          const wv = Math.sin(t * 5.2) * 2.2;
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy - 25);
          ctx.lineTo(p.sx, p.sy - 39);
          ctx.stroke();
          ctx.fillStyle = conquered ? '#dc2626' : '#7e22ce';
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy - 39);
          ctx.lineTo(p.sx + 14, p.sy - 35 + wv);
          ctx.lineTo(p.sx, p.sy - 30);
          ctx.closePath();
          ctx.fill();
        } else if (n.type === 'fortress') {
          drawFortressIcon(p.sx, p.sy, n.controlledBy === 'player' ? '#dc2626' : '#7c3aed', t);
        } else if (n.type === 'mongol') {
          drawYurtCluster(p.sx, p.sy, n.controlledBy === 'player' ? '#dc2626' : '#18181b', 3, t);
        } else if (n.type === 'bandit') {
          drawYurtCluster(p.sx, p.sy, n.controlledBy === 'player' ? '#dc2626' : '#9f1239', 2, t);
        } else if (n.type === 'mine') {
          ctx.fillStyle = 'rgba(28, 25, 23, 0.85)';
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, 17, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = n.controlledBy === 'player' ? '#4ade80' : '#a855f7';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.font = '15px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⛏️', p.sx, p.sy + 5);
        } else {
          // 3 Custom Painterly Pine Trees: Left medium, Middle largest, Right smallest!
          const drawPineTree = (tx: number, ty: number, sc: number) => {
            // Soft shadow
            ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
            ctx.beginPath();
            ctx.ellipse(tx, ty + 3 * sc, 8 * sc, 3 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
            // Trunk
            ctx.fillStyle = '#4a2e1b';
            ctx.fillRect(tx - 1.8 * sc, ty - 4 * sc, 3.6 * sc, 7 * sc);
            // 3 layered pine tiers with warm sunlit highlight
            const tiers = [
              { yOff: 3, w: 9.5, h: 9.5 },
              { yOff: 9.5, w: 7.8, h: 9 },
              { yOff: 15.5, w: 5.5, h: 8.5 },
            ];
            tiers.forEach((tr) => {
              ctx.fillStyle = '#1f4d2e';
              ctx.beginPath();
              ctx.moveTo(tx, ty - (tr.yOff + tr.h) * sc);
              ctx.lineTo(tx - tr.w * sc, ty - tr.yOff * sc);
              ctx.lineTo(tx + tr.w * sc, ty - tr.yOff * sc);
              ctx.closePath();
              ctx.fill();
              // Sunlit left/top highlight
              ctx.fillStyle = '#387a45';
              ctx.beginPath();
              ctx.moveTo(tx, ty - (tr.yOff + tr.h) * sc);
              ctx.lineTo(tx - tr.w * 0.72 * sc, ty - tr.yOff * sc);
              ctx.lineTo(tx + tr.w * 0.12 * sc, ty - (tr.yOff + 1) * sc);
              ctx.closePath();
              ctx.fill();
              ctx.strokeStyle = 'rgba(18, 36, 22, 0.55)';
              ctx.lineWidth = 0.85;
              ctx.stroke();
            });
          };

          drawPineTree(p.sx - 12, p.sy + 7, 0.96);  // Sol: orta boy
          drawPineTree(p.sx + 13, p.sy + 9, 0.68);  // Sağ: en küçük
          drawPineTree(p.sx, p.sy + 8, 1.32);       // Orta: en büyük!
        }

        const hasNpcQuest = st.quests.some(
          (q) =>
            q.category === 'npc' &&
            !q.claimed &&
            ((!q.accepted && q.giverNodeId === n.id && isQuestUnlocked(st, q)) ||
              (q.accepted && q.completed && (q.giverNodeId === n.id || q.targetNodeId === n.id)))
        );

        const isConqueredPlayerNode = n.controlledBy === 'player' && n.id !== 'player_oba';

        if (isConqueredPlayerNode) {
          // Unmistakable conquered emerald-gold ownership aura & fluttering banner crest!
          ctx.strokeStyle = 'rgba(74, 222, 128, 0.72)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, 25, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.arc(p.sx + 18, p.sy - 14, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 10px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('🚩', p.sx + 18, p.sy - 10.5);
        } else if (n.controlledBy === 'enemy') {
          const efv = getEnemyFactionVisuals(n.name, n.type);
          ctx.fillStyle = efv.primary;
          ctx.beginPath();
          ctx.arc(p.sx + 18, p.sy - 14, 9.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = efv.trim;
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 9.5px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(efv.icon, p.sx + 18, p.sy - 10.5);
        } else if (hasNpcQuest) {
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.arc(p.sx + 18, p.sy - 14, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fffbeb';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = '#1c1917';
          ctx.font = '800 11px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('!', p.sx + 18, p.sy - 10);
        }

        if (isObj && !isCurrent) {
          const bob = Math.sin(t * 4.2) * 2.2;
          const objTag = '🎯 Hedef';
          ctx.font = '800 9.5px Inter, sans-serif';
          const ow = ctx.measureText(objTag).width + 12;
          ctx.fillStyle = 'rgba(13, 62, 61, 0.96)';
          ctx.beginPath();
          ctx.roundRect(p.sx - ow / 2, p.sy - 42 + bob, ow, 16, 99);
          ctx.fill();
          ctx.strokeStyle = '#5eead4';
          ctx.lineWidth = 1.3;
          ctx.stroke();
          ctx.fillStyle = '#f0fdfa';
          ctx.textAlign = 'center';
          ctx.fillText(objTag, p.sx, p.sy - 30.5 + bob);
        }

        ctx.font = '700 11px Inter, sans-serif';
        const isAnyPlayerNode = n.controlledBy === 'player';
        const tribeData = n.tribeId ? st.tribes[n.tribeId] : null;
        const isFriendlyCity = n.controlledBy === 'neutral' && (n.type === 'city' || n.type === 'caravanserai');
        const displayNodeLabel = isConqueredPlayerNode ? `🚩 ${n.name}` : n.name;
        const tw = ctx.measureText(displayNodeLabel).width;
        const pw = tw + 14;

        // Distinct Ownership & Friendly Nameplate Colors:
        // - Player-owned (Own Oba + Conquered Strongholds) -> Crisp GREEN!
        // - Friendly Tribes -> Allied Emerald-Teal / Friendly Blue / Tribe Banner Color!
        // - Friendly Cities & Caravanserais -> Warm Friendly Sky-Teal!
        // - Enemy Strongholds -> Deep Crimson!
        let pillBg = 'rgba(20, 16, 13, 0.88)';
        let pillBorder = 'rgba(255,255,255,0.25)';
        let pillText = '#fff8ec';

        if (isAnyPlayerNode) {
          pillBg = isCurrent ? 'rgba(21, 128, 61, 0.96)' : 'rgba(20, 83, 45, 0.94)';
          pillBorder = isObj ? '#fde047' : isCurrent ? '#86efac' : '#4ade80';
          pillText = '#dcfce7';
        } else if (n.controlledBy === 'enemy') {
          pillBg = 'rgba(85, 16, 16, 0.92)';
          pillBorder = isObj ? '#fde047' : 'rgba(248, 113, 113, 0.55)';
          pillText = '#fee2e2';
        } else if (tribeData) {
          if (tribeData.relation >= 60) {
            pillBg = 'rgba(15, 118, 110, 0.94)'; // Müttefik Turkuaz-Yeşil
            pillBorder = isObj ? '#fde047' : '#5eead4';
            pillText = '#ccfbf1';
          } else if (tribeData.relation >= 25) {
            pillBg = 'rgba(29, 78, 216, 0.92)'; // Dost Mavi
            pillBorder = isObj ? '#fde047' : '#93c5fd';
            pillText = '#dbeafe';
          } else if (tribeData.relation < -15) {
            pillBg = 'rgba(127, 29, 29, 0.9)'; // Gergin/Düşman Oba
            pillBorder = isObj ? '#fde047' : '#f87171';
            pillText = '#fee2e2';
          } else {
            pillBg = 'rgba(30, 58, 95, 0.92)'; // Dostane Komşu Oba
            pillBorder = isObj ? '#fde047' : tribeData.bannerColor || '#60a5fa';
            pillText = '#e0f2fe';
          }
        } else if (isFriendlyCity) {
          pillBg = isCurrent ? 'rgba(14, 116, 144, 0.96)' : 'rgba(12, 74, 110, 0.92)';
          pillBorder = isObj ? '#fde047' : '#38bdf8';
          pillText = '#e0f2fe';
        } else if (isCurrent) {
          pillBg = 'rgba(21, 128, 61, 0.94)';
          pillBorder = '#86efac';
          pillText = '#dcfce7';
        }

        ctx.fillStyle = pillBg;
        ctx.beginPath();
        ctx.roundRect(p.sx - pw / 2, p.sy + 18, pw, 17, 6);
        ctx.fill();
        ctx.strokeStyle = pillBorder;
        ctx.lineWidth = isObj || isAnyPlayerNode || isCurrent ? 1.6 : 1.2;
        ctx.stroke();
        ctx.fillStyle = pillText;
        ctx.textAlign = 'center';
        ctx.fillText(displayNodeLabel, p.sx, p.sy + 30);
      }

      // Animated Warband Marching OR Standing Guard — Visually evolves from lone Footman -> Sultan Retinue!
      const heroRank = getRankDef(st.rank);
      const heroMounted = heroRank.mapMounted || !!st.equipped.mount;
      const escortCount = Math.min(heroRank.mapEscorts, Math.max(0, st.soldiers.length - 1));

      if (march) {
        const isPursuit = !!march.targetEntityId;
        const p1 = toScreen(march.fromX, march.fromY);
        const p2 = toScreen(march.toX, march.toY);
        const prog =
          march.frozenProgress !== undefined
            ? march.frozenProgress
            : Math.min(1, (performance.now() - march.startTime) / march.durationMs);
        const pos = isPursuit
          ? (() => {
              const s = toScreen(playerNormX, playerNormY);
              return { x: s.sx, y: s.sy };
            })()
          : evalQuad(p1.sx, p1.sy, p2.sx, p2.sy, prog);
        const facing: 1 | -1 = isPursuit ? marchFacing : p2.sx >= p1.sx ? 1 : -1;
        const isHalted = march.frozenProgress !== undefined;

        // Kick up hoof/boot dust clouds only while moving!
        if (!isHalted && Math.random() < (heroMounted ? 0.48 : 0.22)) {
          dustRef.current.push({
            x: pos.x - facing * 10 + (Math.random() - 0.5) * 6,
            y: pos.y + 4 + (Math.random() - 0.5) * 4,
            life: 0.55,
            size: (heroMounted ? 3.5 : 2.2) + Math.random() * 2.6,
          });
        }

        // Draw rank-scaled escorts trailing behind hero (0 as Footman -> up to 4 Hassa Guards as Sultan!)
        for (let eIdx = escortCount; eIdx >= 1; eIdx--) {
          const trailPos = isPursuit
            ? { x: pos.x - facing * (12 * eIdx), y: pos.y }
            : evalQuad(p1.sx, p1.sy, p2.sx, p2.sy, Math.max(0, prog - 0.065 * eIdx));
          const ySpread = (eIdx % 2 === 0 ? -1 : 1) * (4 + Math.floor(eIdx / 2) * 3);
          drawAnimatedWarrior(ctx, {
            x: trailPos.x,
            y: trailPos.y + ySpread,
            scale: 0.68,
            facing,
            mounted: heroRank.mapMounted,
            isHero: false,
            primaryColor: heroRank.tier >= 6 ? '#0d9488' : '#7c2d12',
            trimColor: heroRank.trimColor,
            walkPhase: isHalted ? 0 : t * (heroRank.mapMounted ? 18 : 11) + eIdx * 1.3,
            attackSwing: 0,
            hitFlash: 0,
            hasBanner: heroRank.tier >= 6 && eIdx === 1,
          });
        }

        // Uç Beyi / Sultan Imperial Aura
        if (heroRank.tier >= 5) {
          const auraCol = heroRank.tier >= 6 ? 'rgba(45, 212, 191, 0.28)' : 'rgba(251, 191, 36, 0.24)';
          ctx.fillStyle = auraCol;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y - 4, 21 + Math.sin(t * 4) * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Hero marching or galloping in front!
        drawAnimatedWarrior(ctx, {
          x: pos.x,
          y: pos.y,
          scale: heroMounted ? 0.92 : 0.86,
          facing,
          mounted: heroMounted,
          isHero: true,
          primaryColor: heroRank.primaryColor,
          trimColor: heroRank.trimColor,
          walkPhase: isHalted ? 0 : t * (heroMounted ? 18 : 11),
          bannerPhase: t * 2.4,
          attackSwing: 0,
          hitFlash: 0,
          hasBanner: heroRank.mapHasBanner,
        });
      } else {
        // Stationary hero + guard formation — stays at exact open-field position after roaming battles!
        const rp = toScreen(stationaryAnchor.x, stationaryAnchor.y);
        const heroOffsetX = inOpenField ? 0 : -22;
        const hx = rp.sx + heroOffsetX;
        const hy = rp.sy + 3;

        if (inOpenField) {
          // Subtle golden field-position ring so the player immediately sees their exact battlefield position!
          const fieldPulse = 0.85 + Math.sin(t * 3.2) * 0.15;
          ctx.fillStyle = `rgba(250, 204, 21, ${0.14 * fieldPulse})`;
          ctx.beginPath();
          ctx.ellipse(hx, hy + 6, 20, 8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(253, 224, 71, ${0.58 * fieldPulse})`;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        if (heroRank.tier >= 5) {
          ctx.fillStyle = heroRank.tier >= 6 ? 'rgba(45, 212, 191, 0.26)' : 'rgba(251, 191, 36, 0.22)';
          ctx.beginPath();
          ctx.arc(hx, rp.sy, 19 + Math.sin(t * 3.5) * 2, 0, Math.PI * 2);
          ctx.fill();
        }
        for (let eIdx = Math.min(2, escortCount); eIdx >= 1; eIdx--) {
          drawAnimatedWarrior(ctx, {
            x: hx - eIdx * 13,
            y: rp.sy + 4 + (eIdx % 2 === 0 ? -4 : 3),
            scale: 0.64,
            facing: 1,
            mounted: heroRank.mapMounted,
            isHero: false,
            primaryColor: heroRank.tier >= 6 ? '#0d9488' : '#7c2d12',
            trimColor: heroRank.trimColor,
            walkPhase: 0,
            attackSwing: 0,
            hitFlash: 0,
          });
        }
        drawAnimatedWarrior(ctx, {
          x: hx,
          y: hy,
          scale: heroMounted ? 0.86 : 0.82,
          facing: 1,
          mounted: heroMounted,
          isHero: true,
          primaryColor: heroRank.primaryColor,
          trimColor: heroRank.trimColor,
          walkPhase: 0,
          bannerPhase: t * 2.4,
          attackSwing: 0,
          hitFlash: 0,
          hasBanner: heroRank.mapHasBanner,
        });
      }

      // Render hoof dust clouds
      dustRef.current = dustRef.current.filter((d) => {
        d.life -= 0.018;
        d.size += 0.12;
        if (d.life <= 0) return false;
        ctx.fillStyle = `rgba(225, 206, 172, ${d.life * 0.55})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
        ctx.fill();
        return true;
      });

      // Living Mount & Blade-style Roaming Warbands & Caravans:
      // - Speed scales proportionally with player movement speed!
      // - Weaker enemies flee when player approaches; stronger enemies actively chase player!
      const activeRoamers = (st.roamingEntities || []).filter((r) => r.regionId === st.activeRegionId);
      const hitList: { entity: RoamingEntity; x: number; y: number; normX: number; normY: number }[] = [];
      const hasScoutBonus = st.companions?.includes('kaya') || st.buildings.sur >= 2;
      const sightRadius = hasScoutBonus ? 0.72 : 0.58;
      const playerPower = computeQuickSquadPower(st);
      const isPlayerSafeInSettlement =
        !march &&
        !inOpenField &&
        !!curNode &&
        (curNode.type === 'oba' ||
          curNode.type === 'city' ||
          curNode.type === 'tribe' ||
          curNode.type === 'caravanserai');

      // Time-scale synchronization: moving faster speeds up surrounding units proportionally!
      const worldTimeScale = worldPaused ? 0 : isPlayerMoving ? 3.5 * playerSpeedMult : 0.72;

      // Sight anchors: hero's live position + any player-owned settlement in this region
      const sightAnchors: { x: number; y: number }[] = [{ x: playerNormX, y: playerNormY }];
      for (const pn of regionNodes) {
        if (pn.controlledBy === 'player') {
          sightAnchors.push({ x: pn.x, y: pn.y });
        }
      }

      // Prune stale simulation entries for removed/defeated roaming entities
      const activeIdSet = new Set((st.roamingEntities || []).map((re) => re.id));
      for (const key of Object.keys(roamerSimRef.current)) {
        if (!activeIdSet.has(key)) {
          delete roamerSimRef.current[key];
        }
      }

      // Varied natural escape planner: scatters fleeing enemies across distinct open directions & regions
      // instead of funneling every fleeing unit to the exact same corner/node!
      const pickVariedRetreatTarget = (entityId: string, fromX: number, fromY: number): { x: number; y: number } => {
        const awayAngle = Math.atan2(fromY - playerNormY, fromX - playerNormX);
        // Deterministic per-unit angular bias + fresh random spread so units branch into different corridors
        let hash = 0;
        for (let i = 0; i < entityId.length; i++) hash = (hash * 31 + entityId.charCodeAt(i)) | 0;
        const unitPrefAngle = awayAngle + (((Math.abs(hash) % 100) / 100) - 0.5) * 1.65;

        const candidates: { x: number; y: number }[] = [];
        // 1. Open-field escape corridors spanning -75 deg to +75 deg around away-vector
        const angleOffsets = [-1.22, -0.78, -0.36, 0, 0.36, 0.78, 1.22];
        for (const off of angleOffsets) {
          const ang = awayAngle + off + (Math.random() - 0.5) * 0.22;
          const rad = 0.34 + Math.random() * 0.24;
          const cx = Math.max(0.11, Math.min(0.89, fromX + Math.cos(ang) * rad));
          const cy = Math.max(0.15, Math.min(0.85, fromY + Math.sin(ang) * rad));
          candidates.push({ x: cx, y: cy });
        }
        // 2. Also include distant region nodes (offset slightly so units don't stack on top of settlement icons)
        for (const rn of regionNodes) {
          if (Math.hypot(rn.x - playerNormX, rn.y - playerNormY) > 0.32) {
            candidates.push({
              x: Math.max(0.11, Math.min(0.89, rn.x + (Math.random() - 0.5) * 0.08)),
              y: Math.max(0.15, Math.min(0.85, rn.y + (Math.random() - 0.5) * 0.08)),
            });
          }
        }

        // Collect other fleeing units' active targets to prevent clumping into the same spot
        const otherFleeTargets: { x: number; y: number }[] = [];
        for (const [oid, osim] of Object.entries(roamerSimRef.current)) {
          if (oid !== entityId && osim.behavior === 'flee' && osim.fleeTargetX !== undefined && osim.fleeTargetY !== undefined) {
            otherFleeTargets.push({ x: osim.fleeTargetX, y: osim.fleeTargetY });
          }
        }

        let best = candidates[0] || { x: 0.5, y: 0.5 };
        let bestScore = -Infinity;
        for (const c of candidates) {
          const distFromPlayer = Math.hypot(c.x - playerNormX, c.y - playerNormY);
          const distFromSelf = Math.hypot(c.x - fromX, c.y - fromY);
          if (distFromSelf < 0.1) continue;

          // Score rewards getting safely away (softly capped so corners don't monopolize)
          let score = Math.min(0.68, distFromPlayer) * 1.45 + Math.min(0.32, distFromSelf * 0.45);

          // Reward alignment with this unit's preferred escape lane
          const candAng = Math.atan2(c.y - fromY, c.x - fromX);
          const angDiff = Math.abs(Math.atan2(Math.sin(candAng - unitPrefAngle), Math.cos(candAng - unitPrefAngle)));
          score += (1 - angDiff / Math.PI) * 0.34;

          // Mild interior bonus so units prefer open valleys over extreme corners
          const inInterior = c.x > 0.16 && c.x < 0.84 && c.y > 0.2 && c.y < 0.8;
          if (inInterior) score += 0.14;

          // Strong anti-clumping repulsion from other fleeing units' targets!
          for (const ot of otherFleeTargets) {
            const dOther = Math.hypot(c.x - ot.x, c.y - ot.y);
            if (dOther < 0.28) {
              score -= (0.28 - dOther) * 2.1;
            }
          }

          // Small natural randomness so repeated escapes feel organic
          score += Math.random() * 0.18;

          if (score > bestScore) {
            bestScore = score;
            best = c;
          }
        }
        return best;
      };

      for (const r of activeRoamers) {
        const nFrom = regionNodes.find((n) => n.id === r.fromNodeId);
        const nTo = regionNodes.find((n) => n.id === r.toNodeId);
        if (!nFrom || !nTo) continue;

        let sim = roamerSimRef.current[r.id];
        if (!sim || !Number.isFinite(sim.x) || !Number.isFinite(sim.y)) {
          const uInit = Math.max(0.05, Math.min(0.95, r.progress));
          sim = {
            x: nFrom.x + (nTo.x - nFrom.x) * uInit,
            y: nFrom.y + (nTo.y - nFrom.y) * uInit,
            vx: 0,
            vy: 0,
            dir: nTo.x >= nFrom.x ? 1 : -1,
            goingToB: true,
            behavior: 'patrol',
            behaviorLockUntil: 0,
          };
          roamerSimRef.current[r.id] = sim;
        }

        const dxP = playerNormX - sim.x;
        const dyP = playerNormY - sim.y;
        const distToPlayer = Math.hypot(dxP, dyP) || 0.0001;

        if (worldTimeScale > 0) {
          const isAllyPatrol = r.kind === 'patrol' && r.faction === 'ally';
          const isEnemyPatrol = r.kind === 'patrol' && r.faction !== 'ally';
          const baseSpeed = (r.kind === 'caravan' ? 0.017 : 0.023 + Math.min(0.012, r.speed * 0.7)) * worldTimeScale;
          const isWeaker = isEnemyPatrol && playerPower >= r.power * 1.22;
          const isStronger = isEnemyPatrol && r.power >= playerPower * 1.15;

          // Friendly / Allied patrols calmly guard the region & push nearby weaker bandits away!
          if (isAllyPatrol) {
            sim.behavior = 'patrol';
            let targetBanditSim: RoamerSim | null = null;
            let bestBanditDist = 0.22;
            for (const other of activeRoamers) {
              if (other.kind === 'patrol' && other.faction !== 'ally' && other.power <= r.power * 1.05) {
                const oSim = roamerSimRef.current[other.id];
                if (oSim) {
                  const db = Math.hypot(oSim.x - sim.x, oSim.y - sim.y);
                  if (db < bestBanditDist) {
                    bestBanditDist = db;
                    targetBanditSim = oSim;
                  }
                }
              }
            }
            let desiredVx = 0;
            let desiredVy = 0;
            if (targetBanditSim && bestBanditDist > 0.045) {
              const bdx = targetBanditSim.x - sim.x;
              const bdy = targetBanditSim.y - sim.y;
              const bLen = Math.hypot(bdx, bdy) || 1;
              desiredVx = (bdx / bLen) * baseSpeed * 1.22;
              desiredVy = (bdy / bLen) * baseSpeed * 1.22;
            } else {
              const dest = sim.goingToB ? nTo : nFrom;
              const dtx = dest.x - sim.x;
              const dty = dest.y - sim.y;
              const dDest = Math.hypot(dtx, dty);
              if (dDest < 0.04) {
                sim.goingToB = !sim.goingToB;
              } else {
                desiredVx = (dtx / dDest) * baseSpeed;
                desiredVy = (dty / dDest) * baseSpeed;
              }
            }
            const smooth = Math.min(1, dt * 6.5);
            sim.vx += (desiredVx - sim.vx) * smooth;
            sim.vy += (desiredVy - sim.vy) * smooth;
            sim.x = Math.max(0.08, Math.min(0.92, sim.x + sim.vx * dt));
            sim.y = Math.max(0.12, Math.min(0.89, sim.y + sim.vy * dt));
            if (Math.abs(sim.vx) > 0.008) sim.dir = sim.vx >= 0 ? 1 : -1;
          } else {

          // State transitions WITH wide hysteresis & lock duration so units NEVER vibrate on a boundary!
          if (sim.behavior === 'flee') {
            if (!isWeaker || (distToPlayer > 0.42 && now >= sim.behaviorLockUntil)) {
              sim.behavior = 'patrol';
              sim.fleeTargetX = undefined;
              sim.fleeTargetY = undefined;
              // Orient patrol toward the endpoint farther from the player so it doesn't walk straight back!
              const dA = Math.hypot(nFrom.x - playerNormX, nFrom.y - playerNormY);
              const dB = Math.hypot(nTo.x - playerNormX, nTo.y - playerNormY);
              sim.goingToB = dB >= dA;
            }
          } else if (sim.behavior === 'chase') {
            if (
              !isStronger ||
              isPlayerSafeInSettlement ||
              now <= encounterGraceUntilRef.current ||
              (distToPlayer > 0.36 && now >= sim.behaviorLockUntil)
            ) {
              sim.behavior = 'patrol';
            }
          } else {
            // Currently patrolling — check entry thresholds (strictly smaller than exit thresholds!)
            if (isWeaker && distToPlayer < 0.25) {
              sim.behavior = 'flee';
              sim.behaviorLockUntil = now + 2200;
              const safePt = pickVariedRetreatTarget(r.id, sim.x, sim.y);
              sim.fleeTargetX = safePt.x;
              sim.fleeTargetY = safePt.y;
            } else if (
              isStronger &&
              distToPlayer < 0.23 &&
              !isPlayerSafeInSettlement &&
              now > encounterGraceUntilRef.current
            ) {
              sim.behavior = 'chase';
              sim.behaviorLockUntil = now + 1600;
            }
          }

          let desiredVx = 0;
          let desiredVy = 0;

          if (sim.behavior === 'flee') {
            const fleeSpeed = baseSpeed * 1.3;
            // Steer primarily along this unit's chosen open escape corridor blended with away-from-player vector
            let fx = -dxP / distToPlayer;
            let fy = -dyP / distToPlayer;
            if (sim.fleeTargetX !== undefined && sim.fleeTargetY !== undefined) {
              const sdx = sim.fleeTargetX - sim.x;
              const sdy = sim.fleeTargetY - sim.y;
              const sDist = Math.hypot(sdx, sdy);
              if (sDist > 0.05) {
                fx = fx * 0.38 + (sdx / sDist) * 0.62;
                fy = fy * 0.38 + (sdy / sDist) * 0.62;
              } else {
                // Reached waypoint — pick another varied escape sector if player is still close
                const alt = pickVariedRetreatTarget(r.id, sim.x, sim.y);
                sim.fleeTargetX = alt.x;
                sim.fleeTargetY = alt.y;
              }
            }
            // Smooth continuous border push (no step discontinuity!)
            if (sim.x < 0.18) fx += ((0.18 - sim.x) / 0.11) * 1.1;
            if (sim.x > 0.82) fx -= ((sim.x - 0.82) / 0.11) * 1.1;
            if (sim.y < 0.2) fy += ((0.2 - sim.y) / 0.11) * 1.1;
            if (sim.y > 0.82) fy -= ((sim.y - 0.82) / 0.11) * 1.1;
            const fLen = Math.hypot(fx, fy) || 1;
            desiredVx = (fx / fLen) * fleeSpeed;
            desiredVy = (fy / fLen) * fleeSpeed;
          } else if (sim.behavior === 'chase') {
            const chaseSpeed = baseSpeed * 1.5;
            desiredVx = (dxP / distToPlayer) * chaseSpeed;
            desiredVy = (dyP / distToPlayer) * chaseSpeed;
          } else {
            // Calm route patrol between nodes — if a weaker patrol's current destination sits right on the player,
            // smoothly turn back before entering the flee ring instead of bouncing!
            let dest = sim.goingToB ? nTo : nFrom;
            if (isWeaker) {
              const destDistToPlayer = Math.hypot(dest.x - playerNormX, dest.y - playerNormY);
              const other = sim.goingToB ? nFrom : nTo;
              const otherDistToPlayer = Math.hypot(other.x - playerNormX, other.y - playerNormY);
              if (destDistToPlayer < 0.22 && otherDistToPlayer > destDistToPlayer + 0.08 && distToPlayer < 0.34) {
                sim.goingToB = !sim.goingToB;
                dest = other;
              }
            }
            const dtx = dest.x - sim.x;
            const dty = dest.y - sim.y;
            const dDest = Math.hypot(dtx, dty);
            if (dDest < 0.04) {
              sim.goingToB = !sim.goingToB;
            } else {
              desiredVx = (dtx / dDest) * baseSpeed;
              desiredVy = (dty / dDest) * baseSpeed;
            }
          }

          // Smooth velocity damping eliminates abrupt snaps & 60Hz jitter!
          const smooth = Math.min(1, dt * 6.5);
          sim.vx += (desiredVx - sim.vx) * smooth;
          sim.vy += (desiredVy - sim.vy) * smooth;

          sim.x = Math.max(0.08, Math.min(0.92, sim.x + sim.vx * dt));
          sim.y = Math.max(0.12, Math.min(0.89, sim.y + sim.vy * dt));

          // Update sprite facing only on clear horizontal velocity (prevents rapid left/right flipping!)
          if (Math.abs(sim.vx) > 0.008) {
            sim.dir = sim.vx >= 0 ? 1 : -1;
          }

          // Check if a chasing stronger enemy caught the player on the road!
          if (
            sim.behavior === 'chase' &&
            march?.targetEntityId !== r.id &&
            now > encounterGraceUntilRef.current &&
            Math.hypot(playerNormX - sim.x, playerNormY - sim.y) < 0.044
          ) {
            encounterGraceUntilRef.current = now + 5200;
            onInterceptRef.current?.(
              r,
              playerNormX,
              playerNormY,
              march ? march.fromX : playerNormX,
              march ? march.fromY : playerNormY
            );
          }
          }
        }

        let minDist = Infinity;
        for (const anc of sightAnchors) {
          const d = Math.hypot(sim.x - anc.x, sim.y - anc.y);
          if (d < minDist) minDist = d;
        }
        if (minDist > sightRadius && march?.targetEntityId !== r.id) continue;

        const visAlpha =
          march?.targetEntityId === r.id || selRoamRef.current === r.id
            ? 1
            : Math.max(0.28, Math.min(1, (sightRadius - minDist) / 0.12));
        const sc = toScreen(sim.x, sim.y);
        const pt = { x: sc.sx, y: sc.sy };
        hitList.push({ entity: r, x: pt.x, y: pt.y, normX: sim.x, normY: sim.y });

        ctx.save();
        ctx.globalAlpha = visAlpha;
        if (selRoamRef.current === r.id && !march) {
          const selPulse = 1 + Math.sin(t * 6.5) * 0.14;
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y - 1, 22 * selPulse, 0, Math.PI * 2);
          ctx.stroke();
        }
        const isCaravan = r.kind === 'caravan';
        const dir: 1 | -1 = sim.dir;
        if (isCaravan) {
          const isEnemyCaravan = r.faction === 'enemy';
          // Pulsing beacon: crimson-purple for Enemy Supply Caravans, golden Silk Road for Neutral Traders!
          const pulse = 0.5 + 0.5 * Math.sin(t * 4.2 + pt.x);
          const halo = ctx.createRadialGradient(pt.x, pt.y - 2, 4, pt.x, pt.y - 2, 26 + pulse * 6);
          if (isEnemyCaravan) {
            halo.addColorStop(0, 'rgba(220, 38, 38, 0.52)');
            halo.addColorStop(0.55, 'rgba(124, 58, 237, 0.22)');
            halo.addColorStop(1, 'rgba(124, 58, 237, 0)');
          } else {
            halo.addColorStop(0, 'rgba(251, 191, 36, 0.5)');
            halo.addColorStop(0.55, 'rgba(245, 158, 11, 0.2)');
            halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
          }
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y - 2, 26 + pulse * 6, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = isEnemyCaravan
            ? `rgba(248, 113, 113, ${0.48 + pulse * 0.4})`
            : `rgba(253, 224, 71, ${0.4 + pulse * 0.4})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y - 2, 18 + pulse * 4, 0, Math.PI * 2);
          ctx.stroke();

          // Ground shadow under both camel & merchant guide
          ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y + 9, 20, 5, 0, 0, Math.PI * 2);
          ctx.fill();

          // Animated Silk Road Camel + Walking Merchant Guide ("deve ve adam")!
          const stride = Math.sin(t * 7.5 + pt.x);
          const bob = Math.abs(Math.cos(t * 7.5 + pt.x)) * 1.1;

          ctx.save();
          ctx.translate(pt.x, pt.y + 1);
          ctx.scale(dir, 1);

          // --- 1. ANATOLIAN CAMEL (back-left to center) ---
          const cx = -7;
          const cy = -bob * 0.6;

          // Back legs (darker sand)
          ctx.strokeStyle = '#925d2b';
          ctx.lineWidth = 2.1;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx - 5, cy + 1);
          ctx.lineTo(cx - 6 - stride * 2.5, cy + 8);
          ctx.moveTo(cx + 4, cy + 1);
          ctx.lineTo(cx + 3 + stride * 2.5, cy + 8);
          ctx.stroke();

          // Front legs (warm camel sand)
          ctx.strokeStyle = '#d49a5a';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(cx - 3.5, cy + 1);
          ctx.lineTo(cx - 3 + stride * 2.5, cy + 8);
          ctx.moveTo(cx + 5.5, cy + 1);
          ctx.lineTo(cx + 6 - stride * 2.5, cy + 8);
          ctx.stroke();

          // Tail
          ctx.strokeStyle = '#8a5526';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(cx - 7.5, cy - 2);
          ctx.lineTo(cx - 10.5, cy + 2 + stride * 0.8);
          ctx.stroke();

          // Camel torso & arched hump
          ctx.fillStyle = '#d99b52';
          ctx.strokeStyle = '#6b3e17';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(cx + 0.5, cy - 2.5, 8.2, 4.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Tall hump
          ctx.beginPath();
          ctx.arc(cx - 0.5, cy - 6.8, 4.4, Math.PI, 0);
          ctx.fill();
          ctx.stroke();

          // Saddlebag: dark crimson-iron war crates for Enemy Supply Caravans vs Seljuk turquoise kilim for Neutral Traders!
          ctx.fillStyle = isEnemyCaravan ? '#7f1d1d' : '#0f766e';
          ctx.strokeStyle = isEnemyCaravan ? '#f87171' : '#fbbf24';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.roundRect(cx - 4.8, cy - 9.2, 8.8, 7.6, 2.5);
          ctx.fill();
          ctx.stroke();
          // Crest / diamond pattern on saddlebag
          ctx.fillStyle = isEnemyCaravan ? '#fca5a5' : '#fde047';
          ctx.beginPath();
          ctx.moveTo(cx - 0.4, cy - 7.4);
          ctx.lineTo(cx + 1.8, cy - 5.4);
          ctx.lineTo(cx - 0.4, cy - 3.4);
          ctx.lineTo(cx - 2.6, cy - 5.4);
          ctx.closePath();
          ctx.fill();
          if (isEnemyCaravan) {
            // Small fluttering enemy military supply pennant
            const fl = Math.sin(t * 7 + pt.x) * 1.4;
            ctx.strokeStyle = '#d4d4d8';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(cx - 1.2, cy - 9.2);
            ctx.lineTo(cx - 1.2, cy - 17.5);
            ctx.stroke();
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.moveTo(cx - 1.2, cy - 17.5);
            ctx.lineTo(cx - 7.8, cy - 15.2 + fl);
            ctx.lineTo(cx - 1.2, cy - 12.8);
            ctx.closePath();
            ctx.fill();
          }

          // Graceful curved camel neck & head facing forward (+x)
          ctx.strokeStyle = '#d99b52';
          ctx.lineWidth = 3.4;
          ctx.beginPath();
          ctx.moveTo(cx + 6.5, cy - 3.5);
          ctx.quadraticCurveTo(cx + 10, cy - 10.5, cx + 12.2, cy - 12);
          ctx.stroke();
          // Camel head & snout
          ctx.fillStyle = '#e2aa63';
          ctx.strokeStyle = '#6b3e17';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.ellipse(cx + 13.6, cy - 12.3, 3.3, 2.1, -0.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Little ear + eye
          ctx.fillStyle = '#3b2110';
          ctx.beginPath();
          ctx.arc(cx + 14.2, cy - 12.6, 0.7, 0, Math.PI * 2);
          ctx.fill();

          // --- 2. REINS / LEASH CONNECTING CAMEL TO MERCHANT GUIDE ---
          const mx = 12.5;
          const my = -bob;
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(cx + 15, cy - 11.4);
          ctx.quadraticCurveTo(cx + 18, cy - 5.5, mx - 2.5, my - 4.2);
          ctx.stroke();

          // --- 3. WALKING CARAVAN MERCHANT MAN (leading the camel!) ---
          // Walking legs
          ctx.strokeStyle = '#3b2416';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(mx - 1, my + 2);
          ctx.lineTo(mx - 1.5 - stride * 2.6, my + 8);
          ctx.moveTo(mx + 1, my + 2);
          ctx.lineTo(mx + 1.5 + stride * 2.6, my + 8);
          ctx.stroke();

          // Guide robe: dark iron-crimson escort for Enemy Caravan vs warm amber-crimson merchant kaftan
          ctx.fillStyle = isEnemyCaravan ? '#3f1d2e' : '#9a3412';
          ctx.strokeStyle = isEnemyCaravan ? '#f87171' : '#fde047';
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.moveTo(mx - 3.6, my + 3);
          ctx.lineTo(mx - 2.6, my - 6.5);
          ctx.lineTo(mx + 2.6, my - 6.5);
          ctx.lineTo(mx + 3.8, my + 3);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Waist sash
          ctx.fillStyle = isEnemyCaravan ? '#dc2626' : '#14b8a6';
          ctx.fillRect(mx - 3, my - 2, 6, 1.8);

          // Walking staff / escort spear in front hand
          ctx.strokeStyle = isEnemyCaravan ? '#cbd5e1' : '#78350f';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(mx + 3.4, my - 7.5);
          ctx.lineTo(mx + 5.2, my + 8);
          ctx.stroke();

          // Head & warm skin
          ctx.fillStyle = '#f3cfa4';
          ctx.beginPath();
          ctx.arc(mx, my - 8.6, 2.7, 0, Math.PI * 2);
          ctx.fill();

          // Helmet for enemy escort vs white-and-gold turban for neutral merchant
          ctx.fillStyle = isEnemyCaravan ? '#52525b' : '#fffbeb';
          ctx.strokeStyle = isEnemyCaravan ? '#ef4444' : '#d97706';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.ellipse(mx, my - 10.6, 3.6, 2.3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.restore();

          // Crisp readable badge below caravan
          const cTag = isEnemyCaravan ? `🏴 İkmal ${r.power}` : '🐪 Kervan';
          ctx.font = '800 10px Inter, sans-serif';
          const cw = ctx.measureText(cTag).width + 14;
          ctx.fillStyle = isEnemyCaravan ? 'rgba(115, 22, 34, 0.95)' : 'rgba(13, 62, 61, 0.95)';
          ctx.beginPath();
          ctx.roundRect(pt.x - cw / 2, pt.y + 12, cw, 16, 6);
          ctx.fill();
          ctx.strokeStyle = isEnemyCaravan ? '#f87171' : '#fbbf24';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = isEnemyCaravan ? '#fee2e2' : '#fef3c7';
          ctx.textAlign = 'center';
          ctx.fillText(cTag, pt.x, pt.y + 23.5);
        } else if (r.faction === 'ally') {
          // Friendly / Allied Patrol in vibrant emerald-green or allied tribe banner colors!
          const allyColor = r.tribeId ? st.tribes[r.tribeId]?.bannerColor || '#059669' : '#15803d';
          ctx.fillStyle = 'rgba(34, 197, 94, 0.22)';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y - 2, 16 + Math.sin(t * 4) * 2.2, 0, Math.PI * 2);
          ctx.fill();
          drawAnimatedWarrior(ctx, {
            x: pt.x,
            y: pt.y + 2,
            scale: 0.78,
            facing: dir,
            mounted: true,
            isEnemy: false,
            primaryColor: allyColor,
            trimColor: '#fde047',
            walkPhase: worldPaused ? 0 : t * (isPlayerMoving ? 14 : 7),
            bannerPhase: t * 2.4,
            attackSwing: 0,
            hitFlash: 0,
            hasBanner: true,
          });
          const aTag = `🛡️ ${r.power}`;
          ctx.font = '800 9.5px Inter, sans-serif';
          const tw = ctx.measureText(aTag).width + 12;
          ctx.fillStyle = 'rgba(6, 78, 59, 0.94)';
          ctx.beginPath();
          ctx.roundRect(pt.x - tw / 2, pt.y + 8, tw, 15, 6);
          ctx.fill();
          ctx.strokeStyle = '#4ade80';
          ctx.lineWidth = 1.35;
          ctx.stroke();
          ctx.fillStyle = '#dcfce7';
          ctx.textAlign = 'center';
          ctx.fillText(aTag, pt.x, pt.y + 18.5);
        } else {
          const fv = getEnemyFactionVisuals(r.name);
          const isChasing = sim.behavior === 'chase';
          const isFleeing = sim.behavior === 'flee';
          if (r.isElite || fv.faction === 'mongol' || isChasing) {
            ctx.fillStyle = isChasing ? 'rgba(239, 68, 68, 0.32)' : fv.aura;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y - 2, 18 + Math.sin(t * (isChasing ? 9 : 4.5)) * 3, 0, Math.PI * 2);
            ctx.fill();
          }
          drawAnimatedWarrior(ctx, {
            x: pt.x,
            y: pt.y + 2,
            scale: r.isElite ? 0.86 : 0.76,
            facing: dir,
            mounted: true,
            isEnemy: true,
            primaryColor: fv.primary,
            trimColor: fv.trim,
            walkPhase: worldPaused ? 0 : t * (isPlayerMoving ? 15 : isChasing || isFleeing ? 11 : 6.5),
            bannerPhase: t * 2.4,
            attackSwing: 0,
            hitFlash: 0,
            hasBanner: Boolean(r.isElite) || fv.faction === 'byzantine' || fv.faction === 'mongol',
          });
          const tag = isChasing
            ? `⚔️ ${r.power} !`
            : isFleeing
              ? `💨 ${r.power}`
              : `${fv.icon} ${r.power}`;
          ctx.font = '800 9.5px Inter, sans-serif';
          const tw = ctx.measureText(tag).width + 12;
          ctx.fillStyle = isChasing ? 'rgba(153, 27, 27, 0.96)' : isFleeing ? 'rgba(30, 41, 59, 0.9)' : fv.badgeBg;
          ctx.beginPath();
          ctx.roundRect(pt.x - tw / 2, pt.y + 8, tw, 15, 6);
          ctx.fill();
          ctx.strokeStyle = isChasing ? '#fde047' : isFleeing ? '#94a3b8' : fv.badgeBorder;
          ctx.lineWidth = r.isElite || isChasing ? 1.5 : 1.2;
          ctx.stroke();
          ctx.fillStyle = isFleeing ? '#e2e8f0' : fv.badgeText;
          ctx.textAlign = 'center';
          ctx.fillText(tag, pt.x, pt.y + 18.5);
        }
        ctx.restore();
      }
      roamingHitsRef.current = hitList;

      // Live climate atmosphere (rain, snowstorm, fog, heat, night!)
      drawClimateAtmosphere(ctx, w, h, t, st.season, st.timeOfDay, st.weather);

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const handleTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeMarch) return; // Don't interrupt active march
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const w = rect.width;
    const h = rect.height;

    if (mapView === 'anatolia') {
      const topOffset = h * (state.pipMode ? 0.24 : 0.14);
      let best: RegionId | null = null;
      let bestD = 58;
      for (const r of REGIONS) {
        const sx = r.x * w;
        const sy = topOffset + r.y * h * 0.76;
        const d = Math.hypot(cx - sx, cy - sy);
        if (d < bestD) {
          bestD = d;
          best = r.id;
        }
      }
      if (best) onSelectRegion(best);
      return;
    }

    const mapTop = Math.round(h * (state.pipMode ? 0.30 : 0.21));
    const mapHeight = h - mapTop - 22;
    const regionNodes = state.nodes.filter((n) => n.regionId === state.activeRegionId);

    let closest: MapNode | null = null;
    let bestDist = 42;
    for (const n of regionNodes) {
      const sx = n.x * (w - 48) + 24;
      const sy = mapTop + n.y * mapHeight;
      const d = Math.hypot(cx - sx, cy - sy);
      if (d < bestDist) {
        bestDist = d;
        closest = n;
      }
    }
    if (closest) {
      onSelectNode(closest);
      return;
    }

    // Check tap on dynamic roaming Merchant Caravan or Bandit Patrol!
    if (onTapRoaming) {
      for (const hit of roamingHitsRef.current) {
        if (Math.hypot(cx - hit.x, cy - hit.y) < 32) {
          onTapRoaming(hit.entity, hit.normX, hit.normY);
          return;
        }
      }
    }
  };

  return <canvas ref={canvasRef} onClick={handleTap} className="world-canvas" />;
};
