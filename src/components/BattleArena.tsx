import React, { useEffect, useRef, useState } from 'react';
import { BattleFormation, GameState, MapNode, TribeId } from '../types/game';
import { computeQuickSquadPower } from '../engine/gameLogic';
import { SCENE_ASSETS, SOLDIER_ROLES, TIME_INFO, WEATHER_INFO } from '../data/worldData';
import { drawAnimatedWarrior } from '../engine/warriorRenderer';
import { drawClimateAtmosphere } from '../engine/weatherRenderer';
import { sound } from '../engine/sound';
import { Pause, Play, Shield, Swords, Flag, Wind, Flame } from 'lucide-react';

interface BattleArenaProps {
  state: GameState;
  node: MapNode;
  onFinish: (
    outcome: 'victory' | 'defeat' | 'retreat',
    allyTribeId: TribeId | null,
    playerHpRemainingRatio: number
  ) => void;
}

type LiveStance = 'hilal' | 'kalkan' | 'hucum' | 'ricat_vur';
type EnemyStance = 'duzen' | 'hucum' | 'kalkan';

interface Fighter {
  id: number;
  side: 'player' | 'ally' | 'enemy';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  ranged: boolean;
  mounted: boolean;
  isHero: boolean;
  color: string;
  cooldown: number;
  walkPhase: number;
  attackSwing: number;
  hitFlash: number;
  hasBanner: boolean;
}

interface Projectile {
  x: number;
  y: number;
  tx: number;
  ty: number;
  progress: number;
  side: 'player' | 'enemy';
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

const FORMATIONS: {
  id: BattleFormation;
  name: string;
  desc: string;
  bonus: string;
  initialStance: LiveStance;
}[] = [
  {
    id: 'hilal',
    name: 'Hilal (Turan)',
    desc: 'Okçu ve akıncılarla düşmanı sarıp yıpratır.',
    bonus: '+%15 Saldırı & Hızlı KP',
    initialStance: 'hilal',
  },
  {
    id: 'kalkan',
    name: 'Kalkan Duvarı',
    desc: 'Sıkı savunma hattı; kayıpları azaltır.',
    bonus: '-%22 Alınan Hasar',
    initialStance: 'kalkan',
  },
  {
    id: 'hucum',
    name: 'Yıldırım Hücumu',
    desc: 'Sert ilk taarruzla düşman düzenini kırar.',
    bonus: '+%22 İlk Taarruz',
    initialStance: 'hucum',
  },
  {
    id: 'pusu',
    name: 'Arazi Pususu',
    desc: 'Orman ve dağda ilk vuruş avantajı verir.',
    bonus: 'Orman/Dağ +%28 Güç',
    initialStance: 'ricat_vur',
  },
];

const LIVE_STANCES: {
  id: LiveStance;
  icon: string;
  label: string;
  tip: string;
}[] = [
  { id: 'hilal', icon: '🌙', label: 'Hilal', tip: 'Okçular mesafe korur, hızlı KP dolumu (+%18 ok)' },
  { id: 'kalkan', icon: '🛡', label: 'Kalkan', tip: 'Sıkı savunma hattı (-%35 alınan hasar, hücumu kırar!)' },
  { id: 'hucum', icon: '⚔️', label: 'Hücum', tip: 'Tam ileri taarruz (+%32 yakın saldırı, hız artar!)' },
  { id: 'ricat_vur', icon: '🐎', label: 'Sahte Ricat', tip: 'Çekilip okla yıprat (+%25 karşı vuruş, kalkanı bozar!)' },
];

export const BattleArena: React.FC<BattleArenaProps> = ({ state, node, onFinish }) => {
  const [phase, setPhase] = useState<'prep' | 'live'>('prep');
  const [formation, setFormation] = useState<BattleFormation>('hilal');
  const [selectedAlly, setSelectedAlly] = useState<TribeId | null>(null);
  const [paused, setPaused] = useState(false);

  // Live dynamic battle HUD
  const [liveStance, setLiveStance] = useState<LiveStance>('hilal');
  const [stanceCd, setStanceCd] = useState(0);
  const [enemyStance, setEnemyStance] = useState<EnemyStance>('duzen');
  const [kp, setKp] = useState(4);
  const [playerPct, setPlayerPct] = useState(100);
  const [enemyPct, setEnemyPct] = useState(100);
  const [bannerMsg, setBannerMsg] = useState<string>('Ana taktik planınla çatışma başladı! Duruma göre taktik değiştirebilirsin.');
  const [shieldActive, setShieldActive] = useState(0);
  const [rageActive, setRageActive] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const fightersRef = useRef<Fighter[]>([]);
  const arrowsRef = useRef<Projectile[]>([]);
  const sparksRef = useRef<Spark[]>([]);
  const floatsRef = useRef<FloatingText[]>([]);

  const kpRef = useRef(4);
  const stanceRef = useRef<LiveStance>('hilal');
  const stanceCdRef = useRef(0);
  const enemyStanceRef = useRef<EnemyStance>('duzen');
  const enemyShiftTimerRef = useRef(5.5);
  const shieldRef = useRef(0);
  const rageRef = useRef(0);
  const shakeRef = useRef(0);
  const pausedRef = useRef(false);
  const endedRef = useRef(false);
  const initMaxPlayerHpRef = useRef(1);
  const initMaxEnemyHpRef = useRef(1);

  pausedRef.current = paused;

  useEffect(() => {
    const img = new Image();
    img.src = node.terrain === 'kale' ? SCENE_ASSETS.battleFortress : SCENE_ASSETS.battleSteppe;
    img.onload = () => {
      bgImgRef.current = img;
    };
  }, [node.terrain]);

  const availableAllies = (Object.keys(state.tribes) as TribeId[])
    .map((id) => state.tribes[id])
    .filter((t) => t.relation >= 60 && t.allyCooldownDays === 0);

  const squadPower = computeQuickSquadPower(state);
  const allyBonus = selectedAlly ? state.tribes[selectedAlly].allyBonusPower : 0;
  const totalPlayerPower = squadPower + allyBonus;
  const enemyPower = node.enemyPower || 48;

  const spawnSparks = (nx: number, ny: number, color: string, count = 7) => {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.04 + Math.random() * 0.1;
      sparksRef.current.push({
        x: nx,
        y: ny,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.04,
        life: 0.35 + Math.random() * 0.25,
        color,
        size: 1.8 + Math.random() * 2,
      });
    }
  };

