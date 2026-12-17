import React, { useEffect, useRef, useState } from 'react';
import { BattleCombatStats, BattleFormation, GameState, MapNode, SkirmishTarget, TribeId } from '../types/game';
import { computeQuickSquadPower } from '../engine/gameLogic';
import {
  BATTLEFIELD_ASSETS,
  getEnemyFactionVisuals,
  getRankDef,
  hasReachedRank,
  pickBattlefieldBackground,
  TIME_INFO,
  WAR_TACTICS,
  WEATHER_INFO,
} from '../data/worldData';
import { drawAnimatedWarrior } from '../engine/warriorRenderer';
import { drawClimateAtmosphere } from '../engine/weatherRenderer';
import { sound } from '../engine/sound';
import { Pause, Play, Shield, Swords, Flag, Wind, Flame } from 'lucide-react';

interface BattleArenaProps {
  state: GameState;
  node?: MapNode | null;
  skirmish?: SkirmishTarget | null;
  onFinish: (
    outcome: 'victory' | 'defeat' | 'retreat',
    allyTribeId: TribeId | null,
    playerHpRemainingRatio: number,
    stats?: BattleCombatStats
  ) => void;
}

type UnitClass = 'infantry' | 'archer' | 'cavalry';
type InfantryOrder = 'duvar' | 'hucum' | 'geri';
type ArcherOrder = 'yaylim' | 'serbest' | 'geri';
type CavalryOrder = 'kanat' | 'yarma' | 'ricat';
type EnemyPhase = 'duzen' | 'kalkan' | 'hucum' | 'kanat';
type BossSpecialKind = 'ok_tufani' | 'demir_yarma' | 'kalkan_kenet';

interface AssaultStage {
  index: number;
  title: string;
  bgSrc: string;
  groundTopRatio: number;
  groundHRatio: number;
  enemyPowerScale: number;
  enemyCountScale: number;
  bossActive: boolean;
  breachText: string;
}

