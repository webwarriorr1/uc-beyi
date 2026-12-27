import React, { useEffect, useRef, useState } from 'react';
import { BattleCombatStats, BattleFormation, ConsumableId, GameState, MapNode, SkirmishTarget, TribeId } from '../types/game';
import {
  computeQuickSquadPower,
  getAlliancePressureInfo,
  getDirlikEffects,
  getEffectiveAllyBonusPower,
  getEffectiveNodeStrength,
} from '../engine/gameLogic';
import {
  BATTLEFIELD_ASSETS,
  CONSUMABLES,
  DIFFICULTY_DEFS,
  getEnemyFactionVisuals,
  getRankDef,
  hasReachedRank,
  pickBattlefieldBackground,
  PORTRAIT_PATHS,
  SOLDIER_ROLES,
  TIME_INFO,
  WAR_TACTICS,
  WEATHER_INFO,
} from '../data/worldData';
import { getWarlordByNodeId } from '../data/warlords';
import { buildHeroVisualProfile, drawAnimatedWarrior, hashVariantSeed } from '../engine/warriorRenderer';
import { drawClimateAtmosphere } from '../engine/weatherRenderer';
import { sound } from '../engine/sound';
import { Pause, Play, Shield, Swords, Flag, Wind, Flame, ShieldCheck } from 'lucide-react';

interface BattleArenaProps {
  state: GameState;
  node?: MapNode | null;
  skirmish?: SkirmishTarget | null;
  onUseConsumable?: (id: ConsumableId) => string;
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
  hasTowerVolley: boolean;
  breachText: string;
}