  const switchLiveStance = (newStance: LiveStance) => {
    if (endedRef.current || paused || stanceCdRef.current > 0 || stanceRef.current === newStance) return;
    sound.playHorn();
    stanceRef.current = newStance;
    stanceCdRef.current = 3.5;
    setLiveStance(newStance);
    setStanceCd(3.5);
    const meta = LIVE_STANCES.find((s) => s.id === newStance)!;
    setBannerMsg(`TAKTİK DEĞİŞTİ: ${meta.icon} ${meta.label} — ${meta.tip}`);
  };

  const weatherDef = WEATHER_INFO[state.weather || 'acik'];
  const timeDef = TIME_INFO[state.timeOfDay || 'ogle'];

  const startBattle = () => {
    sound.playHorn();
    const formSpec = FORMATIONS.find((f) => f.id === formation) || FORMATIONS[0];
    stanceRef.current = formSpec.initialStance;
    setLiveStance(formSpec.initialStance);
    stanceCdRef.current = 0;
    setStanceCd(0);
    enemyStanceRef.current = 'duzen';
    setEnemyStance('duzen');
    enemyShiftTimerRef.current = 5.5;

    const smithAtk =
      (state.buildings.demirci === 1 ? 3 : state.buildings.demirci === 2 ? 6 : state.buildings.demirci >= 3 ? 10 : 0) +
      (state.companions?.includes('turgut') ? 3 : 0);
    const eqAtk =
      (state.equipped.weapon?.atkBonus || 0) +
      (state.equipped.armor?.atkBonus || 0) +
      (state.equipped.helmet?.atkBonus || 0) +
      (state.equipped.mount?.atkBonus || 0);
    const eqDef =
      (state.equipped.weapon?.defBonus || 0) +
      (state.equipped.armor?.defBonus || 0) +
      (state.equipped.helmet?.defBonus || 0) +
      (state.equipped.mount?.defBonus || 0);

    const terrainPusu =
      formation === 'pusu' && (node.terrain === 'orman' || node.terrain === 'dag')
        ? 1.28 + weatherDef.ambushBonus + timeDef.ambushBonus
        : 1.0 + (formation === 'pusu' ? weatherDef.ambushBonus + timeDef.ambushBonus : 0);
    const formAtkMult =
      (formation === 'hilal' ? 1.12 : formation === 'hucum' ? 1.18 : 1.0) * terrainPusu;
    const formHpMult = formation === 'kalkan' ? 1.2 : 1.0;
    const moraleMult = 0.85 + (state.moral / 100) * 0.3;

    const list: Fighter[] = [];
    let nextId = 1;

    const activeSoldiers = state.soldiers.filter((s) => s.woundedDays === 0 || s.isHero);
    activeSoldiers.forEach((s, idx) => {
      const roleDef = SOLDIER_ROLES[s.role];
      const maxHp = Math.round((s.hp + (s.isHero ? eqDef * 3 : 0)) * formHpMult);
      const atk = Math.round((s.atk + smithAtk + (s.isHero ? eqAtk : 0)) * formAtkMult * moraleMult);
      list.push({
        id: nextId++,
        side: 'player',
        x: roleDef.isRanged ? 0.12 + (idx % 2) * 0.05 : 0.22 + (idx % 2) * 0.05,
        y: 0.22 + ((idx + 0.5) / Math.max(1, activeSoldiers.length)) * 0.62,
        hp: maxHp,
        maxHp,
        atk,
        ranged: !!roleDef.isRanged,
        mounted: !!roleDef.isMounted,
        isHero: !!s.isHero,
        color: s.isHero ? '#b91c1c' : roleDef.isRanged ? '#047857' : '#991b1b',
        cooldown: Math.random() * 0.4,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: !!s.isHero,
      });
    });

    if (selectedAlly) {
      const tr = state.tribes[selectedAlly];
      for (let i = 0; i < 4; i++) {
        list.push({
          id: nextId++,
          side: 'ally',
          x: 0.16 + (i % 2) * 0.05,
          y: 0.2 + ((i + 0.5) / 4) * 0.64,
          hp: 98,
          maxHp: 98,
          atk: Math.round(tr.allyBonusPower / 3.4),
          ranged: selectedAlly === 'yaylaci',
          mounted: selectedAlly === 'bozok',
          isHero: false,
          color: tr.bannerColor,
          cooldown: Math.random() * 0.4,
          walkPhase: Math.random() * 6,
          attackSwing: 0,
          hitFlash: 0,
          hasBanner: i === 0,
        });
      }
    }

    const eCount = node.enemyCount || Math.max(3, Math.round(enemyPower / 18));
    const perUnitHp = Math.round(64 + enemyPower * 0.45);
    const perUnitAtk = Math.max(7, Math.round((enemyPower * 1.06) / eCount));
    for (let i = 0; i < eCount; i++) {
      const isRanged = i >= eCount - Math.floor(eCount / 3);
      list.push({
        id: nextId++,
        side: 'enemy',
        x: isRanged ? 0.85 - (i % 2) * 0.04 : 0.76 - (i % 2) * 0.04,
        y: 0.2 + ((i + 0.5) / eCount) * 0.64,
        hp: perUnitHp,
        maxHp: perUnitHp,
        atk: perUnitAtk,
        ranged: isRanged,
        mounted: node.type === 'mongol' || (node.type === 'fortress' && i < 2),
        isHero: false,
        color: node.type === 'mongol' ? '#374151' : node.type === 'fortress' ? '#5b21b6' : '#7f1d1d',
        cooldown: Math.random() * 0.4,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: i === 0,
      });
    }

    fightersRef.current = list;
    arrowsRef.current = [];
    sparksRef.current = [];
    floatsRef.current = [];
    initMaxPlayerHpRef.current = list.filter((f) => f.side !== 'enemy').reduce((acc, f) => acc + f.maxHp, 0);
    initMaxEnemyHpRef.current = list.filter((f) => f.side === 'enemy').reduce((acc, f) => acc + f.maxHp, 0);

    kpRef.current = 4;
    setKp(4);
    shieldRef.current = 0;
    rageRef.current = 0;
    shakeRef.current = 0;
    endedRef.current = false;
    setPhase('live');
  };