interface Fighter {
  id: number;
  side: 'player' | 'ally' | 'enemy';
  unitClass: UnitClass;
  x: number;
  y: number;
  laneY: number;
  flankSide: -1 | 1;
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

export const BattleArena: React.FC<BattleArenaProps> = ({ state, node, skirmish, onFinish }) => {
  const targetName = node?.name || skirmish?.name || 'Meydan Muharebesi';
  const targetTerrain = node?.terrain || skirmish?.terrain || 'bozkir';
  const enemyPower = node?.enemyPower || skirmish?.enemyPower || 48;
  const enemyRawCount = node?.enemyCount || skirmish?.enemyCount || 6;
  const isFortress = targetTerrain === 'kale' || node?.type === 'fortress';
  const enemyFaction = getEnemyFactionVisuals(targetName, node?.type);
  const battlefieldBg = pickBattlefieldBackground(
    isFortress ? 'kale' : targetTerrain,
    state.weather || 'acik',
    state.timeOfDay || 'ogle',
    state.season
  );

  // Layered Multi-Stage Siege & Stronghold Assaults (distinct from open-field roaming battles!)
  const assaultStages: AssaultStage[] = node
    ? isFortress
      ? [
          {
            index: 0,
            title: 'Dış Surlar & Kale Kapısı',
            bgSrc: BATTLEFIELD_ASSETS.fortressClear,
            groundTopRatio: 0.56,
            groundHRatio: 0.36,
            enemyPowerScale: 0.72,
            enemyCountScale: 0.74,
            bossActive: false,
            breachText: '🔥 KOÇBAŞI KALE KAPISINI PARÇALADI! Askerlerin surlardan içeri akıyor!',
          },
          {
            index: 1,
            title: 'Kale İç Avlusu',
            bgSrc: BATTLEFIELD_ASSETS.siegeCourtyard,
            groundTopRatio: 0.7,
            groundHRatio: 0.25,
            enemyPowerScale: 0.84,
            enemyCountScale: 0.82,
            bossActive: true,
            breachText: '⚔️ İÇ AVLU ELE GEÇİRİLDİ! Sırada son savunma hattı: Tekfur İç Kalesi!',
          },
          {
            index: 2,
            title: 'İç Kale & Tekfur Burcu',
            bgSrc: BATTLEFIELD_ASSETS.siegeKeep,
            groundTopRatio: 0.7,
            groundHRatio: 0.21,
            enemyPowerScale: 0.96,
            enemyCountScale: 0.9,
            bossActive: true,
            breachText: '🚩 TEKFUR BURCU DÜŞTÜ! Sancağın kalenin en yüksek burcuna çekildi!',
          },
        ]
      : [
          {
            index: 0,
            title: 'Dış Nöbet & Siper Hattı',
            bgSrc: battlefieldBg.src,
            groundTopRatio: 0.56,
            groundHRatio: 0.36,
            enemyPowerScale: 0.7,
            enemyCountScale: 0.72,
            bossActive: false,
            breachText: '🔥 DIŞ SİPERLER YARILDI! Düşman kampının merkezine hücum zamanı!',
          },
          {
            index: 1,
            title: 'Ordugâh & Komutan Çadırı',
            bgSrc: BATTLEFIELD_ASSETS.campAssault,
            groundTopRatio: 0.62,
            groundHRatio: 0.32,
            enemyPowerScale: 0.92,
            enemyCountScale: 0.86,
            bossActive: true,
            breachText: '🚩 KOMUTAN ÇADIRI DÜŞTÜ! Yerleşim senin sancağına geçti!',
          },
        ]
    : [
        {
          index: 0,
          title: battlefieldBg.label,
          bgSrc: battlefieldBg.src,
          groundTopRatio: 0.55,
          groundHRatio: 0.37,
          enemyPowerScale: 1.0,
          enemyCountScale: 1.0,
          bossActive: enemyPower >= 82,
          breachText: '🏆 MEYDAN ZAFERİ!',
        },
      ];

  // Only show tactics the player has ACTUALLY learned (ZERO spoilers about hidden/unlearned tactics!)
  const knownTacticIds: BattleFormation[] =
    state.unlockedTactics && state.unlockedTactics.length > 0 ? state.unlockedTactics : ['hucum'];
  const availableFormations = knownTacticIds.map((id) => WAR_TACTICS[id]).filter(Boolean);

  const [phase, setPhase] = useState<'prep' | 'fighting' | 'stage_clear'>('prep');
  const [stageIdx, setStageIdx] = useState(0);
  const [formation, setFormation] = useState<BattleFormation>(knownTacticIds[0] || 'hucum');
  const [selectedAlly, setSelectedAlly] = useState<TribeId | null>(null);
  const [paused, setPaused] = useState(false);

  const currentStage = assaultStages[Math.min(stageIdx, assaultStages.length - 1)];
  const stageRef = useRef<AssaultStage>(currentStage);
  stageRef.current = currentStage;
  const stageIdxRef = useRef(0);
  stageIdxRef.current = stageIdx;
  const totalStagesRef = useRef(assaultStages.length);
  totalStagesRef.current = assaultStages.length;

  const initDef = WAR_TACTICS[knownTacticIds[0] || 'hucum'];
  // Separate live commands for all 3 unit classes!
  const [infOrder, setInfOrder] = useState<InfantryOrder>(initDef.defaults[0]);
  const [arcOrder, setArcOrder] = useState<ArcherOrder>(initDef.defaults[1]);
  const [cavOrder, setCavOrder] = useState<CavalryOrder>(initDef.defaults[2]);
  const [enemyPhase, setEnemyPhase] = useState<EnemyPhase>('duzen');
  const [bossWarning, setBossWarning] = useState<string | null>(null);

  const [kp, setKp] = useState(2);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [playerPct, setPlayerPct] = useState(100);
  const [enemyPct, setEnemyPct] = useState(100);
  const [unitCounts, setUnitCounts] = useState({ pInf: 0, pArc: 0, pCav: 0, eTotal: 0 });
  const [bannerMsg, setBannerMsg] = useState('Birlikler saf tuttu! Piyade, Okçu ve Süvariye canlı emir ver!');
  const [rageActive, setRageActive] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const fightersRef = useRef<Fighter[]>([]);
  const projectilesRef = useRef<Projectile[]>([]);
  const sparksRef = useRef<Spark[]>([]);
  const floatsRef = useRef<FloatingText[]>([]);

  const pausedRef = useRef(false);
  const infOrderRef = useRef<InfantryOrder>('duvar');
  const arcOrderRef = useRef<ArcherOrder>('serbest');
  const cavOrderRef = useRef<CavalryOrder>('kanat');
  const enemyPhaseRef = useRef<EnemyPhase>('duzen');
  const enemyPhaseTimerRef = useRef(9.5);
  const bossNextTimerRef = useRef(13.0);
  const bossChargeRef = useRef<{ kind: BossSpecialKind; timeLeft: number } | null>(null);
  const rageRef = useRef(0);
  const kpRef = useRef(2);
  const finishedRef = useRef(false);
  const initMaxPlayerHpRef = useRef(1);
  const initMaxEnemyHpRef = useRef(1);
  const initPlayerCountRef = useRef(1);
  const initEnemyCountRef = useRef(1);
  const cumulativeEnemiesTotalRef = useRef(0);
  const cumulativeEnemiesDefeatedRef = useRef(0);
  const arrowsFiredRef = useRef(0);
  const tacticScoreRef = useRef<Record<string, number>>({
    'Piyade Kalkan Duvarı': 1,
    'Piyade İleri Hücumu': 0,
    'Okçu Yaylım Ateşi': 0,
    'Süvari Kanat Kuşatması': 0,
    'Süvari Merkez Yarması': 0,
    'Sahte Ricat Pususu': 0,
  });
  const shakeRef = useRef(0);
  const elapsedRef = useRef(0);
  const lastMeleeSfxRef = useRef(0);
  const lastBowSfxRef = useRef(0);
  const lastHitSfxRef = useRef(0);

  const buildCombatStats = (outcome: 'victory' | 'defeat' | 'retreat'): BattleCombatStats => {
    const fighters = fightersRef.current;
    const pAlive = fighters.filter((f) => f.side !== 'enemy' && f.hp > 0).length;
    const eAlive = fighters.filter((f) => f.side === 'enemy' && f.hp > 0).length;
    const stageDefeated = Math.max(0, initEnemyCountRef.current - eAlive);
    const enemiesDefeated = cumulativeEnemiesDefeatedRef.current + stageDefeated;
    const enemyTotal = Math.max(enemiesDefeated, cumulativeEnemiesTotalRef.current);
    const dur = Math.max(1, Math.round(elapsedRef.current));

    let bestTactic = 'Piyade Kalkan Duvarı';
    let bestScore = -1;
    Object.entries(tacticScoreRef.current).forEach(([name, sc]) => {
      if (sc > bestScore) {
        bestScore = sc;
        bestTactic = name;
      }
    });

    const narrative =
      outcome === 'victory'
        ? `${dur} saniye süren çetin çarpışmada «${bestTactic}» hamlen belirleyici oldu; ${enemiesDefeated} düşman savaşçısı bozguna uğratıldı!`
        : outcome === 'retreat'
          ? `${dur} saniye direndikten sonra ${pAlive} yiğit düzenli biçimde çekildi; ${enemiesDefeated} düşman etkisiz bırakıldı.`
          : `${dur} saniye süren zorlu muharebede düşman baskısı ağır bastı; ${enemiesDefeated} düşman devrildi ancak hat kırıldı.`;

    return {
      durationSec: dur,
      enemiesDefeated,
      enemyTotal,
      playerSurvived: pAlive,
      playerTotal: initPlayerCountRef.current,
      arrowsFired: arrowsFiredRef.current,
      decisiveTactic: bestTactic,
      xpGained: outcome === 'victory' ? 26 + Math.round(enemyPower * 0.15) : 0,
      narrative,
    };
  };

  pausedRef.current = paused;
  infOrderRef.current = infOrder;
  arcOrderRef.current = arcOrder;
  cavOrderRef.current = cavOrder;

  const readyAllies = (Object.keys(state.tribes) as TribeId[])
    .map((id) => state.tribes[id])
    .filter((t) => t.relation >= 60 && t.allyCooldownDays === 0);

  const playerBasePower = computeQuickSquadPower(state);
  const allyBonus = selectedAlly ? state.tribes[selectedAlly].allyBonusPower : 0;
  const buffAtkMult = state.battleBuffs?.atkBoost ? 1.25 : 1.0;
  const totalPlayerPower = Math.round((playerBasePower + allyBonus) * buffAtkMult);

  const weatherDef = WEATHER_INFO[state.weather || 'acik'];
  const timeDef = TIME_INFO[state.timeOfDay || 'ogle'];
  const gokceActive = state.companions?.includes('gokce');
  const rangedWeatherMult =
    weatherDef.rangedAtkMult * (state.timeOfDay === 'gece' ? 0.85 : 1.0) * (gokceActive ? 1.2 : 1.0);
  const cavWeatherMult = weatherDef.mountedSpeedMult;

  useEffect(() => {
    const img = new Image();
    img.src = currentStage.bgSrc;
    img.onload = () => {
      bgImgRef.current = img;
    };
  }, [currentStage.bgSrc]);

  const spawnSparks = (x: number, y: number, color: string, count = 5) => {
    for (let i = 0; i < count; i++) {
      sparksRef.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 0.2,
        vy: (Math.random() - 0.5) * 0.25,
        life: 0.35 + Math.random() * 0.2,
        color,
        size: 1.6 + Math.random() * 2.2,
      });
    }
  };

  const applyPrepFormation = (f: BattleFormation) => {
    sound.playClick();
    setFormation(f);
    const meta = WAR_TACTICS[f];
    if (meta) {
      setInfOrder(meta.defaults[0]);
      setArcOrder(meta.defaults[1]);
      setCavOrder(meta.defaults[2]);
    }
  };

  const startBattle = () => {
    sound.playBattleCry();
    const list: Fighter[] = [];
    let nextId = 1;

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

    // Scale army visually into full 10–22 warrior formations (each squad slot brings a real manga!)
    const activeSoldiers = state.soldiers.filter((s) => s.woundedDays === 0 || s.isHero);
    const rawInfCount = activeSoldiers.filter((s) => s.role === 'acemi' || s.role === 'alp' || s.role === 'bolukbasi').length;
    const rawArcCount = activeSoldiers.filter((s) => s.role === 'kemankes').length;
    const rawCavCount = activeSoldiers.filter((s) => s.role === 'akinci' || s.role === 'sipahi' || s.role === 'bey').length;

    const visInf = Math.max(4, Math.min(10, rawInfCount * 2 + 2));
    const visArc = Math.max(3, Math.min(7, rawArcCount * 2 + 2));
    const visCav = Math.max(2, Math.min(6, rawCavCount + 1));

    // Distribute real player power cleanly across all visible warriors with 40–60s pacing HP!
    const totalVisPlayer = visInf + visArc + visCav;
    const perUnitPower = Math.max(12, totalPlayerPower / totalVisPlayer);

    // Real starting formation bonuses from the discovered War Tactic!
    const tacticDef = WAR_TACTICS[formation] || WAR_TACTICS.hucum;
    const formInfHp = tacticDef.infHpMult || 1.0;
    const formInfAtk = tacticDef.infAtkMult || 1.0;
    const formArcAtk = tacticDef.arcAtkMult || 1.0;
    const formCavAtk = tacticDef.cavAtkMult || 1.0;
    const formCavHp = tacticDef.cavHpMult || 1.0;

    // 1. Player Frontline Infantry (Piyade)
    for (let i = 0; i < visInf; i++) {
      const lane = 0.2 + (i / Math.max(1, visInf - 1)) * 0.6;
      const maxHp = Math.round((215 + eqDef * 3 + perUnitPower * 4.5) * formInfHp);
      list.push({
        id: nextId++,
        side: 'player',
        unitClass: 'infantry',
        x: 0.24 + (i % 2) * 0.03,
        y: lane,
        laneY: lane,
        flankSide: i < visInf / 2 ? -1 : 1,
        hp: maxHp,
        maxHp,
        atk: Math.round((7.5 + (smithAtk + perUnitPower * 0.28)) * buffAtkMult * formInfAtk),
        ranged: false,
        mounted: false,
        isHero: false,
        color: '#b91c1c',
        cooldown: Math.random() * 0.6,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: i === Math.floor(visInf / 2),
      });
    }

    // 2. Player Archers (Okçu)
    for (let i = 0; i < visArc; i++) {
      const lane = 0.22 + (i / Math.max(1, visArc - 1)) * 0.56;
      const maxHp = Math.round(145 + perUnitPower * 2.8);
      list.push({
        id: nextId++,
        side: 'player',
        unitClass: 'archer',
        x: 0.1 + (i % 2) * 0.03,
        y: lane,
        laneY: lane,
        flankSide: i < visArc / 2 ? -1 : 1,
        hp: maxHp,
        maxHp,
        atk: Math.round((7.2 + perUnitPower * 0.28) * rangedWeatherMult * buffAtkMult * formArcAtk),
        ranged: true,
        mounted: false,
        isHero: false,
        color: '#d97706',
        cooldown: Math.random() * 0.8,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: false,
      });
    }

    // 3. Player Cavalry + Hero (Hero visibly evolves from Footman at Rank 1 -> Mounted Bannerman -> Sultan!)
    const heroRankDef = getRankDef(state.rank);
    const heroIsMounted = heroRankDef.mapMounted || !!state.equipped.mount;
    for (let i = 0; i < visCav; i++) {
      const isHero = i === 0;
      const flankSide: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const lane = flankSide === -1 ? 0.14 + i * 0.03 : 0.84 - i * 0.03;
      const maxHp = Math.round(((isHero ? 340 + eqDef * 6 : 225) + perUnitPower * 4.4) * formCavHp);
      list.push({
        id: nextId++,
        side: 'player',
        unitClass: isHero && !heroIsMounted ? 'infantry' : 'cavalry',
        x: isHero ? (heroIsMounted ? 0.19 : 0.25) : 0.15,
        y: lane,
        laneY: lane,
        flankSide,
        hp: maxHp,
        maxHp,
        atk: Math.round((isHero ? 12 + eqAtk * 0.55 + smithAtk : 9.5 + perUnitPower * 0.32) * cavWeatherMult * buffAtkMult * formCavAtk),
        ranged: false,
        mounted: isHero ? heroIsMounted : true,
        isHero,
        color: isHero ? heroRankDef.primaryColor : '#991b1b',
        cooldown: Math.random() * 0.5,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: isHero && heroRankDef.mapHasBanner,
      });
    }

    // Optional Allied Tribe Reinforcements!
    if (selectedAlly) {
      const tr = state.tribes[selectedAlly];
      for (let a = 0; a < 4; a++) {
        const mounted = selectedAlly === 'bozok';
        const ranged = selectedAlly === 'yaylaci';
        const uClass: UnitClass = mounted ? 'cavalry' : ranged ? 'archer' : 'infantry';
        const lane = 0.22 + a * 0.18;
        const hp = Math.round(190 + tr.allyBonusPower * 1.4);
        list.push({
          id: nextId++,
          side: 'ally',
          unitClass: uClass,
          x: ranged ? 0.09 : 0.18,
          y: lane,
          laneY: lane,
          flankSide: a < 2 ? -1 : 1,
          hp,
          maxHp: hp,
          atk: Math.round(8.5 + tr.allyBonusPower * 0.12),
          ranged,
          mounted,
          isHero: false,
          color: tr.bannerColor,
          cooldown: Math.random() * 0.6,
          walkPhase: Math.random() * 6,
          attackSwing: 0,
          hitFlash: 0,
          hasBanner: a === 0,
        });
      }
    }

    // Helper to spawn a stage's enemy garrison in their authentic Nation/Faction colors!
    const buildEnemyWave = (stage: AssaultStage, startId: number): Fighter[] => {
      const wave: Fighter[] = [];
      let idCur = startId;
      const stagePower = Math.max(24, Math.round(enemyPower * stage.enemyPowerScale));
      const totalVisEnemy = Math.max(
        7,
        Math.min(20, Math.round((enemyRawCount * 1.6 + 4) * stage.enemyCountScale))
      );
      const eInf = Math.max(4, Math.round(totalVisEnemy * 0.5));
      const eArc = Math.max(2, Math.round(totalVisEnemy * 0.28));
      const eCav = Math.max(1, totalVisEnemy - eInf - eArc);
      const ePerUnitPower = Math.max(9, stagePower / totalVisEnemy);
      const eColor = enemyFaction.primary;

      for (let i = 0; i < eInf; i++) {
        const lane = 0.18 + (i / Math.max(1, eInf - 1)) * 0.64;
        const maxHp = Math.round(185 + ePerUnitPower * 4.1);
        wave.push({
          id: idCur++,
          side: 'enemy',
          unitClass: 'infantry',
          x: 0.74 - (i % 2) * 0.03,
          y: lane,
          laneY: lane,
          flankSide: i < eInf / 2 ? -1 : 1,
          hp: maxHp,
          maxHp,
          atk: Math.round(7.0 + ePerUnitPower * 0.26),
          ranged: false,
          mounted: false,
          isHero: false,
          color: eColor,
          cooldown: Math.random() * 0.6,
          walkPhase: Math.random() * 6,
          attackSwing: 0,
          hitFlash: 0,
          hasBanner: i === Math.floor(eInf / 2),
        });
      }
      for (let i = 0; i < eArc; i++) {
        const lane = 0.22 + (i / Math.max(1, eArc - 1)) * 0.56;
        const maxHp = Math.round(125 + ePerUnitPower * 2.5);
        wave.push({
          id: idCur++,
          side: 'enemy',
          unitClass: 'archer',
          x: 0.88 - (i % 2) * 0.03,
          y: lane,
          laneY: lane,
          flankSide: i < eArc / 2 ? -1 : 1,
          hp: maxHp,
          maxHp,
          atk: Math.round((6.6 + ePerUnitPower * 0.25) * weatherDef.rangedAtkMult),
          ranged: true,
          mounted: false,
          isHero: false,
          color: eColor,
          cooldown: Math.random() * 0.8,
          walkPhase: Math.random() * 6,
          attackSwing: 0,
          hitFlash: 0,
          hasBanner: false,
        });
      }
      for (let i = 0; i < eCav; i++) {
        const flankSide: -1 | 1 = i % 2 === 0 ? -1 : 1;
        const lane = flankSide === -1 ? 0.14 : 0.86;
        const maxHp = Math.round(205 + ePerUnitPower * 4.0);
        wave.push({
          id: idCur++,
          side: 'enemy',
          unitClass: 'cavalry',
          x: 0.81,
          y: lane,
          laneY: lane,
          flankSide,
          hp: maxHp,
          maxHp,
          atk: Math.round((8.4 + ePerUnitPower * 0.29) * cavWeatherMult),
          ranged: false,
          mounted: true,
          isHero: i === 0,
          color: eColor,
          cooldown: Math.random() * 0.6,
          walkPhase: Math.random() * 6,
          attackSwing: 0,
          hitFlash: 0,
          hasBanner: i === 0,
        });
      }
      return wave;
    };

    const stage0 = assaultStages[0];
    const enemyWave = buildEnemyWave(stage0, nextId);
    list.push(...enemyWave);

    fightersRef.current = list;
    projectilesRef.current = [];
    sparksRef.current = [];
    floatsRef.current = [];

    initMaxPlayerHpRef.current = list.filter((f) => f.side !== 'enemy').reduce((a, b) => a + b.maxHp, 0);
    initMaxEnemyHpRef.current = enemyWave.reduce((a, b) => a + b.maxHp, 0);
    initPlayerCountRef.current = list.filter((f) => f.side !== 'enemy').length;
    initEnemyCountRef.current = enemyWave.length;
    cumulativeEnemiesTotalRef.current = enemyWave.length;
    cumulativeEnemiesDefeatedRef.current = 0;
    arrowsFiredRef.current = 0;
    setStageIdx(0);
    stageIdxRef.current = 0;
    stageRef.current = stage0;
    tacticScoreRef.current = {
      'Piyade Kalkan Duvarı': 1,
      'Piyade İleri Hücumu': 0,
      'Okçu Yaylım Ateşi': 0,
      'Süvari Kanat Kuşatması': 0,
      'Süvari Merkez Yarması': 0,
      'Sahte Ricat Pususu': 0,
    };

    const startKp = Math.min(
      10,
      2 +
        getRankDef(state.rank).startKpBonus +
        (tacticDef.extraKp || 0) +
        (state.battleBuffs?.startKpBonus || 0)
    );
    kpRef.current = startKp;
    setKp(startKp);
    rageRef.current = 0;
    setRageActive(0);
    elapsedRef.current = 0;
    setElapsedSec(0);
    enemyPhaseRef.current = 'duzen';
    setEnemyPhase('duzen');
    enemyPhaseTimerRef.current = 9.0;
    bossNextTimerRef.current = 12.5;
    bossChargeRef.current = null;
    setBossWarning(null);
    finishedRef.current = false;
    setBannerMsg(
      assaultStages.length > 1
        ? `🏰 AŞAMA 1/${assaultStages.length}: ${stage0.title} — Hattı yar!`
        : '⚔️ Çarpışma başladı! Piyade, Okçu ve Süvari emirlerini canlı yönet!'
    );
    setPhase('fighting');
  };

  /** Advance surviving army into the next layered Siege / Assault stage with rally recovery! */
  const advanceToNextStage = () => {
    const nextIdx = stageIdx + 1;
    const nextStage = assaultStages[nextIdx];
    if (!nextStage) return;

    sound.playBattleCry();
    // Carry over surviving player & ally fighters, reposition left, and rally-heal +26% HP!
    const survivors = fightersRef.current
      .filter((f) => f.side !== 'enemy' && f.hp > 0)
      .map((f, idx) => ({
        ...f,
        x: f.ranged ? 0.1 + (idx % 2) * 0.03 : f.mounted ? 0.18 : 0.24 + (idx % 2) * 0.03,
        y: f.laneY,
        hp: Math.min(f.maxHp, Math.round(f.hp + f.maxHp * 0.26)),
        cooldown: Math.random() * 0.5,
        hitFlash: 0,
        attackSwing: 0,
      }));

    const stagePower = Math.max(26, Math.round(enemyPower * nextStage.enemyPowerScale));
    const totalVisEnemy = Math.max(
      7,
      Math.min(20, Math.round((enemyRawCount * 1.6 + 4) * nextStage.enemyCountScale))
    );
    const eInf = Math.max(4, Math.round(totalVisEnemy * 0.52));
    const eArc = Math.max(2, Math.round(totalVisEnemy * 0.28));
    const eCav = Math.max(1, totalVisEnemy - eInf - eArc);
    const ePerUnitPower = Math.max(10, stagePower / totalVisEnemy);
    const eColor = enemyFaction.primary;

    let idCur = 500 + nextIdx * 100;
    const nextWave: Fighter[] = [];
    for (let i = 0; i < eInf; i++) {
      const lane = 0.18 + (i / Math.max(1, eInf - 1)) * 0.64;
      const maxHp = Math.round(190 + ePerUnitPower * 4.2);
      nextWave.push({
        id: idCur++,
        side: 'enemy',
        unitClass: 'infantry',
        x: 0.74 - (i % 2) * 0.03,
        y: lane,
        laneY: lane,
        flankSide: i < eInf / 2 ? -1 : 1,
        hp: maxHp,
        maxHp,
        atk: Math.round(7.2 + ePerUnitPower * 0.27),
        ranged: false,
        mounted: false,
        isHero: false,
        color: eColor,
        cooldown: Math.random() * 0.6,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: i === Math.floor(eInf / 2),
      });
    }
    for (let i = 0; i < eArc; i++) {
      const lane = 0.22 + (i / Math.max(1, eArc - 1)) * 0.56;
      const maxHp = Math.round(130 + ePerUnitPower * 2.6);
      nextWave.push({
        id: idCur++,
        side: 'enemy',
        unitClass: 'archer',
        x: 0.88 - (i % 2) * 0.03,
        y: lane,
        laneY: lane,
        flankSide: i < eArc / 2 ? -1 : 1,
        hp: maxHp,
        maxHp,
        atk: Math.round((6.8 + ePerUnitPower * 0.26) * weatherDef.rangedAtkMult),
        ranged: true,
        mounted: false,
        isHero: false,
        color: eColor,
        cooldown: Math.random() * 0.8,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: false,
      });
    }
    for (let i = 0; i < eCav; i++) {
      const flankSide: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const lane = flankSide === -1 ? 0.14 : 0.86;
      const maxHp = Math.round(220 + ePerUnitPower * 4.2);
      nextWave.push({
        id: idCur++,
        side: 'enemy',
        unitClass: 'cavalry',
        x: 0.81,
        y: lane,
        laneY: lane,
        flankSide,
        hp: maxHp,
        maxHp,
        atk: Math.round((8.8 + ePerUnitPower * 0.3) * cavWeatherMult),
        ranged: false,
        mounted: true,
        isHero: i === 0,
        color: eColor,
        cooldown: Math.random() * 0.6,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: i === 0,
      });
    }

    fightersRef.current = [...survivors, ...nextWave];
    projectilesRef.current = [];
    sparksRef.current = [];
    floatsRef.current = [];
    initMaxEnemyHpRef.current = nextWave.reduce((a, b) => a + b.maxHp, 0);
    initEnemyCountRef.current = nextWave.length;
    cumulativeEnemiesTotalRef.current += nextWave.length;
    kpRef.current = Math.min(10, kpRef.current + 3);
    setKp(Math.floor(kpRef.current));
    setEnemyPct(100);
    setStageIdx(nextIdx);
    stageIdxRef.current = nextIdx;
    stageRef.current = nextStage;
    enemyPhaseRef.current = 'duzen';
    setEnemyPhase('duzen');
    enemyPhaseTimerRef.current = 8.5;
    bossNextTimerRef.current = 10.5;
    bossChargeRef.current = null;
    setBossWarning(null);
    finishedRef.current = false;
    setBannerMsg(`🏰 AŞAMA ${nextIdx + 1}/${assaultStages.length}: ${nextStage.title} — Sonuna kadar ilerle!`);
    setPhase('fighting');
  };

  const changeInfOrder = (next: InfantryOrder) => {
    if (infOrder === next) return;
    sound.playShieldBlock();
    setInfOrder(next);
    const msgs: Record<InfantryOrder, string> = {
      duvar: '🛡 PİYADE: Kalkan Duvarı! (-%52 hasar, düşman hücumunu kırar)',
      hucum: '⚔️ PİYADE: İleri Hücum! (+%42 kılıç hasarı)',
      geri: '↩️ PİYADE: Geri Çekilip Okçuları Koru!',
    };
    setBannerMsg(msgs[next]);
  };

  const changeArcOrder = (next: ArcherOrder) => {
    if (arcOrder === next) return;
    sound.playBow();
    setArcOrder(next);
    const msgs: Record<ArcherOrder, string> = {
      yaylim: '🏹 OKÇU: Yaylım Ateşi! (+%55 atış hızı)',
      serbest: '🎯 OKÇU: Dengeli Nişan Atışı',
      geri: '↩️ OKÇU: Güvenli Mevziye Çekil!',
    };
    setBannerMsg(msgs[next]);
  };

  const changeCavOrder = (next: CavalryOrder) => {
    if (cavOrder === next) return;
    sound.playMarch();
    setCavOrder(next);
    const msgs: Record<CavalryOrder, string> = {
      kanat: '🐎 SÜVARİ: Kanattan Kuşat — Düşman Okçularına Dal!',
      yarma: '💥 SÜVARİ: Merkezden Yarma Hücumu!',
      ricat: '🌪️ SÜVARİ: Sahte Ricat — Düşmanı Pusu Menziline Çek!',
    };
    setBannerMsg(msgs[next]);
  };

  const triggerCommanderOrder = (order: 'volley' | 'rage' | 'royal' | 'retreat') => {
    if (finishedRef.current) return;
    if (order === 'retreat') {
      sound.playDefeat();
      finishedRef.current = true;
      const alivePlayerHp = fightersRef.current
        .filter((f) => f.side !== 'enemy' && f.hp > 0)
        .reduce((a, b) => a + b.hp, 0);
      onFinish(
        'retreat',
        selectedAlly,
        alivePlayerHp / Math.max(1, initMaxPlayerHpRef.current),
        buildCombatStats('retreat')
      );
      return;
    }

    const cost = order === 'volley' ? 3 : order === 'rage' ? 4 : 5;
    if (kpRef.current < cost) return;
    if (order === 'royal' && !hasReachedRank(state.rank, 'sancak_beyi')) return;
    kpRef.current -= cost;
    setKp(Math.floor(kpRef.current));

    const enemies = fightersRef.current.filter((f) => f.side === 'enemy' && f.hp > 0);

    if (order === 'royal') {
      const isSultan = state.rank === 'sultan';
      sound.playBattleCry();
      shakeRef.current = 0.45;
      rageRef.current = isSultan ? 8.5 : 6.0;
      setRageActive(rageRef.current);
      setBannerMsg(
        isSultan
          ? '👑 SULTAN FERMANI! Hassa fırtınası düşmanı ezdi, bütün ordu şifa buldu!'
          : '⚡ SANCAK HÜCUMU! Ağır şok dalgası düşman kalkanlarını parçaladı!'
      );
      tacticScoreRef.current['Süvari Merkez Yarması'] += 8;
      enemies.forEach((e) => {
        const dmg = Math.round((isSultan ? 62 : 46) + state.buildings.demirci * 5);
        e.hp = Math.max(0, e.hp - dmg);
        e.hitFlash = 0.65;
        spawnSparks(e.x, e.y, isSultan ? '#2dd4bf' : '#fbbf24', 6);
        floatsRef.current.push({
          x: e.x,
          y: e.y - 0.06,
          text: `-${dmg}`,
          color: isSultan ? '#5eead4' : '#fde047',
          life: 1.0,
        });
      });
      if (isSultan) {
        fightersRef.current.forEach((f) => {
          if (f.side !== 'enemy' && f.hp > 0) {
            f.hp = Math.min(f.maxHp, f.hp + 55);
            floatsRef.current.push({ x: f.x, y: f.y - 0.05, text: '+55', color: '#4ade80', life: 0.95 });
          }
        });
      }
      return;
    }

    if (order === 'volley') {
      sound.playBow();
      shakeRef.current = 0.25;
      setBannerMsg('🏹 GÖK YARILDI! Yoğun Ok Yağmuru düşman saflarını biçti!');
      enemies.forEach((e) => {
        const dmg = Math.round((32 + state.buildings.demirci * 4) * rangedWeatherMult);
        e.hp = Math.max(0, e.hp - dmg);
        e.hitFlash = 0.45;
        for (let k = 0; k < 2; k++) {
          arrowsFiredRef.current += 1;
          projectilesRef.current.push({
            x: 0.08 + Math.random() * 0.08,
            y: 0.18 + Math.random() * 0.64,
            tx: e.x + (Math.random() - 0.5) * 0.03,
            ty: e.y + (Math.random() - 0.5) * 0.03,
            progress: Math.random() * 0.15,
            side: 'player',
          });
        }
        spawnSparks(e.x, e.y, '#fde047', 4);
        floatsRef.current.push({ x: e.x, y: e.y - 0.06, text: `-${dmg}`, color: '#fde047', life: 0.9 });
      });
    } else if (order === 'rage') {
      sound.playBattleCry();
      rageRef.current = 6.5;
      setRageActive(6.5);
      setBannerMsg('🔥 BÖRÜ NARASI! 6.5 sn tüm birlikler +%50 hasar ve şifa!');
      fightersRef.current.forEach((f) => {
        if (f.side !== 'enemy' && f.hp > 0) {
          f.hp = Math.min(f.maxHp, f.hp + 28);
          floatsRef.current.push({ x: f.x, y: f.y - 0.05, text: '+28', color: '#4ade80', life: 0.85 });
        }
      });
    }
  };

  useEffect(() => {
    if (phase !== 'fighting') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    let uiTick = 0;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.max(1, Math.floor(w * dpr));
        canvas.height = Math.max(1, Math.floor(h * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      if (!pausedRef.current && !finishedRef.current) {
        elapsedRef.current += dt;
        kpRef.current = Math.min(10, kpRef.current + dt * 0.58);
        if (infOrderRef.current === 'duvar') tacticScoreRef.current['Piyade Kalkan Duvarı'] += dt;
        if (infOrderRef.current === 'hucum') tacticScoreRef.current['Piyade İleri Hücumu'] += dt * 1.1;
        if (arcOrderRef.current === 'yaylim') tacticScoreRef.current['Okçu Yaylım Ateşi'] += dt * 1.15;
        if (cavOrderRef.current === 'kanat') tacticScoreRef.current['Süvari Kanat Kuşatması'] += dt * 1.2;
        if (cavOrderRef.current === 'yarma') tacticScoreRef.current['Süvari Merkez Yarması'] += dt * 1.15;
        if (cavOrderRef.current === 'ricat') tacticScoreRef.current['Sahte Ricat Pususu'] += dt * 1.1;
        if (rageRef.current > 0) rageRef.current = Math.max(0, rageRef.current - dt);
        if (shakeRef.current > 0) shakeRef.current = Math.max(0, shakeRef.current - dt);

        // Dynamic Enemy AI Phase Shifts with clear tactical counterplay telegraphs!
        enemyPhaseTimerRef.current -= dt;
        if (enemyPhaseTimerRef.current <= 0) {
          enemyPhaseTimerRef.current = 8.5 + Math.random() * 4.0;
          const nextPhases: EnemyPhase[] = ['kalkan', 'hucum', 'kanat', 'duzen'];
          const picked = nextPhases[Math.floor(Math.random() * nextPhases.length)];
          enemyPhaseRef.current = picked;
          setEnemyPhase(picked);
          if (picked === 'hucum') {
            setBannerMsg('⚠️ DÜŞMAN HÜCUMA KALKTI! Piyadeyi Kalkan Duvarına + Okçuyu Yaylıma al!');
          } else if (picked === 'kalkan') {
            setBannerMsg('⚠️ DÜŞMAN KALKAN DUVARI KURDU! Süvariyle Kanattan Kuşat!');
          } else if (picked === 'kanat') {
            setBannerMsg('⚠️ DÜŞMAN KANATTAN SARMAYA ÇALIŞIYOR! Piyade/Süvariyle karşıla!');
          } else {
            setBannerMsg('⚔️ Düşman yeniden saf tuttu — fırsat yarat!');
          }
        }

        // Boss / Elite Enemy Commander Telegraphed Special Attacks (counter with right unit order for +2 KP!)
        if (stageRef.current.bossActive) {
          if (bossChargeRef.current) {
            bossChargeRef.current.timeLeft -= dt;
            if (bossChargeRef.current.timeLeft <= 0) {
              const kind = bossChargeRef.current.kind;
              bossChargeRef.current = null;
              setBossWarning(null);

              const liveP = fightersRef.current.filter((f) => f.side !== 'enemy' && f.hp > 0);
              const liveE = fightersRef.current.filter((f) => f.side === 'enemy' && f.hp > 0);
              const countered =
                (kind === 'ok_tufani' && infOrderRef.current === 'duvar') ||
                (kind === 'demir_yarma' && infOrderRef.current === 'duvar') ||
                (kind === 'kalkan_kenet' && cavOrderRef.current === 'kanat');

              if (countered) {
                sound.playShieldBlock();
                kpRef.current = Math.min(10, kpRef.current + 2);
                setKp(Math.floor(kpRef.current));
                setBannerMsg(
                  kind === 'ok_tufani'
                    ? '✓ KALKAN DUVARI OK TUFANINI KIRDI! (+2 KP)'
                    : kind === 'demir_yarma'
                      ? '✓ YARMA PÜSKÜRTÜLDÜ! Düşman ağır sarsıldı (+2 KP)!'
                      : '✓ KANAT KUŞATMASI DÜŞMAN KALKANINI DAĞITTI! (+2 KP)'
                );
                liveE.slice(0, 6).forEach((e) => {
                  const backDmg = 24;
                  e.hp = Math.max(0, e.hp - backDmg);
                  e.hitFlash = 0.5;
                  floatsRef.current.push({ x: e.x, y: e.y - 0.05, text: `-${backDmg}`, color: '#5eead4', life: 0.9 });
                });
              } else {
                sound.playBattleCry();
                shakeRef.current = 0.35;
                setBannerMsg(
                  kind === 'ok_tufani'
                    ? '💥 DÜŞMAN OK TUFANI SAFLARINI VURDU!'
                    : kind === 'demir_yarma'
                      ? '💥 DÜŞMAN AĞIR YARMASI HATTINI SARSTI!'
                      : '💥 DÜŞMAN DEMİR KALKANLA TOPARLANDI!'
                );
                if (kind === 'kalkan_kenet') {
                  liveE.forEach((e) => {
                    e.hp = Math.min(e.maxHp, e.hp + 28);
                  });
                } else {
                  liveP.forEach((p) => {
                    const hit = kind === 'ok_tufani' ? 22 : 26;
                    p.hp = Math.max(0, p.hp - hit);
                    p.hitFlash = 0.5;
                    floatsRef.current.push({ x: p.x, y: p.y - 0.05, text: `-${hit}`, color: '#f87171', life: 0.9 });
                  });
                }
              }
            }
          } else {
            bossNextTimerRef.current -= dt;
            if (bossNextTimerRef.current <= 0) {
              bossNextTimerRef.current = 14 + Math.random() * 4;
              const specials: BossSpecialKind[] = ['ok_tufani', 'demir_yarma', 'kalkan_kenet'];
              const picked = specials[Math.floor(Math.random() * specials.length)];
              bossChargeRef.current = { kind: picked, timeLeft: 3.6 };
              sound.playAlert();
              setBossWarning(
                picked === 'ok_tufani'
                  ? '⚠️ KOMUTAN HAMLESİ: OK TUFANI GELİYOR! → Piyadeyi KALKAN yap!'
                  : picked === 'demir_yarma'
                    ? '⚠️ KOMUTAN HAMLESİ: AĞIR YARMA! → Piyadeyi KALKAN yap!'
                    : '⚠️ KOMUTAN HAMLESİ: DEMİR KALKAN! → Süvariyi KANAT yap!'
              );
            }
          }
        }

        const fighters = fightersRef.current;
        const aliveP = fighters.filter((f) => f.side !== 'enemy' && f.hp > 0);
        const aliveE = fighters.filter((f) => f.side === 'enemy' && f.hp > 0);

        const curInf = infOrderRef.current;
        const curArc = arcOrderRef.current;
        const curCav = cavOrderRef.current;
        const ePhase = enemyPhaseRef.current;

        for (const f of fighters) {
          if (f.hp <= 0) continue;
          if (f.attackSwing > 0) f.attackSwing = Math.max(0, f.attackSwing - dt * 3.0);
          if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt * 3.0);

          const foes = f.side === 'enemy' ? aliveP : aliveE;
          if (foes.length === 0) continue;

          // Target selection: Flanking cavalry specifically hunts enemy backline archers!
          let target = foes[0];
          let bestScore = Infinity;
          for (const foe of foes) {
            let d = Math.hypot(foe.x - f.x, foe.y - f.y);
            if (f.side !== 'enemy' && f.unitClass === 'cavalry' && curCav === 'kanat' && foe.unitClass === 'archer') {
              d *= 0.42; // Strongly prioritizes enemy archers!
            }
            if (f.side === 'enemy' && f.unitClass === 'cavalry' && ePhase === 'kanat' && foe.unitClass === 'archer') {
              d *= 0.5;
            }
            if (d < bestScore) {
              bestScore = d;
              target = foe;
            }
          }

          const dx = target.x - f.x;
          const dy = target.y - f.y;
          const dist = Math.hypot(dx, dy) || 0.001;

          const baseRange = f.ranged ? 0.42 : f.mounted ? 0.068 : 0.056;
          let moveSpeed = f.mounted ? 0.135 : f.ranged ? 0.055 : 0.072;
          let atkMult = 1.0;
          let cdMult = 1.0;

          if (f.side !== 'enemy') {
            if (rageRef.current > 0) atkMult *= 1.5;

            if (f.unitClass === 'infantry') {
              if (curInf === 'duvar') {
                moveSpeed *= 0.35;
                atkMult *= 0.92;
                // Hold crisp disciplined shield line around x = 0.40
                if (f.x < 0.38) f.x += moveSpeed * dt;
                else if (f.x > 0.44 && dist > baseRange) f.x -= moveSpeed * dt * 0.7;
                f.y += (f.laneY - f.y) * dt * 1.4;
              } else if (curInf === 'hucum') {
                moveSpeed *= 1.3;
                atkMult *= 1.42;
                if (dist > baseRange) {
                  f.x += (dx / dist) * moveSpeed * dt;
                  f.y += (dy / dist) * moveSpeed * dt * 0.85;
                }
              } else {
                // geri: fall back to protect archers around x = 0.24
                const homeX = 0.24;
                if (f.x > homeX) {
                  f.x -= moveSpeed * dt * 1.15;
                  f.y += (f.laneY - f.y) * dt * 1.2;
                } else if (dist < 0.22 && dist > baseRange) {
                  f.x += (dx / dist) * moveSpeed * dt * 0.9;
                  f.y += (dy / dist) * moveSpeed * dt * 0.9;
                }
              }
            } else if (f.unitClass === 'archer') {
              if (curArc === 'yaylim') {
                cdMult = 0.65; // +55% faster arrow volleys!
                atkMult *= 1.08;
                if (dist > baseRange + 0.06) f.x += moveSpeed * dt * 0.5;
              } else if (curArc === 'geri') {
                if (f.x > 0.08) f.x -= moveSpeed * dt * 1.35;
              } else {
                if (dist < 0.16 && f.x > 0.08) f.x -= moveSpeed * dt;
                else if (dist > baseRange) f.x += (dx / dist) * moveSpeed * dt * 0.6;
              }
            } else {
              // Cavalry (Süvari)
              if (curCav === 'kanat') {
                moveSpeed *= 1.25;
                atkMult *= target.unitClass === 'archer' ? 1.65 : 1.22;
                // Wide flank around top/bottom edge until past enemy frontline (x > 0.65)
                const flankY = f.flankSide === -1 ? 0.1 : 0.9;
                if (f.x < 0.64 && Math.abs(f.y - flankY) > 0.12) {
                  f.y += Math.sign(flankY - f.y) * moveSpeed * dt * 1.25;
                  f.x += moveSpeed * dt * 0.72;
                } else if (dist > baseRange) {
                  f.x += (dx / dist) * moveSpeed * dt;
                  f.y += (dy / dist) * moveSpeed * dt;
                }
              } else if (curCav === 'yarma') {
                moveSpeed *= 1.35;
                atkMult *= ePhase === 'kalkan' ? 0.72 : 1.48;
                if (dist > baseRange) {
                  f.x += (dx / dist) * moveSpeed * dt;
                  f.y += (dy / dist) * moveSpeed * dt * 0.9;
                }
              } else {
                // Sahte Ricat: skirmish & kite back toward x = 0.20
                if (dist < 0.24 && f.x > 0.12) {
                  f.x -= moveSpeed * dt * 1.1;
                } else if (dist > 0.32) {
                  f.x += (dx / dist) * moveSpeed * dt * 0.75;
                  f.y += (dy / dist) * moveSpeed * dt * 0.7;
                }
              }
            }
          } else {
            // Enemy AI movement & tactics
            if (ePhase === 'kalkan' && f.unitClass === 'infantry') {
              moveSpeed *= 0.45;
              if (f.x > 0.6) f.x -= moveSpeed * dt;
            } else if (ePhase === 'hucum') {
              moveSpeed *= 1.25;
              atkMult *= 1.25;
              if (dist > baseRange) {
                f.x += (dx / dist) * moveSpeed * dt;
                f.y += (dy / dist) * moveSpeed * dt * 0.85;
              }
            } else if (ePhase === 'kanat' && f.unitClass === 'cavalry') {
              moveSpeed *= 1.22;
              const flankY = f.flankSide === -1 ? 0.11 : 0.89;
              if (f.x > 0.36 && Math.abs(f.y - flankY) > 0.12) {
                f.y += Math.sign(flankY - f.y) * moveSpeed * dt * 1.2;
                f.x -= moveSpeed * dt * 0.75;
              } else if (dist > baseRange) {
                f.x += (dx / dist) * moveSpeed * dt;
                f.y += (dy / dist) * moveSpeed * dt;
              }
            } else if (dist > baseRange) {
              f.x += (dx / dist) * moveSpeed * dt;
              f.y += (dy / dist) * moveSpeed * dt * 0.8;
            }
          }

          f.x = Math.max(0.05, Math.min(0.95, f.x));
          f.y = Math.max(0.08, Math.min(0.92, f.y));
          f.walkPhase += dt * (f.mounted ? 10 : 7);

          // Combat exchange (deliberate 40-60s pacing!)
          f.cooldown -= dt;
          if (dist <= baseRange + 0.03 && f.cooldown <= 0) {
            f.cooldown = (f.ranged ? 1.55 : f.mounted ? 1.15 : 1.05) * cdMult + Math.random() * 0.3;
            f.attackSwing = 1.0;

            let dmg = Math.max(3, Math.round(f.atk * atkMult * (0.85 + Math.random() * 0.3)));

            // Tactical Counterplay Modifiers (makes your live orders truly decisive!)
            if (target.side !== 'enemy') {
              if (target.unitClass === 'infantry' && curInf === 'duvar') {
                dmg = Math.round(dmg * (f.mounted ? 0.38 : 0.48)); // Shieldwall crushes cavalry charges!
              }
              if (target.unitClass === 'infantry' && curInf === 'hucum') {
                dmg = Math.round(dmg * 1.18);
              }
            } else {
              if (target.unitClass === 'infantry' && ePhase === 'kalkan' && !f.mounted) {
                dmg = Math.round(dmg * 0.56);
              }
              if (f.unitClass === 'archer' && curArc === 'yaylim' && ePhase === 'hucum') {
                dmg = Math.round(dmg * 1.32); // Volley melts open charges!
              }
              if (f.unitClass === 'cavalry' && curCav === 'kanat' && target.unitClass === 'archer') {
                dmg = Math.round(dmg * 1.55); // Flanking cavalry devours archers!
              }
            }

            if (f.ranged) {
              if (f.side !== 'enemy') arrowsFiredRef.current += 1;
              projectilesRef.current.push({
                x: f.x,
                y: f.y - 0.03,
                tx: target.x,
                ty: target.y,
                progress: 0,
                side: f.side === 'enemy' ? 'enemy' : 'player',
              });
              if (now - lastBowSfxRef.current > 240) {
                lastBowSfxRef.current = now;
                sound.playBow();
              }
            } else {
              spawnSparks((f.x + target.x) * 0.5, (f.y + target.y) * 0.5, '#fde047', 4);
              const isShielded =
                (target.side !== 'enemy' && target.unitClass === 'infantry' && curInf === 'duvar') ||
                (target.side === 'enemy' && target.unitClass === 'infantry' && ePhase === 'kalkan');
              if (now - lastMeleeSfxRef.current > 165) {
                lastMeleeSfxRef.current = now;
                if (isShielded && Math.random() < 0.58) {
                  sound.playShieldBlock();
                } else {
                  sound.playSword();
                }
              }
            }

            target.hp = Math.max(0, target.hp - dmg);
            target.hitFlash = 0.55;
            if (dmg >= 14 || Math.random() < 0.3) {
              floatsRef.current.push({
                x: target.x,
                y: target.y - 0.04,
                text: `-${dmg}`,
                color: target.side === 'enemy' ? '#fde047' : '#f87171',
                life: 0.72,
              });
            }
          }
        }

        // Update projectiles, sparks, floats
        const nextProjectiles: Projectile[] = [];
        for (const p of projectilesRef.current) {
          const np = p.progress + dt * 2.5;
          if (np < 1) {
            nextProjectiles.push({ ...p, progress: np });
          } else if (now - lastHitSfxRef.current > 260) {
            lastHitSfxRef.current = now;
            sound.playArrowHit();
          }
        }
        projectilesRef.current = nextProjectiles;
        sparksRef.current = sparksRef.current
          .map((sp) => ({ ...sp, x: sp.x + sp.vx * dt, y: sp.y + sp.vy * dt, life: sp.life - dt }))
          .filter((sp) => sp.life > 0);
        floatsRef.current = floatsRef.current
          .map((ft) => ({ ...ft, y: ft.y - dt * 0.075, life: ft.life - dt }))
          .filter((ft) => ft.life > 0);

        const pHp = fighters.filter((f) => f.side !== 'enemy' && f.hp > 0).reduce((a, b) => a + b.hp, 0);
        const eHp = fighters.filter((f) => f.side === 'enemy' && f.hp > 0).reduce((a, b) => a + b.hp, 0);

        uiTick += dt;
        if (uiTick > 0.15) {
          uiTick = 0;
          setPlayerPct(Math.round((pHp / Math.max(1, initMaxPlayerHpRef.current)) * 100));
          setEnemyPct(Math.round((eHp / Math.max(1, initMaxEnemyHpRef.current)) * 100));
          setKp(Math.floor(kpRef.current));
          setElapsedSec(Math.floor(elapsedRef.current));
          setRageActive(rageRef.current);
          setUnitCounts({
            pInf: aliveP.filter((x) => x.unitClass === 'infantry').length,
            pArc: aliveP.filter((x) => x.unitClass === 'archer').length,
            pCav: aliveP.filter((x) => x.unitClass === 'cavalry').length,
            eTotal: aliveE.length,
          });
        }

        if (eHp <= 0 || pHp <= 0) {
          finishedRef.current = true;
          const win = eHp <= 0 && pHp > 0;
          if (win && stageIdxRef.current + 1 < totalStagesRef.current) {
            // Stage Cleared -> Breach Intermission into Next Siege Layer!
            cumulativeEnemiesDefeatedRef.current += initEnemyCountRef.current;
            sound.playVictory();
            setTimeout(() => {
              setPhase('stage_clear');
            }, 650);
          } else {
            if (win) sound.playVictory();
            else sound.playDefeat();
            const finalStats = buildCombatStats(win ? 'victory' : 'defeat');
            setTimeout(() => {
              onFinish(
                win ? 'victory' : 'defeat',
                selectedAlly,
                pHp / Math.max(1, initMaxPlayerHpRef.current),
                finalStats
              );
            }, 700);
          }
        }
      }

      /* ================= DRAW CINEMATIC BATTLEFIELD ================= */
      ctx.save();
      if (shakeRef.current > 0) {
        ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
      }

      const bg = bgImgRef.current;
      if (bg && bg.complete && bg.naturalWidth > 0) {
        const imgR = bg.naturalWidth / bg.naturalHeight;
        const viewR = w / h;
        let dw = w;
        let dh = h;
        let dx = 0;
        let dy = 0;
        if (viewR > imgR) {
          dh = w / imgR;
          dy = (h - dh) * 0.5;
        } else {
          dw = h * imgR;
          dx = (w - dw) * 0.5;
        }
        ctx.drawImage(bg, dx, dy, dw, dh);
      } else {
        ctx.fillStyle = '#3b2e21';
        ctx.fillRect(0, 0, w, h);
      }

      // Align strictly to each stage's painted flat 2D side-view ground plane!
      const groundTop = h * stageRef.current.groundTopRatio;
      const groundH = h * stageRef.current.groundHRatio;
      const darkScene =
        state.timeOfDay === 'gece' ||
        stageRef.current.bgSrc === BATTLEFIELD_ASSETS.nightFire ||
        stageRef.current.bgSrc === BATTLEFIELD_ASSETS.steppeRain ||
        stageRef.current.bgSrc === BATTLEFIELD_ASSETS.siegeKeep ||
        stageRef.current.bgSrc === BATTLEFIELD_ASSETS.campAssault;

      const sorted = [...fightersRef.current].filter((f) => f.hp > 0).sort((a, b) => a.y - b.y);
      for (const f of sorted) {
        const fx = f.x * w;
        const fy = groundTop + f.y * groundH;
        const scale = (0.76 + f.y * 0.34) * (f.isHero ? 1.14 : 0.96);

        // Ground contact shadow anchors every 2D warrior & horse naturally onto the terrain!
        ctx.fillStyle = state.timeOfDay === 'gece' ? 'rgba(0, 0, 0, 0.52)' : 'rgba(18, 12, 6, 0.38)';
        ctx.beginPath();
        ctx.ellipse(
          fx,
          fy + 2 * scale,
          (f.mounted ? 15 : 8.5) * scale,
          (f.mounted ? 4.2 : 2.9) * scale,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Subtle hoof dust / snow spray when cavalry charges!
        if (f.mounted && Math.random() < 0.08 && !pausedRef.current) {
          const puffCol =
            state.weather === 'kar' || state.season === 'kis'
              ? 'rgba(226, 232, 240, 0.7)'
              : state.weather === 'yagmur'
                ? 'rgba(100, 82, 60, 0.65)'
                : 'rgba(218, 192, 146, 0.65)';
          sparksRef.current.push({
            x: f.x + (f.side === 'enemy' ? 0.015 : -0.015),
            y: f.y + 0.01,
            vx: (f.side === 'enemy' ? 0.04 : -0.04) + (Math.random() - 0.5) * 0.02,
            vy: -0.02 - Math.random() * 0.02,
            life: 0.34,
            color: puffCol,
            size: 2.2 + Math.random() * 2.2,
          });
        }

        // Dark scenes (night, rain, keep, camp): Mongol charcoal troops get a cold ash rim-light so they never melt into the ground
        const needsRimLight =
          enemyFaction.faction === 'mongol' && f.side === 'enemy' && darkScene;
        if (needsRimLight) {
          ctx.save();
          ctx.shadowColor = 'rgba(212, 212, 216, 0.9)';
          ctx.shadowBlur = 6;
        }
        drawAnimatedWarrior(ctx, {
          x: fx,
          y: fy,
          scale,
          facing: f.side === 'enemy' ? -1 : 1,
          mounted: f.mounted,
          ranged: f.ranged,
          isHero: f.isHero,
          isEnemy: f.side === 'enemy',
          primaryColor: f.color,
          trimColor: f.side === 'enemy' ? enemyFaction.trim : '#fbbf24',
          walkPhase: f.walkPhase,
          attackSwing: f.attackSwing,
          hitFlash: f.hitFlash,
          hasBanner: f.hasBanner,
        });
        if (needsRimLight) ctx.restore();

        const bw = f.isHero ? 26 : 18;
        const hpR = f.hp / f.maxHp;
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(fx - bw / 2, fy - (f.mounted ? 42 : 34) * scale, bw, 3.2);
        ctx.fillStyle = f.side === 'enemy' ? '#ef4444' : f.side === 'ally' ? '#34d399' : '#4ade80';
        ctx.fillRect(fx - bw / 2, fy - (f.mounted ? 42 : 34) * scale, bw * hpR, 3.2);
      }

      for (const p of projectilesRef.current) {
        const u = p.progress;
        const px = (p.x + (p.tx - p.x) * u) * w;
        const py = groundTop + (p.y + (p.ty - p.y) * u) * groundH - Math.sin(u * Math.PI) * 34;
        ctx.strokeStyle = p.side === 'enemy' ? '#fca5a5' : '#fef08a';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(px - (p.side === 'enemy' ? -7 : 7), py - 2);
        ctx.lineTo(px, py);
        ctx.stroke();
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
        ctx.font = '800 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.globalAlpha = Math.min(1, ft.life * 1.4);
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillText(ft.text, fx + 1, fy + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, fx, fy);
        ctx.globalAlpha = 1;
      }

      drawClimateAtmosphere(ctx, w, h, now * 0.001, state.season, state.timeOfDay, state.weather);

      ctx.restore();
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, selectedAlly, state.season, state.timeOfDay, state.weather, onFinish]);

  if (phase === 'prep') {
    const ratio = totalPlayerPower / Math.max(1, enemyPower);
    const verdict =
      ratio >= 1.12
        ? { text: 'Üstünlük Sende', color: '#4ade80' }
        : ratio >= 0.85
          ? { text: 'Çetin Çarpışma — Taktik Şart', color: '#facc15' }
          : { text: 'Çok Riskli! Taktikle Çevir', color: '#f87171' };

    return (
      <div className="modal-backdrop">
        <div className="sheet-card battle-prep">
          <div className="sheet-header">
            <div>
              <div className="eyebrow">
                {assaultStages.length > 1
                  ? `${isFortress ? '🏰 3 KATMANLI KALE KUŞATMASI' : '🔥 2 KATMANLI YERLEŞİM BASKINI'} • ${enemyFaction.icon} ${enemyFaction.label.toLocaleUpperCase('tr-TR')}`
                  : `MEYDAN MUHAREBESİ • ${enemyFaction.icon} ${enemyFaction.label.toLocaleUpperCase('tr-TR')}`}
              </div>
              <h2>{targetName}</h2>
            </div>
            <span className="pill-badge" style={{ borderColor: verdict.color, color: verdict.color }}>
              {verdict.text}
            </span>
          </div>

          {assaultStages.length > 1 && (
            <div className="siege-stages-preview">
              {assaultStages.map((stItem, idx) => (
                <span key={stItem.index} className="siege-stage-pill">
                  {idx + 1}. {stItem.title}
                </span>
              ))}
            </div>
          )}

          <div className="versus-bar">
            <div className="vs-box player">
              <span>SENİN BİRLİĞİN</span>
              <strong className="pos">⚔ {totalPlayerPower}</strong>
              <small>{state.soldiers.filter((s) => s.woundedDays === 0 || s.isHero).length} hazır er</small>
            </div>
            <div className="vs-mid">VS</div>
            <div className="vs-box enemy">
              <span>DÜŞMAN ORDUSU</span>
              <strong className="neg">☠ {enemyPower}</strong>
              <small>{enemyRawCount}+ savaşçı</small>
            </div>
          </div>

          {(state.battleBuffs?.atkBoost || (state.battleBuffs?.startKpBonus || 0) > 0) && (
            <div className="res-highlight good" style={{ fontSize: 11 }}>
              ✨ Aktif Savaş Hazırlığı:
              {state.battleBuffs?.atkBoost ? ' 🪨 +%25 Hasar' : ''}
              {(state.battleBuffs?.startKpBonus || 0) > 0 ? ` 📯 +${state.battleBuffs.startKpBonus} Başlangıç KP` : ''}
            </div>
          )}

          <div className="climate-battle-note">
            <strong>{weatherDef.icon} {weatherDef.name} • {timeDef.icon} {timeDef.name}:</strong> {weatherDef.battleTip}
          </div>

          <div className="section-label">Bildiklerin Arasından Başlangıç Taktiği Seç</div>
          <div className={`formation-grid ${availableFormations.length === 1 ? 'single-col' : ''}`}>
            {availableFormations.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`formation-btn ${formation === f.id ? 'active' : ''}`}
                onClick={() => applyPrepFormation(f.id)}
              >
                <span className="f-title">{f.name}</span>
                <span className="f-bonus">{f.bonus}</span>
                <span className="f-desc">{f.desc}</span>
              </button>
            ))}
          </div>

          {readyAllies.length > 0 && (
            <>
              <div className="section-label">Müttefik Oba Desteği Çağır</div>
              <div className="ally-row">
                {readyAllies.map((tr) => (
                  <button
                    key={tr.id}
                    className={`ally-chip ${selectedAlly === tr.id ? 'active' : ''}`}
                    onClick={() => {
                      sound.playClick();
                      setSelectedAlly(selectedAlly === tr.id ? null : tr.id);
                    }}
                  >
                    {tr.name} (+{tr.allyBonusPower} Güç)
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="sheet-actions">
            <button className="btn-secondary" onClick={() => onFinish('retreat', null, 1)}>Vazgeç</button>
            <button className="btn-primary" onClick={startBattle}>
              <Swords size={16} /> {assaultStages.length > 1 ? 'Kuşatmayı Başlat!' : 'Meydana Çık!'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'stage_clear') {
    const nextStage = assaultStages[stageIdx + 1];
    const survivors = fightersRef.current.filter((f) => f.side !== 'enemy' && f.hp > 0).length;
    return (
      <div className="modal-backdrop">
        <div className="sheet-card rankup-card">
          <div className="rankup-banner">
            <div className="rankup-emblem">🔥</div>
            <div className="eyebrow" style={{ color: '#5eead4' }}>
              AŞAMA {stageIdx + 1}/{assaultStages.length} GEÇİLDİ!
            </div>
            <h2>{currentStage.title.toLocaleUpperCase('tr-TR')} DÜŞTÜ</h2>
          </div>

          <p className="rankup-quote">{currentStage.breachText}</p>

          <div className="chronicle-section">
            <div className="chronicle-title pos">⚔️ SIRADAKİ KATMAN: AŞAMA {stageIdx + 2}/{assaultStages.length}</div>
            <div className="res-highlight info">
              🏰 <strong>{nextStage?.title}</strong> — Düşmanın iç savunma hattı bekliyor!
            </div>
            <div className="res-highlight good">
              🛡️ Ayakta Kalan Birlik: <strong>{survivors} savaşçı</strong> • Toparlanma: <strong>+%26 Can & +3 KP</strong>
            </div>
          </div>

          <div className="sheet-actions">
            <button
              className="btn-secondary"
              onClick={() => {
                const aliveHp = fightersRef.current
                  .filter((f) => f.side !== 'enemy' && f.hp > 0)
                  .reduce((a, b) => a + b.hp, 0);
                onFinish(
                  'retreat',
                  selectedAlly,
                  aliveHp / Math.max(1, initMaxPlayerHpRef.current),
                  buildCombatStats('retreat')
                );
              }}
            >
              Geri Çekil
            </button>
            <button className="btn-primary" onClick={advanceToNextStage}>
              <Swords size={16} /> İleri Hücum Et!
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
          <div className="hp-label">
            SENİN ORDUN • 🛡{unitCounts.pInf} 🏹{unitCounts.pArc} 🐎{unitCounts.pCav}
          </div>
          <div className="hp-track">
            <div className="hp-fill player" style={{ width: `${playerPct}%` }} />
          </div>
        </div>
        <button className="icon-btn-sm" onClick={() => setPaused((p) => !p)} title="Duraklat">
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
        <div className="hp-col right">
          <div className="hp-label">
            {assaultStages.length > 1 ? `AŞAMA ${stageIdx + 1}/${assaultStages.length} • ` : ''}
            {enemyFaction.icon} ({unitCounts.eTotal}) • {elapsedSec}s
          </div>
          <div className="hp-track">
            <div className="hp-fill enemy" style={{ width: `${enemyPct}%` }} />
          </div>
        </div>
      </div>

      <div className="battle-canvas-wrap">
        <canvas ref={canvasRef} className="battle-canvas" />
        <div className={`battle-banner ${bossWarning ? 'boss-alert' : ''}`}>
          {bossWarning || bannerMsg}
        </div>
        {rageActive > 0 && (
          <div className="buff-strip">
            <span className="buff-pill orange">🔥 Börü Narası {rageActive.toFixed(1)}s</span>
          </div>
        )}
      </div>

      <div className="battle-hud-bottom">
        {/* 3 SEPARATE UNIT-CLASS LIVE COMMAND ROWS (PİYADE / OKÇU / SÜVARİ) */}
        <div className="unit-cmd-panel">
          <div className="unit-cmd-row">
            <span className="unit-tag inf"><Shield size={12} /> Piyade</span>
            <div className="unit-cmd-btns">
              <button className={infOrder === 'duvar' ? 'active' : ''} onClick={() => changeInfOrder('duvar')}>Kalkan</button>
              <button className={infOrder === 'hucum' ? 'active' : ''} onClick={() => changeInfOrder('hucum')}>Hücum</button>
              <button className={infOrder === 'geri' ? 'active' : ''} onClick={() => changeInfOrder('geri')}>Geri</button>
            </div>
          </div>

          <div className="unit-cmd-row">
            <span className="unit-tag arc">🏹 Okçu</span>
            <div className="unit-cmd-btns">
              <button className={arcOrder === 'yaylim' ? 'active' : ''} onClick={() => changeArcOrder('yaylim')}>Yaylım</button>
              <button className={arcOrder === 'serbest' ? 'active' : ''} onClick={() => changeArcOrder('serbest')}>Serbest</button>
              <button className={arcOrder === 'geri' ? 'active' : ''} onClick={() => changeArcOrder('geri')}>Geri</button>
            </div>
          </div>

          <div className="unit-cmd-row">
            <span className="unit-tag cav">🐎 Süvari</span>
            <div className="unit-cmd-btns">
              <button className={cavOrder === 'kanat' ? 'active' : ''} onClick={() => changeCavOrder('kanat')}>Kanat</button>
              <button className={cavOrder === 'yarma' ? 'active' : ''} onClick={() => changeCavOrder('yarma')}>Yarma</button>
              <button className={cavOrder === 'ricat' ? 'active' : ''} onClick={() => changeCavOrder('ricat')}>Ricat</button>
            </div>
          </div>
        </div>

        {/* COMMANDER SPECIAL POWERS */}
        <div className="kp-row">
          <span>Komutan Puanı (KP): <strong>{kp} / 10</strong></span>
          <div className="kp-pips">
            {Array.from({ length: 10 }).map((_, i) => (
              <span key={i} className={`kp-pip ${i < kp ? 'filled' : ''}`} />
            ))}
          </div>
        </div>

        <div className="order-grid">
          <button className="order-btn" disabled={kp < 3} onClick={() => triggerCommanderOrder('volley')}>
            <Wind size={14} />
            <span>Ok Yağmuru</span>
            <small>3 KP</small>
          </button>
          <button className="order-btn" disabled={kp < 4} onClick={() => triggerCommanderOrder('rage')}>
            <Flame size={14} />
            <span>Börü Narası</span>
            <small>4 KP • Şifa</small>
          </button>
          <button
            className={`order-btn ${hasReachedRank(state.rank, 'sancak_beyi') ? 'royal-order' : ''}`}
            disabled={!hasReachedRank(state.rank, 'sancak_beyi') || kp < 5}
            onClick={() => triggerCommanderOrder('royal')}
          >
            <Swords size={14} />
            <span>{state.rank === 'sultan' ? 'Sultan Fermanı' : 'Sancak Hücumu'}</span>
            <small>{hasReachedRank(state.rank, 'sancak_beyi') ? '5 KP • Yıkıcı' : '🔒 Sancak Beyi'}</small>
          </button>
          <button className="order-btn retreat-btn" onClick={() => triggerCommanderOrder('retreat')}>
            <Flag size={14} />
            <span>Ricat</span>
            <small>Çekil</small>
          </button>
        </div>
      </div>
    </div>
  );
};