interface Fighter {
  id: number;
  soldierId?: string;
  displayName?: string;
  roleTitle?: string;
  damageDealt?: number;
  kills?: number;
  isCompanion?: boolean;
  variantSeed?: number;
  side: 'player' | 'ally' | 'enemy';
  unitClass: UnitClass;
  tier: 1 | 2 | 3; // 1: Acemi/recruit, 2: Seasoned Alp/Kemankeş, 3: Elite Sipahi/Akıncı/Bölükbaşı/Hero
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
  arcHeight?: number;
  isVolley?: boolean;
  isCannon?: boolean;
  speed?: number;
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

const ENEMY_PHASE_LABEL: Record<EnemyPhase, { label: string; icon: string; tone: string }> = {
  duzen: { label: 'Saf Düzeni', icon: '⚔️', tone: 'neutral' },
  kalkan: { label: 'Kalkan Duvarı', icon: '🛡️', tone: 'warn' },
  hucum: { label: 'Ağır Hücum', icon: '🔥', tone: 'danger' },
  kanat: { label: 'Kanat Kuşatması', icon: '🐎', tone: 'danger' },
};

export const BattleArena: React.FC<BattleArenaProps> = ({ state, node, skirmish, onUseConsumable, onFinish }) => {
  const [prepKitFeedback, setPrepKitFeedback] = useState<string | null>(null);
  const [prepKitOpen, setPrepKitOpen] = useState(false);
  const targetName = node?.name || skirmish?.name || 'Meydan Muharebesi';
  const targetTerrain = node?.terrain || skirmish?.terrain || 'bozkir';
  const nodeStrength = node ? getEffectiveNodeStrength(state, node) : null;
  const isFortress = targetTerrain === 'kale' || node?.type === 'fortress';
  const isFinalArmy = node?.type === 'mongol';
  const isThreeStageAssault = !!nodeStrength?.isSiege3Stage || isFortress || isFinalArmy;
  const diffMult = DIFFICULTY_DEFS[state.difficulty || 'normal']?.enemyPowerMult || 1.0;
  // Single unified power math: settlements use live 3-region dynamic strength; skirmishes apply difficulty cleanly!
  const enemyPower = nodeStrength
    ? nodeStrength.power
    : Math.max(20, Math.round((skirmish?.enemyPower || 48) * diffMult));
  const enemyRawCount = nodeStrength ? nodeStrength.count : skirmish?.enemyCount || 5;
  const enemyFaction = getEnemyFactionVisuals(targetName, node?.type);
  const battlefieldBg = pickBattlefieldBackground(
    isFortress ? 'kale' : targetTerrain,
    state.weather || 'acik',
    state.timeOfDay || 'ogle',
    state.season
  );

  const isKostantiniyeFinal = node?.id === 'kostantiniye_sur';
  const kostPrep = state.kostantiniyePrep || {};

  // Layered Multi-Stage Siege & Stronghold Assaults
  // Kostantiniye Grand Finale uses 4 cinematic stages; standard fortresses use 3 stages!
  const assaultStages: AssaultStage[] = node
    ? isKostantiniyeFinal
      ? [
          {
            index: 0,
            title: 'Dış Hendek & Katafrakt Öncüleri',
            bgSrc: BATTLEFIELD_ASSETS.fortressClear,
            groundTopRatio: 0.56,
            groundHRatio: 0.36,
            enemyPowerScale: 0.68,
            enemyCountScale: 0.74,
            bossActive: false,
            hasTowerVolley: true,
            breachText: '🔥 DIŞ HENDEK AŞILDI! Şahi toplarının açtığı gedikten Theodosius Surlarına yükleniyoruz!',
          },
          {
            index: 1,
            title: 'Theodosius Surları — Sur Gediği',
            bgSrc: BATTLEFIELD_ASSETS.nightFire,
            groundTopRatio: 0.58,
            groundHRatio: 0.34,
            enemyPowerScale: 0.78,
            enemyCountScale: 0.82,
            bossActive: true,
            hasTowerVolley: true,
            breachText: '💥 BÜYÜK SURLAR YARILDI! Askerlerin bin yıllık surları aşıp imparatorluk avlusuna dökülüyor!',
          },
          {
            index: 2,
            title: 'İmparatorluk Hassa & Vareg Avlusu',
            bgSrc: BATTLEFIELD_ASSETS.siegeCourtyard,
            groundTopRatio: 0.7,
            groundHRatio: 0.25,
            enemyPowerScale: 0.88,
            enemyCountScale: 0.88,
            bossActive: true,
            hasTowerVolley: true,
            breachText: '⚔️ VAREG MUHAFIZLARI KIRILDI! Önümüzde artık tek bir kapı kaldı: İmparatorluk Sarayı!',
          },
          {
            index: 3,
            title: '👑 İmparatorluk Sarayı — Son Yüzleşme',
            bgSrc: BATTLEFIELD_ASSETS.siegeKeep,
            groundTopRatio: 0.7,
            groundHRatio: 0.21,
            enemyPowerScale: 0.98,
            enemyCountScale: 0.95,
            bossActive: true,
            hasTowerVolley: false,
            breachText: '👑 KOSTANTİNİYE FETHEDİLDİ! Bin yıllık surların üzerinde senin sancağın dalgalanıyor!',
          },
        ]
      : isFortress
      ? [
          {
            index: 0,
            title: 'Dış Surlar & Kale Kapısı',
            bgSrc: BATTLEFIELD_ASSETS.fortressClear,
            groundTopRatio: 0.56,
            groundHRatio: 0.36,
            enemyPowerScale: 0.7,
            enemyCountScale: 0.72,
            bossActive: true,
            hasTowerVolley: true,
            breachText: '🔥 KOÇBAŞI KALE KAPISINI PARÇALADI! Askerlerin surlardan içeri akıyor!',
          },
          {
            index: 1,
            title: 'Kale İç Avlusu',
            bgSrc: BATTLEFIELD_ASSETS.siegeCourtyard,
            groundTopRatio: 0.7,
            groundHRatio: 0.25,
            enemyPowerScale: 0.8,
            enemyCountScale: 0.82,
            bossActive: true,
            hasTowerVolley: true,
            breachText: '⚔️ İÇ AVLU ELE GEÇİRİLDİ! Sırada en çetin hat: Tekfur İç Kalesi!',
          },
          {
            index: 2,
            title: 'İç Kale & Tekfur Burcu',
            bgSrc: BATTLEFIELD_ASSETS.siegeKeep,
            groundTopRatio: 0.7,
            groundHRatio: 0.21,
            enemyPowerScale: 0.9,
            enemyCountScale: 0.9,
            bossActive: true,
            hasTowerVolley: false,
            breachText: '🚩 TEKFUR BURCU DÜŞTÜ! Sancağın kalenin en yüksek burcuna çekildi!',
          },
        ]
      : isFinalArmy
        ? [
            {
              index: 0,
              title: 'Öncü Süvari & Okçu Hattı',
              bgSrc: battlefieldBg.src,
              groundTopRatio: 0.56,
              groundHRatio: 0.36,
              enemyPowerScale: 0.72,
              enemyCountScale: 0.74,
              bossActive: true,
              hasTowerVolley: false,
              breachText: '🔥 BOZKIR ÖNCÜLERİ YARILDI! Büyük ordugâhın merkezine dalıyoruz!',
            },
            {
              index: 1,
              title: 'Büyük Ordugâh Merkezi',
              bgSrc: BATTLEFIELD_ASSETS.campAssault,
              groundTopRatio: 0.62,
              groundHRatio: 0.32,
              enemyPowerScale: 0.82,
              enemyCountScale: 0.84,
              bossActive: true,
              hasTowerVolley: false,
              breachText: '⚔️ MERKEZ HATTI ÇÖKTÜ! Sırada Noyan’ın Kırmızı Otağı var!',
            },
            {
              index: 2,
              title: 'Noyan’ın Kırmızı Otağı',
              bgSrc: BATTLEFIELD_ASSETS.campAssault,
              groundTopRatio: 0.64,
              groundHRatio: 0.3,
              enemyPowerScale: 0.92,
              enemyCountScale: 0.92,
              bossActive: true,
              hasTowerVolley: false,
              breachText: '🚩 NOYAN’IN TUĞU İNDİRİLDİ! Anadolu’nun kaderi değişti!',
            },
          ]
        : [
            {
              index: 0,
              title: 'Dış Nöbet & Siper Hattı',
              bgSrc: battlefieldBg.src,
              groundTopRatio: 0.56,
              groundHRatio: 0.36,
              enemyPowerScale: 0.82,
              enemyCountScale: 0.78,
              bossActive: false,
              hasTowerVolley: false,
              breachText: '🔥 DIŞ SİPERLER YARILDI! Düşman kampının merkezine hücum zamanı!',
            },
            {
              index: 1,
              title: 'Ordugâh & Komutan Çadırı',
              bgSrc: BATTLEFIELD_ASSETS.campAssault,
              groundTopRatio: 0.62,
              groundHRatio: 0.32,
              enemyPowerScale: 0.98,
              enemyCountScale: 0.92,
              bossActive: true,
              hasTowerVolley: false,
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
          hasTowerVolley: false,
          breachText: '🏆 MEYDAN ZAFERİ!',
        },
      ];

  const getStageEnemyCount = (stage: AssaultStage): number => {
    if (assaultStages.length === 1) {
      return Math.max(1, Math.min(24, Math.round(enemyRawCount)));
    }
    const minStage = isThreeStageAssault ? 9 : 4;
    return Math.max(minStage, Math.min(22, Math.round(enemyRawCount * stage.enemyCountScale)));
  };

  // Accurate active player army composition (1-to-1 with real combat roster; warrior companions fight actively, support companions stay behind lines!)
  const activeSoldiers = state.soldiers.filter((s) => !s.isNonCombatant && (s.woundedDays === 0 || s.isHero));
  const heroRankDef = getRankDef(state.rank);
  const heroIsMounted = heroRankDef.mapMounted || !!state.equipped.mount;

  const classifySoldier = (s: (typeof activeSoldiers)[number]): { unitClass: UnitClass; mounted: boolean; ranged: boolean } => {
    if (s.isHero || s.role === 'bey') {
      return { unitClass: heroIsMounted ? 'cavalry' : 'infantry', mounted: heroIsMounted, ranged: false };
    }
    if (s.role === 'kemankes' || s.role === 'usta_kemankes') {
      return { unitClass: 'archer', mounted: false, ranged: true };
    }
    if (s.role === 'akinci' || s.role === 'sipahi') {
      return { unitClass: 'cavalry', mounted: true, ranged: false };
    }
    return { unitClass: 'infantry', mounted: false, ranged: false };
  };

  // Split learned tactics cleanly into 2 selectable slots:
  // 1) Rank & Battle Experience Formations ('rank')  2) Book & Special Combat Doctrines ('book')
  const knownTacticIds: BattleFormation[] =
    state.unlockedTactics && state.unlockedTactics.length > 0 ? state.unlockedTactics : ['hucum'];
  const allLearnedTactics = knownTacticIds.map((id) => WAR_TACTICS[id]).filter(Boolean);
  const rankFormations = allLearnedTactics.filter((t) => t.category === 'rank');
  if (rankFormations.length === 0) rankFormations.push(WAR_TACTICS.hucum);
  const bookTactics = allLearnedTactics.filter((t) => t.category === 'book');

  const [phase, setPhase] = useState<'prep' | 'fighting' | 'stage_clear'>('prep');
  const [endingOverlay, setEndingOverlay] = useState<{ win: boolean; title: string; sub: string } | null>(null);
  const [stageIdx, setStageIdx] = useState(0);
  const [tacticTab, setTacticTab] = useState<'rank' | 'book'>('rank');
  const [formation, setFormation] = useState<BattleFormation>(rankFormations[0]?.id || 'hucum');
  const [bookTactic, setBookTactic] = useState<BattleFormation | null>(bookTactics[0]?.id || null);
  const [selectedAlly, setSelectedAlly] = useState<TribeId | null>(null);
  const [paused, setPaused] = useState(false);

  const currentStage = assaultStages[Math.min(stageIdx, assaultStages.length - 1)];
  const stageRef = useRef<AssaultStage>(currentStage);
  stageRef.current = currentStage;
  const stageIdxRef = useRef(0);
  stageIdxRef.current = stageIdx;
  const totalStagesRef = useRef(assaultStages.length);
  totalStagesRef.current = assaultStages.length;

  const initDef = WAR_TACTICS[rankFormations[0]?.id || 'hucum'];
  const [infOrder, setInfOrder] = useState<InfantryOrder>(initDef.defaults[0]);
  const [arcOrder, setArcOrder] = useState<ArcherOrder>(initDef.defaults[1]);
  const [cavOrder, setCavOrder] = useState<CavalryOrder>(initDef.defaults[2]);
  const [enemyPhase, setEnemyPhase] = useState<EnemyPhase>('duzen');
  const [bossWarning, setBossWarning] = useState<string | null>(null);
  const [towerWarning, setTowerWarning] = useState<string | null>(null);
  const [bannerTone, setBannerTone] = useState<'info' | 'enemy' | 'defense' | 'boss'>('info');

  const [kp, setKp] = useState(2);
  const [skillCd, setSkillCd] = useState<{ guard: number; volley: number; rage: number; royal: number }>({
    guard: 0,
    volley: 0,
    rage: 0,
    royal: 0,
  });
  const [elapsedSec, setElapsedSec] = useState(0);
  const [playerPct, setPlayerPct] = useState(100);
  const [enemyPct, setEnemyPct] = useState(100);
  const [unitCounts, setUnitCounts] = useState({ pInf: 0, pArc: 0, pCav: 0, eTotal: 0 });
  const [bannerMsg, setBannerMsg] = useState('Birlikler saf tuttu! Emirlerini ver, düşman hamlelerini savuştur!');
  const [rageActive, setRageActive] = useState(0);
  const [ironGuardActive, setIronGuardActive] = useState(0);
  const [ambushActive, setAmbushActive] = useState(0);
  const [shieldPct, setShieldPct] = useState(100);
  const [shieldBroken, setShieldBroken] = useState(false);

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
  const enemyPhaseTimerRef = useRef(8.5);
  const bossNextTimerRef = useRef(12.5);
  const bossChargeRef = useRef<{ kind: BossSpecialKind; timeLeft: number } | null>(null);
  const towerNextTimerRef = useRef(10.5);
  const towerChargeRef = useRef<{ timeLeft: number } | null>(null);

  const rageRef = useRef(0);
  const ironGuardRef = useRef(0);
  const ricatLureSecRef = useRef(0);
  const ambushBurstRef = useRef(0);
  const shieldDurRef = useRef(100);
  const shieldMaxRef = useRef(100);
  const shieldBrokenRef = useRef(false);
  const kpRef = useRef(2);
  const skillCdRef = useRef<{ guard: number; volley: number; rage: number; royal: number }>({
    guard: 0,
    volley: 0,
    rage: 0,
    royal: 0,
  });
  const finishedRef = useRef(false);
  const celebratingRef = useRef(false);
  const celebrationTimerRef = useRef(0);

  const battlePaceHpRef = useRef(1.0);
  const battlePaceCdRef = useRef(1.0);
  const initMaxPlayerHpRef = useRef(1);
  const initMaxEnemyHpRef = useRef(1);
  const initPlayerCountRef = useRef(1);
  const initEnemyCountRef = useRef(1);
  const cumulativeEnemiesTotalRef = useRef(0);
  const cumulativeEnemiesDefeatedRef = useRef(0);
  const arrowsFiredRef = useRef(0);
  const blockedHitsRef = useRef(0);
  const damageMitigatedRef = useRef(0);
  const tacticScoreRef = useRef<Record<string, number>>({
    'Piyade Kalkan Duvarı': 1,
    'Piyade İleri Hücumu': 0,
    'Okçu Yaylım Ateşi': 0,
    'Süvari Kanat Kuşatması': 0,
    'Süvari Merkez Yarması': 0,
    'Sahte Ricat Pususu': 0,
    'Kalkan Keneti Savunması': 0,
  });
  const shakeRef = useRef(0);
  const elapsedRef = useRef(0);

  // Audio channel rate-limiters & intensity-driven ambient director
  const lastMeleeSfxRef = useRef(0);
  const lastBowSfxRef = useRef(0);
  const lastHitSfxRef = useRef(0);
  const lastBlockKpRef = useRef(0);
  const lastGallopSfxRef = useRef(0);
  const lastWalkSfxRef = useRef(0);
  const lastWhinnySfxRef = useRef(0);
  const lastStruggleSfxRef = useRef(0);
  const lastShoutSfxRef = useRef(0);
  const lastRegenTickRef = useRef(0);

  const buildCombatStats = (outcome: 'victory' | 'defeat' | 'retreat'): BattleCombatStats => {
    const fighters = fightersRef.current;
    const pAlive = fighters.filter((f) => f.side !== 'enemy' && f.hp > 0).length;
    const eAliveList = fighters.filter((f) => f.side === 'enemy' && f.hp > 0);
    const eAlive = eAliveList.length;
    const eHpRemaining = eAliveList.reduce((a, b) => a + b.hp, 0);
    const stageEnemyHpRatio = eHpRemaining / Math.max(1, initMaxEnemyHpRef.current);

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

    const fallenSoldierIds: string[] = [];
    const soldierHpRatios: Record<string, number> = {};
    let bestMvp: Fighter | null = null;
    let bestMvpScore = 0;
    for (const f of fighters) {
      if (f.side === 'player' && f.soldierId) {
        const ratio = Math.max(0, Math.min(1, f.hp / Math.max(1, f.maxHp)));
        soldierHpRatios[f.soldierId] = ratio;
        if (f.hp <= 0) {
          fallenSoldierIds.push(f.soldierId);
        }
        const dmgDone = Math.round(f.damageDealt || 0);
        const kCount = f.kills || 0;
        const mvpScore = kCount * 110 + dmgDone + (f.tier >= 3 ? 18 : f.tier === 2 ? 8 : 0);
        if (mvpScore > bestMvpScore && (kCount > 0 || dmgDone >= 25)) {
          bestMvpScore = mvpScore;
          bestMvp = f;
        }
      }
    }

    return {
      durationSec: dur,
      enemiesDefeated,
      enemyTotal,
      playerSurvived: pAlive,
      playerTotal: initPlayerCountRef.current,
      arrowsFired: arrowsFiredRef.current,
      decisiveTactic: bestTactic,
      xpGained:
        outcome === 'victory'
          ? 24 + Math.round(Math.pow(Math.max(15, enemyPower), 0.58) * 1.45)
          : 0,
      narrative,
      enemyHpRemainingRatio: outcome === 'victory' ? 0 : stageEnemyHpRatio,
      blockedHits: blockedHitsRef.current,
      damageMitigated: Math.round(damageMitigatedRef.current),
      stageReached: stageIdxRef.current + 1,
      totalStages: totalStagesRef.current,
      fallenSoldierIds,
      soldierHpRatios,
      mvpUnit: bestMvp
        ? {
            name: bestMvp.displayName || bestMvp.roleTitle || 'Kıdemli Alp',
            roleTitle: bestMvp.roleTitle || 'Alp',
            tier: bestMvp.tier,
            kills: bestMvp.kills || 0,
            damageDealt: Math.round(bestMvp.damageDealt || 0),
          }
        : undefined,
    };
  };

  pausedRef.current = paused;
  infOrderRef.current = infOrder;
  arcOrderRef.current = arcOrder;
  cavOrderRef.current = cavOrder;

  const readyAllies = (Object.keys(state.tribes) as TribeId[])
    .map((id) => state.tribes[id])
    .filter((t) => t.relation >= 60 && t.allyCooldownDays === 0);

  const dirlikFx = getDirlikEffects(state.moral);
  const playerBasePower = computeQuickSquadPower(state);
  const allyBonus = selectedAlly ? getEffectiveAllyBonusPower(state, state.tribes[selectedAlly]) : 0;
  const buffAtkMult = state.battleBuffs?.atkBoost ? 1.25 : 1.0;
  const totalPlayerPower = Math.round((playerBasePower + allyBonus) * buffAtkMult);

  // Unified strength display: enemyPower already reflects regional & stronghold scale; add only solo coalition pressure!
  const alliancePressure = getAlliancePressureInfo(state, node);
  const effectiveEnemyPower = Math.round(enemyPower * alliancePressure.enemyPowerMult);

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

  /** Build an honest, exact-count enemy wave for the given stage */
  const buildEnemyWave = (
    stage: AssaultStage,
    startId: number,
    paceHpMult: number
  ): Fighter[] => {
    const wave: Fighter[] = [];
    let idCur = startId;

    const stageCount = getStageEnemyCount(stage);
    const stagePower = Math.max(24, Math.round(effectiveEnemyPower * stage.enemyPowerScale));

    // Exact class distribution that ALWAYS sums to stageCount!
    let eArc = 0;
    let eCav = 0;
    if (stageCount === 3) {
      eArc = 1;
      eCav = 0;
    } else if (stageCount >= 4) {
      const arcRatio = isFortress ? 0.34 : isFinalArmy ? 0.3 : 0.28;
      const cavRatio = isFinalArmy
        ? 0.32
        : isFortress
          ? stage.index === 0
            ? 0.14
            : 0.18
          : enemyPower >= 60
            ? 0.22
            : 0.14;
      eArc = Math.max(1, Math.round(stageCount * arcRatio));
      eCav = stageCount >= 5 ? Math.max(1, Math.round(stageCount * cavRatio)) : Math.round(stageCount * cavRatio);
      if (eArc + eCav >= stageCount) {
        eCav = Math.max(0, stageCount - eArc - 1);
      }
    }
    const eInf = Math.max(1, stageCount - eArc - eCav);

    const eUnitPower = Math.max(7.5, stagePower / Math.max(1, stageCount));
    const enemyTier: 1 | 2 | 3 = eUnitPower >= 22 || isThreeStageAssault ? 3 : eUnitPower >= 14 ? 2 : 1;
    const eColor = enemyFaction.primary;

    // Home-turf stronghold defense bonus (calibrated cleanly with the unified regional power scale)
    const fortHpMult = isThreeStageAssault
      ? 1.06 + stage.index * 0.04
      : node
        ? 1.04 + stage.index * 0.04
        : 1.0;
    const fortAtkMult = isThreeStageAssault
      ? 1.04 + stage.index * 0.03
      : node
        ? 1.02 + stage.index * 0.03
        : 1.0;

    for (let i = 0; i < eInf; i++) {
      const lane = eInf === 1 ? 0.5 : 0.18 + (i / (eInf - 1)) * 0.64;
      const isLeader = eCav === 0 && i === Math.floor(eInf / 2);
      const maxHp = Math.round((56 + eUnitPower * 7.8) * (isLeader ? 1.2 : 1.0) * paceHpMult * fortHpMult);
      wave.push({
        id: idCur++,
        side: 'enemy',
        unitClass: 'infantry',
        tier: enemyTier,
        x: 0.74 - (i % 2) * 0.03,
        y: lane,
        laneY: lane,
        flankSide: i < eInf / 2 ? -1 : 1,
        hp: maxHp,
        maxHp,
        atk: Math.round((3.0 + eUnitPower * 0.42) * (isLeader ? 1.14 : 1.0) * fortAtkMult),
        ranged: false,
        mounted: false,
        isHero: isLeader,
        color: eColor,
        cooldown: Math.random() * 0.6,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: i === Math.floor(eInf / 2),
      });
    }

    for (let i = 0; i < eArc; i++) {
      const lane = eArc === 1 ? 0.5 : 0.22 + (i / (eArc - 1)) * 0.56;
      const maxHp = Math.round((46 + eUnitPower * 5.7) * paceHpMult * (isFortress ? 1.2 : 1.0));
      wave.push({
        id: idCur++,
        side: 'enemy',
        unitClass: 'archer',
        tier: enemyTier,
        x: 0.88 - (i % 2) * 0.03,
        y: lane,
        laneY: lane,
        flankSide: i < eArc / 2 ? -1 : 1,
        hp: maxHp,
        maxHp,
        atk: Math.round((3.2 + eUnitPower * 0.41) * weatherDef.rangedAtkMult * (isFortress ? 1.22 : 1.0)),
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
      const lane = eCav === 1 ? 0.22 : flankSide === -1 ? 0.14 + Math.floor(i / 2) * 0.08 : 0.86 - Math.floor(i / 2) * 0.08;
      const isBossRider = i === 0;
      const maxHp = Math.round((64 + eUnitPower * 8.2) * (isBossRider ? 1.22 : 1.0) * paceHpMult * fortHpMult);
      wave.push({
        id: idCur++,
        side: 'enemy',
        unitClass: 'cavalry',
        tier: enemyTier,
        x: 0.81,
        y: lane,
        laneY: lane,
        flankSide,
        hp: maxHp,
        maxHp,
        atk: Math.round((3.5 + eUnitPower * 0.45) * cavWeatherMult * (isBossRider ? 1.14 : 1.0) * fortAtkMult),
        ranged: false,
        mounted: true,
        isHero: isBossRider,
        color: eColor,
        cooldown: Math.random() * 0.6,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: isBossRider,
      });
    }

    return wave;
  };

  const startBattle = () => {
    sound.playBattleCry();
    const list: Fighter[] = [];
    let nextId = 1;

    const smithAtk =
      (state.buildings.demirci === 1 ? 3 : state.buildings.demirci === 2 ? 6 : state.buildings.demirci >= 3 ? 10 : 0) +
      (state.companions?.includes('turgut') ? 3 : 0);
    const smithDef =
      (state.buildings.demirci === 1 ? 2 : state.buildings.demirci === 2 ? 4 : state.buildings.demirci >= 3 ? 7 : 0) +
      (state.companions?.includes('balaban') ? 3 : 0);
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

    // Compute battle-size pacing multipliers so larger battles & sieges naturally last longer!
    const allyCount = selectedAlly ? 3 : 0;
    const totalPlannedEnemies = assaultStages.reduce((acc, st) => acc + getStageEnemyCount(st), 0);
    const battleScale = activeSoldiers.length + allyCount + totalPlannedEnemies;
    const paceHpMult = Math.min(2.35, 0.76 + battleScale * 0.042 + (isFortress ? 0.25 : node ? 0.08 : 0));
    const paceCdMult = Math.min(1.32, 0.92 + battleScale * 0.011);
    battlePaceHpRef.current = paceHpMult;
    battlePaceCdRef.current = paceCdMult;

    // Combined bonuses from BOTH selected slots: 1) Rank Formation + 2) Book/Special Doctrine
    const tacticDef = WAR_TACTICS[formation] || WAR_TACTICS.hucum;
    const bookDef = bookTactic ? WAR_TACTICS[bookTactic] : null;
    const mergeMult = (a?: number, b?: number) => 1 + ((a || 1) - 1) + ((b || 1) - 1);
    const formInfHp = mergeMult(tacticDef.infHpMult, bookDef?.infHpMult);
    const formInfAtk = mergeMult(tacticDef.infAtkMult, bookDef?.infAtkMult);
    const formArcAtk = mergeMult(tacticDef.arcAtkMult, bookDef?.arcAtkMult);
    const formCavAtk = mergeMult(tacticDef.cavAtkMult, bookDef?.cavAtkMult);
    const formCavHp = mergeMult(tacticDef.cavHpMult, bookDef?.cavHpMult);
    const tacticExtraKp = (tacticDef.extraKp || 0) + (bookDef?.extraKp || 0);

    // Ground each player soldier's real combat stats in their ACTUAL rank/tier & equipment
    // (Raw unranked Acemi are noticeably weaker than promoted Alp / Kemankeş / Sipahi!)
    const getSoldierTier = (s: GameState['soldiers'][number]): { tier: 1 | 2 | 3; mult: number } => {
      if (s.isHero) return { tier: 3, mult: 1.04 + Math.min(5, heroRankDef.tier - 1) * 0.06 };
      if (s.role === 'acemi') return { tier: 1, mult: 0.72 };
      if (s.role === 'alp' || s.role === 'kemankes') return { tier: 2, mult: 1.0 };
      return { tier: 3, mult: 1.26 }; // akinci, sipahi, bolukbasi
    };
    const armyGlobalMult =
      dirlikFx.combatMult *
      (1 + heroRankDef.powerBonusPct / 100) *
      (state.beylikCharter === 'akin' ? 1.15 : 1.0) *
      buffAtkMult;

    const getIndividualUnitPower = (s: GameState['soldiers'][number]) => {
      const { mult } = getSoldierTier(s);
      const a = s.atk + smithAtk + (s.isHero ? eqAtk : 0);
      const d = s.def + smithDef + (s.isHero ? eqDef : 0);
      // Matches computeQuickSquadPower directly so displayed army power == real battle strength!
      const base = (a * 0.86 + d * 0.62 + s.maxHp * 0.08) * mult;
      return Math.max(10, base * (0.55 + armyGlobalMult * 0.45));
    };

    // Group indices by class for clean formation placement (0 units in a class => 0 spawned!)
    const classified = activeSoldiers.map((s) => ({
      soldier: s,
      unitPower: getIndividualUnitPower(s),
      tier: getSoldierTier(s).tier,
      ...classifySoldier(s),
    }));
    const infGroup = classified.filter((c) => c.unitClass === 'infantry');
    const arcGroup = classified.filter((c) => c.unitClass === 'archer');
    const cavGroup = classified.filter((c) => c.unitClass === 'cavalry');

    // 1. Player Infantry (1-to-1 with real roster & real troop tier!)
    infGroup.forEach((entry, i) => {
      const { soldier, unitPower, tier } = entry;
      const lane = infGroup.length === 1 ? 0.5 : 0.2 + (i / (infGroup.length - 1)) * 0.6;
      const loyalAtkMult = soldier.fromOwnOba ? 1.08 : 1.0;
      const siegeRamHpMult = isKostantiniyeFinal && kostPrep.kocbasi_kule ? 1.15 : 1.0;
      const tierHpScale = tier === 1 ? 0.82 : tier === 2 ? 1.0 : 1.18;
      const maxHp = Math.round(
        (82 + unitPower * 7.6 + (soldier.isHero ? eqDef * 2.5 : 0)) * tierHpScale * formInfHp * paceHpMult * siegeRamHpMult
      );
      const startHp = Math.max(Math.round(maxHp * 0.35), Math.round(maxHp * (soldier.hp / Math.max(1, soldier.maxHp))));
      list.push({
        id: nextId++,
        soldierId: soldier.id,
        displayName: soldier.isHero || soldier.isCompanion ? soldier.name : SOLDIER_ROLES[soldier.role].name,
        roleTitle: SOLDIER_ROLES[soldier.role].name,
        damageDealt: 0,
        kills: 0,
        isCompanion: !!soldier.isCompanion,
        variantSeed: hashVariantSeed(soldier.id) + i,
        side: 'player',
        unitClass: 'infantry',
        tier,
        x: soldier.isHero ? 0.25 : 0.24 + (i % 2) * 0.03,
        y: lane,
        laneY: lane,
        flankSide: i < infGroup.length / 2 ? -1 : 1,
        hp: startHp,
        maxHp,
        atk: Math.round((4.2 + unitPower * 0.39) * formInfAtk * loyalAtkMult),
        ranged: false,
        mounted: false,
        isHero: !!soldier.isHero,
        color: soldier.isHero
          ? heroRankDef.primaryColor
          : soldier.isCompanion
            ? '#0f766e'
            : tier === 1
              ? '#8c5332'
              : tier === 2
                ? '#b91c1c'
                : '#7f1d1d',
        cooldown: Math.random() * 0.55,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: soldier.isHero ? heroRankDef.mapHasBanner : i === Math.floor(infGroup.length / 2) && !heroRankDef.mapHasBanner,
      });
    });

    // 2. Player Archers (Distinct impactful ranged role — ONLY spawned if player actually has archers!)
    arcGroup.forEach((entry, i) => {
      const { soldier, unitPower, tier } = entry;
      const lane = arcGroup.length === 1 ? 0.5 : 0.22 + (i / (arcGroup.length - 1)) * 0.56;
      const loyalAtkMult = soldier.fromOwnOba ? 1.08 : 1.0;
      const siegeRamHpMult = isKostantiniyeFinal && kostPrep.kocbasi_kule ? 1.15 : 1.0;
      const maxHp = Math.round((64 + unitPower * 5.6) * paceHpMult * siegeRamHpMult);
      const startHp = Math.max(Math.round(maxHp * 0.35), Math.round(maxHp * (soldier.hp / Math.max(1, soldier.maxHp))));
      list.push({
        id: nextId++,
        soldierId: soldier.id,
        displayName: soldier.isHero || soldier.isCompanion ? soldier.name : SOLDIER_ROLES[soldier.role].name,
        roleTitle: SOLDIER_ROLES[soldier.role].name,
        damageDealt: 0,
        kills: 0,
        isCompanion: !!soldier.isCompanion,
        variantSeed: hashVariantSeed(soldier.id) + i,
        side: 'player',
        unitClass: 'archer',
        tier,
        x: 0.1 + (i % 2) * 0.03,
        y: lane,
        laneY: lane,
        flankSide: i < arcGroup.length / 2 ? -1 : 1,
        hp: startHp,
        maxHp,
        atk: Math.round((5.8 + unitPower * 0.49) * rangedWeatherMult * formArcAtk * loyalAtkMult),
        ranged: true,
        mounted: false,
        isHero: false,
        color: soldier.isCompanion ? '#0f766e' : tier >= 3 ? '#b45309' : '#d97706',
        cooldown: Math.random() * 0.65,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: false,
      });
    });

    // 3. Player Cavalry (ONLY spawned if Hero is mounted or player has Akıncı/Sipahi!)
    cavGroup.forEach((entry, i) => {
      const { soldier, unitPower, tier } = entry;
      const flankSide: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const lane =
        cavGroup.length === 1
          ? 0.22
          : flankSide === -1
            ? 0.14 + Math.floor(i / 2) * 0.08
            : 0.84 - Math.floor(i / 2) * 0.08;
      const loyalAtkMult = soldier.fromOwnOba ? 1.08 : 1.0;
      const siegeRamHpMult = isKostantiniyeFinal && kostPrep.kocbasi_kule ? 1.15 : 1.0;
      const maxHp = Math.round(
        (96 + unitPower * 8.0 + (soldier.isHero ? eqDef * 3 : 0)) * formCavHp * paceHpMult * siegeRamHpMult
      );
      const startHp = Math.max(Math.round(maxHp * 0.35), Math.round(maxHp * (soldier.hp / Math.max(1, soldier.maxHp))));
      list.push({
        id: nextId++,
        soldierId: soldier.id,
        displayName: soldier.isHero || soldier.isCompanion ? soldier.name : SOLDIER_ROLES[soldier.role].name,
        roleTitle: SOLDIER_ROLES[soldier.role].name,
        damageDealt: 0,
        kills: 0,
        isCompanion: !!soldier.isCompanion,
        variantSeed: hashVariantSeed(soldier.id) + i,
        side: 'player',
        unitClass: 'cavalry',
        tier,
        x: soldier.isHero ? 0.19 : 0.15,
        y: lane,
        laneY: lane,
        flankSide,
        hp: startHp,
        maxHp,
        atk: Math.round((5.0 + unitPower * 0.43) * cavWeatherMult * formCavAtk * loyalAtkMult),
        ranged: false,
        mounted: true,
        isHero: !!soldier.isHero,
        color: soldier.isHero
          ? heroRankDef.primaryColor
          : soldier.isCompanion
            ? '#0f766e'
            : tier >= 3
              ? '#7c2d12'
              : '#991b1b',
        cooldown: Math.random() * 0.5,
        walkPhase: Math.random() * 6,
        attackSwing: 0,
        hitFlash: 0,
        hasBanner: !!soldier.isHero && heroRankDef.mapHasBanner,
      });
    });

    // 4. Optional Allied Tribe Reinforcements (3-4 elite tribe specialists scaled to player army power!)
    if (selectedAlly) {
      const tr = state.tribes[selectedAlly];
      const effAllyPow = getEffectiveAllyBonusPower(state, tr);
      const allyCountSpawn = effAllyPow >= 260 ? 4 : 3;
      const allyUnitPow = Math.max(15, (effAllyPow * buffAtkMult) / allyCountSpawn);
      for (let a = 0; a < allyCountSpawn; a++) {
        const mounted = selectedAlly === 'bozok';
        const ranged = selectedAlly === 'yaylaci';
        const uClass: UnitClass = mounted ? 'cavalry' : ranged ? 'archer' : 'infantry';
        const lane = allyCountSpawn === 4 ? 0.2 + a * 0.2 : 0.24 + a * 0.26;
        const hp = Math.round((86 + allyUnitPow * 7.4) * paceHpMult);
        list.push({
          id: nextId++,
          side: 'ally',
          unitClass: uClass,
          tier: effAllyPow >= 200 ? 3 : 2,
          x: ranged ? 0.09 : 0.18,
          y: lane,
          laneY: lane,
          flankSide: a < allyCountSpawn / 2 ? -1 : 1,
          hp,
          maxHp: hp,
          atk: Math.round((4.8 + allyUnitPow * 0.42) * (ranged ? rangedWeatherMult * 1.15 : mounted ? cavWeatherMult : 1.0)),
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

    // 4B. Haliç Night Landing Reinforcements (2 elite amphibious flankers during Kostantiniye siege!)
    if (isKostantiniyeFinal && kostPrep.halic_cikarma) {
      for (let h = 0; h < 2; h++) {
        const lane = h === 0 ? 0.16 : 0.84;
        const hp = Math.round(280 * paceHpMult);
        list.push({
          id: nextId++,
          displayName: 'Haliç Çıkarma Alpi',
          roleTitle: 'Çıkarma Akıncısı',
          side: 'ally',
          unitClass: 'cavalry',
          tier: 3,
          x: 0.22,
          y: lane,
          laneY: lane,
          flankSide: h === 0 ? -1 : 1,
          hp,
          maxHp: hp,
          atk: 24,
          ranged: false,
          mounted: true,
          isHero: false,
          color: '#0f766e',
          cooldown: 0.3,
          walkPhase: h * 2,
          attackSwing: 0,
          hitFlash: 0,
          hasBanner: h === 0,
        });
      }
    }

    // Initialize Shield Durability (HP) strongly scaled by Infantry Rank (Acemi vs Alp vs Zırhlı Bölükbaşı) & Demirci!
    const playerInfUnits = list.filter((f) => f.side !== 'enemy' && f.unitClass === 'infantry');
    const shieldQualitySum = playerInfUnits.reduce(
      (acc, u) => acc + (u.tier === 1 ? 24 : u.tier === 2 ? 48 : 74),
      0
    );
    const maxShieldDur = Math.max(115, Math.min(480, 90 + shieldQualitySum + state.buildings.demirci * 26));
    shieldMaxRef.current = maxShieldDur;
    shieldDurRef.current = maxShieldDur;
    shieldBrokenRef.current = false;
    setShieldPct(100);
    setShieldBroken(false);

    const stage0 = assaultStages[0];
    const enemyWave = buildEnemyWave(stage0, nextId, paceHpMult);
    list.push(...enemyWave);

    fightersRef.current = list;
    projectilesRef.current = [];
    sparksRef.current = [];
    floatsRef.current = [];

    const playerSide = list.filter((f) => f.side !== 'enemy');
    initMaxPlayerHpRef.current = playerSide.reduce((a, b) => a + b.maxHp, 0);
    initMaxEnemyHpRef.current = enemyWave.reduce((a, b) => a + b.maxHp, 0);
    initPlayerCountRef.current = playerSide.length;
    initEnemyCountRef.current = enemyWave.length;
    cumulativeEnemiesTotalRef.current = enemyWave.length;
    cumulativeEnemiesDefeatedRef.current = 0;
    arrowsFiredRef.current = 0;
    blockedHitsRef.current = 0;
    damageMitigatedRef.current = 0;

    setUnitCounts({
      pInf: playerSide.filter((x) => x.unitClass === 'infantry').length,
      pArc: playerSide.filter((x) => x.unitClass === 'archer').length,
      pCav: playerSide.filter((x) => x.unitClass === 'cavalry').length,
      eTotal: enemyWave.length,
    });
    setPlayerPct(Math.round((playerSide.reduce((a, b) => a + b.hp, 0) / Math.max(1, initMaxPlayerHpRef.current)) * 100));
    setEnemyPct(100);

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
      'Kalkan Keneti Savunması': 0,
    };

    const startKp = Math.min(
      10,
      2 +
        getRankDef(state.rank).startKpBonus +
        dirlikFx.startKpBonus +
        (state.beylikCharter === 'akin' ? 1 : 0) +
        tacticExtraKp +
        (state.battleBuffs?.startKpBonus || 0) +
        (isKostantiniyeFinal && kostPrep.halic_cikarma ? 3 : 0)
    );
    kpRef.current = startKp;
    setKp(startKp);
    skillCdRef.current = { guard: 0, volley: 0, rage: 0, royal: 0 };
    setSkillCd({ guard: 0, volley: 0, rage: 0, royal: 0 });
    rageRef.current = 0;
    setRageActive(0);
    ironGuardRef.current = 0;
    setIronGuardActive(0);
    ricatLureSecRef.current = 0;
    ambushBurstRef.current = 0;
    setAmbushActive(0);
    elapsedRef.current = 0;
    celebratingRef.current = false;
    celebrationTimerRef.current = 0;
    setElapsedSec(0);
    enemyPhaseRef.current = isFortress ? 'kalkan' : 'duzen';
    setEnemyPhase(isFortress ? 'kalkan' : 'duzen');
    enemyPhaseTimerRef.current = 8.5;
    bossNextTimerRef.current = isFortress ? 10.5 : 12.5;
    bossChargeRef.current = null;
    setBossWarning(null);
    towerNextTimerRef.current = 9.5;
    towerChargeRef.current = null;
    setTowerWarning(null);
    finishedRef.current = false;
    setBannerTone(isFortress ? 'enemy' : 'info');
    setBannerMsg(
      assaultStages.length > 1
        ? `🏰 AŞAMA 1/${assaultStages.length}: ${stage0.title} — ${isFortress ? 'Sur okçularına karşı Kalkan & Siper kullan!' : 'Dış hattı yar!'}`
        : bookDef
          ? `⚔️ ${tacticDef.name} + ${bookDef.name} ile saf tutuldu! Düşman hamlelerini alttan takip et!`
          : '⚔️ Çarpışma başladı! Düşman hamlelerini alttan takip edip birliklerini yönet!'
    );

    // If cavalry is present, open with horse gallop/whinny flair
    if (list.some((f) => f.mounted)) {
      setTimeout(() => sound.playCavalryGallop(), 350);
    }
    // Live Şahi Kuşatma Topu opening cannon bombardment on Stage 1 of Kostantiniye!
    if (isKostantiniyeFinal && kostPrep.sahi_topu) {
      for (let c = 0; c < 6; c++) {
        projectilesRef.current.push({
          x: 0.04,
          y: 0.22 + (c % 3) * 0.26,
          tx: 0.64 + (c % 3) * 0.09 + Math.random() * 0.06,
          ty: 0.18 + (c / 5) * 0.64,
          progress: -0.15 - c * 0.24,
          side: 'player',
          arcHeight: 74 + (c % 2) * 18,
          isCannon: true,
          speed: 1.35,
        });
      }
      setBannerTone('boss');
      setBannerMsg('🔥 ŞAHİ KUŞATMA TOPLARI ATEŞLENDİ! Dev gülleler Theodosius Surlarını dövüyor!');
    }
    setPhase('fighting');
  };

  /** Advance surviving army into the next layered Siege / Assault stage */
  const advanceToNextStage = () => {
    const nextIdx = stageIdx + 1;
    const nextStage = assaultStages[nextIdx];
    if (!nextStage) return;

    sound.playBattleCry();
    // Balanced 3-stage siege recovery (+16% HP, +1 KP) vs 2-stage camp (+18% HP, +2 KP)
    const healRatio = isThreeStageAssault ? 0.16 : 0.18;
    const kpBonus = isThreeStageAssault ? 1 : 2;

    const survivors = fightersRef.current
      .filter((f) => f.side !== 'enemy' && f.hp > 0)
      .map((f, idx) => ({
        ...f,
        x: f.ranged ? 0.1 + (idx % 2) * 0.03 : f.mounted ? 0.18 : 0.24 + (idx % 2) * 0.03,
        y: f.laneY,
        hp: Math.min(f.maxHp, Math.round(f.hp + f.maxHp * healRatio)),
        cooldown: Math.random() * 0.5,
        hitFlash: 0,
        attackSwing: 0,
      }));

    const nextWave = buildEnemyWave(nextStage, 500 + nextIdx * 100, battlePaceHpRef.current);

    fightersRef.current = [...survivors, ...nextWave];
    projectilesRef.current = [];
    sparksRef.current = [];
    floatsRef.current = [];
    initMaxEnemyHpRef.current = nextWave.reduce((a, b) => a + b.maxHp, 0);
    initEnemyCountRef.current = nextWave.length;
    cumulativeEnemiesTotalRef.current += nextWave.length;
    // Restore partial shield durability (+35%) between siege stages
    shieldDurRef.current = Math.min(shieldMaxRef.current, shieldDurRef.current + Math.round(shieldMaxRef.current * 0.35));
    if (shieldDurRef.current >= shieldMaxRef.current * 0.35) {
      shieldBrokenRef.current = false;
      setShieldBroken(false);
    }
    setShieldPct(Math.round((shieldDurRef.current / Math.max(1, shieldMaxRef.current)) * 100));

    kpRef.current = Math.min(10, kpRef.current + kpBonus);
    setKp(Math.floor(kpRef.current));
    // Partially refresh skill cooldowns when advancing to the next siege stage
    skillCdRef.current = {
      guard: Math.max(0, skillCdRef.current.guard * 0.4),
      volley: Math.max(0, skillCdRef.current.volley * 0.4),
      rage: Math.max(0, skillCdRef.current.rage * 0.4),
      royal: Math.max(0, skillCdRef.current.royal * 0.4),
    };
    setSkillCd({ ...skillCdRef.current });
    setEnemyPct(100);
    setStageIdx(nextIdx);
    stageIdxRef.current = nextIdx;
    stageRef.current = nextStage;
    enemyPhaseRef.current = isFortress ? 'kalkan' : 'duzen';
    setEnemyPhase(isFortress ? 'kalkan' : 'duzen');
    enemyPhaseTimerRef.current = 8.0;
    bossNextTimerRef.current = isFortress ? 9.5 : 10.5;
    bossChargeRef.current = null;
    setBossWarning(null);
    towerNextTimerRef.current = 9.0;
    towerChargeRef.current = null;
    setTowerWarning(null);
    finishedRef.current = false;
    setBannerTone('enemy');
    setBannerMsg(
      `🏰 AŞAMA ${nextIdx + 1}/${assaultStages.length}: ${nextStage.title} — ${isFortress ? 'Ağır garnizon bekliyor, savunmayı bırakma!' : 'Sonuna kadar ilerle!'}`
    );
    // Second Şahi Cannon barrage when breaching Theodosius Walls (Stage 2 of Kostantiniye!)
    if (isKostantiniyeFinal && kostPrep.sahi_topu && nextIdx === 1) {
      for (let c = 0; c < 5; c++) {
        projectilesRef.current.push({
          x: 0.04,
          y: 0.25 + (c % 3) * 0.24,
          tx: 0.66 + (c % 2) * 0.1 + Math.random() * 0.06,
          ty: 0.2 + (c / 4) * 0.6,
          progress: -0.12 - c * 0.22,
          side: 'player',
          arcHeight: 72,
          isCannon: true,
          speed: 1.4,
        });
      }
      setBannerTone('boss');
      setBannerMsg('🔥 ŞAHİ TOPU İKİNCİ YAYLIM ATEŞİ! Surlar gürleyerek yarılıyor!');
    }
    setPhase('fighting');
  };

  const changeInfOrder = (next: InfantryOrder) => {
    if (infOrder === next || unitCounts.pInf === 0) return;
    if (next === 'duvar' && shieldBrokenRef.current) {
      sound.playAlert();
      setBannerTone('boss');
      setBannerMsg('💥 Kalkanlar parçalandı! Geri Koruma’da toparlanıp (%35+) kalkanları yenile!');
      return;
    }
    if (next === 'duvar') {
      sound.playShieldWall();
      setBannerTone('defense');
    } else if (next === 'hucum') {
      sound.playChargeOrderShout(false);
      setBannerTone('info');
    } else {
      sound.playShieldBlock();
      setBannerTone('defense');
    }
    setInfOrder(next);
    const curShPct = Math.round((shieldDurRef.current / Math.max(1, shieldMaxRef.current)) * 100);
    const msgs: Record<InfantryOrder, string> = {
      duvar:
        curShPct >= 60
          ? `🛡️ KALKAN DUVARI (%${curShPct} Dayanıklılık)! Darbe aldıkça kalkan yıpranır!`
          : `⚠️ YIPRANMIŞ KALKAN DUVARI (%${curShPct})! Kırılmadan önce dikkatli kullan!`,
      hucum: '⚔️ PİYADE İLERİ HÜCUM! (+%38 kılıç hasarı)',
      geri: '↩️ PİYADE KORUMA HATTI! (Okçuları korur, kanat atlısına +%40, kalkan & can toparlar)',
    };
    setBannerMsg(msgs[next]);
  };

  const changeArcOrder = (next: ArcherOrder) => {
    if (arcOrder === next || unitCounts.pArc === 0) return;
    if (next === 'yaylim') {
      sound.playArrowVolley();
      setBannerTone('info');
    } else if (next === 'geri') {
      sound.playShieldBlock();
      setBannerTone('defense');
    } else {
      sound.playBow();
      setBannerTone('info');
    }
    setArcOrder(next);
    const msgs: Record<ArcherOrder, string> = {
      yaylim: '🏹 OKÇU YAYLIM ATEŞİ! (+%55 atış hızı)',
      serbest: '🎯 OKÇU DENGELİ NİŞAN ATIŞI',
      geri: '🛡️ OKÇU SİPER MEVZİSİ! (-%40 alınan hasar & +%12 menzil)',
    };
    setBannerMsg(msgs[next]);
  };

  const changeCavOrder = (next: CavalryOrder) => {
    if (cavOrder === next || unitCounts.pCav === 0) return;
    // Trigger Feigned Retreat Ambush Counter-Charge if cavalry lured enemies for >= 2.2s!
    if (cavOrder === 'ricat' && (next === 'yarma' || next === 'kanat') && ricatLureSecRef.current >= 2.2) {
      ambushBurstRef.current = 4.2;
      setAmbushActive(4.2);
      ricatLureSecRef.current = 0;
      tacticScoreRef.current['Sahte Ricat Pususu'] += 7;
      sound.playHorseWhinny();
      sound.playWarriorShout(true);
      setCavOrder(next);
      setBannerTone('defense');
      setBannerMsg('⚡ PUSU KARŞI HÜCUMU! Sahte ricat tuzağı tuttu: Süvariler 4.2sn +%35 hasar!');
      return;
    }

    if (next === 'yarma' || next === 'kanat') {
      sound.playChargeOrderShout(true);
      setBannerTone('info');
    } else {
      sound.playCavalryGallop();
      setBannerTone('defense');
    }
    setCavOrder(next);
    const msgs: Record<CavalryOrder, string> = {
      kanat: '🐎 SÜVARİ KANAT KUŞATMASI — Düşman okçularına dal!',
      yarma: '💥 SÜVARİ MERKEZ YARMA HÜCUMU!',
      ricat: '🌪️ SAHTE RİCAT! (-%35 hasar, takip eden düşmana +%28 ok hasarı & pusu şarjı!)',
    };
    setBannerMsg(msgs[next]);
  };

  const triggerCommanderOrder = (order: 'guard' | 'volley' | 'rage' | 'royal' | 'retreat') => {
    if (finishedRef.current) return;
    if (order === 'retreat') {
      sound.playHorn();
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

    if (order === 'volley' && unitCounts.pArc === 0) return;
    const cost = order === 'guard' ? 2 : order === 'volley' ? 3 : order === 'rage' ? 4 : 5;
    if (kpRef.current < cost) return;
    if (skillCdRef.current[order] > 0.05) return;
    if (order === 'royal' && !hasReachedRank(state.rank, 'sancak_beyi')) return;
    kpRef.current -= cost;
    setKp(Math.floor(kpRef.current));
    const cdMap = { guard: 9, volley: 11, rage: 13, royal: 15 };
    skillCdRef.current[order] = cdMap[order];
    setSkillCd({ ...skillCdRef.current });

    const enemies = fightersRef.current.filter((f) => f.side === 'enemy' && f.hp > 0);
    const allies = fightersRef.current.filter((f) => f.side !== 'enemy' && f.hp > 0);

    if (order === 'guard') {
      sound.playSkillShieldWall();
      const isBroken = shieldBrokenRef.current;
      ironGuardRef.current = isBroken ? 3.2 : 4.2;
      setIronGuardActive(ironGuardRef.current);
      tacticScoreRef.current['Kalkan Keneti Savunması'] += 6;
      setBannerTone('defense');

      // Modest brace recovery (+6% maxHp) & consumes a bit of shield durability if active
      if (!isBroken) {
        shieldDurRef.current = Math.max(0, shieldDurRef.current - 12);
        if (shieldDurRef.current <= 0) {
          shieldBrokenRef.current = true;
          setShieldBroken(true);
        }
        setShieldPct(Math.round((shieldDurRef.current / Math.max(1, shieldMaxRef.current)) * 100));
      }
      allies.forEach((p) => {
        const heal = Math.max(6, Math.round(p.maxHp * 0.06));
        p.hp = Math.min(p.maxHp, p.hp + heal);
        floatsRef.current.push({ x: p.x, y: p.y - 0.05, text: `🛡️+${heal}`, color: '#38bdf8', life: 0.9 });
      });

      // Active counter-deflect if Boss Special OR Fortress Tower Volley was charging!
      if (bossChargeRef.current || towerChargeRef.current) {
        const wasBoss = !!bossChargeRef.current;
        bossChargeRef.current = null;
        towerChargeRef.current = null;
        setBossWarning(null);
        setTowerWarning(null);
        kpRef.current = Math.min(10, kpRef.current + 0.45);
        setKp(Math.floor(kpRef.current));
        blockedHitsRef.current += 4;
        enemies.slice(0, 5).forEach((e) => {
          const shock = Math.round(14 + enemyPower * 0.05);
          e.hp = Math.max(0, e.hp - shock);
          e.hitFlash = 0.55;
          e.cooldown += 0.55;
          spawnSparks(e.x, e.y, '#38bdf8', 5);
          floatsRef.current.push({ x: e.x, y: e.y - 0.05, text: `-${shock}`, color: '#38bdf8', life: 0.95 });
        });
        setBannerMsg(
          wasBoss
            ? '🛡️ KALKAN KENETİ KOMUTAN HAMLESİNİ KIRDI! (+0.65 KP & Karşı Şok!)'
            : '🛡️ KALKAN KENETİ BURÇ OK YAĞMURUNU SİPER ETTİ!'
        );
      } else {
        setBannerMsg(
          isBroken
            ? '⚠️ Kalkanlar kırık — Kalkan Keneti yalnızca hafif siper (-%28) sağladı!'
            : '🛡️ KALKAN KENETİ! 4.2 sn tüm ordu -%46 hasar & +%6 toparlanma!'
        );
      }
      return;
    }

    if (order === 'royal') {
      const isSultan = state.rank === 'sultan';
      sound.playSkillBannerCharge(isSultan);
      shakeRef.current = 0.45;
      rageRef.current = isSultan ? 8.5 : 6.0;
      setRageActive(rageRef.current);
      setBannerTone('info');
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
        allies.forEach((f) => {
          const heal = Math.max(45, Math.round(f.maxHp * 0.22));
          f.hp = Math.min(f.maxHp, f.hp + heal);
          floatsRef.current.push({ x: f.x, y: f.y - 0.05, text: `+${heal}`, color: '#4ade80', life: 0.95 });
        });
      }
      return;
    }

    if (order === 'volley') {
      const liveArchers = allies.filter((f) => f.unitClass === 'archer');
      const arcCount = liveArchers.length;
      if (arcCount === 0) return;

      sound.playSkillArrowRain();
      shakeRef.current = Math.min(0.4, 0.14 + arcCount * 0.04);
      setBannerTone('info');

      // Total arrow count scales directly with live archers in army (10 arrows per archer -> dramatic sky-darkening rain!)
      const totalVolleyArrows = Math.min(110, arcCount * 10);
      const archerScale = Math.min(2.6, 0.48 + arcCount * 0.24);
      setBannerMsg(
        `🏹 GÖK KARARDI! ${arcCount} okçun aynı anda ${totalVolleyArrows} ok yağdırdı!`
      );
      tacticScoreRef.current['Okçu Yaylım Ateşi'] += 5 + arcCount;

      // Spawn multi-wave high-arcing arrow curtain launched from actual archers' positions!
      for (let aIdx = 0; aIdx < totalVolleyArrows; aIdx++) {
        const shooter = liveArchers[aIdx % arcCount];
        const targetEnemy = enemies.length > 0 ? enemies[aIdx % enemies.length] : null;
        const waveSlot = aIdx % 3; // 3 rapid sweeping sky waves
        arrowsFiredRef.current += 1;
        projectilesRef.current.push({
          x: shooter.x + (Math.random() - 0.5) * 0.04,
          y: shooter.y - 0.03 + (Math.random() - 0.5) * 0.06,
          tx: (targetEnemy ? targetEnemy.x : 0.72) + (Math.random() - 0.5) * 0.09,
          ty: (targetEnemy ? targetEnemy.y : 0.5) + (Math.random() - 0.5) * 0.14,
          progress: -(waveSlot * 0.16 + Math.random() * 0.12),
          side: 'player',
          arcHeight: 56 + Math.random() * 38,
          isVolley: true,
          speed: 1.95 + Math.random() * 0.45,
        });
      }

      // Deal archer-proportional damage (higher against unshielded foes!)
      const gokceExtra = gokceActive ? 10 : 0;
      enemies.forEach((e) => {
        const shieldMit = e.unitClass === 'infantry' && enemyPhaseRef.current === 'kalkan' ? 0.68 : 1.0;
        const dmg = Math.round((24 + state.buildings.demirci * 4 + gokceExtra) * archerScale * rangedWeatherMult * shieldMit);
        e.hp = Math.max(0, e.hp - dmg);
        e.hitFlash = 0.5;
        spawnSparks(e.x, e.y, '#fde047', 5);
        floatsRef.current.push({ x: e.x, y: e.y - 0.06, text: `🏹-${dmg}`, color: '#fde047', life: 0.95 });
      });
    } else if (order === 'rage') {
      sound.playSkillBoruRoar();
      rageRef.current = 5.5;
      setRageActive(5.5);
      setBannerTone('info');
      setBannerMsg('🔥 BÖRÜ NARASI! 5.5 sn tüm birlikler +%40 hasar ve şifa!');
      allies.forEach((f) => {
        const heal = Math.max(14, Math.round(f.maxHp * 0.08));
        f.hp = Math.min(f.maxHp, f.hp + heal);
        floatsRef.current.push({ x: f.x, y: f.y - 0.05, text: `+${heal}`, color: '#4ade80', life: 0.85 });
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
        // Slower, tactical passive KP trickle scaled gently by player's command rank (primary KP comes from felling foes!)
        const rankIdxForKp = Math.max(0, heroRankDef.tier - 1);
        // Balanced passive KP trickle: rank still gives a real command advantage, without snowballing late-game
        const passiveKpPerSec = 0.065 + rankIdxForKp * 0.012;
        kpRef.current = Math.min(10, kpRef.current + dt * passiveKpPerSec);

        // Tick down KP skill cooldowns smoothly while battle is active
        skillCdRef.current.guard = Math.max(0, skillCdRef.current.guard - dt);
        skillCdRef.current.volley = Math.max(0, skillCdRef.current.volley - dt);
        skillCdRef.current.rage = Math.max(0, skillCdRef.current.rage - dt);
        skillCdRef.current.royal = Math.max(0, skillCdRef.current.royal - dt);

        // Shield durability slow recovery ONLY when infantry are NOT holding Kalkan Duvarı (faster in Geri Koruma!)
        if (infOrderRef.current !== 'duvar' && shieldDurRef.current < shieldMaxRef.current) {
          const recovPerSec = infOrderRef.current === 'geri' ? shieldMaxRef.current * 0.065 : shieldMaxRef.current * 0.018;
          shieldDurRef.current = Math.min(shieldMaxRef.current, shieldDurRef.current + recovPerSec * dt);
          if (shieldBrokenRef.current && shieldDurRef.current >= shieldMaxRef.current * 0.35) {
            shieldBrokenRef.current = false;
            setShieldBroken(false);
            setBannerTone('defense');
            setBannerMsg('🛡️ Piyade yedek kalkanları kuşandı — Kalkan Duvarı tekrar hazır!');
          }
        }

        const hasLiveInf = fightersRef.current.some(
          (f) => f.side !== 'enemy' && f.unitClass === 'infantry' && f.hp > 0
        );
        const hasLiveArc = fightersRef.current.some(
          (f) => f.side !== 'enemy' && f.unitClass === 'archer' && f.hp > 0
        );
        const hasLiveCav = fightersRef.current.some(
          (f) => f.side !== 'enemy' && f.unitClass === 'cavalry' && f.hp > 0
        );

        if (hasLiveInf && infOrderRef.current === 'duvar') tacticScoreRef.current['Piyade Kalkan Duvarı'] += dt;
        if (hasLiveInf && infOrderRef.current === 'hucum') tacticScoreRef.current['Piyade İleri Hücumu'] += dt * 1.1;
        if (hasLiveArc && arcOrderRef.current === 'yaylim') tacticScoreRef.current['Okçu Yaylım Ateşi'] += dt * 1.15;
        if (hasLiveCav && cavOrderRef.current === 'kanat') tacticScoreRef.current['Süvari Kanat Kuşatması'] += dt * 1.2;
        if (hasLiveCav && cavOrderRef.current === 'yarma') tacticScoreRef.current['Süvari Merkez Yarması'] += dt * 1.15;
        if (hasLiveCav && cavOrderRef.current === 'ricat') {
          tacticScoreRef.current['Sahte Ricat Pususu'] += dt * 1.15;
          ricatLureSecRef.current = Math.min(5, ricatLureSecRef.current + dt);
        } else {
          ricatLureSecRef.current = Math.max(0, ricatLureSecRef.current - dt * 0.6);
        }

        if (rageRef.current > 0) rageRef.current = Math.max(0, rageRef.current - dt);
        if (ironGuardRef.current > 0) {
          ironGuardRef.current = Math.max(0, ironGuardRef.current - dt);
          tacticScoreRef.current['Kalkan Keneti Savunması'] += dt * 1.3;
        }
        if (ambushBurstRef.current > 0) ambushBurstRef.current = Math.max(0, ambushBurstRef.current - dt);
        if (shakeRef.current > 0) shakeRef.current = Math.max(0, shakeRef.current - dt);

        // Dynamic Enemy AI Phase Shifts — announced clearly at bottom tactical bar!
        enemyPhaseTimerRef.current -= dt;
        if (enemyPhaseTimerRef.current <= 0) {
          enemyPhaseTimerRef.current = 8.0 + Math.random() * 4.0;
          const nextPhases: EnemyPhase[] = isFortress
            ? ['kalkan', 'hucum', 'kanat', 'kalkan']
            : ['kalkan', 'hucum', 'kanat', 'duzen'];
          const picked = nextPhases[Math.floor(Math.random() * nextPhases.length)];
          enemyPhaseRef.current = picked;
          setEnemyPhase(picked);
          setBannerTone('enemy');
          if (picked === 'hucum') {
            sound.playWarriorShout(true);
            setBannerMsg('⚠️ DÜŞMAN HÜCUMA KALKTI! → Piyadeyi KALKAN yap & Kalkan Kenetiyle karşıla!');
          } else if (picked === 'kalkan') {
            sound.playShieldWall();
            setBannerMsg('⚠️ DÜŞMAN KALKAN DUVARI KURDU! → Süvariyle KANAT kuşat veya Okçu YAYLIM!');
          } else if (picked === 'kanat') {
            sound.playHorseWhinny();
            setBannerMsg('⚠️ DÜŞMAN KANATTAN SARIYOR! → Piyadeyi GERİ çekip okçuları koru!');
          } else {
            setBannerMsg('⚔️ Düşman yeniden saf tuttu — açık yarat!');
          }
        }

        // Fortress Battlement Tower Arrow Volleys (Stages 0 & 1 of Fortresses!)
        if (isFortress && stageRef.current.hasTowerVolley) {
          if (towerChargeRef.current) {
            towerChargeRef.current.timeLeft -= dt;
            if (towerChargeRef.current.timeLeft <= 0) {
              towerChargeRef.current = null;
              setTowerWarning(null);
              const liveP = fightersRef.current.filter((f) => f.side !== 'enemy' && f.hp > 0);
              const shieldRatioNow = shieldDurRef.current / Math.max(1, shieldMaxRef.current);
              const shielded =
                (!shieldBrokenRef.current && infOrderRef.current === 'duvar') || ironGuardRef.current > 0;
              sound.playArrowVolley();
              if (shielded) {
                sound.playShieldWall();
                blockedHitsRef.current += Math.max(2, Math.min(liveP.length, 5));
                // Tower arrow volley heavily strains shield durability!
                if (!shieldBrokenRef.current) {
                  shieldDurRef.current = Math.max(0, shieldDurRef.current - 18);
                  if (shieldDurRef.current <= 0) {
                    shieldBrokenRef.current = true;
                    setShieldBroken(true);
                    if (infOrderRef.current === 'duvar') setInfOrder('hucum');
                  }
                }
                setBannerTone('defense');
                setBannerMsg(
                  shieldRatioNow >= 0.6
                    ? '🛡️ KALKAN SİPERİ SUR OKLARINI KIRDI! (-%62 hasar)'
                    : '⚠️ YIPRANMIŞ KALKANLAR SUR OKLARINI KISMEN TUTTU! (-%38 hasar)'
                );
              } else {
                shakeRef.current = 0.28;
                setBannerTone('boss');
                setBannerMsg('🏹 BURÇLARDAN YAĞAN OKLAR SAFLARINI VURDU! (Kalkan/Siper aç!)');
              }
              const towerMit = shielded ? (shieldRatioNow >= 0.6 ? 0.38 : 0.62) : 1.0;
              liveP.forEach((p) => {
                const rawHit = Math.round(p.maxHp * 0.11);
                const actualHit = Math.round(rawHit * towerMit);
                if (shielded) damageMitigatedRef.current += rawHit - actualHit;
                p.hp = Math.max(0, p.hp - actualHit);
                p.hitFlash = shielded ? 0.2 : 0.55;
                projectilesRef.current.push({
                  x: 0.92,
                  y: 0.08 + Math.random() * 0.16,
                  tx: p.x,
                  ty: p.y,
                  progress: Math.random() * 0.2,
                  side: 'enemy',
                });
                floatsRef.current.push({
                  x: p.x,
                  y: p.y - 0.05,
                  text: shielded ? `🛡️-${actualHit}` : `-${actualHit}`,
                  color: shielded ? '#38bdf8' : '#f87171',
                  life: 0.9,
                });
              });
            }
          } else {
            towerNextTimerRef.current -= dt;
            if (towerNextTimerRef.current <= 0) {
              towerNextTimerRef.current = 12.5 + Math.random() * 3.5;
              towerChargeRef.current = { timeLeft: 3.1 };
              sound.playAlert();
              setBannerTone('boss');
              setTowerWarning('🏰 BURÇLARDAN OK YAĞMURU GELİYOR! → Piyade KALKAN veya Kalkan Keneti bas!');
            }
          }
        }

        // Boss / Elite Enemy Commander Telegraphed Special Attacks
        if (stageRef.current.bossActive) {
          if (bossChargeRef.current) {
            bossChargeRef.current.timeLeft -= dt;
            if (bossChargeRef.current.timeLeft <= 0) {
              const kind = bossChargeRef.current.kind;
              bossChargeRef.current = null;
              setBossWarning(null);

              const liveP = fightersRef.current.filter((f) => f.side !== 'enemy' && f.hp > 0);
              const liveE = fightersRef.current.filter((f) => f.side === 'enemy' && f.hp > 0);
              const guardUp = ironGuardRef.current > 0;
              const countered =
                guardUp ||
                (kind === 'ok_tufani' && infOrderRef.current === 'duvar') ||
                (kind === 'demir_yarma' && infOrderRef.current === 'duvar') ||
                (kind === 'kalkan_kenet' && cavOrderRef.current === 'kanat');

              if (countered) {
                sound.playShieldWall();
                kpRef.current = Math.min(10, kpRef.current + 0.75);
                setKp(Math.floor(kpRef.current));
                blockedHitsRef.current += 3;
                setBannerTone('defense');
                setBannerMsg(
                  kind === 'ok_tufani'
                    ? '✓ KALKAN DUVARI OK TUFANINI KIRDI! (+1 KP)'
                    : kind === 'demir_yarma'
                      ? '✓ YARMA PÜSKÜRTÜLDÜ! Düşman ağır sarsıldı (+1 KP)!'
                      : '✓ KANAT KUŞATMASI DÜŞMAN KALKANINI DAĞITTI! (+1 KP)'
                );
                liveE.slice(0, 6).forEach((e) => {
                  const backDmg = Math.round(24 + enemyPower * 0.07);
                  e.hp = Math.max(0, e.hp - backDmg);
                  e.hitFlash = 0.5;
                  floatsRef.current.push({ x: e.x, y: e.y - 0.05, text: `-${backDmg}`, color: '#5eead4', life: 0.9 });
                });
              } else {
                sound.playSiegeImpact();
                sound.playWarriorShout(true);
                shakeRef.current = 0.35;
                setBannerTone('boss');
                setBannerMsg(
                  kind === 'ok_tufani'
                    ? '💥 DÜŞMAN OK TUFANI SAFLARINI VURDU!'
                    : kind === 'demir_yarma'
                      ? '💥 DÜŞMAN AĞIR YARMASI HATTINI SARSTI!'
                      : '💥 DÜŞMAN DEMİR KALKANLA TOPARLANDI!'
                );
                if (kind === 'kalkan_kenet') {
                  liveE.forEach((e) => {
                    e.hp = Math.min(e.maxHp, e.hp + Math.round(e.maxHp * 0.14));
                  });
                } else {
                  liveP.forEach((p) => {
                    const hit = Math.round(p.maxHp * (kind === 'ok_tufani' ? 0.13 : 0.16));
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
              bossNextTimerRef.current = (isFortress ? 12.5 : 14.5) + Math.random() * 4;
              const specials: BossSpecialKind[] = ['ok_tufani', 'demir_yarma', 'kalkan_kenet'];
              const picked = specials[Math.floor(Math.random() * specials.length)];
              bossChargeRef.current = { kind: picked, timeLeft: 3.6 };
              sound.playAlert();
              setBannerTone('boss');
              setBossWarning(
                picked === 'ok_tufani'
                  ? '⚠️ KOMUTAN HAMLESİ: OK TUFANI GELİYOR! → Piyade KALKAN veya Kalkan Keneti!'
                  : picked === 'demir_yarma'
                    ? '⚠️ KOMUTAN HAMLESİ: AĞIR YARMA! → Piyade KALKAN veya Kalkan Keneti!'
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
        const shieldRatio = shieldDurRef.current / Math.max(1, shieldMaxRef.current);
        const shieldIntact = !shieldBrokenRef.current && shieldDurRef.current > 0;
        const aliveInf = aliveP.filter((f) => f.unitClass === 'infantry');
        const avgInfTier =
          aliveInf.length > 0
            ? aliveInf.reduce((acc, u) => acc + u.tier, 0) / aliveInf.length
            : 1;
        const playerHasShieldWall = curInf === 'duvar' && shieldIntact && aliveInf.length > 0;
        const ironGuardUp = ironGuardRef.current > 0;
        const cdPace = battlePaceCdRef.current;

        // While infantry holds Geri Koruma with intact shields, they steadily brace & recover shield poise!
        if (curInf === 'geri' && shieldIntact && aliveInf.length > 0 && shieldDurRef.current < shieldMaxRef.current) {
          shieldDurRef.current = Math.min(
            shieldMaxRef.current,
            shieldDurRef.current + (2.0 + avgInfTier * 0.9) * dt
          );
        }

        // Balanced encirclement pressure (caps fairly so equal-power smaller elite squads can compete!)
        const enemyOutnumberRatio = aliveE.length / Math.max(1, aliveP.length);
        const playerOutnumberRatio = aliveP.length / Math.max(1, aliveE.length);
        const enemyFlankBonus =
          enemyOutnumberRatio > 1.35 ? Math.min(1.22, 1 + (enemyOutnumberRatio - 1.35) * 0.16) : 1.0;
        const playerFlankBonus =
          playerOutnumberRatio > 1.3 ? Math.min(1.2, 1 + (playerOutnumberRatio - 1.3) * 0.16) : 1.0;

        // Helper to drain shield durability on blocked impacts & trigger dramatic Shield Break at 0!
        const drainShield = (amount: number, hitX: number, hitY: number) => {
          if (shieldBrokenRef.current) return;
          shieldDurRef.current = Math.max(0, shieldDurRef.current - amount);
          if (shieldDurRef.current <= 0) {
            shieldBrokenRef.current = true;
            setShieldBroken(true);
            setShieldPct(0);
            sound.playSiegeImpact();
            shakeRef.current = 0.3;
            floatsRef.current.push({ x: hitX, y: hitY - 0.08, text: '💥 KALKAN KIRILDI!', color: '#f87171', life: 1.3 });
            setBannerTone('boss');
            setBannerMsg('💥 PİYADE KALKANLARI PARÇALANDI! Kalkan Duvarı çöktü — Geri Koruma’da toparlan!');
            if (infOrderRef.current === 'duvar') {
              setInfOrder('hucum');
            }
          }
        };

        const xToPan = (x: number) => Math.max(-0.68, Math.min(0.68, (x - 0.5) * 1.4));
        let mountedGallopCount = 0;
        let mountedGallopPanSum = 0;
        let mountedWalkCount = 0;
        let mountedWalkPanSum = 0;
        let activeMeleeCount = 0;
        let meleePanSum = 0;

        for (const f of fighters) {
          if (f.hp <= 0) continue;
          if (f.attackSwing > 0) f.attackSwing = Math.max(0, f.attackSwing - dt * 3.0);
          if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt * 3.0);

          const foes = f.side === 'enemy' ? aliveP : aliveE;
          if (foes.length === 0) continue;

          // Smart target selection
          let target = foes[0];
          let bestScore = Infinity;
          for (const foe of foes) {
            let d = Math.hypot(foe.x - f.x, foe.y - f.y);
            if (f.side !== 'enemy' && f.unitClass === 'cavalry' && curCav === 'kanat' && foe.unitClass === 'archer') {
              d *= 0.42;
            }
            if (f.side !== 'enemy' && f.unitClass === 'infantry' && curInf === 'geri' && foe.unitClass === 'cavalry') {
              d *= 0.45; // Guarding infantry intercepts flanking cavalry!
            }
            if (f.side === 'enemy' && f.unitClass === 'cavalry' && ePhase === 'kanat' && foe.unitClass === 'archer') {
              d *= 0.5;
            }
            // Enemies press their advantage against visibly wounded frontliners
            if (f.side === 'enemy' && foe.hp / Math.max(1, foe.maxHp) < 0.45) {
              d *= 0.84;
            }
            if (d < bestScore) {
              bestScore = d;
              target = foe;
            }
          }

          const dx = target.x - f.x;
          const dy = target.y - f.y;
          const dist = Math.hypot(dx, dy) || 0.001;

          // Archer range bonus when in fortified Geri cover or on fortress walls!
          let baseRange = f.ranged ? 0.42 : f.mounted ? 0.068 : 0.056;
          if (f.ranged && f.side !== 'enemy' && curArc === 'geri') baseRange *= 1.12;
          if (f.ranged && f.side === 'enemy' && isFortress) baseRange *= 1.2;

          let moveSpeed = f.mounted ? 0.132 : f.ranged ? 0.055 : 0.072;
          let atkMult = 1.0;
          let cdMult = cdPace;
          const prevX = f.x;
          const prevY = f.y;

          if (f.side !== 'enemy') {
            if (rageRef.current > 0) atkMult *= 1.4;
            // Cramped fortress interior slightly reduces mounted charge momentum
            if (isFortress && stageIdxRef.current >= 1 && f.mounted) {
              atkMult *= 0.82;
              moveSpeed *= 0.88;
            }

            if (f.unitClass === 'infantry') {
              if (curInf === 'duvar') {
                moveSpeed *= 0.36;
                atkMult *= 0.82;
                if (f.x < 0.38) f.x += moveSpeed * dt;
                else if (f.x > 0.44 && dist > baseRange) f.x -= moveSpeed * dt * 0.7;
                f.y += (f.laneY - f.y) * dt * 1.4;
              } else if (curInf === 'hucum') {
                moveSpeed *= 1.3;
                atkMult *= 1.38;
                if (dist > baseRange) {
                  f.x += (dx / dist) * moveSpeed * dt;
                  f.y += (dy / dist) * moveSpeed * dt * 0.85;
                }
              } else {
                // geri: guard backline archers & rally-heal when out of immediate melee!
                const homeX = 0.24;
                if (f.x > homeX + 0.02 && dist > 0.12) {
                  f.x -= moveSpeed * dt * 1.15;
                  f.y += (f.laneY - f.y) * dt * 1.2;
                } else if (dist < 0.24 && dist > baseRange) {
                  f.x += (dx / dist) * moveSpeed * dt * 0.95;
                  f.y += (dy / dist) * moveSpeed * dt * 0.95;
                }
                if (dist > 0.13 && f.hp < f.maxHp) {
                  const healAmt = f.maxHp * 0.024 * dt;
                  f.hp = Math.min(f.maxHp, f.hp + healAmt);
                  if (now - lastRegenTickRef.current > 1200) {
                    lastRegenTickRef.current = now;
                    floatsRef.current.push({ x: f.x, y: f.y - 0.05, text: '+Toparlan', color: '#4ade80', life: 0.75 });
                  }
                }
                if (target.unitClass === 'cavalry') atkMult *= 1.4; // Intercepts diving cavalry!
              }
            } else if (f.unitClass === 'archer') {
              if (curArc === 'yaylim') {
                cdMult *= 0.62;
                atkMult *= 1.18;
                if (dist > baseRange + 0.05) f.x += moveSpeed * dt * 0.5;
              } else if (curArc === 'geri') {
                if (f.x > 0.08) f.x -= moveSpeed * dt * 1.35;
              } else {
                // Serbest (focused marksman aim)
                atkMult *= 1.12;
                if (dist < 0.16 && f.x > 0.08) f.x -= moveSpeed * dt;
                else if (dist > baseRange) f.x += (dx / dist) * moveSpeed * dt * 0.6;
              }
            } else {
              // Cavalry
              if (ambushBurstRef.current > 0) atkMult *= 1.35;
              if (curCav === 'kanat') {
                moveSpeed *= 1.24;
                atkMult *= target.unitClass === 'archer' ? 1.62 : 1.2;
                const flankY = f.flankSide === -1 ? 0.1 : 0.9;
                if (f.x < 0.64 && Math.abs(f.y - flankY) > 0.12) {
                  f.y += Math.sign(flankY - f.y) * moveSpeed * dt * 1.25;
                  f.x += moveSpeed * dt * 0.72;
                } else if (dist > baseRange) {
                  f.x += (dx / dist) * moveSpeed * dt;
                  f.y += (dy / dist) * moveSpeed * dt;
                }
              } else if (curCav === 'yarma') {
                moveSpeed *= 1.34;
                atkMult *= ePhase === 'kalkan' ? 0.7 : 1.45;
                if (dist > baseRange) {
                  f.x += (dx / dist) * moveSpeed * dt;
                  f.y += (dy / dist) * moveSpeed * dt * 0.9;
                }
              } else {
                // Sahte Ricat: evade & draw enemies forward
                if (dist < 0.25 && f.x > 0.12) {
                  f.x -= moveSpeed * dt * 1.15;
                } else if (dist > 0.34) {
                  f.x += (dx / dist) * moveSpeed * dt * 0.72;
                  f.y += (dy / dist) * moveSpeed * dt * 0.7;
                }
              }
            }
          } else {
            // Enemy AI movement & tactics
            if (ePhase === 'kalkan' && f.unitClass === 'infantry') {
              moveSpeed *= 0.45;
              if (f.x > 0.58) f.x -= moveSpeed * dt;
            } else if (ePhase === 'hucum') {
              moveSpeed *= 1.24;
              atkMult *= 1.24;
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
          const movedDist = Math.hypot(f.x - prevX, f.y - prevY);
          const speedNorm = movedDist / Math.max(0.008, dt);
          if (f.mounted && movedDist > 0.0005) {
            if (speedNorm >= 0.115) {
              mountedGallopCount += 1;
              mountedGallopPanSum += xToPan(f.x);
            } else {
              mountedWalkCount += 1;
              mountedWalkPanSum += xToPan(f.x);
            }
          }
          if (!f.ranged && dist <= baseRange + 0.045) {
            activeMeleeCount += 1;
            meleePanSum += xToPan(f.x);
          }
          f.walkPhase += dt * (f.mounted ? 10 : 7);

          // Combat exchange
          f.cooldown -= dt;
          if (dist <= baseRange + 0.03 && f.cooldown <= 0) {
            f.cooldown = (f.ranged ? 1.55 : f.mounted ? 1.15 : 1.05) * cdMult + Math.random() * 0.28;
            f.attackSwing = 1.0;

            const rawDmg = Math.max(3, Math.round(f.atk * atkMult * (0.86 + Math.random() * 0.28)));
            let dmg = rawDmg;
            let wasBlocked = false;
            let triggerRiposte = false;
            let archerCrit = false;

            // Meaningful Defensive, Shield Durability & Numerical Superiority Modifiers!
            if (target.side !== 'enemy') {
              // Numerical encirclement pressure (raw Tier-1 Acemi buckle faster when outnumbered!)
              const tierVuln = target.tier === 1 && enemyOutnumberRatio > 1.25 ? 1.16 : 1.0;
              dmg = Math.round(dmg * enemyFlankBonus * tierVuln);

              if (target.unitClass === 'infantry' && curInf === 'duvar' && shieldIntact) {
                // Shield block strength & durability resistance scale with Infantry Rank (Acemi -> Alp -> Bölükbaşı)!
                const strongShield = shieldRatio >= 0.45;
                const tierMitBonus = target.tier === 3 ? 0.1 : target.tier === 2 ? 0.05 : 0;
                const baseMult = strongShield
                  ? f.mounted
                    ? 0.44
                    : f.ranged
                      ? 0.46
                      : 0.48
                  : f.mounted
                    ? 0.66
                    : 0.68;
                const mult = Math.max(0.28, baseMult - tierMitBonus);
                dmg = Math.max(2, Math.round(dmg * mult));
                wasBlocked = true;
                if (!f.ranged && strongShield) triggerRiposte = true;
                // Higher-tier shields take noticeably less durability wear per hit!
                const tierWearMult = target.tier === 3 ? 0.58 : target.tier === 2 ? 0.76 : 0.96;
                const rawWear = f.mounted ? 5.6 : f.ranged ? 1.5 : 3.2;
                drainShield(rawWear * tierWearMult, target.x, target.y);
              } else if (target.unitClass === 'infantry' && curInf === 'geri') {
                dmg = Math.max(2, Math.round(dmg * 0.78));
              } else if (target.unitClass === 'infantry' && curInf === 'hucum') {
                dmg = Math.round(dmg * 1.18);
              } else if (target.unitClass === 'archer') {
                if (curArc === 'geri') {
                  dmg = Math.max(2, Math.round(dmg * 0.65));
                  wasBlocked = true;
                }
                if (f.ranged && playerHasShieldWall) {
                  dmg = Math.max(2, Math.round(dmg * (shieldRatio >= 0.45 ? 0.64 : 0.8)));
                  wasBlocked = true;
                  drainShield(1.0, target.x, target.y);
                }
              } else if (target.unitClass === 'cavalry' && curCav === 'ricat') {
                dmg = Math.max(2, Math.round(dmg * 0.7));
              }

              // Active 2-KP Kalkan Keneti (less effective if shields are already broken!)
              if (ironGuardUp) {
                dmg = Math.max(2, Math.round(dmg * (shieldBrokenRef.current ? 0.72 : 0.54)));
                wasBlocked = true;
              }

              if (dmg < rawDmg) {
                damageMitigatedRef.current += rawDmg - dmg;
              }
              if (wasBlocked) {
                blockedHitsRef.current += 1;
              }
            } else {
              // Player hitting enemy
              dmg = Math.round(dmg * playerFlankBonus);
              if (target.unitClass === 'infantry' && ePhase === 'kalkan' && !f.mounted) {
                dmg = Math.max(2, Math.round(dmg * (f.ranged ? 0.7 : 0.56)));
              }
              // Prominent Archer Role: devastating against unshielded / charging enemies & focused crits!
              if (f.unitClass === 'archer') {
                if (ePhase === 'hucum' || target.unitClass !== 'infantry') {
                  dmg = Math.round(dmg * (curArc === 'yaylim' ? 1.38 : 1.24));
                }
                if (curArc === 'serbest' && Math.random() < 0.28) {
                  dmg = Math.round(dmg * 1.38);
                  archerCrit = true;
                }
                if (curCav === 'ricat' && target.x < 0.56) {
                  dmg = Math.round(dmg * 1.28);
                }
              }
              if (f.unitClass === 'cavalry' && curCav === 'kanat' && target.unitClass === 'archer') {
                dmg = Math.round(dmg * 1.55);
              }
            }

            const combatPan = xToPan((f.x + target.x) * 0.5);
            const totalAliveNow = Math.max(2, aliveP.length + aliveE.length);
            const clashIntensity = Math.min(1, activeMeleeCount / Math.max(3, totalAliveNow * 0.55));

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
              const bowGap = 240 - clashIntensity * 75;
              if (now - lastBowSfxRef.current > bowGap) {
                lastBowSfxRef.current = now;
                sound.playBow(xToPan(f.x));
              }
            } else {
              spawnSparks(
                (f.x + target.x) * 0.5,
                (f.y + target.y) * 0.5,
                wasBlocked ? '#38bdf8' : '#fde047',
                wasBlocked ? 5 : 4
              );
              const isShielded =
                wasBlocked ||
                (target.side === 'enemy' && target.unitClass === 'infantry' && ePhase === 'kalkan');
              // Rich, active steel-on-steel & heavy shield clash cadence across the front line!
              const meleeGap = Math.round(170 - clashIntensity * 85);
              if (now - lastMeleeSfxRef.current > meleeGap) {
                lastMeleeSfxRef.current = now;
                if (isShielded && Math.random() < 0.68) {
                  sound.playShieldBlock(combatPan, false);
                } else {
                  sound.playSword(combatPan);
                }
              }
            }

            // Shieldwall Brace Riposte & Charge-Stagger (only while shields are solid!)
            if (triggerRiposte && f.side === 'enemy') {
              const riposteDmg = Math.max(2, Math.round(target.atk * (f.mounted ? 0.32 : 0.24)));
              f.hp = Math.max(0, f.hp - riposteDmg);
              f.hitFlash = 0.4;
              f.x = Math.min(0.95, f.x + (f.mounted ? 0.02 : 0.012));
              f.cooldown += f.mounted ? 0.45 : 0.28;
              if (now - lastBlockKpRef.current > 2400) {
                lastBlockKpRef.current = now;
                kpRef.current = Math.min(10, kpRef.current + 0.08);
              }
              if (Math.random() < 0.36) {
                floatsRef.current.push({
                  x: target.x,
                  y: target.y - 0.06,
                  text: f.mounted ? '🛡️ KIRDI!' : '🛡️ BLOK!',
                  color: '#38bdf8',
                  life: 0.75,
                });
              }
            }

            const wasTargetAlive = target.hp > 0;
            target.hp = Math.max(0, target.hp - dmg);
            target.hitFlash = wasBlocked ? 0.28 : 0.55;
            if (f.side === 'player') {
              f.damageDealt = (f.damageDealt || 0) + dmg;
            }
            // Award Commander Points (KP) when felling an enemy — nerfed kill gains + gentler rank scaling so KP stays tactical!
            if (wasTargetAlive && target.hp <= 0 && target.side === 'enemy' && f.side !== 'enemy') {
              if (f.side === 'player') {
                f.kills = (f.kills || 0) + 1;
              }
              const rankIdxForKp = Math.max(0, heroRankDef.tier - 1);
              const tierBaseKp = target.tier === 3 ? 0.36 : target.tier === 2 ? 0.25 : 0.15;
              const leaderBonusKp = target.isHero ? 0.28 : 0;
              const rankKpMult = 1 + rankIdxForKp * 0.05;
              const earnedKp = (tierBaseKp + leaderBonusKp) * rankKpMult;
              kpRef.current = Math.min(10, kpRef.current + earnedKp);
              if (earnedKp >= 0.45) {
                floatsRef.current.push({
                  x: target.x,
                  y: target.y - 0.09,
                  text: `+${earnedKp.toFixed(1)} KP`,
                  color: '#2dd4bf',
                  life: 0.95,
                });
              }
            }
            if (archerCrit || dmg >= 12 || Math.random() < 0.3) {
              floatsRef.current.push({
                x: target.x,
                y: target.y - 0.04,
                text: archerCrit ? `🎯-${dmg}` : `-${dmg}`,
                color: archerCrit ? '#fbbf24' : target.side === 'enemy' ? '#fde047' : wasBlocked ? '#7dd3fc' : '#f87171',
                life: archerCrit ? 0.9 : 0.72,
              });
            }
          }
        }

        // Intensity-Driven Ambient Battle Sound Director (natural intervals, stereo panned, ear-friendly!)
        const totalAlive = Math.max(2, aliveP.length + aliveE.length);
        const meleeIntensity = Math.min(1, activeMeleeCount / Math.max(3, totalAlive * 0.5));
        const meleePan = activeMeleeCount > 0 ? meleePanSum / activeMeleeCount : 0;

        if (mountedGallopCount > 0 && now - lastGallopSfxRef.current > 2400 - Math.min(650, mountedGallopCount * 140)) {
          lastGallopSfxRef.current = now;
          sound.playCavalryGallop(mountedGallopPanSum / mountedGallopCount, Math.min(1.15, 0.72 + mountedGallopCount * 0.14));
        } else if (mountedWalkCount > 0 && now - lastWalkSfxRef.current > 2600 && now - lastGallopSfxRef.current > 1200) {
          lastWalkSfxRef.current = now;
          sound.playHorseWalk(mountedWalkPanSum / mountedWalkCount);
        }

        if ((mountedGallopCount > 0 || mountedWalkCount > 0) && now - lastWhinnySfxRef.current > 10500 + Math.random() * 6500) {
          lastWhinnySfxRef.current = now;
          const horsePan =
            mountedGallopCount > 0
              ? mountedGallopPanSum / mountedGallopCount
              : mountedWalkPanSum / Math.max(1, mountedWalkCount);
          sound.playHorseWhinny(horsePan, true);
        }

        // Occasional grounded combat struggle grunts (natural, never spammed)
        const struggleGap = 5400 - meleeIntensity * 1800 + Math.random() * 2200;
        if (activeMeleeCount >= 2 && now - lastStruggleSfxRef.current > struggleGap) {
          lastStruggleSfxRef.current = now;
          sound.playBattleStruggle(meleePan);
        }

        // Authentic battlefield war cries + distant army combat roar when melee lines collide!
        const shoutGap = 4800 - meleeIntensity * 1400 + Math.random() * 2000;
        if (activeMeleeCount >= 2 && now - lastShoutSfxRef.current > shoutGap) {
          lastShoutSfxRef.current = now;
          sound.playWarriorShout(rageRef.current > 0 || ePhase === 'hucum', meleePan);
        }
        if (activeMeleeCount >= 2) {
          sound.playBattleAmbienceRoar(meleeIntensity, meleePan);
        }

        // Update projectiles, sparks, floats (supports staggered multi-wave arrow rain!)
        const nextProjectiles: Projectile[] = [];
        for (const p of projectilesRef.current) {
          const spd = p.speed || 2.5;
          const np = p.progress + dt * spd;
          if (np < 1) {
            nextProjectiles.push({ ...p, progress: np });
          } else if (p.isCannon) {
            // Massive Şahi Cannon shell impact: shockwave sparks + booming audio + AoE damage to enemy defenders!
            sound.playSiegeImpact();
            spawnSparks(p.tx, p.ty, '#f97316', 10);
            spawnSparks(p.tx, p.ty, '#fef08a', 6);
            floatsRef.current.push({
              x: p.tx,
              y: Math.max(0.08, p.ty - 0.06),
              text: '💥 ŞAHİ TOPU!',
              color: '#fde047',
              life: 1.15,
            });
            for (const f of fightersRef.current) {
              if (f.side === 'enemy' && f.hp > 0) {
                const dist = Math.hypot(f.x - p.tx, (f.y - p.ty) * 0.85);
                if (dist < 0.28) {
                  const blastDmg = Math.max(12, Math.round(f.maxHp * (0.14 - dist * 0.22)));
                  f.hp = Math.max(1, f.hp - blastDmg);
                  f.hitFlash = 0.28;
                }
              }
            }
          } else {
            if (p.isVolley) {
              spawnSparks(p.tx, p.ty, '#fde68a', 2);
            }
            if (now - lastHitSfxRef.current > 210) {
              lastHitSfxRef.current = now;
              const hitPan = xToPan(p.tx);
              if (p.side === 'enemy' && (playerHasShieldWall || ironGuardUp) && Math.random() < 0.7) {
                sound.playShieldBlock(hitPan, true);
              } else {
                const mat = isFortress && Math.random() < 0.4 ? 'wood' : Math.random() < 0.32 ? 'armor' : 'flesh';
                sound.playArrowHit(hitPan, mat);
              }
            }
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
          setSkillCd({ ...skillCdRef.current });
          setElapsedSec(Math.floor(elapsedRef.current));
          setRageActive(rageRef.current);
          setIronGuardActive(ironGuardRef.current);
          setAmbushActive(ambushBurstRef.current);
          setShieldPct(Math.round((shieldDurRef.current / Math.max(1, shieldMaxRef.current)) * 100));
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
            cumulativeEnemiesDefeatedRef.current += initEnemyCountRef.current;
            sound.playSiegeImpact();
            setEndingOverlay({
              win: true,
              title: 'AŞAMA YARILDI!',
              sub: 'Birlikler sonraki hatta hazırlanıyor...',
            });
            setTimeout(() => {
              setEndingOverlay(null);
              sound.playVictory();
              setPhase('stage_clear');
            }, 1050);
          } else {
            // Smooth cinematic battlefield wind-down: fade out battle music cleanly so Victory/Defeat fanfare never clashes!
            sound.fadeOutMusic(0.55);
            sound.playSiegeImpact();
            const finalStats = buildCombatStats(win ? 'victory' : 'defeat');
            if (win) {
              celebratingRef.current = true;
              celebrationTimerRef.current = 2.15;
              sound.playVictoryCheer();
              const cheerQuotes = ['YAŞA BEYİM!', 'ZAFER BİZİMDİR!', 'ALLAH ALLAH!', 'SANCAK YÜKSELDİ!'];
              fightersRef.current
                .filter((f) => f.side !== 'enemy' && f.hp > 0)
                .slice(0, 6)
                .forEach((f, idx) => {
                  floatsRef.current.push({
                    x: f.x,
                    y: f.y - 0.08,
                    text: cheerQuotes[idx % cheerQuotes.length],
                    color: '#fde047',
                    life: 1.55,
                  });
                });
            }
            setEndingOverlay({
              win,
              title: win ? '👑 ZAFER BİZİMDİR!' : '💀 SAF KIRILDI...',
              sub: win
                ? 'Alplerin meydanda zaferi kutluyor — savaş raporu açılıyor...'
                : 'Birlik çekiliyor — savaş raporu hazırlanıyor...',
            });
            setTimeout(() => {
              celebratingRef.current = false;
              onFinish(
                win ? 'victory' : 'defeat',
                selectedAlly,
                pHp / Math.max(1, initMaxPlayerHpRef.current),
                finalStats
              );
            }, win ? 2150 : 1350);
          }
        }
      } else if (celebratingRef.current) {
        // Live Battlefield Victory Celebration: surviving troops cheer, raise blades & golden sparks erupt!
        celebrationTimerRef.current = Math.max(0, celebrationTimerRef.current - dt);
        for (const f of fightersRef.current) {
          if (f.side !== 'enemy' && f.hp > 0) {
            f.walkPhase += dt * 11;
            f.attackSwing = 0.45 + Math.abs(Math.sin(now * 0.011 + f.id)) * 0.42;
            if (Math.random() < 0.14) {
              sparksRef.current.push({
                x: f.x + (Math.random() - 0.5) * 0.05,
                y: f.y - 0.04,
                vx: (Math.random() - 0.5) * 0.05,
                vy: -0.09 - Math.random() * 0.08,
                life: 0.75,
                color: Math.random() < 0.55 ? '#fde047' : '#fb923c',
                size: 2.2 + Math.random() * 2.2,
              });
            }
          }
        }
        sparksRef.current = sparksRef.current
          .map((s) => ({ ...s, x: s.x + s.vx * dt, y: s.y + s.vy * dt, vy: s.vy + 0.08 * dt, life: s.life - dt }))
          .filter((s) => s.life > 0);
        floatsRef.current = floatsRef.current
          .map((fl) => ({ ...fl, y: fl.y - dt * 0.045, life: fl.life - dt }))
          .filter((fl) => fl.life > 0);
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

      const groundTop = h * stageRef.current.groundTopRatio;
      const groundH = h * stageRef.current.groundHRatio;
      const darkScene =
        state.timeOfDay === 'gece' ||
        stageRef.current.bgSrc === BATTLEFIELD_ASSETS.nightFire ||
        stageRef.current.bgSrc === BATTLEFIELD_ASSETS.steppeRain ||
        stageRef.current.bgSrc === BATTLEFIELD_ASSETS.siegeKeep ||
        stageRef.current.bgSrc === BATTLEFIELD_ASSETS.campAssault;

      // ================= FORTRESS SIEGE ARCHITECTURE, BATTERING RAM & GATE INTEGRITY =================
      if (isFortress) {
        const curStageIdx = stageRef.current.index;
        const aliveEnemiesNow = fightersRef.current.filter((f) => f.side === 'enemy' && f.hp > 0);
        const curEnemyHpSum = aliveEnemiesNow.reduce((acc, f) => acc + f.hp, 0);
        const maxEnemyHpSum = Math.max(1, initMaxEnemyHpRef.current);
        const gateRatio = Math.max(0, Math.min(1, curEnemyHpSum / maxEnemyHpSum));

        if (curStageIdx === 0) {
          // Stage 0: Outer Stone Fortress Wall, Crenellations, Fortified Gate, Battlement Archers & Koçbaşı!
          const wallX = w * 0.81;
          const wallTop = h * 0.2;
          const wallBot = groundTop + groundH * 0.92;
          const wallW = w - wallX;

          // Stone Curtain Wall
          const stoneG = ctx.createLinearGradient(wallX, 0, w, 0);
          stoneG.addColorStop(0, '#44403c');
          stoneG.addColorStop(0.35, '#57534e');
          stoneG.addColorStop(1, '#292524');
          ctx.fillStyle = stoneG;
          ctx.fillRect(wallX, wallTop, wallW, wallBot - wallTop);

          // Stone masonry courses
          ctx.strokeStyle = 'rgba(20, 16, 12, 0.42)';
          ctx.lineWidth = 1;
          for (let y = wallTop + 14; y < wallBot; y += 14) {
            ctx.beginPath();
            ctx.moveTo(wallX, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }

          // Top Crenellations / Battlements along the wall crest
          ctx.fillStyle = '#57534e';
          for (let x = wallX - 2; x < w; x += 18) {
            ctx.fillRect(x, wallTop - 13, 11, 14);
          }

          // Archer silhouettes perched on battlements (glow bright when Tower Volley is charging!)
          const volleyCharging = !!towerChargeRef.current;
          for (let i = 0; i < 3; i++) {
            const ax = wallX + 12 + i * 20;
            const ay = wallTop - 12;
            ctx.fillStyle = volleyCharging ? '#f97316' : '#1c1917';
            ctx.beginPath();
            ctx.arc(ax, ay - 6, 3.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(ax - 2.5, ay - 3, 5, 8);
            // Tiny drawn bow silhouette
            ctx.strokeStyle = volleyCharging ? '#fde047' : '#d6d3d1';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(ax - 4, ay - 2, 5, Math.PI * 0.65, Math.PI * 1.35);
            ctx.stroke();
          }

          // Flickering Wall Torches
          const torchFlicker = 0.75 + 0.25 * Math.sin(now * 0.015);
          [wallTop + 26, groundTop + groundH * 0.14].forEach((ty) => {
            const tg = ctx.createRadialGradient(wallX + 6, ty, 2, wallX + 6, ty, 18 * torchFlicker);
            tg.addColorStop(0, 'rgba(253, 224, 71, 0.92)');
            tg.addColorStop(0.5, 'rgba(249, 115, 22, 0.45)');
            tg.addColorStop(1, 'rgba(249, 115, 22, 0)');
            ctx.fillStyle = tg;
            ctx.beginPath();
            ctx.arc(wallX + 6, ty, 18 * torchFlicker, 0, Math.PI * 2);
            ctx.fill();
          });

          // Fortified Arched Oak & Iron Gate
          const gateY = groundTop + groundH * 0.34;
          const gateH = groundH * 0.48;
          const gateW = 24;
          ctx.fillStyle = '#3b2414';
          ctx.beginPath();
          ctx.roundRect(wallX - 4, gateY, gateW, gateH, [10, 10, 0, 0]);
          ctx.fill();
          ctx.strokeStyle = '#78716c';
          ctx.lineWidth = 2.2;
          ctx.stroke();
          // Iron bands & progressive damage cracks on the gate!
          ctx.strokeStyle = '#1c1917';
          ctx.lineWidth = 1.8;
          for (let b = 0; b < 3; b++) {
            const by = gateY + gateH * (0.28 + b * 0.25);
            ctx.beginPath();
            ctx.moveTo(wallX - 3, by);
            ctx.lineTo(wallX + gateW - 5, by);
            ctx.stroke();
          }
          if (gateRatio < 0.75) {
            ctx.strokeStyle = gateRatio < 0.35 ? '#f97316' : '#0c0a09';
            ctx.lineWidth = gateRatio < 0.35 ? 2.2 : 1.4;
            ctx.beginPath();
            ctx.moveTo(wallX + 2, gateY + gateH * 0.25);
            ctx.lineTo(wallX + 10, gateY + gateH * 0.48);
            ctx.lineTo(wallX + 4, gateY + gateH * 0.72);
            ctx.stroke();
          }

          // Gate Integrity Bar Pill right above the gate
          const gatePct = Math.round(gateRatio * 100);
          const barW = 58;
          const barX = wallX - 18;
          const barY = gateY - 22;
          ctx.fillStyle = 'rgba(15, 11, 8, 0.85)';
          ctx.beginPath();
          ctx.roundRect(barX, barY, barW, 16, 6);
          ctx.fill();
          ctx.fillStyle = gateRatio > 0.5 ? '#f59e0b' : '#ef4444';
          ctx.beginPath();
          ctx.roundRect(barX + 3, barY + 11, (barW - 6) * gateRatio, 3.2, 2);
          ctx.fill();
          ctx.font = '800 8.5px Inter, sans-serif';
          ctx.fillStyle = '#fef3c7';
          ctx.textAlign = 'center';
          ctx.fillText(`🏰 Kapı %${gatePct}`, barX + barW / 2, barY + 8.5);

          // Animated Wooden Koçbaşı (Battering Ram) rhythmically slamming the gate!
          const ramCycle = (now * 0.0026) % (Math.PI * 2);
          const ramThrust = Math.pow(Math.max(0, Math.sin(ramCycle)), 3);
          const ramBaseX = wallX - 58 + ramThrust * 20;
          const ramY = gateY + gateH * 0.58;

          // Ram shadow
          ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
          ctx.beginPath();
          ctx.ellipse(ramBaseX + 18, ramY + 13, 26, 6, 0, 0, Math.PI * 2);
          ctx.fill();

          // Protective wooden canopy roof over Koçbaşı
          ctx.fillStyle = '#5c3a21';
          ctx.strokeStyle = '#29170b';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(ramBaseX - 6, ramY - 12);
          ctx.lineTo(ramBaseX + 34, ramY - 16);
          ctx.lineTo(ramBaseX + 38, ramY - 3);
          ctx.lineTo(ramBaseX - 8, ramY - 1);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Heavy iron-tipped battering log inside the frame
          ctx.fillStyle = '#78350f';
          ctx.fillRect(ramBaseX - 4, ramY - 2, 42, 7);
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.moveTo(ramBaseX + 38, ramY - 3);
          ctx.lineTo(ramBaseX + 46, ramY + 1.5);
          ctx.lineTo(ramBaseX + 38, ramY + 6);
          ctx.closePath();
          ctx.fill();

          // Spoked timber wheels
          [ramBaseX + 4, ramBaseX + 26].forEach((wx) => {
            ctx.fillStyle = '#451a03';
            ctx.strokeStyle = '#92400e';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(wx, ramY + 9, 6.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          });

          // Emit wood/stone impact sparks right as the Koçbaşı strikes the gate!
          if (ramThrust > 0.92 && Math.random() < 0.35 && !pausedRef.current) {
            sparksRef.current.push({
              x: 0.8,
              y: 0.56,
              vx: -0.06 - Math.random() * 0.06,
              vy: -0.05 - Math.random() * 0.06,
              life: 0.32,
              color: Math.random() < 0.5 ? '#fde047' : '#d6b88d',
              size: 2.5 + Math.random() * 2,
            });
          }
        } else {
          // Stages 1 & 2 (Inner Courtyard & Tekfur Keep): Upper Stone Battlements & Flickering Siege Braziers!
          const rimY = Math.max(24, groundTop - 18);
          ctx.fillStyle = 'rgba(41, 37, 36, 0.72)';
          ctx.fillRect(0, rimY, w, 14);
          ctx.fillStyle = 'rgba(68, 64, 60, 0.82)';
          for (let x = 8; x < w; x += 28) {
            ctx.fillRect(x, rimY - 8, 14, 9);
          }
          const brazierPulse = 0.75 + 0.25 * Math.sin(now * 0.013);
          [w * 0.2, w * 0.52, w * 0.84].forEach((bx) => {
            const bgFlame = ctx.createRadialGradient(bx, rimY - 4, 2, bx, rimY - 4, 18 * brazierPulse);
            bgFlame.addColorStop(0, 'rgba(253, 224, 71, 0.88)');
            bgFlame.addColorStop(0.55, 'rgba(239, 68, 68, 0.38)');
            bgFlame.addColorStop(1, 'rgba(239, 68, 68, 0)');
            ctx.fillStyle = bgFlame;
            ctx.beginPath();
            ctx.arc(bx, rimY - 4, 18 * brazierPulse, 0, Math.PI * 2);
            ctx.fill();
          });
        }
      }

      // Visual Shield Wall Barrier Line (visibly changes cyan -> amber -> cracks as durability drops!)
      const liveInfPlayer = fightersRef.current.filter(
        (f) => f.side !== 'enemy' && f.unitClass === 'infantry' && f.hp > 0
      );
      if (infOrderRef.current === 'duvar' && !shieldBrokenRef.current && liveInfPlayer.length > 0) {
        const shRatio = shieldDurRef.current / Math.max(1, shieldMaxRef.current);
        const avgX = liveInfPlayer.reduce((a, b) => a + b.x, 0) / liveInfPlayer.length;
        const minY = Math.min(...liveInfPlayer.map((f) => f.y));
        const maxY = Math.max(...liveInfPlayer.map((f) => f.y));
        const wallX = (avgX + 0.032) * w;
        const y1 = groundTop + Math.max(0.08, minY - 0.07) * groundH;
        const y2 = groundTop + Math.min(0.94, maxY + 0.07) * groundH;

        ctx.save();
        const grad = ctx.createLinearGradient(wallX - 8, 0, wallX + 12, 0);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
        grad.addColorStop(0.55, shRatio >= 0.6 ? 'rgba(56, 189, 248, 0.42)' : 'rgba(245, 158, 11, 0.45)');
        grad.addColorStop(1, shRatio >= 0.6 ? 'rgba(253, 224, 71, 0.72)' : 'rgba(239, 68, 68, 0.78)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = shRatio >= 0.6 ? 4.5 : 3.2;
        if (shRatio < 0.45) ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(wallX, y1);
        ctx.quadraticCurveTo(wallX + 10, (y1 + y2) * 0.5, wallX, y2);
        ctx.stroke();
        ctx.restore();
      }

      const heroVisualProfile = buildHeroVisualProfile(
        state.equipped,
        heroRankDef.tier,
        heroRankDef.primaryColor,
        heroRankDef.trimColor
      );
      const sorted = [...fightersRef.current].filter((f) => f.hp > 0).sort((a, b) => a.y - b.y);
      for (const f of sorted) {
        const isPlayerHero = f.isHero && f.side === 'player';
        const isEnemyLeader = f.isHero && f.side === 'enemy';
        const fx = f.x * w;
        const cheerBounce =
          celebratingRef.current && f.side !== 'enemy'
            ? Math.abs(Math.sin(now * 0.013 + f.id * 1.7)) * 7
            : 0;
        const fy = groundTop + f.y * groundH - cheerBounce;
        const tierVisualScale = isPlayerHero
          ? 1.24
          : isEnemyLeader
            ? 1.18
            : f.side === 'player'
              ? f.tier === 3
                ? 1.08
                : f.tier === 2
                  ? 0.99
                  : 0.89
              : 0.96;
        const scale = (0.76 + f.y * 0.34) * tierVisualScale;

        // Unmistakable golden royal command halo ONLY under the Player Bey (never enemy leaders!)
        if (isPlayerHero) {
          const heroPulse = 0.78 + Math.sin(now * 0.0055) * 0.22;
          ctx.save();
          const hg = ctx.createRadialGradient(fx, fy + 2 * scale, 2, fx, fy + 2 * scale, (f.mounted ? 26 : 18) * scale);
          hg.addColorStop(0, `rgba(253, 224, 71, ${0.34 * heroPulse})`);
          hg.addColorStop(0.65, `rgba(245, 158, 11, ${0.14 * heroPulse})`);
          hg.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.ellipse(fx, fy + 2 * scale, (f.mounted ? 26 : 18) * scale, (f.mounted ? 8.2 : 6.0) * scale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(253, 224, 71, ${0.82 * heroPulse})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(fx, fy + 2 * scale, (f.mounted ? 21 : 13.5) * scale, (f.mounted ? 6.4 : 4.4) * scale, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (f.side === 'player' && f.tier >= 3) {
          // Subtle golden veteran ground aura under promoted Tier 3 elites (Bölükbaşı / Sipahi / Usta Kemankeş)
          ctx.save();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
          ctx.lineWidth = 1.35;
          ctx.beginPath();
          ctx.ellipse(fx, fy + 2 * scale, (f.mounted ? 17 : 10.5) * scale, (f.mounted ? 5 : 3.6) * scale, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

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

        const needsRimLight =
          enemyFaction.faction === 'mongol' && f.side === 'enemy' && darkScene;
        if (needsRimLight) {
          ctx.save();
          ctx.shadowColor = 'rgba(212, 212, 216, 0.9)';
          ctx.shadowBlur = 6;
        }
        const isBracedShieldWall =
          (f.side !== 'enemy' && f.unitClass === 'infantry' && infOrderRef.current === 'duvar') ||
          (f.side === 'enemy' && f.unitClass === 'infantry' && enemyPhaseRef.current === 'kalkan');
        drawAnimatedWarrior(ctx, {
          x: fx,
          y: fy,
          scale,
          facing: f.side === 'enemy' ? -1 : 1,
          mounted: f.mounted,
          ranged: f.ranged,
          isHero: isPlayerHero,
          isCompanion: f.isCompanion,
          isEnemy: f.side === 'enemy',
          unitTier: f.tier,
          variantSeed: f.variantSeed ?? f.id,
          visualProfile: isPlayerHero ? heroVisualProfile : undefined,
          primaryColor: f.color,
          trimColor:
            f.side === 'enemy'
              ? enemyFaction.trim
              : f.tier === 1
                ? '#b48a5a'
                : f.tier >= 3
                  ? '#fde047'
                  : '#fbbf24',
          walkPhase: f.walkPhase,
          bannerPhase: now * 0.0024,
          attackSwing: f.attackSwing,
          hitFlash: f.hitFlash,
          hasBanner: f.hasBanner,
          shieldWall: isBracedShieldWall,
          guardAura: f.side !== 'enemy' && ironGuardRef.current > 0,
        });
        if (needsRimLight) ctx.restore();

        const bw = isPlayerHero ? 30 : isEnemyLeader ? 26 : f.side === 'player' && f.tier >= 3 ? 21 : 18;
        const hpR = f.hp / f.maxHp;
        const barTopY = fy - (f.mounted ? 45 : 37) * scale;
        ctx.fillStyle = 'rgba(0,0,0,0.72)';
        ctx.fillRect(fx - bw / 2, barTopY, bw, isPlayerHero || isEnemyLeader ? 4.2 : 3.2);
        ctx.fillStyle = isPlayerHero
          ? '#fbbf24'
          : f.side === 'enemy'
            ? '#ef4444'
            : f.isCompanion
              ? '#2dd4bf'
              : f.side === 'ally'
                ? '#34d399'
                : '#4ade80';
        ctx.fillRect(fx - bw / 2, barTopY, bw * hpR, isPlayerHero || isEnemyLeader ? 4.2 : 3.2);

        if (isPlayerHero) {
          // Gold-framed Hero HP bar + crisp crown marker ONLY on the player Bey!
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1;
          ctx.strokeRect(fx - bw / 2 - 0.5, barTopY - 0.5, bw + 1, 5.2);
          ctx.font = '800 9px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(12, 8, 5, 0.82)';
          ctx.beginPath();
          ctx.roundRect(fx - 17, barTopY - 14, 34, 12, 999);
          ctx.fill();
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
          ctx.lineWidth = 0.9;
          ctx.stroke();
          ctx.fillStyle = '#fde047';
          ctx.fillText('👑 SEN', fx, barTopY - 5);
        } else if (isEnemyLeader) {
          // Distinct crimson boss badge on Enemy Commander (never "SEN"!)
          ctx.font = '800 8.5px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(24, 8, 8, 0.84)';
          ctx.beginPath();
          ctx.roundRect(fx - 20, barTopY - 13.5, 40, 11.5, 999);
          ctx.fill();
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.72)';
          ctx.lineWidth = 0.9;
          ctx.stroke();
          ctx.fillStyle = '#fecaca';
          ctx.fillText('☠️ LİDER', fx, barTopY - 4.8);
        } else if (f.side === 'player' && f.tier >= 2) {
          // Crisp Rank Insignia pips above promoted player units so Tier II & Tier III veterans stand out!
          ctx.fillStyle = f.tier >= 3 ? '#fde047' : '#e2e8f0';
          if (f.tier >= 3) {
            ctx.beginPath();
            ctx.moveTo(fx, barTopY - 6.5);
            ctx.lineTo(fx + 3.2, barTopY - 3.5);
            ctx.lineTo(fx, barTopY - 0.8);
            ctx.lineTo(fx - 3.2, barTopY - 3.5);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(fx, barTopY - 3.2, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      for (const p of projectilesRef.current) {
        if (p.progress < 0) continue; // Staggered arrow rain wave waiting to launch!
        const u = p.progress;
        const prevU = Math.max(0, u - (p.isVolley ? 0.095 : 0.055));
        const arcH = p.arcHeight || 34;
        const px = (p.x + (p.tx - p.x) * u) * w;
        const py = groundTop + (p.y + (p.ty - p.y) * u) * groundH - Math.sin(u * Math.PI) * arcH;
        const tx0 = (p.x + (p.tx - p.x) * prevU) * w;
        const ty0 = groundTop + (p.y + (p.ty - p.y) * prevU) * groundH - Math.sin(prevU * Math.PI) * arcH;

        // Massive flaming bronze Şahi Cannonball!
        if (p.isCannon) {
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(tx0, ty0);
          ctx.lineTo(px, py);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(tx0, ty0);
          ctx.lineTo(px, py);
          ctx.stroke();
          const cGlow = ctx.createRadialGradient(px, py, 2, px, py, 14);
          cGlow.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
          cGlow.addColorStop(0.5, 'rgba(234, 88, 12, 0.72)');
          cGlow.addColorStop(1, 'rgba(234, 88, 12, 0)');
          ctx.fillStyle = cGlow;
          ctx.beginPath();
          ctx.arc(px, py, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1c1917';
          ctx.beginPath();
          ctx.arc(px, py, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          continue;
        }

        // Soft glowing trail for Arrow Rain volleys!
        if (p.isVolley) {
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.34)';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(tx0, ty0);
          ctx.lineTo(px, py);
          ctx.stroke();
        }
        ctx.strokeStyle = p.side === 'enemy' ? '#fca5a5' : p.isVolley ? '#fffbeb' : '#fef08a';
        ctx.lineWidth = p.isVolley ? 2.0 : 1.8;
        ctx.beginPath();
        ctx.moveTo(tx0, ty0);
        ctx.lineTo(px, py);
        ctx.stroke();

        // Crisp steel arrowhead tip
        ctx.fillStyle = p.side === 'enemy' ? '#ef4444' : '#fde047';
        ctx.beginPath();
        ctx.arc(px, py, p.isVolley ? 1.8 : 1.4, 0, Math.PI * 2);
        ctx.fill();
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
    const ratio = totalPlayerPower / Math.max(1, effectiveEnemyPower);
    const verdict =
      ratio >= 1.15
        ? { text: 'Üstünlük Sende', color: '#4ade80' }
        : ratio >= 0.88
          ? { text: 'Çetin Çarpışma — Taktik Şart', color: '#facc15' }
          : { text: isFortress ? 'Ağır Kuşatma! Çok Riskli' : 'Çok Riskli! Taktikle Çevir', color: '#f87171' };

    const prepInf = activeSoldiers.filter((s) => classifySoldier(s).unitClass === 'infantry').length + (selectedAlly === 'kizilkaya' ? 3 : 0);
    const prepArc = activeSoldiers.filter((s) => classifySoldier(s).unitClass === 'archer').length + (selectedAlly === 'yaylaci' ? 3 : 0);
    const prepCav = activeSoldiers.filter((s) => classifySoldier(s).unitClass === 'cavalry').length + (selectedAlly === 'bozok' ? 3 : 0);
    const totalPrepPlayer = prepInf + prepArc + prepCav;
    const totalPrepEnemies = assaultStages.reduce((acc, st) => acc + getStageEnemyCount(st), 0);
    const warlord = getWarlordByNodeId(node?.id);

    return (
      <div className="modal-backdrop">
        <div className="sheet-card battle-prep">
          <div className="sheet-header">
            <div>
              <div className="eyebrow">
                {assaultStages.length > 1
                  ? `${isFortress ? '🏰 3 KATMANLI AĞIR KALE KUŞATMASI' : '🔥 2 KATMANLI YERLEŞİM BASKINI'} • ${enemyFaction.icon} ${enemyFaction.label.toLocaleUpperCase('tr-TR')}`
                  : `MEYDAN MUHAREBESİ • ${enemyFaction.icon} ${enemyFaction.label.toLocaleUpperCase('tr-TR')}`}
              </div>
              <h2>{targetName}</h2>
            </div>
            <span className="pill-badge" style={{ borderColor: verdict.color, color: verdict.color }}>
              {verdict.text}
            </span>
          </div>

          {warlord && (
            <div className="warlord-confront-card" style={{ borderColor: warlord.accentColor }}>
              <img src={PORTRAIT_PATHS[warlord.portrait]} alt={warlord.name} className="warlord-confront-avatar" />
              <div className="warlord-confront-body">
                <div className="warlord-confront-head">
                  <strong>☠️ {warlord.name}</strong>
                  <span className="warlord-threat-pill">{warlord.threatLabel}</span>
                </div>
                <small className="warlord-confront-sub">{warlord.epithet} • ⚡ {warlord.specialty}</small>
                <p className="warlord-confront-taunt">{warlord.taunt}</p>
              </div>
            </div>
          )}

          {assaultStages.length > 1 && (
            <div className="siege-stages-preview">
              {assaultStages.map((stItem, idx) => (
                <span key={stItem.index} className="siege-stage-pill">
                  {idx + 1}. {stItem.title} ({getStageEnemyCount(stItem)})
                </span>
              ))}
            </div>
          )}

          {isFortress && (
            <div className="res-highlight warn" style={{ fontSize: 11 }}>
              🏰 <strong>Kale Sur Avantajı:</strong> Ağır garnizon (+%28 zırh), burç ok yağmuru ve dar avluda süvari dezavantajı! Piyade kalkanı ve müttefik desteği hayati önem taşır.
            </div>
          )}

          {alliancePressure.warningText && (
            <div className="res-highlight neg" style={{ fontSize: 11 }}>
              {alliancePressure.warningText}
            </div>
          )}

          {totalPrepEnemies >= totalPrepPlayer * 1.55 && (
            <div className="res-highlight neg" style={{ fontSize: 11 }}>
              ⚠️ <strong>Ağır Sayı Farkı ({totalPrepPlayer} vs {totalPrepEnemies}):</strong> Sayıca çok üstün düşman saflarını sarıp kuşatma baskısı uygular; özellikle rütbesiz acemiler çabuk kırılır!
            </div>
          )}

          <div className="versus-bar">
            <div className="vs-box player">
              <span>SENİN BİRLİĞİN</span>
              <strong className="pos">⚔ {totalPlayerPower}</strong>
              <small>
                {totalPrepPlayer} savaşçı (🛡{prepInf} 🏹{prepArc} 🐎{prepCav})
              </small>
            </div>
            <div className="vs-mid">VS</div>
            <div className="vs-box enemy">
              <span>{isFortress ? 'KALE GARNİZONU' : 'DÜŞMAN ORDUSU'}</span>
              <strong className="neg">☠ {effectiveEnemyPower}</strong>
              <small>
                {assaultStages.length > 1
                  ? `Toplam ${totalPrepEnemies} er (${assaultStages.length} aşama)`
                  : `${totalPrepEnemies} savaşçı`}
              </small>
            </div>
          </div>

          {isKostantiniyeFinal && (
            <div className={`res-highlight ${kostPrep.sahi_topu || kostPrep.kocbasi_kule || kostPrep.halic_cikarma ? 'good' : 'warn'}`} style={{ fontSize: 11 }}>
              👑 <strong>Büyük Final (4 Aşama):</strong>
              {kostPrep.sahi_topu ? ' 🔥 Şahi Topu Hazır' : ''}
              {kostPrep.kocbasi_kule ? ' • 🪵 Koçbaşı (+%15 Can)' : ''}
              {kostPrep.halic_cikarma ? ' • ⛵ Haliç Çıkarması (+3 KP & +2 Alp)' : ''}
              {!kostPrep.sahi_topu && !kostPrep.kocbasi_kule && !kostPrep.halic_cikarma
                ? ' Üsküdar Ordugâhı’nda henüz kuşatma hazırlığı yapmadın — surlar tam güçte!'
                : ''}
            </div>
          )}

          {(state.battleBuffs?.atkBoost ||
            (state.battleBuffs?.startKpBonus || 0) > 0 ||
            state.battleBuffs?.merhemProtected) && (
            <div className="res-highlight good" style={{ fontSize: 11 }}>
              ✨ Aktif Savaş Hazırlığı:
              {state.battleBuffs?.atkBoost ? ' 🪨 +%25 Hasar' : ''}
              {state.battleBuffs?.merhemProtected ? ' 🌿 -%18 Şehit Riski' : ''}
              {(state.battleBuffs?.startKpBonus || 0) > 0 ? ` 📯 +${state.battleBuffs.startKpBonus} Başlangıç KP` : ''}
            </div>
          )}

          {/* ONE-TAP PRE-BATTLE CONSUMABLE KIT (Collapsible to keep Battle Prep clean & uncluttered!) */}
          {onUseConsumable && (() => {
            const kitItems: Array<{
              id: ConsumableId;
              shortFx: string;
              alreadyActive?: boolean;
            }> = [
              { id: 'bileme', shortFx: '+%25 Hasar', alreadyActive: !!state.battleBuffs?.atkBoost },
              { id: 'merhem', shortFx: '+35 Can • -%18 Şehit', alreadyActive: !!state.battleBuffs?.merhemProtected },
              { id: 'boru', shortFx: '+4 Başlangıç KP', alreadyActive: (state.battleBuffs?.startKpBonus || 0) >= 8 },
              { id: 'kimiz', shortFx: '+22 Dirlik', alreadyActive: state.moral >= 98 },
            ];
            const totalOwned = kitItems.reduce((sum, it) => sum + (state.consumables?.[it.id] || 0), 0);
            if (totalOwned <= 0 && !prepKitFeedback) return null;
            return (
              <div className="prep-kit-box">
                <button
                  type="button"
                  className="prep-kit-toggle"
                  onClick={() => {
                    sound.playClick();
                    setPrepKitOpen((v) => !v);
                  }}
                >
                  <strong>🎒 Savaş Çantası ({totalOwned} malzeme hazır)</strong>
                  <small>{prepKitOpen ? 'Gizle ▲' : 'Hazırlan ▼'}</small>
                </button>
                {prepKitOpen && (
                  <div className="prep-kit-grid">
                    {kitItems.map((it) => {
                      const def = CONSUMABLES[it.id];
                      const count = state.consumables?.[it.id] || 0;
                      const disabled = count <= 0 || !!it.alreadyActive;
                      return (
                        <button
                          key={it.id}
                          type="button"
                          disabled={disabled}
                          className={`prep-kit-btn ${it.alreadyActive ? 'is-active' : count > 0 ? 'has-stock' : 'empty'}`}
                          onClick={() => {
                            const msg = onUseConsumable(it.id);
                            if (msg) {
                              setPrepKitFeedback(msg);
                              window.setTimeout(() => {
                                setPrepKitFeedback((cur) => (cur === msg ? null : cur));
                              }, 2800);
                            }
                          }}
                        >
                          <div className="pk-top">
                            <span>{def.icon} {def.name.split(' ')[0]}</span>
                            <em className="pk-count">{it.alreadyActive ? '✓ Aktif' : `x${count}`}</em>
                          </div>
                          <small>{it.shortFx}</small>
                        </button>
                      );
                    })}
                  </div>
                )}
                {prepKitFeedback && <div className="prep-kit-toast">{prepKitFeedback}</div>}
              </div>
            );
          })()}

          <div className="climate-battle-note">
            <strong>{weatherDef.icon} {weatherDef.name} • {timeDef.icon} {timeDef.name}:</strong> {weatherDef.battleTip}
          </div>

          {bookTactics.length > 0 ? (
            <div className="tactic-slot-tabs">
              <button
                type="button"
                className={`tactic-slot-tab ${tacticTab === 'rank' ? 'active rank-tab' : ''}`}
                onClick={() => {
                  if (tacticTab !== 'rank') {
                    sound.playTabSwitch();
                    setTacticTab('rank');
                  }
                }}
              >
                <span className="tst-kicker">1. RÜTBE & MEYDAN DÜZENİ</span>
                <strong className="tst-val">{WAR_TACTICS[formation]?.name || '⚔️ Öncü Safı'}</strong>
              </button>
              <button
                type="button"
                className={`tactic-slot-tab ${tacticTab === 'book' ? 'active book-tab' : ''}`}
                onClick={() => {
                  if (tacticTab !== 'book') {
                    sound.playTabSwitch();
                    setTacticTab('book');
                  }
                }}
              >
                <span className="tst-kicker">2. KİTAP & ÖZEL HÜNER</span>
                <strong className="tst-val">
                  {bookTactic && WAR_TACTICS[bookTactic]
                    ? WAR_TACTICS[bookTactic].name
                    : 'Seçilmedi (İsteğe Bağlı)'}
                </strong>
              </button>
            </div>
          ) : (
            <div className="section-mini-title" style={{ margin: '2px 0 -2px' }}>
              ⚔️ Savaş Düzeni Seç
            </div>
          )}

          <div key={tacticTab} className="tab-pane-anim">
            {tacticTab === 'rank' ? (
              <div className={`formation-grid ${rankFormations.length === 1 ? 'single-col' : ''}`}>
                {rankFormations.map((f) => (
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
            ) : bookTactics.length > 0 ? (
              <div className={`formation-grid ${bookTactics.length === 1 ? 'single-col' : ''}`}>
                {bookTactics.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`formation-btn book-tone ${bookTactic === f.id ? 'active' : ''}`}
                    onClick={() => {
                      sound.playClick();
                      setBookTactic(f.id);
                    }}
                  >
                    <span className="f-title">{f.name}</span>
                    <span className="f-bonus">{f.bonus}</span>
                    <span className="f-desc">{f.desc}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="res-highlight info" style={{ fontSize: 11 }}>
                📖 <strong>Henüz Kitap / Özel Hüner Yok:</strong> Pazardan <strong>Cengname (Komuta)</strong> okuyarak veya özel olaylardan 2. taktik yuvasını açabilirsin — iki taktiği aynı anda kullanırsın!
              </div>
            )}
          </div>

          <div className="tactic-combo-strip">
            <span className="combo-chip rank">
              {WAR_TACTICS[formation]?.name} <small>({WAR_TACTICS[formation]?.bonus})</small>
            </span>
            {bookTactic && WAR_TACTICS[bookTactic] && (
              <>
                <span className="combo-plus">+</span>
                <span className="combo-chip book">
                  {WAR_TACTICS[bookTactic].name} <small>({WAR_TACTICS[bookTactic].bonus})</small>
                </span>
              </>
            )}
          </div>

          {readyAllies.length > 0 && (
            <>
              <div className="section-label">Müttefik Oba Desteği Çağır (Seçkin Takviye Birliği)</div>
              <div className="ally-row">
                {readyAllies.map((tr) => {
                  const effAlly = getEffectiveAllyBonusPower(state, tr);
                  return (
                    <button
                      key={tr.id}
                      className={`ally-chip ${selectedAlly === tr.id ? 'active' : ''}`}
                      onClick={() => {
                        sound.playClick();
                        setSelectedAlly(selectedAlly === tr.id ? null : tr.id);
                      }}
                    >
                      {tr.name} (+{effAlly} Güç)
                    </button>
                  );
                })}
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
    const healPctText = isThreeStageAssault ? '+%16 Can & +1 KP' : '+%18 Can & +2 KP';
    const hasBalaban = state.companions?.includes('balaban');
    const commanderName = hasBalaban && stageIdx === 1 ? 'Balaban Alp' : 'Demirkan';
    const commanderRole = hasBalaban && stageIdx === 1 ? 'Öncü Bölük Komutanı' : 'Kan Kardeşin & Baş Subaşı';
    const nextEnemyCount = nextStage ? getStageEnemyCount(nextStage) : 0;
    const commanderSpeech = isKostantiniyeFinal
      ? stageIdx === 0
        ? `«Sultanım! Dış hendeği ve öncü katafraktları parçaladık! Şimdi bin yıllık Theodosius Surları’nın gediğine yüklenip ${nextEnemyCount} ağır sur muhafızını devireceğiz!»`
        : stageIdx === 1
          ? `«Surlar yarıldı Sultanım! Askerlerin şanlı tekbirlerle şehrin içine girdi! Şimdi avluda İmparator’un en seçkin ${nextEnemyCount} Vareg & Hassa muhafızı bizi bekliyor!»`
          : `«Vareg hattı çöktü! Önümüzde tarihî son perde: İmparator Konstantinos ve son ${nextEnemyCount} saray muhafızı! Tek bir hücumla Kostantiniye bizim olacak!»`
      : isThreeStageAssault
        ? stageIdx === 0
          ? `«Beyim! İlk birliği başarıyla püskürttük, dış suru ve kapıyı aştık! Şimdi iç avludaki ${nextEnemyCount} kişilik garnizonu indirip yolumuzu tamamen açmamız lazım!»`
          : `«İç avlu düştü Beyim! Düşman panikle iç kaleye çekildi — önümüzde son engel olarak başkomutan ve ${nextEnemyCount} seçkin muhafızı kaldı. Son hücumla sancağımızı burca dikelim!»`
        : `«Beyim! Dış nöbetçileri ve siper hattını başarıyla dağıttık! Şimdi düşmanın ana ordugâhına girip kalan ${nextEnemyCount} savaşçıyı temizleme vakti!»`;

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

          <div className="stage-commander-brief">
            <img src={PORTRAIT_PATHS.komutan} alt={commanderName} className="stage-cmd-avatar" />
            <div className="stage-cmd-body">
              <div className="stage-cmd-head">
                <strong>⚔️ {commanderName}</strong>
                <span>{commanderRole}</span>
              </div>
              <p>{commanderSpeech}</p>
            </div>
          </div>

          <div className="chronicle-section">
            <div className="chronicle-title pos">⚔️ SIRADAKİ KATMAN: AŞAMA {stageIdx + 2}/{assaultStages.length}</div>
            <div className="res-highlight info">
              🏰 <strong>{nextStage?.title}</strong> — {nextStage ? `${nextEnemyCount} düşman savaşçısı iç hatta bekliyor!` : ''}
            </div>
            <div className="res-highlight good">
              🛡️ Ayakta Kalan Birlik: <strong>{survivors} savaşçı</strong> • Toparlanma: <strong>{healPctText}</strong>
            </div>
          </div>

          <div className="sheet-actions">
            <button
              className="btn-secondary"
              onClick={() => {
                sound.playHorn();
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

  const enemyPhaseMeta = ENEMY_PHASE_LABEL[enemyPhase];
  const activeAlertText = bossWarning || towerWarning || bannerMsg;
  const effectiveDockTone = bossWarning || towerWarning ? 'boss' : bannerTone;

  return (
    <div className="battle-live-overlay">
      <div className="battle-hud-top">
        <div className="hp-col">
          <div className="hp-label">
            ORDUN ({unitCounts.pInf + unitCounts.pArc + unitCounts.pCav}) • 🛡{unitCounts.pInf} 🏹{unitCounts.pArc} 🐎{unitCounts.pCav}
          </div>
          <div className="hp-track">
            <div className="hp-fill player" style={{ width: `${playerPct}%` }} />
          </div>
        </div>
        <div className="battle-top-actions">
          <button className="icon-btn-sm" onClick={() => setPaused((p) => !p)} title="Duraklat">
            {paused ? <Play size={14} /> : <Pause size={14} />}
          </button>
          <button
            className="icon-btn-sm retreat-top-btn"
            onClick={() => triggerCommanderOrder('retreat')}
            title="Taktik Ricat"
          >
            <Flag size={13} />
          </button>
        </div>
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
        {(rageActive > 0 || ironGuardActive > 0 || ambushActive > 0) && (
          <div className="buff-strip top">
            {ironGuardActive > 0 && (
              <span className="buff-pill blue">🛡️ Kalkan Keneti {ironGuardActive.toFixed(1)}s</span>
            )}
            {rageActive > 0 && (
              <span className="buff-pill orange">🔥 Börü Narası {rageActive.toFixed(1)}s</span>
            )}
            {ambushActive > 0 && (
              <span className="buff-pill emerald">⚡ Pusu Hücumu {ambushActive.toFixed(1)}s</span>
            )}
          </div>
        )}
        {endingOverlay && (
          <div className={`battle-ending-overlay ${endingOverlay.win ? 'win' : 'lose'}`}>
            <div className="beo-card">
              <strong>{endingOverlay.title}</strong>
              <small>{endingOverlay.sub}</small>
            </div>
          </div>
        )}
      </div>

      <div className="battle-hud-bottom">
        {/* BOTTOM TACTICAL NOTIFICATION DOCK — Right above commands where eyes & thumbs focus! */}
        <div className={`battle-tactic-dock tone-${effectiveDockTone}`}>
          <span className={`enemy-stance-pill tone-${enemyPhaseMeta.tone}`}>
            {enemyPhaseMeta.icon} Düşman: {enemyPhaseMeta.label}
          </span>
          <div className="tactic-dock-text">{activeAlertText}</div>
        </div>

        {/* 3 UNIT-CLASS LIVE COMMAND ROWS (reflecting real army unit counts) */}
        <div className="unit-cmd-panel">
          <div className={`unit-cmd-row ${unitCounts.pInf === 0 ? 'empty-class' : ''}`}>
            <span className="unit-tag inf">
              <Shield size={12} /> Piyade ({unitCounts.pInf})
            </span>
            <div className="unit-cmd-btns">
              <button
                disabled={unitCounts.pInf === 0 || shieldBroken}
                className={infOrder === 'duvar' && unitCounts.pInf > 0 && !shieldBroken ? 'active defense-active' : shieldBroken ? 'shield-broken-btn' : ''}
                onClick={() => changeInfOrder('duvar')}
              >
                {shieldBroken
                  ? `💥 Kırık (0/${shieldMaxRef.current})`
                  : `🛡️ Kalkan ${Math.round(shieldDurRef.current)}/${shieldMaxRef.current} (%${shieldPct})`}
              </button>
              <button
                disabled={unitCounts.pInf === 0}
                className={infOrder === 'hucum' && unitCounts.pInf > 0 ? 'active' : ''}
                onClick={() => changeInfOrder('hucum')}
              >
                Hücum
              </button>
              <button
                disabled={unitCounts.pInf === 0}
                className={infOrder === 'geri' && unitCounts.pInf > 0 ? 'active defense-active' : ''}
                onClick={() => changeInfOrder('geri')}
              >
                Geri Koruma
              </button>
            </div>
          </div>

          <div className={`unit-cmd-row ${unitCounts.pArc === 0 ? 'empty-class' : ''}`}>
            <span className="unit-tag arc">🏹 Okçu ({unitCounts.pArc})</span>
            <div className="unit-cmd-btns">
              <button
                disabled={unitCounts.pArc === 0}
                className={arcOrder === 'yaylim' && unitCounts.pArc > 0 ? 'active' : ''}
                onClick={() => changeArcOrder('yaylim')}
              >
                Yaylım
              </button>
              <button
                disabled={unitCounts.pArc === 0}
                className={arcOrder === 'serbest' && unitCounts.pArc > 0 ? 'active' : ''}
                onClick={() => changeArcOrder('serbest')}
              >
                Serbest
              </button>
              <button
                disabled={unitCounts.pArc === 0}
                className={arcOrder === 'geri' && unitCounts.pArc > 0 ? 'active defense-active' : ''}
                onClick={() => changeArcOrder('geri')}
              >
                Siper
              </button>
            </div>
          </div>

          <div className={`unit-cmd-row ${unitCounts.pCav === 0 ? 'empty-class' : ''}`}>
            <span className="unit-tag cav">🐎 Süvari ({unitCounts.pCav})</span>
            <div className="unit-cmd-btns">
              <button
                disabled={unitCounts.pCav === 0}
                className={cavOrder === 'kanat' && unitCounts.pCav > 0 ? 'active' : ''}
                onClick={() => changeCavOrder('kanat')}
              >
                Kanat
              </button>
              <button
                disabled={unitCounts.pCav === 0}
                className={cavOrder === 'yarma' && unitCounts.pCav > 0 ? 'active' : ''}
                onClick={() => changeCavOrder('yarma')}
              >
                Yarma
              </button>
              <button
                disabled={unitCounts.pCav === 0}
                className={cavOrder === 'ricat' && unitCounts.pCav > 0 ? 'active defense-active' : ''}
                onClick={() => changeCavOrder('ricat')}
              >
                Sahte Ricat
              </button>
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
          <button
            className="order-btn defense-order"
            disabled={kp < 2 || skillCd.guard > 0.1}
            onClick={() => triggerCommanderOrder('guard')}
          >
            <ShieldCheck size={14} />
            <span>Kalkan Keneti</span>
            <small>{skillCd.guard > 0.1 ? `⏳ ${Math.ceil(skillCd.guard)}s` : '2 KP • Siper'}</small>
          </button>
          <button
            className="order-btn"
            disabled={kp < 3 || unitCounts.pArc === 0 || skillCd.volley > 0.1}
            onClick={() => triggerCommanderOrder('volley')}
          >
            <Wind size={14} />
            <span>Ok Yağmuru</span>
            <small>
              {unitCounts.pArc === 0
                ? 'Okçu yok'
                : skillCd.volley > 0.1
                  ? `⏳ ${Math.ceil(skillCd.volley)}s`
                  : `3 KP • ${Math.min(110, unitCounts.pArc * 10)} Ok`}
            </small>
          </button>
          <button
            className="order-btn"
            disabled={kp < 4 || skillCd.rage > 0.1}
            onClick={() => triggerCommanderOrder('rage')}
          >
            <Flame size={14} />
            <span>Börü Narası</span>
            <small>{skillCd.rage > 0.1 ? `⏳ ${Math.ceil(skillCd.rage)}s` : '4 KP • Şifa'}</small>
          </button>
          <button
            className={`order-btn ${hasReachedRank(state.rank, 'sancak_beyi') ? 'royal-order' : ''}`}
            disabled={!hasReachedRank(state.rank, 'sancak_beyi') || kp < 5 || skillCd.royal > 0.1}
            onClick={() => triggerCommanderOrder('royal')}
          >
            <Swords size={14} />
            <span>{state.rank === 'sultan' ? 'Sultan Fermanı' : 'Sancak Hücumu'}</span>
            <small>
              {!hasReachedRank(state.rank, 'sancak_beyi')
                ? '🔒 Sancak Beyi'
                : skillCd.royal > 0.1
                  ? `⏳ ${Math.ceil(skillCd.royal)}s`
                  : '5 KP • Yıkıcı'}
            </small>
          </button>
        </div>
      </div>
    </div>
  );
};