  const castOrder = (order: 'arrows' | 'shield' | 'flank' | 'roar' | 'retreat') => {
    if (endedRef.current) return;
    if (order === 'retreat') {
      endedRef.current = true;
      sound.playDefeat();
      onFinish('retreat', selectedAlly, playerPct / 100);
      return;
    }

    const costs = { arrows: 3, shield: 3, flank: 4, roar: 4 };
    const cost = costs[order];
    if (kpRef.current < cost) return;
    kpRef.current -= cost;
    setKp(kpRef.current);

    const enemies = fightersRef.current.filter((f) => f.side === 'enemy' && f.hp > 0);

    if (order === 'arrows') {
      sound.playBow();
      shakeRef.current = 0.25;
      setBannerMsg('OK YAĞMURU! Gökyüzü oklarla karardı!');
      enemies.forEach((e) => {
        const dmg = 22 + state.buildings.demirci * 4 + (state.companions?.includes('gokce') ? 10 : 0);
        e.hp = Math.max(0, e.hp - dmg);
        e.hitFlash = 0.35;
        for (let k = 0; k < 2; k++) {
          arrowsRef.current.push({
            x: 0.04,
            y: 0.15 + Math.random() * 0.65,
            tx: e.x + (Math.random() - 0.5) * 0.03,
            ty: e.y + (Math.random() - 0.5) * 0.03,
            progress: Math.random() * 0.15,
            side: 'player',
          });
        }
        spawnSparks(e.x, e.y, '#fde047', 6);
        floatsRef.current.push({ x: e.x, y: e.y - 0.06, text: `-${dmg}`, color: '#fde047', life: 0.9 });
      });
    } else if (order === 'shield') {
      sound.playShieldBlock();
      shieldRef.current = 5.0;
      setShieldActive(5.0);
      setBannerMsg('KALKAN KALDIR! Birliğin 5 sn yüksek koruma altında.');
    } else if (order === 'flank') {
      sound.playSword();
      shakeRef.current = 0.35;
      setBannerMsg('KANATTAN KUŞATMA! Düşman safları yarıldı!');
      const targets = enemies.slice(0, Math.max(2, Math.ceil(enemies.length / 2)));
      targets.forEach((e) => {
        const dmg = 36 + state.buildings.demirci * 5;
        e.hp = Math.max(0, e.hp - dmg);
        e.hitFlash = 0.45;
        e.cooldown += 1.0;
        spawnSparks(e.x, e.y, '#fb923c', 10);
        floatsRef.current.push({ x: e.x, y: e.y - 0.07, text: `-${dmg}!`, color: '#fb923c', life: 1.0 });
      });
    } else if (order === 'roar') {
      sound.playHorn();
      shakeRef.current = 0.22;
      rageRef.current = 6.0;
      setRageActive(6.0);
      setBannerMsg('BÖRÜ NARASI! Alplerin coştu, saldırı hızı arttı!');
      fightersRef.current
        .filter((f) => f.side !== 'enemy' && f.hp > 0)
        .forEach((f) => {
          f.hp = Math.min(f.maxHp, f.hp + 14);
          spawnSparks(f.x, f.y, '#4ade80', 5);
          floatsRef.current.push({ x: f.x, y: f.y - 0.07, text: '+14', color: '#4ade80', life: 0.85 });
        });
    }
  };

  useEffect(() => {
    if (phase !== 'live') return;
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

    let last = performance.now();
    let hudTimer = 0;
    let raf = 0;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;

      if (!pausedRef.current && !endedRef.current) {
        const curStance = stanceRef.current;
        const turgutKpBoost = state.companions?.includes('turgut') ? 1.12 : 1.0;
        const kpRate = (curStance === 'hilal' ? 1.25 : 0.92) * turgutKpBoost;
        kpRef.current = Math.min(10, kpRef.current + dt * kpRate);
        stanceCdRef.current = Math.max(0, stanceCdRef.current - dt);
        shieldRef.current = Math.max(0, shieldRef.current - dt);
        rageRef.current = Math.max(0, rageRef.current - dt);
        shakeRef.current = Math.max(0, shakeRef.current - dt);

        // Dynamic Enemy Tactical Shifts every ~6.5 seconds!
        enemyShiftTimerRef.current -= dt;
        if (enemyShiftTimerRef.current <= 0) {
          enemyShiftTimerRef.current = 6.5;
          const opts: EnemyStance[] = ['hucum', 'kalkan', 'duzen'];
          const nextE = opts[Math.floor(Math.random() * opts.length)];
          enemyStanceRef.current = nextE;
          setEnemyStance(nextE);
          if (nextE === 'hucum') {
            setBannerMsg('⚠️ Düşman HÜCUMA kalktı! 🛡 Kalkan taktiğiyle karşıla!');
          } else if (nextE === 'kalkan') {
            setBannerMsg('⚠️ Düşman KALKAN DUVARI kurdu! 🐎 Sahte Ricat veya 🌙 Hilal ile kır!');
          } else {
            setBannerMsg('Düşman yeniden saflarını topluyor — ⚔️ Hücum fırsatı!');
          }
        }

        const aliveFriendly = fightersRef.current.filter((f) => f.side !== 'enemy' && f.hp > 0);
        const aliveEnemy = fightersRef.current.filter((f) => f.side === 'enemy' && f.hp > 0);

        for (const f of fightersRef.current) {
          if (f.hp <= 0) continue;
          f.hitFlash = Math.max(0, f.hitFlash - dt * 2.5);
          f.attackSwing = Math.max(0, f.attackSwing - dt * 3.2);

          const isFriendly = f.side !== 'enemy';
          const atkSpeedBoost =
            isFriendly && (rageRef.current > 0 || curStance === 'hucum') ? 1.38 : 1;
          f.cooldown = Math.max(0, f.cooldown - dt * atkSpeedBoost);

          const foes = isFriendly ? aliveEnemy : aliveFriendly;
          if (foes.length === 0) continue;

          let nearest = foes[0];
          let bestD = Infinity;
          for (const foe of foes) {
            const d = Math.hypot(foe.x - f.x, foe.y - f.y);
            if (d < bestD) {
              bestD = d;
              nearest = foe;
            }
          }

          // Dynamic physical positioning based on live player stance!
          const range = f.ranged ? 0.36 : 0.085;
          if (isFriendly && curStance === 'ricat_vur' && bestD < 0.24 && f.x > 0.14) {
            // Pull back tactically while kiting!
            f.x -= dt * (f.mounted ? 0.12 : 0.07);
            f.walkPhase += dt * 12;
          } else if (isFriendly && curStance === 'kalkan' && !f.ranged && f.x > 0.42 && bestD > range) {
            // Hold disciplined defensive line near center-left
            f.walkPhase += dt * 2;
          } else if (bestD > range) {
            const stanceSpeed =
              isFriendly && curStance === 'hucum'
                ? 1.35
                : !isFriendly && enemyStanceRef.current === 'hucum'
                  ? 1.25
                  : 1.0;
            const weatherSpeed = f.mounted ? weatherDef.mountedSpeedMult : state.weather === 'tipi' ? 0.8 : 1.0;
            const speed = (f.mounted ? 0.13 : 0.08) * stanceSpeed * weatherSpeed * dt;
            f.x += ((nearest.x - f.x) / bestD) * speed;
            f.y += ((nearest.y - f.y) / bestD) * speed;
            f.walkPhase += dt * (f.mounted ? 14 : 10);
            if (f.mounted && Math.random() < 0.18) {
              sparksRef.current.push({
                x: f.x - (f.side === 'enemy' ? -0.02 : 0.02),
                y: f.y + 0.02,
                vx: (Math.random() - 0.5) * 0.02,
                vy: -0.015,
                life: 0.35,
                color: 'rgba(215, 195, 155, 0.5)',
                size: 3.5,
              });
            }
          }

          // Attack when in range (or during Sahte Ricat for ranged/mounted)
          const canAttackNow =
            bestD <= range || (isFriendly && curStance === 'ricat_vur' && (f.ranged || f.mounted) && bestD < 0.42);

          if (canAttackNow && f.cooldown <= 0) {
            f.cooldown = f.ranged ? 1.3 : 0.95;
            f.attackSwing = 1.0;
            let dmg = Math.round(f.atk * (0.85 + Math.random() * 0.3));
            // Real Climate & Weather Combat Effects (wet bowstrings in rain, snow penalties, clear-sky bonus!)
            if (f.ranged) dmg = Math.round(dmg * weatherDef.rangedAtkMult);
            else dmg = Math.round(dmg * weatherDef.meleeAtkMult);

            // Apply Live Player Stance + Enemy Counter Matchups!
            if (isFriendly) {
              if (f.ranged && state.companions?.includes('gokce')) dmg = Math.round(dmg * 1.22);
              if (curStance === 'hucum' && !f.ranged) dmg = Math.round(dmg * 1.32);
              if (curStance === 'hilal' && f.ranged) dmg = Math.round(dmg * 1.18);
              if (curStance === 'ricat_vur') dmg = Math.round(dmg * 1.24);
              if (rageRef.current > 0) dmg = Math.round(dmg * 1.22);

              // Countering enemy's stance!
              if (enemyStanceRef.current === 'kalkan') {
                dmg = Math.round(dmg * (curStance === 'ricat_vur' || curStance === 'hilal' ? 1.18 : 0.72));
              }
            } else {
              if (enemyStanceRef.current === 'hucum') dmg = Math.round(dmg * 1.22);
              if (curStance === 'kalkan') dmg = Math.round(dmg * 0.65);
              if (curStance === 'hucum') dmg = Math.round(dmg * 1.15);
              if (shieldRef.current > 0) dmg = Math.round(dmg * 0.5);
            }

            nearest.hp = Math.max(0, nearest.hp - dmg);
            nearest.hitFlash = 0.7;

            if (f.ranged) {
              arrowsRef.current.push({
                x: f.x,
                y: f.y - 0.03,
                tx: nearest.x,
                ty: nearest.y - 0.02,
                progress: 0,
                side: isFriendly ? 'player' : 'enemy',
              });
            } else {
              spawnSparks(nearest.x, nearest.y - 0.03, '#fef08a', 5);
              if (Math.random() < 0.3) sound.playSword();
            }

            if (Math.random() < 0.5) {
              floatsRef.current.push({
                x: nearest.x,
                y: nearest.y - 0.08,
                text: `-${dmg}`,
                color: isFriendly ? '#fef08a' : '#f87171',
                life: 0.75,
              });
            }
          }
        }

        arrowsRef.current = arrowsRef.current.filter((a) => {
          a.progress += dt * 2.9;
          return a.progress < 1;
        });
        sparksRef.current = sparksRef.current.filter((sp) => {
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.life -= dt;
          return sp.life > 0;
        });
        floatsRef.current = floatsRef.current.filter((ft) => {
          ft.y -= dt * 0.08;
          ft.life -= dt;
          return ft.life > 0;
        });

        const pHp = aliveFriendly.reduce((s, f) => s + f.hp, 0);
        const eHp = aliveEnemy.reduce((s, f) => s + f.hp, 0);
        const pRatio = pHp / Math.max(1, initMaxPlayerHpRef.current);
        const eRatio = eHp / Math.max(1, initMaxEnemyHpRef.current);

        hudTimer += dt;
        if (hudTimer > 0.1) {
          hudTimer = 0;
          setKp(kpRef.current);
          setStanceCd(stanceCdRef.current);
          setPlayerPct(Math.round(pRatio * 100));
          setEnemyPct(Math.round(eRatio * 100));
          setShieldActive(shieldRef.current);
          setRageActive(rageRef.current);
        }

        if (aliveEnemy.length === 0) {
          endedRef.current = true;
          sound.playVictory();
          setTimeout(() => onFinish('victory', selectedAlly, pRatio), 600);
        } else if (aliveFriendly.length === 0) {
          endedRef.current = true;
          sound.playDefeat();
          setTimeout(() => onFinish('defeat', selectedAlly, 0), 600);
        }
      }

      // === RENDER BATTLEFIELD ===
      ctx.save();
      if (shakeRef.current > 0) {
        const mag = shakeRef.current * 14;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      const bg = bgImgRef.current;
      if (bg && bg.complete && bg.naturalWidth > 0) {
        const imgRatio = bg.naturalWidth / bg.naturalHeight;
        const viewRatio = w / h;
        let dw = w;
        let dh = h;
        let dx = 0;
        let dy = 0;
        if (viewRatio > imgRatio) {
          dw = w;
          dh = w / imgRatio;
          dy = (h - dh) * 0.5;
        } else {
          dh = h;
          dw = h * imgRatio;
          dx = (w - dw) * 0.5;
        }
        ctx.drawImage(bg, dx, dy, dw, dh);
      } else {
        ctx.fillStyle = '#3a3128';
        ctx.fillRect(0, 0, w, h);
      }

      if (state.timeOfDay === 'gece') {
        ctx.fillStyle = 'rgba(12, 22, 48, 0.44)';
        ctx.fillRect(0, 0, w, h);
      } else if (state.season === 'kis') {
        ctx.fillStyle = 'rgba(195, 220, 245, 0.2)';
        ctx.fillRect(0, 0, w, h);
      }

      const groundTop = h * 0.47;
      const groundH = h * 0.48;

      if (shieldRef.current > 0 || stanceRef.current === 'kalkan') {
        const g = ctx.createLinearGradient(0, groundTop, w * 0.55, groundTop);
        g.addColorStop(0, 'rgba(59, 130, 246, 0.22)');
        g.addColorStop(1, 'rgba(59, 130, 246, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, groundTop, w * 0.55, groundH + 30);
      }
      if (rageRef.current > 0 || stanceRef.current === 'hucum') {
        const g = ctx.createLinearGradient(0, groundTop, w * 0.55, groundTop);
        g.addColorStop(0, 'rgba(249, 115, 22, 0.2)');
        g.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, groundTop, w * 0.55, groundH + 30);
      }

      const sorted = [...fightersRef.current].sort((a, b) => a.y - b.y);
      for (const f of sorted) {
        if (f.hp <= 0) continue;
        const fx = f.x * w;
        const fy = groundTop + f.y * groundH;
        const depthScale = 0.85 + f.y * 0.34;

        drawAnimatedWarrior(ctx, {
          x: fx,
          y: fy,
          scale: depthScale,
          facing: f.side === 'enemy' ? -1 : 1,
          mounted: f.mounted,
          ranged: f.ranged,
          isHero: f.isHero,
          isEnemy: f.side === 'enemy',
          primaryColor: f.color,
          trimColor: f.side === 'enemy' ? '#cbd5e1' : '#fbbf24',
          walkPhase: f.walkPhase,
          attackSwing: f.attackSwing,
          hitFlash: f.hitFlash,
          hasBanner: f.hasBanner,
        });

        const bw = 24;
        const bhY = fy - (f.mounted ? 52 : 38) * depthScale;
        ctx.fillStyle = 'rgba(0,0,0,0.68)';
        ctx.fillRect(fx - bw / 2, bhY, bw, 3.5);
        ctx.fillStyle = f.side === 'enemy' ? '#ef4444' : f.side === 'ally' ? '#34d399' : '#facc15';
        ctx.fillRect(fx - bw / 2, bhY, bw * (f.hp / f.maxHp), 3.5);
      }

      for (const a of arrowsRef.current) {
        const ax = (a.x + (a.tx - a.x) * a.progress) * w;
        const arc = Math.sin(a.progress * Math.PI) * 52;
        const ay = groundTop + (a.y + (a.ty - a.y) * a.progress) * groundH - arc;
        const dx = (a.tx - a.x) * w;
        const dy = (a.ty - a.y) * groundH - Math.cos(a.progress * Math.PI) * 52 * Math.PI;
        const ang = Math.atan2(dy, dx);

        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.strokeStyle = a.side === 'player' ? '#fef08a' : '#fca5a5';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
        ctx.restore();
      }

      for (const sp of sparksRef.current) {
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = Math.max(0, Math.min(1, sp.life * 2.2));
        ctx.beginPath();
        ctx.arc(sp.x * w, groundTop + sp.y * groundH, sp.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (const ft of floatsRef.current) {
        const fx = ft.x * w;
        const fy = groundTop + ft.y * groundH;
        ctx.font = '800 13px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.globalAlpha = Math.min(1, ft.life * 1.4);
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillText(ft.text, fx + 1, fy + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, fx, fy);
        ctx.globalAlpha = 1;
      }

      // Live Rain, Snowstorm, Fog & Night Atmosphere on the Battlefield!
      drawClimateAtmosphere(ctx, w, h, now * 0.001, state.season, state.timeOfDay, state.weather);

      ctx.restore();
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, formation, selectedAlly, node, state.season, state.timeOfDay, onFinish]);

  if (phase === 'prep') {
    const ratio = totalPlayerPower / Math.max(1, enemyPower);
    const verdict =
      ratio >= 1.15
        ? { text: 'Üstünlük Sende', color: '#4ade80' }
        : ratio >= 0.88
          ? { text: 'Çetin Çarpışma', color: '#facc15' }
          : { text: 'Çok Riskli! Ağır Kayıp Olabilir', color: '#f87171' };

    return (
      <div className="modal-backdrop">
        <div className="sheet-card battle-prep">
          <div className="sheet-header">
            <div>
              <div className="eyebrow">ANA TAKTİK PLANI • {node.terrain.toUpperCase()}</div>
              <h2>{node.name}</h2>
            </div>
            <span className="pill-badge" style={{ borderColor: verdict.color, color: verdict.color }}>
              {verdict.text}
            </span>
          </div>

          <div className="versus-bar">
            <div className="vs-box player">
              <span>Senin Gücün</span>
              <strong>{totalPlayerPower}</strong>
              <small>{state.soldiers.filter((s) => s.woundedDays === 0 || s.isHero).length} hazır alp</small>
            </div>
            <div className="vs-mid">VS</div>
            <div className="vs-box enemy">
              <span>{node.enemyTitle}</span>
              <strong>{enemyPower}</strong>
              <small>{node.enemyCount || 4} düşman</small>
            </div>
          </div>

          <div className="section-label">Açılış Taktiği (Savaş Sırasında Değiştirilebilir!)</div>
          <div className="formation-grid">
            {FORMATIONS.map((f) => (
              <button
                key={f.id}
                className={`formation-btn ${formation === f.id ? 'active' : ''}`}
                onClick={() => {
                  sound.playClick();
                  setFormation(f.id);
                }}
              >
                <div className="f-title">{f.name}</div>
                <div className="f-bonus">{f.bonus}</div>
                <div className="f-desc">{f.desc}</div>
              </button>
            ))}
          </div>

          {availableAllies.length > 0 && (
            <>
              <div className="section-label">Müttefik Oba Çağır (Birlikte Savaş!)</div>
              <div className="ally-row">
                {availableAllies.map((tr) => {
                  const active = selectedAlly === tr.id;
                  return (
                    <button
                      key={tr.id}
                      className={`ally-chip ${active ? 'active' : ''}`}
                      onClick={() => {
                        sound.playClick();
                        setSelectedAlly(active ? null : tr.id);
                      }}
                    >
                      <span className="dot" style={{ background: tr.bannerColor }} />
                      <span>{tr.name} (+{tr.allyBonusPower} Güç)</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <div className="climate-battle-note">
            <span>{weatherDef.icon} <strong>{weatherDef.name}</strong> ({timeDef.icon} {timeDef.name}):</span> {weatherDef.battleTip}
          </div>

          <div className="warning-note">
            ⚠️ Savaş sırasında düşman taktik değiştirdiğinde alttan <strong>canlı taktik değiştirerek</strong> karşılık verebilirsin.
          </div>

          <div className="sheet-actions">
            <button className="btn-secondary" onClick={() => onFinish('retreat', null, 1)}>Vazgeç</button>
            <button className="btn-primary" onClick={startBattle}>
              <Swords size={16} /> Hücum Emri Ver!
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="battle-live-overlay">
      <div className="battle-hud-top">
        <div className="hp-col">
          <div className="hp-label">SENİN BİRLİĞİN • {LIVE_STANCES.find((s) => s.id === liveStance)?.label.toUpperCase()}</div>
          <div className="hp-track">
            <div className="hp-fill player" style={{ width: `${playerPct}%` }} />
          </div>
        </div>
        <button className="icon-btn-sm" onClick={() => setPaused((p) => !p)} title="Duraklat">
          {paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
        <div className="hp-col right">
          <div className="hp-label">
            DÜŞMAN • {enemyStance === 'hucum' ? 'HÜCUM!' : enemyStance === 'kalkan' ? 'KALKAN' : 'DÜZEN'}
          </div>
          <div className="hp-track">
            <div className="hp-fill enemy" style={{ width: `${enemyPct}%` }} />
          </div>
        </div>
      </div>

      <div className="battle-canvas-wrap">
        <canvas ref={canvasRef} className="battle-canvas" />
        <div className="battle-banner">{bannerMsg}</div>
        {(shieldActive > 0 || rageActive > 0) && (
          <div className="buff-strip">
            {shieldActive > 0 && <span className="buff-pill blue">🛡 Kalkan {shieldActive.toFixed(1)}s</span>}
            {rageActive > 0 && <span className="buff-pill orange">🔥 Börü Narası {rageActive.toFixed(1)}s</span>}
          </div>
        )}
      </div>

      <div className="battle-hud-bottom">
        {/* DYNAMIC MID-BATTLE TACTIC SWITCHER */}
        <div className="stance-header">
          <span>CANLI TAKTİK DEĞİŞTİR</span>
          <small>{stanceCd > 0 ? `Hazır: ${stanceCd.toFixed(1)}s` : 'Anında Değiştir'}</small>
        </div>
        <div className="stance-grid">
          {LIVE_STANCES.map((st) => (
            <button
              key={st.id}
              className={`stance-btn ${liveStance === st.id ? 'active' : ''}`}
              disabled={paused || (stanceCd > 0 && liveStance !== st.id)}
              onClick={() => switchLiveStance(st.id)}
            >
              <span>{st.icon}</span>
              <strong>{st.label}</strong>
            </button>
          ))}
        </div>

        <div className="kp-bar-row">
          <span>KOMUTA EMİRLERİ (KP)</span>
          <strong>{kp.toFixed(1)} / 10</strong>
        </div>
        <div className="kp-track">
          <div className="kp-fill" style={{ width: `${(kp / 10) * 100}%` }} />
        </div>

        <div className="order-grid">
          <button className="order-btn" disabled={kp < 3 || paused} onClick={() => castOrder('arrows')}>
            <Wind size={15} />
            <span>Ok Yağmuru</span>
            <small>3 KP</small>
          </button>
          <button className="order-btn" disabled={kp < 3 || paused} onClick={() => castOrder('shield')}>
            <Shield size={15} />
            <span>Kalkan Kaldır</span>
            <small>3 KP</small>
          </button>
          <button className="order-btn" disabled={kp < 4 || paused} onClick={() => castOrder('flank')}>
            <Swords size={15} />
            <span>Kanat Kuşat</span>
            <small>4 KP</small>
          </button>
          <button className="order-btn" disabled={kp < 4 || paused} onClick={() => castOrder('roar')}>
            <Flame size={15} />
            <span>Börü Narası</span>
            <small>4 KP</small>
          </button>
        </div>

        <button className="retreat-btn" onClick={() => castOrder('retreat')}>
          <Flag size={14} /> Taktik Ricat (Adamlarını Kurtar & Çekil)
        </button>
      </div>
    </div>
  );
};
