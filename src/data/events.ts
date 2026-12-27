import {
  CompanionId,
  DialogueChoice,
  DialogueEvent,
  GameState,
  MapNode,
  Quest,
  RoamingEntity,
  TribeState,
  WorldFaction,
  WorldFactionId,
  WorldNewsEntry,
} from '../types/game';
import {
  BUILDINGS,
  COMPANIONS,
  DIFFICULTY_DEFS,
  EQUIPMENT_CATALOG,
  getRankDef,
  getRankIndex,
  INITIAL_WORLD_FACTIONS,
} from './worldData';

export interface DirlikEffects {
  tier: 'coskulu' | 'dengeli' | 'huzursuz' | 'bozgun';
  label: string;
  color: string;
  combatMult: number;
  incomeMult: number;
  xpMult: number;
  startKpBonus: number;
  desertionChance: number;
  summary: string;
}

export function getDirlikEffects(moral: number): DirlikEffects {
  if (moral >= 80) {
    return {
      tier: 'coskulu',
      label: 'Coşkulu',
      color: '#4ade80',
      combatMult: 1.18,
      incomeMult: 1.2,
      xpMult: 1.25,
      startKpBonus: 1,
      desertionChance: 0,
      summary: '+%18 Güç • +%20 Vergi • +%25 XP • +1 Başlangıç KP',
    };
  }
  if (moral >= 55) {
    return {
      tier: 'dengeli',
      label: 'Dengeli',
      color: '#fbbf24',
      combatMult: 1.06,
      incomeMult: 1.0,
      xpMult: 1.0,
      startKpBonus: 0,
      desertionChance: 0,
      summary: '+%6 Güç • Normal Vergi & Tecrübe',
    };
  }
  if (moral >= 30) {
    return {
      tier: 'huzursuz',
      label: 'Huzursuz',
      color: '#fb923c',
      combatMult: 0.88,
      incomeMult: 0.85,
      xpMult: 0.85,
      startKpBonus: 0,
      desertionChance: 0,
      summary: '-%12 Güç • -%15 Vergi • -%15 Tecrübe',
    };
  }
  return {
    tier: 'bozgun',
    label: 'Bozgun Eşiğinde!',
    color: '#f87171',
    combatMult: 0.74,
    incomeMult: 0.65,
    xpMult: 0.7,
    startKpBonus: 0,
    desertionChance: 0.25,
    summary: '-%26 Güç • -%35 Vergi • Günlük Asker Firar Riski!',
  };
}

export interface WorldFactionMechanicalSummary {
  ahilerCityDiscountMult: number; // 0.85 at >=50, 0.90 at >=20, else 1.0
  ahilerRestHealBonus: number;    // +10 at >=50, +8 at >=20
  ahilerDailyDirlik: number;      // +2 at >=50
  selcukluNamMult: number;        // 1.15 at >=20, 0.90 at <=-15, else 1.0
  selcukluDailyAkce: number;      // +12 at >=20
  germiyanCaravanMult: number;    // 1.20 at >=25, else 1.0
  germiyanDailyDemir: number;     // +1 at >=25
  germiyanHostile: boolean;       // true at <=-30
  karamanCombatMult: number;      // 1.08 at >=25, else 1.0
  karamanAllied: boolean;         // true at >=25
  bizansRaidMult: number;         // 0.55 at >=5 (barış), 1.12 at <=-50, else 1.0
  ilhanliWeakened: boolean;       // true when strength <= 65
  perFactionBadge: Record<WorldFactionId, { text: string; tone: 'good' | 'warn' | 'neutral' }>;
}

/** Computes REAL, transparent gameplay bonuses/penalties for all Anatolian Great Powers & Enemy Factions! */
export function getWorldFactionEffects(state: GameState): WorldFactionMechanicalSummary {
  const wf = { ...INITIAL_WORLD_FACTIONS, ...(state.worldFactions || {}) };
  const ah = wf.ahiler?.relationWithPlayer ?? 25;
  const se = wf.selcuklu?.relationWithPlayer ?? 15;
  const ge = wf.germiyan?.relationWithPlayer ?? -5;
  const ka = wf.karaman?.relationWithPlayer ?? 10;
  const bi = wf.bizans?.relationWithPlayer ?? -45;
  const il = wf.ilhanli?.relationWithPlayer ?? -60;
  const ilStr = wf.ilhanli?.strength ?? 92;

  // Dynamic live status for enemy frontier factions based on their strongholds!
  const banditNodesLeft = state.nodes.filter(
    (n) => (n.id === 'kizildere_haydut' || n.id === 'sarpkaya_eskiya') && n.controlledBy === 'enemy'
  ).length;
  const katalanNodesLeft = state.nodes.filter(
    (n) => (n.id === 'karadag_maden' || n.id === 'demirkapi_kale') && n.controlledBy === 'enemy'
  ).length;

  // Low/negative relations with Ahiler & Selçuklu genuinely hurt city trade prices & Nam growth!
  const ahilerCityDiscountMult =
    ah >= 50 ? 0.85 : ah >= 20 ? 0.9 : ah <= -30 ? 1.24 : ah <= -10 ? 1.14 : 1.0;
  const ahilerRestHealBonus = ah >= 50 ? 10 : ah >= 20 ? 8 : 0;
  const ahilerDailyDirlik = ah >= 50 ? 2 : ah <= -25 ? -1 : 0;

  const selcukluNamMult =
    se >= 20 ? 1.15 : se <= -35 ? 0.78 : se <= -15 ? 0.88 : 1.0;
  const selcukluDailyAkce = se >= 20 ? 12 : 0;

  const germiyanCaravanMult = ge >= 25 ? 1.2 : 1.0;
  const germiyanDailyDemir = ge >= 25 ? 1 : 0;
  const germiyanHostile = ge <= -30;

  const karamanCombatMult = ka >= 25 ? 1.08 : 1.0;
  const karamanAllied = ka >= 25;

  const bizansRaidMult = bi >= 5 ? 0.55 : bi <= -50 ? 1.12 : 1.0;
  const ilhanliWeakened = ilStr <= 65;

  return {
    ahilerCityDiscountMult,
    ahilerRestHealBonus,
    ahilerDailyDirlik,
    selcukluNamMult,
    selcukluDailyAkce,
    germiyanCaravanMult,
    germiyanDailyDemir,
    germiyanHostile,
    karamanCombatMult,
    karamanAllied,
    bizansRaidMult,
    ilhanliWeakened,
    perFactionBadge: {
      ahiler:
        ah >= 50
          ? { text: '-%15 Şehir Pazarı • +2 Dirlik/gün • +10 Dinlenme', tone: 'good' }
          : ah >= 20
            ? { text: '-%10 Şehir Pazarı • +8 Dinlenme Canı', tone: 'good' }
            : { text: '20+ ilişkide: -%10 Pazar & +8 Dinlenme', tone: 'neutral' },
      selcuklu:
        se >= 20
          ? { text: '+%15 Nam • +12 Akçe/gün Destek', tone: 'good' }
          : se <= -15
            ? { text: '-%10 Nam (Divan gerginliği)', tone: 'warn' }
            : { text: '20+ ilişkide: +%15 Nam & +12 Akçe/gün', tone: 'neutral' },
      germiyan:
        ge >= 25
          ? { text: '+%20 Kervan Geliri • +1 Demir/gün', tone: 'good' }
          : ge <= -30
            ? { text: 'Savaşta: İç Bozkır’da Germiyan Akıncıları!', tone: 'warn' }
            : { text: '25+ ilişkide: +%20 Kervan & +1 Demir/gün', tone: 'neutral' },
      karaman:
        ka >= 25
          ? { text: '+%8 Ordu Gücü • İç Bozkır Dost Devriyesi', tone: 'good' }
          : ka <= -30
            ? { text: 'Gergin: Destek kesildi', tone: 'warn' }
            : { text: '25+ ilişkide: +%8 Ordu Gücü & Dost Devriye', tone: 'neutral' },
      haramiler:
        banditNodesLeft === 0
          ? { text: 'İnleri dağıtıldı — yollar güvende!', tone: 'good' }
          : { text: `${banditNodesLeft} üssü aktif • Kervan yollarını basar`, tone: 'warn' },
      katalan:
        katalanNodesLeft === 0
          ? { text: 'Kırıldı — geçitlerde etkileri bitti!', tone: 'good' }
          : { text: `${katalanNodesLeft} mevkii aktif • Ağır zırhlı paralı kol`, tone: 'warn' },
      bizans:
        bi >= 5
          ? { text: 'Barış: Kuzey baskın riski -%45', tone: 'good' }
          : bi <= -50
            ? { text: 'Kuzey kalelerini tutar • Baskın riski +%12', tone: 'warn' }
            : { text: 'İznik & Demirkapı surlarını savunur', tone: 'neutral' },
      ilhanli:
        ilhanliWeakened
          ? { text: 'Zayıfladı — kuzey baskısı gevşedi!', tone: 'good' }
          : il <= -40
            ? { text: `Kızıl Bozkır’dan ağır baskı (Güç ${ilStr})`, tone: 'warn' }
            : { text: `Doğu tehdidi (Güç ${ilStr})`, tone: 'neutral' },
    },
  };
}

export function computeQuickSquadPower(state: GameState): number {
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

  let total = 0;
  let activeCount = 0;
  for (const s of state.soldiers) {
    if (s.isNonCombatant) continue;
    if (s.woundedDays > 0 && !s.isHero) continue;
    activeCount += 1;
    const hpRatio = Math.max(0.25, s.hp / s.maxHp);
    const tierMult = s.isHero
      ? 1.04 + Math.min(5, getRankIndex(state.rank)) * 0.05
      : s.role === 'acemi'
        ? 0.72
        : s.role === 'alp' || s.role === 'kemankes'
          ? 1.0
          : 1.24;
    const atk = s.atk + smithAtk + (s.isHero ? eqAtk : 0);
    const def = s.def + smithDef + (s.isHero ? eqDef : 0);
    total += (atk * 0.86 + def * 0.62 + s.maxHp * 0.08) * hpRatio * tierMult;
  }
  const moraleMult = getDirlikEffects(state.moral).combatMult;
  const rankMult = 1 + getRankDef(state.rank).powerBonusPct / 100;
  const charterMult = state.beylikCharter === 'akin' ? 1.15 : 1.0;
  const decreeMult = state.activeDecree?.id === 'seferberlik' ? 1.12 : 1.0;
  const traits = state.beylikTraits || [];
  const traitMult =
    (traits.includes('demir_intikam') ? 1.1 : 1.0) *
    (traits.includes('bagimsiz_sancak') ? 1.12 : 1.0);
  const factionCombatMult = getWorldFactionEffects(state).karamanCombatMult;
  const effectiveGlobalMult =
    0.55 + (moraleMult * rankMult * charterMult * decreeMult * traitMult * factionCombatMult) * 0.45;
  const lineDepthFactor = 0.82 + Math.min(0.28, activeCount * 0.032);
  return Math.round(total * effectiveGlobalMult * lineDepthFactor);
}

interface NodeStrengthProfile {
  base: number;
  anchor: number;
  slope: number;
  baseCount: number;
  countSlope: number;
  maxCount: number;
  tierLabel: 'Kolay' | 'Orta' | 'Zor' | 'Nihai';
  isSiege3Stage: boolean;
}

// High-Base + Low-Slope progression (0.12..0.28):
// Every +100 player power puts the player +72..+88 NET AHEAD, so growing stronger genuinely pays off at every rank!
const NODE_STRENGTH_PROFILES: Record<string, NodeStrengthProfile> = {
  // 1. Harita — Batı Uç Boyu (Kolay / Başlangıç Bölgesi)
  kizildere_haydut: {
    base: 95,
    anchor: 80,
    slope: 0.12,
    baseCount: 6,
    countSlope: 0.18,
    maxCount: 10,
    tierLabel: 'Kolay',
    isSiege3Stage: false,
  },
  // 2. Harita — İç Bozkır & Kervan Hattı (Orta Bölge)
  sarpkaya_eskiya: {
    base: 420,
    anchor: 80,
    slope: 0.18,
    baseCount: 9,
    countSlope: 0.22,
    maxCount: 14,
    tierLabel: 'Orta',
    isSiege3Stage: false,
  },
  karadag_maden: {
    base: 620,
    anchor: 80,
    slope: 0.22,
    baseCount: 11,
    countSlope: 0.24,
    maxCount: 16,
    tierLabel: 'Orta',
    isSiege3Stage: false,
  },
  // 3. Harita — Marmara & İznik Sınırı (Zor / Nihai Bölge)
  iznik_hisar: {
    base: 1150,
    anchor: 80,
    slope: 0.24,
    baseCount: 16,
    countSlope: 0.18,
    maxCount: 20,
    tierLabel: 'Zor',
    isSiege3Stage: true,
  },
  demirkapi_kale: {
    base: 1480,
    anchor: 80,
    slope: 0.26,
    baseCount: 18,
    countSlope: 0.15,
    maxCount: 21,
    tierLabel: 'Zor',
    isSiege3Stage: true,
  },
  mogol_karargah: {
    base: 1900,
    anchor: 80,
    slope: 0.28,
    baseCount: 20,
    countSlope: 0.12,
    maxCount: 22,
    tierLabel: 'Nihai',
    isSiege3Stage: true,
  },
  // 4. Harita — Kostantiniye & Boğaz Kapıları (Büyük Final — Anadolu Sultanı + Hazırlık gerektirir!)
  bogaz_hisari: {
    base: 2350,
    anchor: 180,
    slope: 0.16,
    baseCount: 19,
    countSlope: 0.1,
    maxCount: 22,
    tierLabel: 'Nihai',
    isSiege3Stage: true,
  },
  galata_iskelesi: {
    base: 2750,
    anchor: 180,
    slope: 0.17,
    baseCount: 20,
    countSlope: 0.1,
    maxCount: 23,
    tierLabel: 'Nihai',
    isSiege3Stage: true,
  },
  halic_zinciri: {
    base: 3100,
    anchor: 180,
    slope: 0.17,
    baseCount: 21,
    countSlope: 0.09,
    maxCount: 23,
    tierLabel: 'Nihai',
    isSiege3Stage: true,
  },
  kostantiniye_sur: {
    base: 4800,
    anchor: 200,
    slope: 0.14,
    baseCount: 22,
    countSlope: 0.08,
    maxCount: 24,
    tierLabel: 'Nihai',
    isSiege3Stage: true,
  },
};

/** Evaluates Kostantiniye's live wall resistance (100% raw down to 48% when all 3 outer bastions + 3 siege preps are done!) */
export function getKostantiniyeSiegeStatus(state: GameState): {
  outerConquered: { bogaz: boolean; galata: boolean; halic: boolean };
  prepDone: { sahi_topu: boolean; kocbasi_kule: boolean; halic_cikarma: boolean };
  outerReductionPct: number;
  prepReductionPct: number;
  totalReductionPct: number;
  effectivePowerMult: number;
  readinessLabel: string;
} {
  const isPlayerNode = (id: string) =>
    state.nodes.some((n) => n.id === id && n.controlledBy === 'player');
  const outerConquered = {
    bogaz: isPlayerNode('bogaz_hisari'),
    galata: isPlayerNode('galata_iskelesi'),
    halic: isPlayerNode('halic_zinciri'),
  };
  const prep = state.kostantiniyePrep || {};
  const prepDone = {
    sahi_topu: !!prep.sahi_topu,
    kocbasi_kule: !!prep.kocbasi_kule,
    halic_cikarma: !!prep.halic_cikarma,
  };
  const outerReductionPct =
    (outerConquered.bogaz ? 10 : 0) +
    (outerConquered.galata ? 10 : 0) +
    (outerConquered.halic ? 12 : 0);
  const prepReductionPct =
    (prepDone.sahi_topu ? 14 : 0) +
    (prepDone.kocbasi_kule ? 10 : 0) +
    (prepDone.halic_cikarma ? 10 : 0);
  const totalReductionPct = Math.min(52, outerReductionPct + prepReductionPct);
  const effectivePowerMult = Math.max(0.48, 1 - totalReductionPct / 100);
  const readinessLabel =
    totalReductionPct >= 44
      ? 'Surlar Zayıflatıldı — Büyük Kuşatmaya Hazır!'
      : totalReductionPct >= 22
        ? 'Kısmi Hazırlık — Kuşatma Hâlâ Çok Çetin'
        : 'Tam Güçlü İmparatorluk Surları (Hazırlıksız Neredeyse İmkânsız!)';

  return {
    outerConquered,
    prepDone,
    outerReductionPct,
    prepReductionPct,
    totalReductionPct,
    effectivePowerMult,
    readinessLabel,
  };
}

/**
 * Single source of truth for an enemy settlement's live effective Power & Defender Count:
 * Uses High Regional Base + Low Scaling Slope (0.12..0.28) across all ranks so
 * early strongholds stay real walls while powering up visibly lets the player overtake them!
 */
export function getEffectiveNodeStrength(
  state: GameState,
  node: MapNode
): { power: number; count: number; tierLabel: 'Kolay' | 'Orta' | 'Zor' | 'Nihai'; isSiege3Stage: boolean } {
  const playerPower = computeQuickSquadPower(state);
  const activePlayerCount = Math.max(
    1,
    state.soldiers.filter((s) => !s.isNonCombatant && (s.isHero || s.woundedDays === 0)).length
  );
  const diffMult = DIFFICULTY_DEFS[state.difficulty || 'normal']?.enemyPowerMult || 1.0;
  const eventMod = Math.max(0.72, Math.min(1.25, node.powerModifier ?? 1.0));

  const prof: NodeStrengthProfile =
    NODE_STRENGTH_PROFILES[node.id] ||
    (node.regionId === 'kostantiniye'
      ? {
          base: Math.max(2400, node.enemyPower || 2400),
          anchor: 180,
          slope: 0.17,
          baseCount: 19,
          countSlope: 0.1,
          maxCount: 23,
          tierLabel: 'Nihai',
          isSiege3Stage: true,
        }
      : node.regionId === 'kuzey_sinir'
      ? {
          base: Math.max(1150, node.enemyPower || 1150),
          anchor: 80,
          slope: node.type === 'mongol' ? 0.28 : 0.25,
          baseCount: 16,
          countSlope: 0.16,
          maxCount: 21,
          tierLabel: 'Zor',
          isSiege3Stage: node.type === 'fortress' || node.type === 'mongol',
        }
      : node.regionId === 'ic_bozkir'
        ? {
            base: Math.max(420, node.enemyPower || 420),
            anchor: 80,
            slope: 0.2,
            baseCount: 9,
            countSlope: 0.22,
            maxCount: 15,
            tierLabel: 'Orta',
            isSiege3Stage: false,
          }
        : {
            base: Math.max(95, node.enemyPower || 95),
            anchor: 80,
            slope: 0.12,
            baseCount: 6,
            countSlope: 0.18,
            maxCount: 10,
            tierLabel: 'Kolay',
            isSiege3Stage: false,
          });

  const excess = Math.max(0, playerPower - prof.anchor);
  const rawPower = Math.round(prof.base + excess * prof.slope);
  const siegeWallMult =
    node.id === 'kostantiniye_sur' ? getKostantiniyeSiegeStatus(state).effectivePowerMult : 1.0;
  const power = Math.max(45, Math.round(rawPower * siegeWallMult * eventMod * diffMult));
  const extraCount = Math.max(0, activePlayerCount - 4) * prof.countSlope;
  const count = Math.max(
    prof.baseCount,
    Math.min(prof.maxCount, Math.round(prof.baseCount + extraCount))
  );

  return {
    power,
    count,
    tierLabel: prof.tierLabel,
    isSiege3Stage: prof.isSiege3Stage,
  };
}

/** Scales allied tribe battle support proportionally with player army power so alliances matter at every rank! */
export function getEffectiveAllyBonusPower(state: GameState, tribe: TribeState): number {
  const playerPower = computeQuickSquadPower(state);
  const traitBonus = state.beylikTraits?.includes('birlik_cagrisi') ? 0.04 : 0;
  const pct = (tribe.id === 'bozok' ? 0.24 : tribe.id === 'kizilkaya' ? 0.19 : 0.15) + traitBonus;
  return Math.max(tribe.allyBonusPower, Math.round(playerPower * pct));
}

/** Cleanly derives enemy soldier headcount for roaming patrols, caravans, and raids from power & player squad size. */
export function estimateEnemyCount(
  enemyPower: number,
  playerPower: number,
  activePlayerCount: number,
  isElite = false
): number {
  if (enemyPower <= 55) return Math.max(4, Math.min(7, Math.round(enemyPower / 10)));
  const relRatio = Math.max(0.35, Math.min(1.6, enemyPower / Math.max(50, playerPower)));
  const scaledBySquad = Math.round(activePlayerCount * Math.pow(relRatio, 0.52) + (isElite ? 1 : 0));
  const powerFloor = enemyPower >= 900 ? 12 : enemyPower >= 400 ? 9 : enemyPower >= 160 ? 7 : 5;
  return Math.max(powerFloor, Math.min(20, scaledBySquad));
}

/** Calculates surrender probability (0.05..0.88) smoothly from player-to-enemy power ratio. */
export function computeSurrenderChance(
  playerPower: number,
  enemyPower: number,
  isElite = false
): number {
  const ratio = playerPower / Math.max(1, enemyPower);
  let chance = 0.06;
  if (ratio >= 0.85) {
    chance = 0.08 + (ratio - 0.85) * 0.54;
  }
  if (isElite) chance -= 0.24;
  return Math.max(0.05, Math.min(0.88, Math.round(chance * 100) / 100));
}

/** Calculates intimidation probability (0.24..0.84) from Nam & power — never automatic 100%! */
export function computeIntimidateChance(
  nam: number,
  playerPower: number,
  enemyPower: number
): number {
  const namRatio = nam / Math.max(1, enemyPower);
  const powRatio = playerPower / Math.max(1, enemyPower);
  const raw = 0.22 + (namRatio - 1.0) * 0.26 + (powRatio - 0.8) * 0.28;
  return Math.max(0.22, Math.min(0.84, Math.round(raw * 100) / 100));
}

export function buildPreBattleParley(state: GameState, node: MapNode): DialogueEvent {
  const leader = node.enemyLeaderName || 'Düşman Komutanı';
  const nodeStrength = getEffectiveNodeStrength(state, node);
  const enemyPow = nodeStrength.power;
  const toll = Math.max(25, Math.round(20 + Math.pow(Math.max(15, enemyPow), 0.7) * 2.2));
  const playerPower = computeQuickSquadPower(state);
  const canIntimidate = state.nam >= Math.max(140, Math.round(enemyPow * 0.85)) && !node.isBoss;
  const canOfferSurrender = !node.isBoss && playerPower >= enemyPow * 0.85;
  const surrenderChance = computeSurrenderChance(playerPower, enemyPow, false);
  const intimidateChance = computeIntimidateChance(state.nam, playerPower, enemyPow);
  const hero = state.soldiers.find((s) => s.isHero);
  const heroAtk = (hero?.atk || 13) + (state.equipped.weapon?.atkBonus || 0) + state.buildings.demirci * 3;
  const canDuel = !node.isBoss && hero && hero.woundedDays === 0;

  const rankIdx = getRankIndex(state.rank);
  const rankDef = getRankDef(state.rank);
  let intro = '';
  if (node.type === 'bandit') {
    if (rankIdx === 0) {
      intro = `"Hah! Yaya kılıklı adsız bir er mi yolumuza çıktı? ${node.name} bizim toprağımız! Ya ${toll} akçe bırakırsın ya da çizmelerimizi öpersin!"`;
    } else if (rankIdx >= 4) {
      intro = `"Eyvah, gelen ${rankDef.title} ${state.playerName}! ${node.name} bizim sığınağımız ama senin sancağını görünce adamların eli titriyor... Ya çarpışırız ya çekilirsin!"`;
    } else {
      intro = `"Dur bakalım ${rankDef.honorific}! ${node.name} bizim toprağımız. Ya ${toll} akçe yol haracı bırakırsın, ya da kılıçlar konuşur!"`;
    }
  } else if (node.type === 'fortress') {
    intro =
      rankIdx >= 5
        ? `"${rankDef.title} ${state.playerName}... Surlarımın önüne kadar geldin demek! ${node.enemyTitle} son nefesine kadar direnecek!"`
        : `"Surlarımın dibine kadar gelme cüreti ha? ${node.enemyTitle} bölüğünü toz eder. Geri dön ya da çelik tadına bak!"`;
  } else if (node.type === 'mongol') {
    intro =
      rankIdx >= 4
        ? `"Anadolu’da adın dağları aşmış ${rankDef.title}! Görelim bakalım sancağın bozkır fırtınasına dayanabilecek mi!"`
        : `"Bozkırın fırtınası önünde kim durabilmiş? Sancağını indirip itaat et, yoksa bütün sınır boyu yanar!"`;
  } else {
    intro = `"${node.name} geçidi kapalı! Sancağın ne olursa olsun buradan kılıçsız geçit yok."`;
  }

  const choices: DialogueChoice[] = [
    {
      id: 'fight',
      label: nodeStrength.isSiege3Stage ? 'Kuşatmayı Başlat! (3 Aşamalı)' : 'Kılıçları Çekin! (Meydan Savaşı)',
      hint: `Senin Gücün: ~${playerPower} • Düşman: ${enemyPow} (${nodeStrength.tierLabel})`,
      tone: 'bold',
      action: 'start_battle',
    },
  ];

  if (canDuel) {
    choices.push({
      id: 'duel',
      label: 'Komutana Teke Tek Meydan Oku',
      hint: `Bey Saldırı: ${heroAtk} — Kazanırsan kansız zafer, kaybedersen ağır yara!`,
      tone: 'danger',
      action: 'duel',
    });
  }

  if (canOfferSurrender) {
    choices.push({
      id: 'offer_surrender_node',
      label: '🏳️ Komutana Teslim Olma Teklifi Et',
      hint: `Güç farkına göre teslim ihtimali: ~%${Math.round(surrenderChance * 100)} — Reddederse savaş başlar!`,
      tone: 'diplomatic',
      action: 'offer_surrender',
      surrenderChance,
    });
  }

  if (canIntimidate) {
    choices.push({
      id: 'intimidate',
      label: '👑 Namınla Gözdağı Ver',
      hint: `Sindirme ihtimali: ~%${Math.round(intimidateChance * 100)} — Her zaman tutmaz; reddederse çarpışma çıkar!`,
      tone: 'quest',
      action: 'intimidate',
      surrenderChance: intimidateChance,
    });
  }

  if (!node.isBoss) {
    choices.push({
      id: 'pay',
      label: `Haraç Öde & Çekil (${toll} Akçe)`,
      hint: state.akce >= toll ? 'Savaşmadan güvenli çekilme' : 'Yeterli akçen yok',
      tone: 'neutral',
      disabled: state.akce < toll,
      action: 'pay_toll',
    });
  }

  choices.push({
    id: 'retreat_before',
    label: 'Geri Dön (Savaşa Girme)',
    hint: 'Önceki konuma geri çekil',
    tone: 'neutral',
    action: 'close',
  });

  const activePlayerCount = state.soldiers.filter(
    (s) => !s.isNonCombatant && (s.isHero || s.woundedDays === 0)
  ).length;
  const estEnemyCount = nodeStrength.count;

  return {
    id: `parley_${node.id}_${state.day}`,
    title: `${node.name} — Karşılaşma`,
    speakerName: leader,
    speakerRole: `${node.enemyTitle || 'Düşman Komutanı'} • ${nodeStrength.tierLabel}`,
    portrait: 'komutan',
    parleyComparison: {
      playerCount: activePlayerCount,
      playerPower,
      enemyCount: estEnemyCount,
      enemyPower: enemyPow,
      enemyLabel:
        node.type === 'fortress'
          ? 'KALE GARNİZONU'
          : node.type === 'mongol'
            ? 'NİHAİ ORDUGÂH'
            : 'YERLEŞKE MUHAFIZLARI',
    },
    text: intro,
    choices,
    battleNodeId: node.id,
  };
}

/** Dynamically tailors Aksakallı's quests to the player's CURRENT state so they are NEVER pre-completed on accept! */
export function buildDynamicBilgeQuestPatch(
  state: GameState,
  q: Quest
): Partial<
  Pick<
    Quest,
    | 'title'
    | 'description'
    | 'shortObjective'
    | 'kind'
    | 'targetBuildingId'
    | 'targetCount'
    | 'startValue'
    | 'rewardAkce'
    | 'rewardNam'
  >
> {
  const rankDef = getRankDef(state.rank);
  const otagBonus =
    state.buildings.otag === 1 ? 2 : state.buildings.otag === 2 ? 4 : state.buildings.otag >= 3 ? 7 : 0;
  const kislaLv = state.buildings.kisla || 0;
  const kislaBonus = kislaLv === 1 ? 3 : kislaLv === 2 ? 6 : kislaLv >= 3 ? 10 : 0;
  const squadCap = rankDef.baseCap + otagBonus + kislaBonus;
  const totalBuildings = Object.values(state.buildings).reduce((a, b) => a + b, 0);

  // Prevent Oba construction quests from ever being pre-completed if player already built ahead!
  if (q.kind === 'build_oba') {
    if (q.targetBuildingId) {
      const curLv = state.buildings[q.targetBuildingId] || 0;
      const bDef = BUILDINGS[q.targetBuildingId];
      if (curLv >= q.targetCount) {
        if (bDef && curLv < bDef.maxLevel) {
          const nextLv = curLv + 1;
          return {
            targetBuildingId: q.targetBuildingId,
            targetCount: nextLv,
            title: `Oba Gelişimi: ${bDef.name} (Sv.${nextLv})`,
            shortObjective: `Obanda ${bDef.name} yapısını ${nextLv}. seviyeye yükselt (Mevcut: Sv.${curLv})`,
            description: `"Maşallah evlat, ${bDef.name} şimdiden ${curLv}. seviyede! Şimdi ustaları çağırıp onu ${nextLv}. seviyeye yükselterek obamızı daha da sağlamlaştır."`,
            rewardAkce: q.rewardAkce + 30,
            rewardNam: q.rewardNam + 2,
          };
        }
        const nextTotal = totalBuildings + 2;
        return {
          targetBuildingId: undefined,
          targetCount: nextTotal,
          title: `Oba Gelişimi: ${nextTotal} Yapı Seviyesi`,
          shortObjective: `Obandaki toplam bina seviyesini ${nextTotal}’ye çıkar (Mevcut: ${totalBuildings})`,
          description: `"${bDef?.name || 'O yapı'} zaten zirveye ulaşmış evlat! Şimdi Bey Otağı’ndan başka yapılar ekleyip obamızı toplam ${nextTotal} yapı seviyesine çıkar."`,
          rewardAkce: q.rewardAkce + 40,
          rewardNam: q.rewardNam + 4,
        };
      }
    } else if (totalBuildings >= q.targetCount) {
      const nextTotal = totalBuildings + 2;
      return {
        targetBuildingId: undefined,
        targetCount: nextTotal,
        title: `Oba Gelişimi: ${nextTotal} Yapı Seviyesi`,
        shortObjective: `Obandaki toplam bina seviyesini ${nextTotal}’ye çıkar (Mevcut: ${totalBuildings})`,
        description: `"Oban şimdiden ${totalBuildings} yapı seviyesine ulaşmış, helal olsun! Durmak yok — 2 yapı seviyesi daha ekleyip obamızı ${nextTotal} seviyesine taşı!"`,
        rewardAkce: q.rewardAkce + 40,
        rewardNam: q.rewardNam + 4,
      };
    }
  }

  if (q.id === 'npc_bilge_fame') {
    const neededGain = Math.max(55, Math.round(45 + getRankIndex(state.rank) * 18));
    const targetNam = Math.max(115, Math.ceil((state.nam + neededGain) / 5) * 5);
    return {
      kind: 'reach_nam',
      targetCount: targetNam,
      startValue: undefined,
      title: `Bilgenin İmtihanı: ${targetNam} Nam Hedefi`,
      shortObjective: `Namını ${targetNam} seviyesine çıkar (Mevcut: ${state.nam})`,
      description: `"Oğul, şimdiden ${state.nam} Nam topladın ama büyük beyler henüz adını fısıldar. Yeni zaferler, turnuvalar ve imarla Namını ${targetNam}’e çıkar ki atalarının duası göğe ulaşsın!"`,
      rewardAkce: 150 + getRankIndex(state.rank) * 25,
      rewardNam: 14,
    };
  }

  if (q.id === 'npc_bilge_warband') {
    // If player still has room to grow their squad meaningfully, ask for +2 more troops
    if (state.soldiers.length + 2 <= squadCap) {
      const targetSize = Math.max(5, state.soldiers.length + 2);
      return {
        kind: 'reach_squad_size',
        targetCount: targetSize,
        startValue: undefined,
        title: `Sancak Altında ${targetSize} Yiğit`,
        shortObjective: `Bölüğünü en az ${targetSize} askere çıkar (Mevcut: ${state.soldiers.length})`,
        description: `"Bölüğün şu an ${state.soldiers.length} kişidir evlat; büyük kalelere yürümek için safları sıklaştır. Kendi obandan veya şehirlerden yiğit toplayıp bölüğünü ${targetSize} askere çıkar!"`,
        rewardAkce: 170,
        rewardNam: 15,
      };
    }
    // If squad is already full/large, pivot to an uncompleted Oba building or Battle Victory trial!
    if (totalBuildings < 12) {
      const targetBld = totalBuildings + 2;
      return {
        kind: 'build_oba',
        targetCount: targetBld,
        startValue: undefined,
        title: 'Bilgenin İmtihanı: Obanı Tahkim Et',
        shortObjective: `Obandaki toplam bina seviyesini ${targetBld}’ye çıkar (Mevcut: ${totalBuildings})`,
        description: `"Bölüğün şimdiden kalabalıklaşmış evlat, ne güzel! Şimdi arkandaki ocağı sağlamlaştır: Bey Otağı’ndan 2 yapı seviyesi daha inşa edip obanı ${targetBld}. seviyeye yükselt!"`,
        rewardAkce: 185,
        rewardNam: 16,
      };
    }
    return {
      kind: 'win_battles',
      targetCount: 3,
      startValue: state.battlesWon,
      title: 'Bilgenin İmtihanı: Üç Meydan Zaferi',
      shortObjective: 'Bundan sonra 3 yeni muharebe zaferi kazan',
      description: `"Ordun da oban da kemâle ermiş evlat! Şimdi çeliğini sınama vakti: bundan sonra 3 yeni muharebe zaferi kazan ki sınır boyu huzur bulsun."`,
      rewardAkce: 210,
      rewardNam: 18,
    };
  }

  return {};
}

export function buildCompanionRecruitDialogue(
  state: GameState,
  companionId: CompanionId
): DialogueEvent {
  const def = COMPANIONS[companionId];
  const owned = (state.companions || []).includes(companionId);
  const canAfford = state.akce >= def.recruitCost;
  const otagBonus =
    state.buildings.otag === 1 ? 2 : state.buildings.otag === 2 ? 4 : state.buildings.otag >= 3 ? 7 : 0;
  const kislaLv = state.buildings.kisla || 0;
  const kislaBonus = kislaLv === 1 ? 3 : kislaLv === 2 ? 6 : kislaLv >= 3 ? 10 : 0;
  const squadCap = getRankDef(state.rank).baseCap + otagBonus + kislaBonus;
  const squadFull = state.soldiers.length >= squadCap;
  const node = state.nodes.find((n) => n.id === def.recruitNodeId);

  return {
    id: `npc_comp_${companionId}_${state.day}`,
    title: `${def.name} — ${def.title}`,
    speakerName: def.name,
    speakerRole: `Özel Yoldaş • ${node?.name || 'Anadolu'}`,
    portrait: def.portrait,
    text: owned
      ? `${def.quote}\n\n"Zaten sancağının altındayım Beyim! (${def.perkTitle})"`
      : `${def.quote}\n\n✨ Yetenek: ${def.perkTitle}\n${def.perkDesc}`,
    choices: owned
      ? [{ id: 'comp_ok', label: 'Yolun açık olsun yoldaş', action: 'close' }]
      : [
          {
            id: `recruit_${companionId}`,
            label: `🤝 Yoldaş Olarak Bölüğüne Kat (-${def.recruitCost} Akçe)`,
            hint: squadFull
              ? `Bölük kapasitesi dolu (${state.soldiers.length}/${squadCap}) — Otağ veya Kışla yükselt!`
              : canAfford
                ? `${def.isCombatant ? '⚔️ Savaşta aktif çarpışır • ' : '⛺ Cephe gerisi destek • '}Kalıcı bonus: ${def.perkTitle}`
                : `Yeterli akçe yok (${state.akce}/${def.recruitCost} Akçe)`,
            tone: 'quest',
            disabled: !canAfford || squadFull,
            action: 'recruit_companion',
            companionId,
          },
          {
            id: 'comp_later',
            label: 'Şimdilik bekle, sonra dönerim',
            action: 'close',
          },
        ],
  };
}

/**
 * Mount & Blade style NPC conversation inside walkable Cities & Obalar!
 * Offers NPC quests to accept, lets you claim completed quests, or grants wisdom/rumors.
 */
export function buildSettlementNpcDialogue(
  state: GameState,
  node: MapNode,
  npcType: 'lord' | 'bilge' | 'turgut' | 'crier'
): DialogueEvent {
  if (npcType === 'crier') {
    return {
      id: `npc_crier_${node.id}_${state.day}`,
      title: `${node.name} — Meydan Tellalı`,
      speakerName: 'Meydan Tellalı',
      speakerRole: 'Çarşı & Yol Habercisi',
      portrait: 'elci',
      text: '"Duyduk duymadık demeyin! Han-ı Kebir’de Şark Baharatı ve Tuz ucuzladı, Yaylacı Obası kürk ve halıyı ucuza verirken Karahisar çarşısı yüksek akçe ödüyor! Kızılkaya’nın demiri ise Bozok’ta altın kıymetinde!"',
      choices: [
        {
          id: 'crier_tip',
          label: 'Tellala Bahşiş Ver (-10 Akçe)',
          hint: '+8 Nam, +4 Dirlik (Halk seni sever)',
          tone: 'diplomatic',
          disabled: state.akce < 10,
          action: 'event_effect',
          effect: {
            akce: -10,
            nam: 8,
            moral: 4,
            logText: 'Meydan tellalına bahşiş verdin; adın şehirde cömert bey diye anıldı (+8 Nam).',
          },
        },
        {
          id: 'crier_close',
          label: 'Haberler için sağ ol',
          action: 'close',
        },
      ],
    };
  }
  if (npcType === 'bilge') {
    const isUnlocked = (q: GameState['quests'][number]) => {
      if (q.failed) return false;
      if (q.accepted || q.claimed) return true;
      if (q.unlockAfterQuestId) {
        const req = state.quests.find((x) => x.id === q.unlockAfterQuestId);
        if (req && !req.claimed && !req.failed) return false;
      }
      if (q.minNam && state.nam < q.minNam) return false;
      if (q.minBattlesWon && state.battlesWon < q.minBattlesWon) return false;
      return true;
    };
    const bilgeQuest =
      state.quests.find(
        (q) =>
          q.category === 'npc' &&
          q.giverNodeId === 'player_oba' &&
          !q.failed &&
          q.accepted &&
          q.completed &&
          !q.claimed
      ) ||
      state.quests.find(
        (q) => q.category === 'npc' && q.giverNodeId === 'player_oba' && !q.failed && !q.claimed && isUnlocked(q)
      );
    const bilgeChoices: DialogueChoice[] = [];
    let bilgeText =
      state.season === 'sonbahar'
        ? '"Oğul, kuzey rüzgârı sertleşti. Kış gelmeden ambarı doldur, Yaylacı Obası ile dost ol. Şimdi gönlün ne diler?"'
        : '"Güçlü bir Uç Beyi sadece kılıçla değil, ticaret ve müttefik obalarla yükselir. Şehirlerdeki beylerle konuşup fermanlarını al, namın yayılsın."';

    if (bilgeQuest && bilgeQuest.accepted && bilgeQuest.completed) {
      bilgeText = `"Maşallah oğul! '${bilgeQuest.title}' imtihanını hakkıyla geçtin. Ödülün ve hayır duam senindir!"`;
      bilgeChoices.push({
        id: 'bilge_claim',
        label: `Görevi Teslim Et (${bilgeQuest.title})`,
        hint: `+${bilgeQuest.rewardAkce} Akçe, +${bilgeQuest.rewardNam} Nam`,
        tone: 'quest',
        action: 'claim_quest',
        questId: bilgeQuest.id,
      });
    } else if (bilgeQuest && !bilgeQuest.accepted) {
      const dynPatch = buildDynamicBilgeQuestPatch(state, bilgeQuest);
      const shownTitle = dynPatch.title || bilgeQuest.title;
      const shownDesc = dynPatch.description || bilgeQuest.description;
      const shownAkce = dynPatch.rewardAkce ?? bilgeQuest.rewardAkce;
      const shownNam = dynPatch.rewardNam ?? bilgeQuest.rewardNam;
      bilgeText = shownDesc;
      bilgeChoices.push({
        id: 'bilge_accept',
        label: `Görevi Kabul Et: ${shownTitle}`,
        hint: `Ödül: +${shownAkce} Akçe, +${shownNam} Nam • ⏳ Süre: ${bilgeQuest.durationDays || 10} gün`,
        tone: 'quest',
        action: 'accept_quest',
        questId: bilgeQuest.id,
        dynamicQuestPatch: Object.keys(dynPatch).length > 0 ? dynPatch : undefined,
      });
    }

    const bilgeHealUsed =
      state.dailyActionCounts?.day === state.day && (state.dailyActionCounts?.bilgeHeal || 0) >= 1;
    bilgeChoices.push(
      {
        id: 'bilge_heal',
        label: bilgeHealUsed
          ? 'Birlik İçin Şifa ve Dirlik İste (Bugün Kullanıldı)'
          : 'Birlik İçin Şifa ve Dirlik İste (Günde 1 Kez)',
        hint: bilgeHealUsed
          ? 'Bugün şifa & dirlik aldın — yarın tekrar uğra'
          : 'Kısmi şifa: Her askere +22 Can, -1g yara, +6 Dirlik (Canı tam doldurmaz)',
        tone: 'diplomatic',
        disabled: bilgeHealUsed,
        action: 'event_effect',
        effect: {
          partialHeal: 22,
          moral: 6,
          trackBilgeHeal: true,
          logText: 'Aksakallı Dede’nin duası ve merhemi birliğe şifa oldu (+22 Can, +6 Dirlik).',
        },
      },
      {
        id: 'bilge_close',
        label: 'Sağ olasın Dede, yola koyulayım',
        action: 'close',
      }
    );

    return {
      id: `npc_bilge_${state.day}_${bilgeQuest?.id || 'base'}`,
      title: bilgeQuest ? bilgeQuest.title : 'Aksakallı ile Sohbet',
      speakerName: 'Aksakallı Dede',
      speakerRole: 'Sınır Bilgesi',
      portrait: 'bilge',
      text: bilgeText,
      choices: bilgeChoices,
    };
  }

  if (npcType === 'turgut') {
    const activeMain = state.quests.find((q) => q.category === 'main' && !q.claimed);
    return {
      id: `npc_turgut_${state.day}`,
      title: 'Kan Kardeşinle İstişare',
      speakerName: 'Demirkan',
      speakerRole: 'Kan Kardeşin & Savaş Ustası',
      portrait: 'hero',
      text: activeMain
        ? `"Beyim, sıradaki izimiz belli: ${activeMain.shortObjective}. Baban Bey Sungur’un hesabı kapanmadan kılıcımız kınına girmez — yola çıkalım mı?"`
        : '"Beyim, iki mühür birleşti, sınır boyu sancağımızın altında huzur buldu! Emrin olursa yeni seferlere hazırız."',
      choices: [
        {
          id: 'turgut_ok',
          label: 'Hazır ol Demirkan, yola çıkıyoruz!',
          tone: 'bold',
          action: 'close',
        },
      ],
    };
  }

  // Special Chapter I Story Introduction with Subaşı Hasan Bey in Söğüt!
  const activeTalkMain = state.quests.find(
    (q) =>
      q.kind === 'talk_npc' &&
      q.accepted &&
      !q.completed &&
      !q.claimed &&
      q.targetNodeId === node.id
  );
  if (activeTalkMain && node.id === 'sogut_sehri') {
    return {
      id: `story_hasan_intro_${state.day}`,
      title: `${activeTalkMain.title} — Subaşı Hasan Bey`,
      speakerName: node.lordName || 'Subaşı Hasan Bey',
      speakerRole: node.lordTitle || 'Söğüt Şehir Beyi',
      portrait: 'elci',
      eventVisual: 'envoy',
      text:
        `"Yaklaş hele genç bey... Bu yüz, bu kararlı bakış... Sen merhum Bey Sungur’un evladı ${state.playerName} değil misin?!\n\n` +
        `Dinle, yıllardır bu sırrı kimseye açamadım: On yıl önce babanın otağını yakanlar sıradan eşkıya değildi! Baskından ertesi gün Söğüt çarşısında harcanan altınların üstünde Bizans’ın Kara Kartal damgası vardı — üstelik geçidi onlara sınırın içinden biri göstermişti! Babanın iki parçalı Uç Mührü o gece kayboldu. Kör İshak’ın çetesi hâlâ Kızıl Dere’de cirit atar; ama doğrudan üstüne gidersen seni ezerler. Önce bölüğünü kur, sonra o karanlık gecenin hesabını tek tek sor!"`,
      choices: [
        {
          id: 'complete_sogut_story',
          label: '🗣️ O geceyi de haini de ortaya çıkaracağım Hasan Bey — ant içerim!',
          hint: `Bölüm I tamamlanır • +${activeTalkMain.rewardAkce} Akçe, +${activeTalkMain.rewardNam} Nam`,
          tone: 'quest',
          action: 'complete_talk_quest',
          questId: activeTalkMain.id,
        },
        {
          id: 'story_later',
          label: 'Şehri biraz daha gezip döneyim',
          tone: 'neutral',
          action: 'close',
        },
      ],
    };
  }

  // City Lord or Tribal Bey — M&B style Progressive Quest Giver (never re-offers failed quests!)
  const isNpcQuestUnlocked = (q: GameState['quests'][number]) => {
    if (q.failed) return false;
    if (q.accepted || q.claimed) return true;
    if (q.unlockAfterQuestId) {
      const req = state.quests.find((x) => x.id === q.unlockAfterQuestId);
      if (req && !req.claimed && !req.failed) return false;
    }
    if (q.minNam && state.nam < q.minNam) return false;
    if (q.minBattlesWon && state.battlesWon < q.minBattlesWon) return false;
    return true;
  };
  const npcQuest =
    state.quests.find(
      (q) =>
        q.category === 'npc' &&
        q.giverNodeId === node.id &&
        !q.failed &&
        q.kind !== 'deliver_letter' &&
        q.accepted &&
        q.completed &&
        !q.claimed
    ) ||
    state.quests.find(
      (q) => q.category === 'npc' && q.giverNodeId === node.id && !q.failed && !q.claimed && isNpcQuestUnlocked(q)
    );

  // Also check if player has a delivery quest targeted AT this city!
  const deliveryHere = state.quests.find(
    (q) =>
      q.accepted &&
      !q.claimed &&
      q.kind === 'deliver_letter' &&
      q.targetNodeId === node.id
  );

  const speakerName = node.lordName || 'Şehir Beyi';
  const speakerRole = node.lordTitle || node.subtitle;
  const portrait =
    node.tribeId === 'yaylaci' || speakerName.includes('Hatun')
      ? 'hatun'
      : node.type === 'tribe'
        ? 'komutan'
        : 'elci';

  const rankDef = getRankDef(state.rank);
  const rankIdx = getRankIndex(state.rank);
  const choices: DialogueChoice[] = [];
  let text =
    rankIdx === 0
      ? `"Hoş geldin genç er ${state.playerName}. Henüz adsız bir savaşçısın ama gözlerinde ateş var. ${node.name} hanında yiğit bulabilir, çarşıda rızkını arayabilirsin."`
      : rankIdx === 1
        ? `"Sefalar getirdin Komutan ${state.playerName}! Artık bölüğünle adını duyurmaya başladın. ${node.name} kapıları yiğitlere her daim açıktır."`
        : rankIdx >= 5
          ? `"Hürmetler olsun ${rankDef.honorific}, ${rankDef.title} ${state.playerName}! ${node.name} şehri ve tüm halkımız emrinizdedir!"`
          : rankIdx >= 3
            ? `"Şeref verdin ${rankDef.honorific} ${state.playerName}! Sancağının gölgesi ${node.name} yollarına güven veriyor. Buyur, ne emredersin?"`
            : `"Hoş geldin Beyim ${state.playerName}! ${node.name} kapıları ve çarşısı sancağının dostudur. Ticaret yapabilir, gönüllü toplayabilirsin."`;

  if (deliveryHere && deliveryHere.completed) {
    text = `"Demek Subaşı Hasan Bey’in mühürlü fermanını sağ salim getirdin! Aferin genç bey, sözümüz sözdür — ödülün hazır."`;
    choices.push({
      id: 'claim_delivery',
      label: `Fermanı Teslim Et (+${deliveryHere.rewardAkce} Akçe, +${deliveryHere.rewardNam} Nam)`,
      tone: 'quest',
      action: 'claim_quest',
      questId: deliveryHere.id,
    });
  }

  if (npcQuest) {
    if (!npcQuest.accepted) {
      text = npcQuest.description;
      choices.push({
        id: 'accept_npc_q',
        label: `Görevi Kabul Et: ${npcQuest.title}`,
        hint: `Ödül: +${npcQuest.rewardAkce} Akçe, +${npcQuest.rewardNam} Nam${npcQuest.rewardItemId ? ' + Özel Ekipman' : ''} • ⏳ Süre: ${npcQuest.durationDays || 10} gün`,
        tone: 'quest',
        action: 'accept_quest',
        questId: npcQuest.id,
      });
    } else if (npcQuest.completed && !npcQuest.claimed && npcQuest.kind !== 'deliver_letter') {
      text = `"Sözünü tuttun ${state.playerName}! ${npcQuest.title} görevini alnının akıyla tamamladın. İşte hakkın olan ödül!"`;
      choices.push({
        id: 'claim_npc_q',
        label: `Ödülü Al (+${npcQuest.rewardAkce} Akçe, +${npcQuest.rewardNam} Nam)`,
        tone: 'quest',
        action: 'claim_quest',
        questId: npcQuest.id,
      });
    } else if (npcQuest.kind === 'deliver_letter') {
      const destNode = npcQuest.targetNodeId
        ? state.nodes.find((n) => n.id === npcQuest.targetNodeId)
        : undefined;
      text = `"Mühürlü fermanı vakit kaybetmeden ${destNode?.name || 'hedef şehre'} ulaştırıp ${destNode?.lordName || 'Vali’ye'} bizzat teslim et evlat!"`;
    } else {
      text = `"Verdiğim görevi unutmadın değil mi? ${npcQuest.shortObjective}. Başardığında bana dön, ödülün hazır!"`;
    }
  } else if (state.worldNews && state.worldNews.length > 0 && Math.random() < 0.75) {
    text = `${text}\n\n"Duydun mu? ${state.worldNews[0].headline} Anadolu’da dengeler her gün yeniden kuruluyor."`;
  }

  // Face-to-Face Diplomacy directly with this settlement's Tribal Leader!
  if (node.type === 'tribe' && node.tribeId) {
    const tr = state.tribes[node.tribeId];
    if (tr) {
      choices.push(
        {
          id: `face_gift_${tr.id}`,
          label: `🎁 ${speakerName}’a Hediye Sun (-45 Akçe)`,
          hint: `Yüz yüze diplomasi: +18 İlişki (Mevcut: ${tr.relation})`,
          tone: 'diplomatic',
          disabled: state.akce < 45,
          action: 'tribe_diplo',
          tribeDiplo: { tribeId: tr.id, action: 'gift' },
        },
        {
          id: `face_feast_${tr.id}`,
          label: `🍖 ${tr.name} ile Ortak Toy Kur (-12 Azık)`,
          hint: `+22 İlişki & +6 Dirlik (Müttefik eşiği: 60)`,
          tone: 'diplomatic',
          disabled: state.azik < 12,
          action: 'tribe_diplo',
          tribeDiplo: { tribeId: tr.id, action: 'feast' },
        }
      );
      if (!tr.tradePact) {
        choices.push({
          id: `face_pact_${tr.id}`,
          label: `📜 Ticaret Anlaşması İmzala (-60 Akçe)`,
          hint: tr.relation >= 25 ? 'Kalıcı günlük gelir & çarşı indirimi (+15 İlişki)' : 'En az 25 İlişki (Dost) gerekir',
          tone: 'bold',
          disabled: tr.relation < 25 || state.akce < 60,
          action: 'tribe_diplo',
          tribeDiplo: { tribeId: tr.id, action: 'pact' },
        });
      }
    }
  }

  choices.push({
    id: 'lord_close',
    label: 'Görüşmek üzere, selametle.',
    tone: 'neutral',
    action: 'close',
  });

  return {
    id: `npc_lord_${node.id}_${state.day}`,
    title: `${node.name} — Huzur`,
    speakerName,
    speakerRole,
    portrait,
    text,
    choices,
  };
}

/**
 * Interactive Thank-You & Reaction Dialogue shown whenever ANY quest (main story, ferman delivery,
 * Oba construction, tournament, or NPC contract) is turned in / completed!
 */
export function buildQuestCompletionDialogue(
  state: GameState,
  q: Quest,
  awardedNamOverride?: number
): DialogueEvent {
  const deliveryNode =
    q.kind === 'deliver_letter' && q.targetNodeId
      ? state.nodes.find((n) => n.id === q.targetNodeId)
      : undefined;

  const speakerName = deliveryNode?.lordName || q.giverName;
  const speakerRole = deliveryNode?.lordTitle || q.giverRole;
  const portrait = deliveryNode ? 'elci' : q.portrait;
  const itemDef = q.rewardItemId ? EQUIPMENT_CATALOG.find((e) => e.id === q.rewardItemId) : undefined;
  const tribeName = q.rewardTribeId ? state.tribes[q.rewardTribeId]?.name : undefined;
  const shownNam = typeof awardedNamOverride === 'number' ? awardedNamOverride : q.rewardNam;

  const questRewards: NonNullable<DialogueEvent['questRewards']> = [];
  if (q.rewardAkce > 0) {
    questRewards.push({ icon: '🪙', value: `+${q.rewardAkce}`, label: 'Akçe', tone: 'gold' });
  }
  if (shownNam > 0) {
    questRewards.push({ icon: '👑', value: `+${shownNam}`, label: 'Nam', tone: 'nam' });
  }
  questRewards.push({ icon: '🔥', value: '+8', label: 'Dirlik', tone: 'moral' });
  if (itemDef) {
    const slotIcon =
      itemDef.slot === 'weapon'
        ? '⚔️'
        : itemDef.slot === 'mount'
          ? '🐎'
          : itemDef.slot === 'helmet'
            ? '🪖'
            : '🛡️';
    questRewards.push({
      icon: slotIcon,
      value: itemDef.name,
      label: 'Heybeye Eklendi',
      tone: 'item',
    });
  }
  if (tribeName && q.rewardRelation) {
    questRewards.push({
      icon: '🤝',
      value: `+${q.rewardRelation}`,
      label: tribeName,
      tone: 'relation',
    });
  }

  let reaction = '';
  let eventVisual: DialogueEvent['eventVisual'] = 'envoy';

  switch (q.id) {
    case 'main_1_sogut':
      reaction =
        `"Baban Bey Sungur’un ateşi sende sönmemiş ${state.playerName}! Buyur, Söğüt’ten bölüğüne ilk destek olsun. Unutma: Kara Kartal damgalı altınlar Kızıl Dere’ye kadar uzanır — önce Demirkan’la birlikte sağlam yiğitler topla!"`;
      break;
    case 'main_1b_recruit':
      reaction =
        `"İşte şimdi Sungur Ocağı’nın erlerine benzedik Beyim! Ama Kör İshak’ın inine körlemesine dalarsak pusu yeriz. Aksakallı, önce haritada gezen düşman kollarını avlayıp dillerini çözmemizi istiyor!"`;
      break;
    case 'main_2a_patrols':
      reaction =
        `"Helal olsun evlat! Yakaladığın gözcüler korkudan her şeyi itiraf etti: Kör İshak, o kanlı gecede babanın çadırından çalınan yırtık Uç Sancağı’nı ve Kara Kartal mektubunu hâlâ Kızıl Dere İni’nde saklıyor! Artık baskın vaktidir!"`;
      break;
    case 'main_2_bandit':
      reaction =
        `"Kör İshak devrildi — sandığından babanın yırtık Uç Sancağı’nın İLK YARISI ve İç Bozkır’a uzanan şifreli bir ticaret defteri çıktı! İhanet düşündüğümüzden çok daha derin evlat... Önce obamızı ayağa kaldıralım ki eski dostlar ocağımızın yeniden yandığını görsün!"`;
      break;
    case 'main_3_oba':
      reaction =
        `"Şu yükselen direklere, tüten bacalara bak Beyim! Küllenen Sungur Ocağı yeniden hayat buldu; sınır boyunda adını duyan yiğitler toplanıyor. Şimdi Söğüt’teki Hekim Lokman’la görüşme vakti — o karanlık gecenin canlı tanığıdır!"`;
      break;
    case 'main_3b_companions':
      reaction =
        `"Yeni yoldaşının verdiği iz tam isabet çıktı Beyim! Yakaladığın düşman birliğinin heybesinden çıkan şifreli ulak haritası her şeyi açığa çıkardı: babanın mührünü çalan Kara Kartal ulakları İç Bozkır kervan yollarını kullanıyor! Şimdi kendi kervanımızı kurup o yollara kulak kesilme vaktidir!"`;
      break;
    case 'main_3c_caravan':
      eventVisual = 'caravan';
      reaction =
        `"Kervanımız hayırla yola çıktı! Tüccarlarımız hem hazineyi dolduruyor hem de Karahisar hanlarından fısıltılar taşıyor: İznik Tekfuru ile doğudaki Moğol Noyanı gizli bir anlaşma imzalamış! Büyük çarpışmaya hazırlanmalısın evlat."`;
      break;
    case 'main_3d_alliance':
      reaction =
        `"Altı zaferle çeliğin de ordun da pişti evlat! Artık Kara Kartal altınlarının kaynağı belli: İznik Sınır Kalesi! Surları kırıp babanı satan karanlık ahitnameyi gün yüzüne çıkarma vaktidir!"`;
      break;
    case 'main_4_iznik':
      reaction =
        `"İznik Kalesi düştü ve zindan odasından kanlı ahitname çıktı! Tekfur, babanın Uç Mührü’nün İKİNCİ YARISINI ittifak nişanesi olarak Kızıl Bozkır’daki Noyan’a vermiş! Son hesap vakti geldi ${state.playerName} — kuzeye yürü!"`;
      break;
    case 'main_5_final':
      reaction =
        `"Noyan dağıldı, baban Bey Sungur’un iki yarım mührü yeniden tek bir sancakta birleşti! Artık kimsenin gölgesinde değil, kendi adaletin ve kılıcınla Anadolu’nun Uç Beyisin ${state.playerName}! Şimdi önünde son büyük taht var: Anadolu Sultanlığı!"`;
      break;
    case 'main_6_sultan_unify':
      reaction =
        `"Altı kale ve sancak artık senin tuğunu taşıyor ${state.playerName}! Bizans’ın da Moğol’un da omurgası kırıldı — bütün Anadolu senin Sultanlığını ilan etmeni bekliyor!"`;
      break;
    case 'main_7_sultan_crown':
      reaction =
        `"Selam olsun Büyük Anadolu Sultanı ${state.playerName}! Küllenmiş bir ocaktan doğan sancağın artık bütün Anadolu’ya adalet ve kudret saçıyor — şimdi bütün gözler Boğaz’a, Kostantiniye’nin büyük surlarına çevrildi!"`;
      break;
    case 'main_8_kostantiniye':
      reaction =
        `"Haliç’in demir zinciri parçalandı, donanma ve kara ordusu surların önüne dayandı ${state.playerName}! Artık Üsküdar’da dökülen topların gürleme, Kostantiniye’yi fethetme vaktidir!"`;
      break;
    case 'main_9_fatih':
      reaction =
        `"Bin yıllık Theodosius Surları aşıldı, Kostantiniye fethedildi! Artık tarihe adını altın harflerle «Kostantiniye Fatihi & Büyük Anadolu Sultanı ${state.playerName}» olarak yazdırdın!"`;
      break;
    case 'npc_hasan_letter':
      eventVisual = 'envoy';
      reaction =
        `"Mühür kırılmadan elime ulaştı! *Emir Alâeddin balmumunu açıp fermanı dikkatle okur ve başını kaldırır.* Subaşı Hasan Bey’in bu uyarısı Karahisar için hayati kıymettedir ${state.playerName}. Eşkıya dolu yollardan sağ salim getirdiğin için sana minnettarım — hakkın olan kese ve övgü senindir!"`;
      break;
    case 'npc_hasan_tournament':
      reaction =
        `"Meydanda kılıcını konuşturduğunu gözlerimle gördüm ${state.playerName}! Söğüt halkı hâlâ senin adını haykırıyor. Şampiyonluk hakkındır — işte vaat ettiğim ödül!"`;
      break;
    case 'npc_alaeddin_grand_tourney':
      reaction =
        `"Bileği bükülmeyen gerçek bir cengâvermişsin ${state.playerName}! Karahisar divanı önünde adını övgüyle andık — şampiyonluk kesesi ve hürmetimiz senindir."`;
      break;
    case 'npc_selcan_pact':
      reaction =
        `"Yaylacı Obası’yla kardeşlik ve ticaret bağımız hayırlı olsun ${state.playerName}! Obanın bereketi daim olsun, binek atımız da seferlerinde rüzgâr gibi uçsun!"`;
      break;
    case 'npc_selcan_winter_stock':
      reaction =
        `"Aferin yiğidim, kilerini kış gelmeden doldurmuşsun! Tedbirli bey ne fırtınadan korkar ne kıtlıktan. Sözüm sözdür, işte ödülün!"`;
      break;
    case 'npc_oba_kisla':
      reaction =
        `"Kışlamızın çatı kirişleri yükseldi, talim meydanından kılıç sesleri geliyor evlat! Artık daha kalabalık ve seçkin bir bölük besleyebiliriz. Elin dert görmesin!"`;
      break;
    case 'npc_oba_demirci':
      reaction =
        `"Örsün sesi obanın dört bir yanında yankılanıyor! Demirci Ocağı sayesinde erlerimizin kılıçları artık daha keskin, zırhları daha sağlam olacak. Hayırlı olsun evlat!"`;
      break;
    case 'npc_oba_fortify':
      reaction =
        `"Oban artık derme çatma bir konak değil, surları ve ocaklarıyla müstahkem bir Türkmen yurdudur! Atalarının ruhu şad oldu evlat — işte hazine payın!"`;
      break;
    case 'npc_oba_citadel':
      reaction =
        `"Şu ihtişama bak ${state.playerName}! Küçük bir ateşten koskoca bir Uç Beyliği merkezi kurdun. Dört bir yandan tüccarlar ve yiğitler artık bizim obamıza akın edecek!"`;
      break;
    case 'npc_alaeddin_bandits':
      reaction =
        `"Kara Rüstem’in Sarpkaya belasını temizledin ya, Karahisar kervanları rahat nefes aldı ${state.playerName}! Minnettarım — işte altın kesen ve divanın övgüsü!"`;
      break;
    case 'npc_oguz_mine':
      reaction =
        `"Karadağ ocağımız yeniden Türkmen çekiçleriyle çınlıyor ${state.playerName}! Kızılkaya Obası bu iyiliğini asla unutmaz — bundan böyle ebedî müttefikiniz!"`;
      break;
    case 'npc_oguz_treasury':
      reaction =
        `"Hazineyi doldurup ticaretin hakkını vermişsin Beyim! Hem kılıçta hem hesapta usta olan beyin sırtı yere gelmez. Buyur payın!"`;
      break;
    case 'npc_timur_fortress':
      reaction =
        `"Demirkapı Hisarı düştü, Tekfur Leon’un kibri yerle bir oldu! Bozok atlıları bundan sonra nerede sancak açarsan yanında dörtnala koşacaktır ${state.playerName}!"`;
      break;
    case 'npc_timur_five_wins':
      reaction =
        `"Beş muharebeden alnının akıyla çıktın ${state.playerName}! Biz Bozoklar gerçek savaşçıya hürmet ederiz — ganimet payın ve dostluğumuz senindir!"`;
      break;
    default: {
      if (q.kind === 'build_oba') {
        reaction = `"Obamızın yeni yapıları tamamlandı evlat! Her yükselen çatı, atalarının mirasını biraz daha ölümsüz kılıyor. Emeklerin için teşekkürler — ödülün hazır!"`;
      } else if (q.kind === 'deliver_letter') {
        reaction = `"Fermanı vaktiyle ve eksiksiz ulaştırdığın için çok teşekkür ederim ${state.playerName}! Güvenirliğini ispatladın — işte vaat edilen ödülün!"`;
      } else if (q.kind === 'capture_node') {
        reaction = `"Düşman sığınağını dağıttığını duyduk ${state.playerName}! Bölge halkı sana duacıdır. Sözümüz sözdür — işte hakkın olan ödül!"`;
      } else if (q.kind === 'win_tournament') {
        reaction = `"Meydandaki zaferin dilden dile dolaşıyor ${state.playerName}! Tebrikler şampiyon — işte ödülün!"`;
      } else {
        reaction = `"Sözünü tuttun ve «${q.title}» görevini alnının akıyla tamamladın ${state.playerName}! Emeklerin için teşekkür ederim — ödülün hayırlı olsun!"`;
      }
      break;
    }
  }

  return {
    id: `quest_done_${q.id}_${state.day}_${Date.now()}`,
    title: `✅ GÖREV TAMAMLANDI: ${q.title}`,
    speakerName,
    speakerRole,
    portrait,
    eventVisual,
    text: reaction,
    questRewards,
    choices: [
      {
        id: 'quest_done_ack',
        label: 'Ödülü Teslim Aldım — Devam Et',
        tone: 'quest',
        action: 'close',
      },
    ],
  };
}

/**
 * Intercepting a live Roaming Warband on the regional map -> launches the FULL 40–60s Battle Arena!
 */
export function buildRoamingWarbandParley(
  state: GameState,
  entity: RoamingEntity,
  intercepted = false
): DialogueEvent {
  const playerPower = computeQuickSquadPower(state);
  const warbandPower = entity.power || Math.max(30, Math.round(playerPower * 0.85));
  const verdict =
    playerPower >= warbandPower * 1.15
      ? 'Üstünlük sende — harika ganimet & XP fırsatı!'
      : playerPower >= warbandPower * 0.82
        ? 'Denk çarpışma — canlı taktiklerle kazanabilirsin!'
        : 'Tehlikeli birlik — kalkan & kanat kuşatması şart!';

  const regionTerrain =
    state.activeRegionId === 'ic_bozkir'
      ? 'bozkir'
      : state.activeRegionId === 'kuzey_sinir' || state.activeRegionId === 'kostantiniye'
        ? 'dag'
        : 'orman';

  const rDef = getRankDef(state.rank);
  const rIdx = getRankIndex(state.rank);
  const activePlayerCount = Math.max(
    1,
    state.soldiers.filter((s) => !s.isNonCombatant && (s.isHero || s.woundedDays === 0)).length
  );
  const surrenderChance = computeSurrenderChance(playerPower, warbandPower, !!entity.isElite);
  const surrenderAkce = Math.round(24 + Math.pow(Math.max(15, warbandPower), 0.68) * 1.9);
  const surrenderNam = Math.round(5 + Math.pow(Math.max(15, warbandPower), 0.56) * 0.72);
  const estCount = estimateEnemyCount(warbandPower, playerPower, activePlayerCount, !!entity.isElite);
  const skirmishObj = {
    id: `sk_${entity.id}`,
    name: entity.name,
    leaderName: entity.isElite ? 'Alay Komutanı' : 'Çete Başı',
    terrain: regionTerrain as 'bozkir' | 'orman' | 'dag',
    enemyPower: warbandPower,
    enemyCount: estCount,
    rewardAkce: Math.round((entity.isElite ? 65 : 38) + Math.pow(Math.max(15, warbandPower), 0.72) * 2.5),
    rewardNam: Math.round((entity.isElite ? 16 : 10) + Math.pow(Math.max(15, warbandPower), 0.6) * 1.0),
    roamingId: entity.id,
    isElite: !!entity.isElite,
  };

  const roamText = intercepted
    ? `"Nereye kaçıyorsun ${rDef.honorific}?! ${entity.name} yolunu kesti, etrafın sarıldı! Ya kılıç çeker meydana çıkarsın ya da canının bedelini ağır ödeyip çemberden sıyrılırsın — bedelsiz geçiş yok!"`
    : rIdx === 0
      ? `"Haha, atı bile olmayan yaya bir acemi! ${entity.name} topraklarında ne arıyorsun? Kılıcın varsa meydana çık!"`
      : entity.isElite
        ? `"Demek namı yürüyen ${rDef.title} ${state.playerName} sensin! ${entity.name} senin gibi beyleri çok gördü — çeliğini konuştur!"`
        : playerPower >= warbandPower * 1.45
          ? `"Durun... Gelen ${rDef.title} ${state.playerName}! ${entity.name} olarak sayımız az ama kılıcımız hâlâ belimizde — ne dilersin?"`
          : rIdx >= 4
            ? `"Durun! Gelen ${rDef.title} ${state.playerName}! ${entity.name} olarak geri adım atmayız ama bu iş kanlı olacak!"`
            : `"Dur bakalım ${rDef.honorific}! ${entity.name} topraklarında izinsiz dolaşıyorsun. Kılıçların keskinse meydana çık, yoksa toz ol!"`;

  const choices: DialogueChoice[] = [];
  if (playerPower >= warbandPower * 0.8) {
    choices.push({
      id: 'offer_surrender_roaming',
      label: '🏳️ Komutana Teslim Olma Teklifi Et',
      hint: `Güç farkına göre teslim ihtimali: ~%${Math.round(surrenderChance * 100)} (Kabul: +${surrenderAkce}🪙, +${surrenderNam} Nam • Red: Savaş!)`,
      tone: 'diplomatic',
      action: 'offer_surrender',
      surrenderChance,
      surrenderReward: { akce: surrenderAkce, nam: surrenderNam, removeRoamingId: entity.id },
      skirmish: skirmishObj,
    });
  }

  choices.push({
    id: 'fight_roaming',
    label: entity.isElite
      ? '⚔️ Elit Meydan Muharebesine Gir! (Yüksek Ganimet)'
      : '⚔️ Meydan Muharebesine Gir! (Canlı Savaş)',
    hint: `Senin Gücün: ${playerPower} vs Düşman: ${warbandPower} • ${verdict}`,
    tone: 'bold',
    action: 'start_skirmish',
    skirmish: skirmishObj,
  });

  if (intercepted) {
    // Intercepted on the road -> NO FREE ESCAPE! Must pay ransom, drop gear/supplies, or sacrifice a rearguard!
    const ransomAkce = Math.max(35, Math.round(warbandPower * 0.55));
    const hasInvItem = state.inventory.length > 0;
    const hasRegularSoldier = state.soldiers.some(
      (s) => !s.isHero && !s.isCompanion && s.name !== 'Turgut'
    );

    choices.push({
      id: 'intercept_ransom',
      label: `🪙 Kurtulmalık Öde & Çekil (-${ransomAkce} Akçe)`,
      hint:
        state.akce >= ransomAkce
          ? `Canını kurtarmak için ${ransomAkce} Akçe ve -5 Dirlik verip sıyrıl`
          : `Yeterli akçen yok (${ransomAkce}🪙 gerekli)`,
      tone: 'neutral',
      disabled: state.akce < ransomAkce,
      action: 'event_effect',
      effect: {
        akce: -ransomAkce,
        moral: -5,
        logText: `🚨 Yolun kesildi! ${entity.name} birliğine ${ransomAkce} Akçe kurtulmalık ödeyip kurtuldun (-5 Dirlik).`,
      },
    });

    choices.push({
      id: 'intercept_drop_loot',
      label: hasInvItem
        ? '🎒 Heybeden 1 Eşya & 4 Azık Bırakıp Sıyrıl'
        : '🍞 Erzak Bırakıp Sıyrıl (-10 Azık, -6 Dirlik)',
      hint: hasInvItem
        ? 'Düşman eşyaya üşüşürken çemberden çık (1 ekipman + 4 Azık kaybedilir)'
        : state.azik >= 6
          ? 'Yükünü arkada bırakıp at sür (-10 Azık, -6 Dirlik)'
          : 'Bırakacak yeterli eşya/azığın yok',
      tone: 'neutral',
      disabled: !hasInvItem && state.azik < 6,
      action: 'event_effect',
      effect: hasInvItem
        ? {
            sacrificeRandomItem: true,
            azik: -4,
            moral: -6,
            logText: `🚨 ${entity.name} çemberinden çıkmak için heybeden eşya ve erzak bıraktın!`,
          }
        : {
            azik: -10,
            moral: -6,
            logText: `🚨 ${entity.name} çemberinden kaçarken -10 Azık arkada kaldı (-6 Dirlik)!`,
          },
    });

    choices.push({
      id: 'intercept_rearguard',
      label: hasRegularSoldier
        ? '🛡️ Artçı Bırakıp Çemberi Yar (1 Asker Kayıp!)'
        : '🩸 Yaralanarak Çemberi Yar (Ağır Hasar, -12 Dirlik)',
      hint: hasRegularSoldier
        ? '1 askerin arkada kalarak düşmanı oyalar — kaçarsın ama 1 asker kaybedersin (-10 Dirlik)'
        : 'Sıyrılırken tüm birlik ağır yara alır ve -6 Nam kaybedersin',
      tone: 'danger',
      action: 'event_effect',
      effect: hasRegularSoldier
        ? {
            sacrificeRegularSoldier: true,
            moral: -10,
            nam: -4,
            logText: `🚨 ${entity.name} çemberini yarmak için 1 artçı asker feda edildi (-10 Dirlik, -4 Nam)!`,
          }
        : {
            damageSquad: 28,
            moral: -12,
            nam: -6,
            logText: `🚨 ${entity.name} kuşatmasını yararken ağır yaralandın (-12 Dirlik, -6 Nam)!`,
          },
    });
  } else {
    choices.push(
      {
        id: 'bribe_roaming',
        label: 'Yol Hakkı Verip Sıyrıl (-20 Akçe)',
        hint: state.akce >= 20 ? 'Savaşmadan yoluna devam et' : 'Yeterli akçen yok',
        tone: 'neutral',
        disabled: state.akce < 20,
        action: 'event_effect',
        effect: {
          akce: -20,
          logText: `${entity.name} birliğine 20 Akçe bırakıp çatışmadan uzaklaştın.`,
        },
      },
      {
        id: 'avoid_roaming',
        label: 'Geri Çekil & Uzaklaş',
        action: 'close',
      }
    );
  }

  return {
    id: `roam_war_${entity.id}`,
    title: intercepted
      ? `🚨 YOLUN KESİLDİ! ${entity.name}`
      : entity.isElite
        ? `🦅 ${entity.name} — Seçkin Ordu`
        : `${entity.name} — Yol Kesme`,
    speakerName: entity.isElite ? 'Düşman Alay Komutanı' : 'Çete Başı',
    speakerRole: intercepted
      ? 'Yolda Yakalandın — Bedelsiz Kaçış Yok!'
      : entity.isElite
        ? 'Üst Kademe Sınır Ordusu'
        : 'Gezen Düşman Birliği',
    portrait: 'komutan',
    eventVisual: entity.isElite ? 'envoy' : 'ambush',
    parleyComparison: {
      playerCount: activePlayerCount,
      playerPower,
      enemyCount: skirmishObj.enemyCount,
      enemyPower: warbandPower,
      enemyLabel: entity.isElite ? 'SEÇKİN DÜŞMAN' : 'DÜŞMAN BİRLİĞİ',
    },
    text: roamText,
    choices,
  };
}

export function rollRoadEvent(state: GameState, isCrossRegion = false): DialogueEvent | null {
  const daysSinceLast = state.day - (state.lastRoadEventDay ?? -10);
  // Enforce a meaningful breathing gap between random road encounters so they stay special & memorable!
  const minGapDays = isCrossRegion ? 2 : 3;
  if (daysSinceLast < minGapDays) return null;

  const allyCount = Object.values(state.tribes).filter((t) => t.relation >= 60).length;
  const soloAmbushBump = getRankIndex(state.rank) >= 3 && allyCount === 0 ? 0.04 : 0;
  const triggerChance = isCrossRegion ? 0.36 + soloAmbushBump : 0.16 + soloAmbushBump;
  if (Math.random() > triggerChance) return null;

  const playerPower = computeQuickSquadPower(state);
  const ambushPower = Math.max(32, Math.round(playerPower * (0.78 + Math.random() * 0.24)));
  const regionTerrain =
    state.activeRegionId === 'ic_bozkir'
      ? 'bozkir'
      : state.activeRegionId === 'kuzey_sinir' || state.activeRegionId === 'kostantiniye'
        ? 'dag'
        : 'orman';

  interface RoadEventTemplate {
    key: string;
    isUnique?: boolean;
    weight?: number;
    build: () => DialogueEvent;
  }

  const pool: RoadEventTemplate[] = [
    // 1. Real Mid-Road Bandit / Tekfur Ambush -> Full 2D Tactical Battle!
    {
      key: 'ambush_pass',
      build: () => ({
        id: `evt_ambush_${Date.now()}`,
        eventTemplateId: 'ambush_pass',
        title: '1300’ler Anadolu Yolu — Pusu!',
        speakerName: 'Tekfur Öncüsü',
        speakerRole: 'Yol Kesen Müfreze',
        portrait: 'komutan',
        eventVisual: 'ambush',
        text: '"Geçit tutuldu! Atlılarımız tepeyi sardı; ya tüm keseni bırakırsın ya da bu dar geçitte kılıçlar konuşur!"',
        choices: [
          {
            id: 'fight_ambush',
            label: '⚔️ Pusuyu Yar! (Canlı Meydan Savaşı)',
            hint: `Gücün: ${playerPower} vs Pusu: ${ambushPower} • Ganimet Sandığı + Akçe!`,
            tone: 'bold',
            action: 'start_skirmish',
            skirmish: {
              id: `sk_amb_${Date.now()}`,
              name: 'Geçit Pususu',
              leaderName: 'Tekfur Öncüsü',
              terrain: regionTerrain,
              enemyPower: ambushPower,
              enemyCount: Math.max(4, Math.min(12, Math.round(ambushPower / 15))),
              rewardAkce: Math.round(52 + ambushPower * 0.65),
              rewardNam: Math.round(12 + ambushPower * 0.14),
            },
          },
          {
            id: 'pay_ambush',
            label: 'Geçit Haracı Öde (-28 Akçe)',
            hint: state.akce >= 28 ? 'Kan dökmeden geç' : 'Yeterli akçen yok',
            tone: 'neutral',
            disabled: state.akce < 28,
            action: 'event_effect',
            effect: {
              akce: -28,
              moral: -4,
              logText: 'Geçit pususuna 28 Akçe bırakıp yoluna devam ettin.',
            },
          },
          {
            id: 'sneak_ambush',
            label: 'Sarp Patikadan Sıyrıl (-3 Azık)',
            hint: state.azik >= 3 ? 'Savaşmadan dolaş, zaman & azık gider' : 'Yeterli azık yok',
            tone: 'diplomatic',
            disabled: state.azik < 3,
            action: 'event_effect',
            effect: {
              azik: -3,
              nam: 4,
              logText: 'Sarp keçi yolundan dolaşarak pusuyu atlattınız.',
            },
          },
        ],
      }),
    },
    // 2. Stranded Silk Road Caravan
    {
      key: 'mud_caravan',
      build: () => ({
        id: `evt_caravan_${Date.now()}`,
        eventTemplateId: 'mud_caravan',
        title: 'Çamura Saplanan İpek Kervanı',
        speakerName: 'Kervanbaşı Hacı Yunus',
        speakerRole: 'Anadolu Tüccarı',
        portrait: 'elci',
        eventVisual: 'caravan',
        text: '"Beyim! Kağnı dingili kırıldı, uzaktan çapulcu sesleri geliyor. Bize yardım edersen hem kesemi açarım hem şifa merhemi veririm!"',
        choices: [
          {
            id: 'help_caravan',
            label: 'Kervanı Kurtar (-2 Kereste)',
            hint: '+65 Akçe, +1 Şifa Merhemi, +10 Nam',
            tone: 'diplomatic',
            disabled: state.kereste < 2,
            action: 'event_effect',
            effect: {
              kereste: -2,
              akce: 65,
              nam: 10,
              moral: 6,
              giveConsumableId: 'merhem',
              logText: 'Kervanı kurtardın! Tüccar 65 Akçe ve 1 Şifa Merhemi hediye etti.',
            },
          },
          {
            id: 'escort_caravan_food',
            label: 'Askerlerinle Kağnıyı Çek (-2 Azık)',
            hint: '+50 Akçe, +7 Nam, +5 Dirlik',
            tone: 'bold',
            disabled: state.azik < 2,
            action: 'event_effect',
            effect: {
              azik: -2,
              akce: 50,
              nam: 7,
              moral: 5,
              logText: 'Askerlerin kağnıyı çamurdan çıkardı (+50 Akçe, +7 Nam).',
            },
          },
          {
            id: 'raid_caravan',
            label: 'Kervanı Yağmala!',
            hint: '+95 Akçe, +1 Ganimet Sandığı ama -16 Nam, -10 Dirlik',
            tone: 'danger',
            action: 'event_effect',
            effect: {
              akce: 95,
              nam: -16,
              moral: -10,
              giveConsumableId: 'sandik',
              logText: 'Kervanı yağmaladın (+95 Akçe, +1 Ganimet Sandığı, -16 Nam).',
            },
          },
        ],
      }),
    },
    // 3. Wounded Seljuk Veteran on the Road
    {
      key: 'wounded_alp',
      build: () => ({
        id: `evt_wounded_alp_${Date.now()}`,
        eventTemplateId: 'wounded_alp',
        title: 'Yol Kenarında Yaralı Selçuklu Alpi',
        speakerName: 'Yaralı Alp Sungur',
        speakerRole: 'Dağılmış Sınır Müfrezesi',
        portrait: 'hero',
        eventVisual: 'wounded',
        text: '"Beyim... Eşkıyalar birliğimizi bastı. Yarama bir lokma azık ve sargı verirsen kılıcımla ömür boyu sancağının altında dururum!"',
        choices: [
          {
            id: 'save_alp',
            label: 'Yarasını Sar & Bölüğüne Al (-2 Azık)',
            hint: 'Kapasiten varsa ücretsiz 1 asker katılır (+1 Kılıç Bileme Taşı!)',
            tone: 'bold',
            disabled: state.azik < 2,
            action: 'event_effect',
            effect: {
              azik: -2,
              addRecruit: true,
              moral: 7,
              giveConsumableId: 'bileme',
              logText: 'Yaralı alpi kurtardın — bölüğüne katıldı ve sana Bileme Taşı verdi!',
            },
          },
          {
            id: 'send_oba',
            label: 'Harçlık Verip Obaya Yolla (-15 Akçe)',
            hint: '+9 Nam, +6 Dirlik',
            tone: 'diplomatic',
            disabled: state.akce < 15,
            action: 'event_effect',
            effect: {
              akce: -15,
              nam: 9,
              moral: 6,
              logText: 'Yaralı yiğide harçlık verip güvenli obaya gönderdin (+9 Nam).',
            },
          },
        ],
      }),
    },
    // 4. Abandoned Battle Wreckage / Scavenge
    {
      key: 'battle_wreck',
      build: () => ({
        id: `evt_wreck_${Date.now()}`,
        eventTemplateId: 'battle_wreck',
        title: 'Terk Edilmiş Çarpışma Meydanı',
        speakerName: 'Demirkan',
        speakerRole: 'Kan Kardeşin & Savaş Ustası',
        portrait: 'hero',
        eventVisual: 'wreck',
        text: '"Beyim, burada birkaç gün önce bir kervan çarpışması olmuş. Kırık kalkanlar, demir külçeleri ve kilitli bir sandık duruyor!"',
        choices: [
          {
            id: 'scavenge_all',
            label: 'Meydanı Tara & Ganimeti Topla',
            hint: '+3 Demir, +2 Kereste, +1 Ganimet Sandığı!',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              demir: 3,
              kereste: 2,
              giveConsumableId: 'sandik',
              logText: 'Terk edilmiş meydandan +3 Demir, +2 Kereste ve 1 Ganimet Sandığı topladın!',
            },
          },
          {
            id: 'bury_fallen',
            label: 'Önce Şehitleri Defnet, Sonra Demir Al',
            hint: '+10 Nam, +10 Dirlik, +2 Demir',
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              demir: 2,
              nam: 10,
              moral: 10,
              logText: 'Şehitleri hürmetle defnettin; birliğin morali yükseldi (+10 Nam, +10 Dirlik).',
            },
          },
        ],
      }),
    },
    // 5. Wandering Anatolian Dervish & Ozan
    {
      key: 'wandering_dervish',
      build: () => ({
        id: `evt_dervish_${Date.now()}`,
        eventTemplateId: 'wandering_dervish',
        title: 'Gezgin Anadolu Dervişi & Ozan',
        speakerName: 'Derviş Yunus',
        speakerRole: 'Horasan Ereni',
        portrait: 'bilge',
        eventVisual: 'dervish',
        text: '"Selam olsun Uç Beyine! Uzun yolda yorulmuşsunuz. Soframıza buyurun; hem kopuz çalıp gönlünüzü açalım hem yaralarınızı saralım."',
        choices: [
          {
            id: 'dervish_feast',
            label: 'Sofra Kur & Hayır Duası Al (-15 Akçe)',
            hint: 'Kısmi şifa (+25 Can) + 1 Kımız & Bal + 8 Nam!',
            tone: 'diplomatic',
            disabled: state.akce < 15,
            action: 'event_effect',
            effect: {
              akce: -15,
              partialHeal: 25,
              nam: 8,
              moral: 10,
              giveConsumableId: 'kimiz',
              logText: 'Dervişin duası ve kopuzu birliğe şifa oldu (+25 Can, +1 Kımız & Bal)!',
            },
          },
          {
            id: 'dervish_talk',
            label: 'Sohbet Et & Yoluna Devam Et',
            hint: '+8 Dirlik',
            tone: 'neutral',
            action: 'event_effect',
            effect: {
              moral: 8,
              logText: 'Dervişin hikmetli sözleri birliğe ferahlık verdi (+8 Dirlik).',
            },
          },
        ],
      }),
    },
    // 6. Mountain Pass Storm / River Flood
    {
      key: 'pass_storm',
      build: () => ({
        id: `evt_storm_${Date.now()}`,
        eventTemplateId: 'pass_storm',
        title: state.season === 'kis' ? 'Sert Bozkır Tipisi Bastırdı!' : 'Taşkın Nehir & Dağ Fırtınası',
        speakerName: 'Demirkan',
        speakerRole: 'Kan Kardeşin & Savaş Ustası',
        portrait: 'hero',
        eventVisual: 'storm',
        text: '"Beyim, göz gözü görmüyor, geçit çamura döndü! Odun yakıp fırtınanın dinmesini mi bekleyelim, yoksa atları sürüp geçelim mi?"',
        choices: [
          {
            id: 'camp_storm',
            label: 'Kuytuda Ateş Yak & Bekle (-2 Kereste, -2 Azık)',
            hint: 'Birlik zarar görmez (+6 Dirlik)',
            tone: 'diplomatic',
            disabled: state.azik < 2 || state.kereste < 2,
            action: 'event_effect',
            effect: {
              azik: -2,
              kereste: -2,
              moral: 6,
              logText: 'Fırtınayı sıcak ateş başında sağ salim atlattınız (+6 Dirlik).',
            },
          },
          {
            id: 'push_storm',
            label: 'Durmak Yok, Yürü!',
            hint: 'Kaynak harcanmaz ama birlik yorulur (-8 Dirlik, hafif yara)',
            tone: 'danger',
            action: 'event_effect',
            effect: {
              moral: -8,
              damageSquad: 10,
              logText: 'Fırtınaya karşı yürüdünüz; birlik yoruldu.',
            },
          },
        ],
      }),
    },
    // 7. ONE-TIME Unique Discovery: Ancient Seljuk Vault (NEVER repeats!)
    {
      key: 'vault_keykubad',
      isUnique: true,
      build: () => ({
        id: `evt_vault_${Date.now()}`,
        eventTemplateId: 'vault_keykubad',
        isUniqueEvent: true,
        title: '✨ Kadim Selçuklu Mahzeni — Gizemli Keşif',
        speakerName: 'Mahzen Bekçisi İhtiyar',
        speakerRole: 'Eski Selçuklu Hazinedarı',
        portrait: 'bilge',
        eventVisual: 'mystery',
        text: '"Dur yolcu... Bu taş kemerin ardında Alâeddin Keykubad devrinden kalma mühürlü bir savaş risalesi ve çelik sandık yatar. Yalnızca atalarının sözünü unutmayan hakiki bir beye açılır!"',
        choices: [
          {
            id: 'vault_honor',
            label: 'Ataların Adıyla Yemin Et & Risaleyi İste (-3 Azık)',
            hint: '+1 📜 Cengname (Gizli Savaş Taktiği!) +10 Nam',
            tone: 'quest',
            disabled: state.azik < 3,
            action: 'event_effect',
            effect: {
              azik: -3,
              nam: 10,
              moral: 8,
              giveConsumableId: 'cengname',
              logText: 'Kadim Selçuklu mahzeninden gizli bir Cengname Risalesi çıkardın (+10 Nam)!',
            },
          },
          {
            id: 'vault_steel',
            label: 'Bekçiye Azık Bırak & Sandığı Aç (-2 Azık)',
            hint: '+1 Ganimet Sandığı, +4 Demir, +6 Dirlik',
            tone: 'diplomatic',
            disabled: state.azik < 2,
            action: 'event_effect',
            effect: {
              azik: -2,
              demir: 4,
              moral: 6,
              giveConsumableId: 'sandik',
              logText: 'Kadim mahzen bekçisi sana +4 Demir ve mühürlü 1 Ganimet Sandığı emanet etti!',
            },
          },
        ],
      }),
    },
    // 8. Night Frontier Spy / Rival Beylik Secret
    {
      key: 'frontier_spy',
      build: () => ({
        id: `evt_spy_${Date.now()}`,
        eventTemplateId: 'frontier_spy',
        title: '🦅 Gece Sınır Casusu — Gizli İstihbarat',
        speakerName: 'Peçeli Ulak',
        speakerRole: 'Bilinmeyen Anadolu Muhbiri',
        portrait: 'elci',
        eventVisual: 'envoy',
        text: '"Sessiz ol Beyim... Bizans Tekfurları ile Germiyan öncülerinin gizli buluşmasını gördüm. Bu haberi savaş meydanında lehine çevirebilir ya da Karahisar tüccarlarına satabilirsin."',
        choices: [
          {
            id: 'spy_tactic',
            label: 'İstihbaratı Ordun İçin Kullan (-20 Akçe)',
            hint: '+1 📯 Altın Savaş Borusu (+4 KP), +10 Nam!',
            tone: 'bold',
            disabled: state.akce < 20,
            action: 'event_effect',
            effect: {
              akce: -20,
              nam: 10,
              giveConsumableId: 'boru',
              logText: 'Sınır casusunun gizli istihbaratıyla +1 Altın Savaş Borusu ve +10 Nam kazandın!',
            },
          },
          {
            id: 'spy_sell',
            label: 'Haberi Kervancılara Sat',
            hint: '+70 Akçe',
            tone: 'neutral',
            action: 'event_effect',
            effect: {
              akce: 70,
              logText: 'Gizli sınır haberini tüccarlara satarak +70 Akçe kazandın.',
            },
          },
        ],
      }),
    },
    // 9. Steppe Wolf Pack
    {
      key: 'wolf_pack',
      build: () => ({
        id: `evt_wolf_${Date.now()}`,
        eventTemplateId: 'wolf_pack',
        title: '🐺 Bozkır Kurt Sürüsü Yolu Kesti',
        speakerName: 'Kılavuz İzcisi',
        speakerRole: 'Öncü Gözcü',
        portrait: 'komutan',
        eventVisual: 'storm',
        text: '"Beyim! Aç bir bozkır kurt sürüsü atların kokusunu aldı, çalıların arasından gözleri parlıyor. Yaylarla sürüye karşılık mı verelim, yoksa meşaleyle uzaklaştıralım mı?"',
        choices: [
          {
            id: 'hunt_wolves',
            label: '🏹 Sürüyü Avla & Kürkleri Topla',
            hint: '+2 Kürk ticaret malı, +4 Azık, hafif yara riski',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              azik: 4,
              giveCargo: { id: 'kurk', qty: 2 },
              damageSquad: 6,
              nam: 5,
              logText: 'Kurt sürüsünü dağıttınız (+2 Kürk, +4 Azık, +5 Nam)!',
            },
          },
          {
            id: 'torch_wolves',
            label: '🔥 Meşale Yakıp Sürüyü Korkut (-1 Kereste)',
            hint: 'Kayıpsız geç (+5 Dirlik)',
            tone: 'diplomatic',
            disabled: state.kereste < 1,
            action: 'event_effect',
            effect: {
              kereste: -1,
              moral: 5,
              logText: 'Meşale ateşi kurtları ürküttü, birlik yara almadan geçti (+5 Dirlik).',
            },
          },
          {
            id: 'toss_meat',
            label: 'Azık Atıp Geç (-3 Azık)',
            hint: 'Sürü oyalanırken yoluna devam et',
            tone: 'neutral',
            disabled: state.azik < 3,
            action: 'event_effect',
            effect: {
              azik: -3,
              logText: 'Kurtlara et parçaları bırakarak olaysız geçtiniz (-3 Azık).',
            },
          },
        ],
      }),
    },
    // 10. Ahi Guild Artisans on the Road
    {
      key: 'ahi_guild',
      build: () => ({
        id: `evt_ahi_${Date.now()}`,
        eventTemplateId: 'ahi_guild',
        title: '⚒️ Gezgin Ahi Zanaatkâr Kolu',
        speakerName: 'Ahi Baba Veli',
        speakerRole: 'Anadolu Ahi Loncası',
        portrait: 'bilge',
        eventVisual: 'caravan',
        text: '"Selam olsun Beyim! Çıraklarımızla yeni dövülmüş çeliği Söğüt’e taşırız. Kılıçlarınızı bileyelim yahut ucuza demir külçesi verelim ister misiniz?"',
        choices: [
          {
            id: 'ahi_sharpen',
            label: '⚔️ Silahları Bilettir (-22 Akçe)',
            hint: '+1 Kılıç Bileme Taşı, +6 Dirlik, +6 Nam',
            tone: 'diplomatic',
            disabled: state.akce < 22,
            action: 'event_effect',
            effect: {
              akce: -22,
              nam: 6,
              moral: 6,
              giveConsumableId: 'bileme',
              logText: 'Ahi ustaları kılıçlarınızı biledi (+1 Bileme Taşı, +6 Dirlik)!',
            },
          },
          {
            id: 'ahi_iron',
            label: '⛓️ Kelepir Demir Al (-30 Akçe)',
            hint: '+5 Demir + 1 Demir Külçesi yükü',
            tone: 'quest',
            disabled: state.akce < 30,
            action: 'event_effect',
            effect: {
              akce: -30,
              demir: 5,
              giveCargo: { id: 'demir_kulce', qty: 1 },
              logText: 'Ahi kolundan ucuza +5 Demir ve 1 Demir Külçesi aldın.',
            },
          },
          {
            id: 'ahi_blessing',
            label: 'Hayır Duasıyla Uğurla',
            hint: '+5 Dirlik',
            tone: 'neutral',
            action: 'event_effect',
            effect: {
              moral: 5,
              logText: 'Ahi ustaları yolunuzu açık diledi (+5 Dirlik).',
            },
          },
        ],
      }),
    },
    // 11. Broken Wooden Bridge over Gorge
    {
      key: 'broken_bridge',
      build: () => ({
        id: `evt_bridge_${Date.now()}`,
        eventTemplateId: 'broken_bridge',
        title: '🌉 Yıkık Ahşap Köprü & Tüccar Kuyruğu',
        speakerName: 'Köy Kâhyası',
        speakerRole: 'Geçit Ahalisi',
        portrait: 'elci',
        eventVisual: 'wreck',
        text: '"Beyim, sel köprünün direklerini kopardı! Köylüler ve tüccarlar karşıya geçemiyor. Biraz kereste ve el gücüyle onarsan tüm yöre adını hayırla anar!"',
        choices: [
          {
            id: 'fix_bridge',
            label: '🪵 Köprüyü Onar (-3 Kereste)',
            hint: '+55 Akçe bahşiş, +12 Nam, +8 Dirlik!',
            tone: 'diplomatic',
            disabled: state.kereste < 3,
            action: 'event_effect',
            effect: {
              kereste: -3,
              akce: 55,
              nam: 12,
              moral: 8,
              logText: 'Yıkık köprüyü onardın! Köylü ve tüccarlar +55 Akçe ve +12 Nam kazandırdı!',
            },
          },
          {
            id: 'ford_river',
            label: 'Sığ Geçitten Atları Sür',
            hint: 'Kereste harcamazsın (-2 Azık ıslanır)',
            tone: 'neutral',
            action: 'event_effect',
            effect: {
              azik: -Math.min(2, state.azik),
              logText: 'Derin sudan geçerken biraz erzak ıslandı ama yoluna devam ettin.',
            },
          },
        ],
      }),
    },
    // 12. Lost Shepherd & Stray Flock
    {
      key: 'stray_flock',
      build: () => ({
        id: `evt_flock_${Date.now()}`,
        eventTemplateId: 'stray_flock',
        title: '🐑 Vadide Kayıp Koyun Sürüsü',
        speakerName: 'Genç Çoban',
        speakerRole: 'Türkmen Yaylacısı',
        portrait: 'elci',
        eventVisual: 'dervish',
        text: '"Beyim! Sis yüzünden sürüm ikiye bölündü, az ötede eşkıya izi var. Kuzuları obama götürmeme yardım edersen sana taze azık ve tuz ikram ederim!"',
        choices: [
          {
            id: 'escort_flock',
            label: '🛡️ Sürüyü Güvenle Obasına Ulaştır',
            hint: '+8 Azık, +1 Tuz yükü, +9 Nam, +6 Dirlik',
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              azik: 8,
              nam: 9,
              moral: 6,
              giveCargo: { id: 'tuz', qty: 1 },
              logText: 'Çobanın sürüsünü sağ salim ulaştırdın (+8 Azık, +1 Tuz, +9 Nam)!',
            },
          },
          {
            id: 'buy_sheep',
            label: '🪙 Yoldan Taze Koyun Satın Al (-18 Akçe)',
            hint: '+14 Azık, +4 Dirlik',
            tone: 'quest',
            disabled: state.akce < 18,
            action: 'event_effect',
            effect: {
              akce: -18,
              azik: 14,
              moral: 4,
              logText: 'Çobandan ucuz yolluk aldın (+14 Azık, +4 Dirlik).',
            },
          },
        ],
      }),
    },
    // 13. Exiled Veteran Sipahi Sparring Challenge
    {
      key: 'exiled_sipahi',
      build: () => ({
        id: `evt_sipahi_${Date.now()}`,
        eventTemplateId: 'exiled_sipahi',
        title: '🐎 Sürgün Sipahi ile Kılıç Talimi',
        speakerName: 'Kıdemli Sipahi Kara Ali',
        speakerRole: 'Eski Uç Savaşçısı',
        portrait: 'komutan',
        eventVisual: 'envoy',
        text: '"Hey genç bey! Gözün pek görünüyor. Erlerinle kısa bir talim yapalım; hem eski bozkır vuruşlarını göstereyim hem bileğini sınayayım."',
        choices: [
          {
            id: 'spar_sipahi',
            label: '⚔️ Talime Çık (-2 Azık ikram)',
            hint: '+10 Nam, +8 Dirlik, +1 Bileme Taşı!',
            tone: 'bold',
            disabled: state.azik < 2,
            action: 'event_effect',
            effect: {
              azik: -2,
              nam: 10,
              moral: 8,
              giveConsumableId: 'bileme',
              logText: 'Kıdemli Sipahi ile yapılan talim birliğe şevk ve ustalık kattı (+10 Nam, +1 Bileme Taşı)!',
            },
          },
          {
            id: 'ask_advice',
            label: 'Savaş Tecrübesini Dinle (-10 Akçe)',
            hint: '+7 Nam, +5 Dirlik',
            tone: 'diplomatic',
            disabled: state.akce < 10,
            action: 'event_effect',
            effect: {
              akce: -10,
              nam: 7,
              moral: 5,
              logText: 'Eski sipahinin sınır hikâyeleri birliğe moral verdi (+7 Nam).',
            },
          },
        ],
      }),
    },
    // 14. Ancient Stone Cistern & Cool Spring
    {
      key: 'stone_cistern',
      build: () => ({
        id: `evt_cistern_${Date.now()}`,
        eventTemplateId: 'stone_cistern',
        title: '💧 Eski Taş Sarnıç & Buz Gibi Pınar',
        speakerName: 'Demirkan',
        speakerRole: 'Kan Kardeşin & Savaş Ustası',
        portrait: 'hero',
        eventVisual: 'mystery',
        text: '"Beyim, kayalıkların dibinde eski bir kervan sarnıcı ve buz gibi su kaynağı bulduk! Atları sulayıp matara doldurabilir ya da yıkık kemerin altını araştırabiliriz."',
        choices: [
          {
            id: 'rest_cistern',
            label: '💧 Suları Doldur & Kısa Soluklan',
            hint: '+18 Can (kısmi şifa), +8 Dirlik, +4 Azık',
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              partialHeal: 18,
              moral: 8,
              azik: 4,
              logText: 'Serin pınar başında soluklandınız (+18 Can, +8 Dirlik, +4 Azık).',
            },
          },
          {
            id: 'search_cistern',
            label: '🔦 Kemer Altını Araştır',
            hint: '+35 Akçe, +2 Demir (dikkat: hafif yorgunluk)',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              akce: 35,
              demir: 2,
              moral: -2,
              logText: 'Eski sarnıç kovuğundan unutulmuş akçe kesesi ve demir çıktı (+35 Akçe, +2 Demir)!',
            },
          },
        ],
      }),
    },
    // 15. Unjust Tax Collector vs Villagers
    {
      key: 'tax_dispute',
      build: () => ({
        id: `evt_tax_${Date.now()}`,
        eventTemplateId: 'tax_dispute',
        title: '⚖️ Zorba Mültezim & Sınır Köylüleri',
        speakerName: 'Köy İhtiyarı',
        speakerRole: 'Çaresiz Sınır Köyü',
        portrait: 'bilge',
        eventVisual: 'envoy',
        text: '"Beyim yetiş! Tekfur’un vergi tahsildarı aynı haracı ikinci kez kesmeye kalktı, ambarımızdaki son buğdayı alıyorlar!"',
        choices: [
          {
            id: 'defend_villagers',
            label: '🛡️ Köylüyü Koru & Zorbayı Kov!',
            hint: '+12 Nam, +10 Dirlik, +5 Azık (köylü şükrü)',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              nam: 12,
              moral: 10,
              azik: 5,
              logText: 'Zorba tahsildarı kovdun! Köylüler hayır duası ve +5 Azık sundu (+12 Nam).',
            },
          },
          {
            id: 'mediate_tax',
            label: '⚖️ Adil Uzlaşma Sağla (-12 Akçe)',
            hint: '+8 Nam, +6 Dirlik, tüm obalarla +4 İlişki',
            tone: 'diplomatic',
            disabled: state.akce < 12,
            action: 'event_effect',
            effect: {
              akce: -12,
              nam: 8,
              moral: 6,
              allTribesRelationDelta: 4,
              logText: 'Adil aracılığın tüm komşu obalarda duyuldu (+8 Nam, +4 tüm oba ilişkisi).',
            },
          },
          {
            id: 'ignore_tax',
            label: 'Karışmadan Yoluna Devam Et',
            hint: '-4 Dirlik',
            tone: 'neutral',
            action: 'event_effect',
            effect: {
              moral: -4,
              logText: 'Köydeki tartışmaya karışmadan yoluna devam ettin (-4 Dirlik).',
            },
          },
        ],
      }),
    },
    // 16. Rival Beylik Scouts Patrol
    {
      key: 'rival_scouts',
      build: () => ({
        id: `evt_rival_scout_${Date.now()}`,
        eventTemplateId: 'rival_scouts',
        title: '🚩 Komşu Beylik Öncü Müfrezesi',
        speakerName: 'Sınır Subaşısı',
        speakerRole: 'Germiyan / Karaman Öncüsü',
        portrait: 'komutan',
        eventVisual: 'envoy',
        text: '"Durun yiğitler! Bu vadiye bizden önce kimse sancak çekmedi. Dostane selamla bilgi mi paylaşalım, yoksa sınırda kimin sözü geçer görelim mi?"',
        choices: [
          {
            id: 'scout_trade_info',
            label: '🤝 Dostça Selamlaş & Harita Paylaş (-1 Azık)',
            hint: '+7 Nam, +5 Dirlik, +25 Akçe hediye',
            tone: 'diplomatic',
            disabled: state.azik < 1,
            action: 'event_effect',
            effect: {
              azik: -1,
              akce: 25,
              nam: 7,
              moral: 5,
              logText: 'Komşu beylik öncüleriyle dostane selamlaştınız (+25 Akçe, +7 Nam).',
            },
          },
          {
            id: 'scout_clash',
            label: '⚔️ Sınır Üstünlüğünü Göster (Çarpışma!)',
            hint: `Gücün: ${playerPower} vs Öncü: ${Math.max(30, Math.round(ambushPower * 0.9))} • Yüksek Nam & Ganimet`,
            tone: 'bold',
            action: 'start_skirmish',
            skirmish: {
              id: `sk_rival_${Date.now()}`,
              name: 'Rakip Beylik Öncüleri',
              leaderName: 'Sınır Subaşısı',
              terrain: regionTerrain,
              enemyPower: Math.max(30, Math.round(ambushPower * 0.9)),
              enemyCount: Math.max(4, Math.min(11, Math.round((ambushPower * 0.9) / 15))),
              rewardAkce: Math.round(60 + ambushPower * 0.6),
              rewardNam: Math.round(14 + ambushPower * 0.14),
            },
          },
        ],
      }),
    },
  ];

  // Strict anti-repeat filtering:
  // 1. Unique events (like Alaaddin Keykubat's Vault) NEVER trigger twice!
  // 2. Any event in the last 9 road events (recentRoadEventIds) is excluded until plenty of fresh events have played!
  const seenUnique = new Set(state.seenUniqueRoadEventIds || []);
  const recentSet = new Set(state.recentRoadEventIds || []);

  const nonUniqueBlocked = pool.filter((item) => !(item.isUnique && seenUnique.has(item.key)));
  const freshCandidates = nonUniqueBlocked.filter((item) => !recentSet.has(item.key));
  const finalPool = freshCandidates.length > 0 ? freshCandidates : nonUniqueBlocked;

  const picked = finalPool[Math.floor(Math.random() * finalPool.length)];
  return picked.build();
}

/**
 * Royal Bey Otağı Divan Council Petitions — Rare, weighty council sessions with REAL trade-offs,
 * political friction, and risky decisions that can backfire against the player!
 */
export function rollDivanPetition(state: GameState): DialogueEvent {
  const rDef = getRankDef(state.rank);
  const honor = rDef.honorific;
  const enemyStrongholds = state.nodes.filter((n) => n.controlledBy === 'enemy');
  const nextEnemyNode = enemyStrongholds[0];

  const petitions: (() => DialogueEvent)[] = [
    () => ({
      id: `divan_tax_${state.day}`,
      title: `📜 ${rDef.title} Otağ Divanı — Kuraklık & Vergi Bunalımı`,
      speakerName: 'Köy İhtiyarı',
      speakerRole: 'Sınır Ahalisi Temsilcisi',
      portrait: 'bilge',
      sceneKind: 'divan',
      divanGuestTag: '⚖️ BEY OTAĞI DİVANI • HALK & VERGİ',
      text: `"${honor}, bu mevsim ekinler kavruldu, köylünün ambarı boşaldı. Eğer hazineden destek verip «Halk Adaleti Fermanı» çıkarırsan ahali nefes alır; ama vergiyi zorla toplarsan obada huzursuzluk patlar!"`,
      choices: [
        {
          id: 'div_mercy_decree',
          label: '⚖️ Vergi Affı & Yardım Dağıt (-55 Akçe, -10 Azık)',
          hint: '9 gün Halk Adaleti Fermanı (+3 Dirlik/gün, Vergi -%25) • +14 Nam, +10 Dirlik',
          tone: 'quest',
          disabled: state.akce < 55 || state.azik < 10,
          action: 'event_effect',
          effect: {
            akce: -55,
            azik: -10,
            nam: 14,
            moral: 10,
            activateDecree: 'halk_adaleti',
            logText: 'Otağ Divanında halk için hazineden yardım dağıtıldı ve «Halk Adaleti Fermanı» ilan edildi!',
          },
        },
        {
          id: 'div_collect_tax',
          label: '🪙 Vergiyi Eksiksiz Topla (Sert Karar)',
          hint: '+95 Akçe ama -14 Dirlik, -8 Nam ve tüm obalarla -6 İlişki!',
          tone: 'danger',
          action: 'event_effect',
          effect: {
            akce: 95,
            moral: -14,
            nam: -8,
            allTribesRelationDelta: -6,
            logText: 'Kuraklığa rağmen ağır vergi toplandı — hazine doldu ama halk ve obalar soğudu (+95 Akçe, -14 Dirlik, -8 Nam).',
          },
        },
      ],
    }),
    () => ({
      id: `divan_mobilize_${state.day}`,
      title: `📜 ${rDef.title} Otağ Divanı — Seferberlik & Gece Sabotajı`,
      speakerName: 'Demirkan',
      speakerRole: 'Kan Kardeşin & Savaş Ustası',
      portrait: 'hero',
      sceneKind: 'divan',
      divanGuestTag: '⚔️ BEY OTAĞI DİVANI • HARP MECLİSİ',
      text: nextEnemyNode
        ? `"${honor}, gözcülerimiz ${nextEnemyNode.name} çevresinde düşmanın ikmal yollarını izledi. Seferberlik ilan edersek erzak hızla tükenir; gece sabotajı ise yüksek riskli — yakalanırsak bedeli ağır olur!"`
        : `"${honor}, sınırda tansiyon yükseliyor. Seferberlik ilan edip orduyu sıkı talime sokabiliriz ama bu hem erzak tüketir hem yorgunluk verir."`,
      choices: [
        {
          id: 'div_seferberlik',
          label: '⚔️ Seferberlik Fermanı Çıkar (-8 Azık, -40 Akçe)',
          hint: '8 gün: +%12 Ordu Gücü, -%25 Asker Maliyeti, +%20 Azık Tüketimi • -4 Dirlik (yorgunluk)',
          tone: 'bold',
          disabled: state.azik < 8 || state.akce < 40,
          action: 'event_effect',
          effect: {
            akce: -40,
            azik: -8,
            nam: 10,
            moral: -4,
            activateDecree: 'seferberlik',
            logText: 'Otağ Divanında «Seferberlik Fermanı» mühürlendi (-40 Akçe, -8 Azık, -4 Dirlik; 8 gün +%12 Ordu Gücü)!',
          },
        },
        ...(nextEnemyNode
          ? [
              {
                id: 'div_sabotage_fort',
                label: `🗡️ ${nextEnemyNode.name} İkmalini Sabote Et (-75 Akçe • %38 Risk)`,
                hint: `Başarı: ${nextEnemyNode.name} gücü -%14 • Ters Teperse: pusu (-75 Akçe, -12 can, -9 Dirlik)!`,
                tone: 'danger' as const,
                disabled: state.akce < 75,
                action: 'event_effect' as const,
                effect: {
                  akce: -75,
                  nam: 14,
                  weakenEnemyNodes: { nodeIds: [nextEnemyNode.id], pct: 0.14 },
                  logText: `Gece baskını başarıya ulaştı! ${nextEnemyNode.name} ikmali yakıldı — düşman gücü kalıcı -%14 düştü!`,
                  riskChance: 0.38,
                  riskFailEffect: {
                    akce: -75,
                    moral: -9,
                    nam: -6,
                    damageSquad: 12,
                    logText: `⚠️ SABOTAJ TERS TEPTİ! ${nextEnemyNode.name} nöbetçileri baskını önceden fark edip gözcülerini pusuya düşürdü (-75 Akçe, -9 Dirlik, yaralanma)!`,
                  },
                },
              },
            ]
          : []),
        {
          id: 'div_hold_guard',
          label: '🛡️ Sınırda Temkinli Kal & Erzak Koru',
          hint: '-5 Nam (ihtiyatlı tutum), kaynak kaybı yok',
          tone: 'neutral',
          action: 'event_effect',
          effect: {
            nam: -5,
            logText: 'Otağda temkinli savunma kararı alındı — erzak korundu ama gözü pek beyler çekingenlikten yakındı (-5 Nam).',
          },
        },
      ],
    }),
    () => ({
      id: `divan_spy_trap_${state.day}`,
      title: `📜 ${rDef.title} Otağ Divanı — Kumpas Şüphesi & Gizli İhbarcı`,
      speakerName: 'Kervan Habercisi',
      speakerRole: 'Kimliği Belirsiz Ulak',
      portrait: 'elci',
      sceneKind: 'divan',
      divanGuestTag: '🕵️ BEY OTAĞI DİVANI • RİSKLİ İSTİHBARAT',
      text: `"${honor}, düşman tekfurunun gizli altın sandığını taşıyan kervanın rotasını biliyorum. Bana 90 Akçe peşin verirsen haritada yerini işaretlettireyim... Ama Demirkan fısıldıyor: 'Beyim, bunun bir tuzak kokusu var!'"`,
      choices: [
        {
          id: 'div_trust_informant',
          label: '🏴 İhbarcıya Güven & 90 Akçe Öde (%42 Tuzak Riski!)',
          hint: 'Doğruysa haritada Hazine Kervanı belirir • Tuzaksa -90 Akçe, -12 Dirlik & pusu hasarı!',
          tone: 'bold',
          disabled: state.akce < 90,
          action: 'event_effect',
          effect: {
            akce: -90,
            nam: 12,
            spawnTreasureCaravan: true,
            logText: 'İhbarcı doğru çıktı! Haritada yüksek ganimetli «Tekfur Hazine Kervanı» işaretlendi!',
            riskChance: 0.42,
            riskFailEffect: {
              akce: -90,
              moral: -12,
              nam: -8,
              damageSquad: 15,
              logText: '⚠️ KUMPAS! İhbarcı altınları alıp kaçtı, gözcülerin düşman pususuna düştü (-90 Akçe, -12 Dirlik, -8 Nam, yaralanma)!',
            },
          },
        },
        {
          id: 'div_arrest_spy',
          label: '⛓️ İhbarcıyı Sorgula & Kov',
          hint: '%35 ihtimalle masum tüccar çıkar (-8 Nam, Ahiler -10) • %65 casus çıkar (+35 Akçe, +6 Nam)',
          tone: 'danger',
          action: 'event_effect',
          effect: {
            akce: 35,
            nam: 6,
            logText: 'Sorguda adamın düşman casusu olduğu ortaya çıktı — üzerindeki akçelere el konuldu (+35 Akçe, +6 Nam)!',
            riskChance: 0.35,
            riskFailEffect: {
              nam: -8,
              moral: -5,
              factionId: 'ahiler',
              factionRelationDelta: -10,
              logText: '⚠️ HATA! Sorgulanan ulak meğer Ahi loncasından bir tüccarmış — haksız muamele çarşıda tepki çekti (-8 Nam, Ahiler -10)!',
            },
          },
        },
      ],
    }),
    () => ({
      id: `divan_famine_refugees_${state.day}`,
      title: `📜 ${rDef.title} Otağ Divanı — Sınır Göçmenleri & Kıtlık`,
      speakerName: 'Göçebe Obabaşı',
      speakerRole: 'Baskından Kaçan Aileler',
      portrait: 'bilge',
      sceneKind: 'divan',
      divanGuestTag: '⛺ BEY OTAĞI DİVANI • ZOR SEÇİM',
      text: `"${honor}, Moğol ve harami baskınından kaçan yirmi hane obanın kapısına dayandı. Bizi kabul edersen erzağından ve hazinenden pay vermen gerekir; geri çevirirsen bütün uç boyunda adın merhametsize çıkar."`,
      choices: [
        {
          id: 'div_shelter_refugees',
          label: '⛺ Haneleri Obaya Kabul Et (-16 Azık, -65 Akçe)',
          hint: 'Ağır erzak ve akçe maliyeti, ama +16 Nam, +8 Dirlik, +1 Gönüllü & Obalar +6 İlişki',
          tone: 'quest',
          disabled: state.azik < 16 || state.akce < 65,
          action: 'event_effect',
          effect: {
            azik: -16,
            akce: -65,
            nam: 16,
            moral: 8,
            addRecruit: true,
            allTribesRelationDelta: 6,
            logText: 'Baskından kaçan haneler obaya alındı — erzak azaldı ama gönüller kazanıldı (-16 Azık, -65 Akçe, +16 Nam).',
          },
        },
        {
          id: 'div_turn_away',
          label: '🚫 Kapıları Kapat & Erzakı Askerlere Sakla',
          hint: 'Erzak harcanmaz ama -12 Nam, -10 Dirlik, tüm obalarla -8 İlişki!',
          tone: 'danger',
          action: 'event_effect',
          effect: {
            nam: -12,
            moral: -10,
            allTribesRelationDelta: -8,
            logText: 'Göçmen haneler geri çevrildi — erzak korundu ama uç boyunda sert tepki doğdu (-12 Nam, -10 Dirlik, Obalar -8).',
          },
        },
      ],
    }),
    () => ({
      id: `divan_border_extortion_${state.day}`,
      title: `📜 ${rDef.title} Otağ Divanı — Sınır Haraç Baskısı`,
      speakerName: 'İlhanlı Tahsildarı',
      speakerRole: 'Doğu Uç Vergi Elçisi',
      portrait: 'komutan',
      sceneKind: 'divan',
      divanGuestTag: '🔥 BEY OTAĞI DİVANI • SİYASİ KRİZ',
      text: `"${honor}, Doğu Valisi sınır boyundaki her obadan ağır demir ve altın haracı istiyor! Haraç ödersen yollar şimdilik sessiz kalır ama itibarın kırılır; reddedersen İlhanlı öfkesi ve sınır huzursuzluğu kapına dayanır."`,
      choices: [
        {
          id: 'div_pay_tribute',
          label: '🪙 Haraç Öde & Çatışmayı Ertele (-110 Akçe, -4 Demir)',
          hint: 'Ağır maddi kayıp ve -12 Nam, -8 Dirlik • İlhanlı +12 İlişki (geçici sükûnet)',
          tone: 'neutral',
          disabled: state.akce < 110 || state.demir < 4,
          action: 'event_effect',
          effect: {
            akce: -110,
            demir: -4,
            nam: -12,
            moral: -8,
            factionId: 'ilhanli',
            factionRelationDelta: 12,
            logText: 'İlhanlı tahsildarına haraç ödendi — çatışma ertelendi ama otağda başlar eğildi (-110 Akçe, -4 Demir, -12 Nam).',
          },
        },
        {
          id: 'div_defy_tribute',
          label: '⚔️ Tahsildarı Eli Boş Kov! (Meydan Oku)',
          hint: '+16 Nam, +6 Dirlik ama İlhanlı -22 İlişki • %35 ihtimalle sınır baskını (-10 can, -6 Azık)!',
          tone: 'danger',
          action: 'event_effect',
          effect: {
            nam: 16,
            moral: 6,
            factionId: 'ilhanli',
            factionRelationDelta: -22,
            logText: 'İlhanlı tahsildarını otağdan kovdun! Beylerin yüreği kabardı ama İlhanlılar diş biledi (+16 Nam, İlhanlı -22).',
            riskChance: 0.35,
            riskFailEffect: {
              azik: -6,
              moral: -6,
              nam: 6,
              damageSquad: 10,
              factionId: 'ilhanli',
              factionRelationDelta: -25,
              logText: '⚠️ MİSİLLEME! Tahsildarı kovunca İlhanlı öncüleri sınır sürülerine saldırdı (-6 Azık, -6 Dirlik, yaralanma, İlhanlı -25)!',
            },
          },
        },
      ],
    }),
    () => ({
      id: `divan_guild_${state.day}`,
      title: `📜 ${rDef.title} Otağ Divanı — Lonca & İmar Pazarlığı`,
      speakerName: 'Ahi Kethüdası',
      speakerRole: 'Ahilik & Erenler Ocağı',
      portrait: 'elci',
      sceneKind: 'divan',
      divanGuestTag: '🔨 BEY OTAĞI DİVANI • İMAR & ÇARŞI',
      text: `"${honor}, ustalarımız hem obanı tahkim etmek hem kervan yollarını açmak için sermaye ister. Hangi fermanı finanse edeceksin? Bütçen el vermezse anlaşma olmadan döneriz."`,
      choices: [
        {
          id: 'div_imar_decree',
          label: '🔨 İmar & Tahkimat Fermanı (-75 Akçe)',
          hint: '9 gün: -%20 İnşaat Maliyeti, +2 Demir & +2 Kereste/gün • Ahiler +10 İlişki',
          tone: 'quest',
          disabled: state.akce < 75,
          action: 'event_effect',
          effect: {
            akce: -75,
            nam: 8,
            factionId: 'ahiler',
            factionRelationDelta: 10,
            activateDecree: 'demir_seferi',
            logText: '75 Akçe fonla «İmar & Tahkimat Fermanı» ilan edildi (9 gün: -%20 İnşaat Maliyeti, +2 Demir/+2 Kereste/gün)!',
          },
        },
        {
          id: 'div_kervan_decree',
          label: '🐪 Kervan Koruma Yasası (-70 Akçe)',
          hint: '10 gün: +%30 Kervan Geliri, -%12 Pazar İndirimi • Ahiler +10 İlişki',
          tone: 'diplomatic',
          disabled: state.akce < 70,
          action: 'event_effect',
          effect: {
            akce: -70,
            nam: 8,
            factionId: 'ahiler',
            factionRelationDelta: 10,
            activateDecree: 'kervan_koruma',
            logText: '70 Akçe yatırımla «Kervan Koruma Yasası» ilan edildi (10 gün: +%30 Kervan Geliri, Pazar indirimi)!',
          },
        },
        {
          id: 'div_decline_guild',
          label: 'Hazineyi Koru & Teklifi Geri Çevir',
          hint: 'Harcama yok ama Ahiler -8 İlişki, -4 Nam',
          tone: 'neutral',
          action: 'event_effect',
          effect: {
            nam: -4,
            factionId: 'ahiler',
            factionRelationDelta: -8,
            logText: 'Ahi loncasının yatırım teklifini geri çevirdin (Ahiler -8 İlişki, -4 Nam).',
          },
        },
      ],
    }),
    () => ({
      id: `divan_germiyan_${state.day}`,
      title: `📜 ${rDef.title} Otağ Divanı — Germiyan Sınır Anlaşmazlığı`,
      speakerName: 'Germiyan Elçisi Alişir',
      speakerRole: 'Kütahya Beyliği Temsilcisi',
      portrait: 'komutan',
      sceneKind: 'divan',
      divanGuestTag: '🐎 BEY OTAĞI DİVANI • DİPLOMASİ',
      text: `"${honor}, Kütahya Ulu Beyi Yakup Bey uç yaylalarındaki gümrükten pay talep ediyor. Ortak kervan payını ödersen Germiyan dost kalır; reddedersen iki beylik arasında soğuk rüzgârlar eser!"`,
      choices: [
        {
          id: 'div_germiyan_trade',
          label: '🐪 Gümrük Payını Öde & Ortak Yasa Kur (-85 Akçe)',
          hint: '10 gün Kervan Koruma Yasası, Germiyan +16 İlişki ama -85 Akçe, -4 Nam',
          tone: 'diplomatic',
          disabled: state.akce < 85,
          action: 'event_effect',
          effect: {
            akce: -85,
            nam: -4,
            factionId: 'germiyan',
            factionRelationDelta: 16,
            activateDecree: 'kervan_koruma',
            logText: 'Germiyan’a gümrük payı ödenip ortak kervan yasası kuruldu (-85 Akçe, Germiyan +16 İlişki).',
          },
        },
        {
          id: 'div_germiyan_proud',
          label: '⚔️ Pay Vermeyi Reddet & Sancağını Koru',
          hint: '+14 Nam, +4 Dirlik ama Germiyan -18 İlişki ve Selçuklu -6 İlişki!',
          tone: 'bold',
          action: 'event_effect',
          effect: {
            nam: 14,
            moral: 4,
            factionId: 'germiyan',
            factionRelationDelta: -18,
            logText: 'Germiyan elçisinin gümrük talebini reddettin (+14 Nam, Germiyan -18 İlişki)!',
          },
        },
      ],
    }),
  ];

  return petitions[Math.floor(Math.random() * petitions.length)]();
}

/**
 * Original Story Turning Points — Convened in Your Bey Otağı, weaving the Sungur Seal mystery
 * and granting PERMANENT Beylik Traits & lasting map consequences!
 */
export function rollTurningPointEvent(state: GameState): { milestoneId: string; event: DialogueEvent } | null {
  const seen = state.triggeredMilestones || [];
  const rankIdx = getRankIndex(state.rank);
  const conqueredCount = state.nodes.filter((n) => n.controlledBy === 'player' && n.id !== 'player_oba').length;

  // 1. Pir Umur Dede & The Charred Iron Emblem (Original — replaces Edebali's plane tree dream!)
  if (
    !seen.includes('tp_pir_ocagi') &&
    !seen.includes('tp_edebali_dream') &&
    (state.day >= 4 || state.battlesWon >= 2)
  ) {
    return {
      milestoneId: 'tp_pir_ocagi',
      event: {
        id: 'tp_pir_ocagi',
        title: '🔥 DÖNÜM NOKTASI — Küllerdeki Yemin (Pir Umur Dede)',
        speakerName: 'Pir Umur Dede',
        speakerRole: 'Ahilik & Erenler Ocağı Piri',
        portrait: 'bilge',
        sceneKind: 'divan',
        divanGuestTag: '🔥 BEY OTAĞINDA BÜYÜK DÖNÜM NOKTASI',
        text:
          `"Selam olsun Bey Sungur’un evladı ${state.playerName}... On yıl önce babanın yanan otağından yalnızca şu yanık demir parçayı kurtarabildim — üstünde ikiye kırılmış Uç Mührü’nün izi durur.\n\n` +
          `Önünde iki büyük yol var ve bugün Otağında edeceğin yemin beyliğinin kaderine KALICI olarak kazınacak: Bu ocağı adalet ve bereketle mi büyüteceksin, yoksa babanın intikamını alacak demir bir harp gücü olarak mı?"`,
        choices: [
          {
            id: 'tp_pir_justice',
            label: '🕊️ Adalet Ocağı Yemini (KALICI BEYLİK ÖZELLİĞİ)',
            hint: 'KALICI: +%15 Vergi, -%10 Asker Maliyeti, +2 Dirlik/gün • +18 Nam, Ahiler +20',
            tone: 'quest',
            action: 'event_effect',
            effect: {
              nam: 18,
              moral: 12,
              factionId: 'ahiler',
              factionRelationDelta: 20,
              grantTrait: 'adalet_ocagi',
              logText: '🏛️ KALICI YEMİN MÜHÜRLENDİ: «Adalet Ocağı Mührü» (+%15 Vergi, -%10 Asker Maliyeti, +2 Dirlik/gün)!',
            },
          },
          {
            id: 'tp_pir_iron',
            label: '⚔️ Sungur’un Demir Yemini (KALICI BEYLİK ÖZELLİĞİ)',
            hint: 'KALICI: +%10 Tüm Ordu Savaş Gücü, +%15 Zafer Namı • +1 Bileme Taşı, +5 Demir',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              demir: 5,
              nam: 16,
              giveConsumableId: 'bileme',
              factionId: 'ahiler',
              factionRelationDelta: 10,
              grantTrait: 'demir_intikam',
              logText: '🏛️ KALICI YEMİN MÜHÜRLENDİ: «Sungur’un Demir Yemini» (+%10 Ordu Savaş Gücü, +%15 Zafer Namı)!',
            },
          },
        ],
      },
    };
  }

  // 2. Intercepted Black-Eagle Betrayal Letter (Real Map Consequence: Weakens Enemy Fortresses OR Permanent Unity Trait!)
  if (!seen.includes('tp_secret_seal') && (rankIdx >= 1 || state.activeRegionId === 'ic_bozkir')) {
    return {
      milestoneId: 'tp_secret_seal',
      event: {
        id: 'tp_secret_seal',
        title: '🕯️ DÖNÜM NOKTASI — Kara Kartalın İhanet Mektubu',
        speakerName: 'Gece Gözcüsü',
        speakerRole: 'Oba İstihbarat Kolu',
        portrait: 'elci',
        sceneKind: 'divan',
        divanGuestTag: '🕯️ BEY OTAĞINDA GİZLİ İSTİHBARAT DİVANI',
        text:
          `"Beyim! Yakaladığımız Bizans ulağının heybesinden Kara Kartal mühürlü mektup çıktı — tam da babanın baskın gecesi Söğüt’te görülen damga! Mektupta İznik ve Demirkapı hisarlarının gizli ikmal geçitleri ve Türkmen obalarını birbirine düşürme planı yazılı.\n\n` +
          `Bu sırla düşman kalelerini kalıcı olarak zayıflatabilir ya da ihaneti tüm Türkmen obalarına duyurup ebedî birlik kurabilirsin!"`,
        choices: [
          {
            id: 'tp_seal_sabotage',
            label: '🗡️ Gizli Geçitleri Sabote Et & Savaş Kitabını Al',
            hint: 'İznik & Demirkapı kaleleri KALICI -%15 zayıflar • +1 Cengname (Komuta) & +18 Nam!',
            tone: 'quest',
            action: 'event_effect',
            effect: {
              nam: 18,
              giveConsumableId: 'cengname_komuta',
              factionId: 'bizans',
              factionRelationDelta: -15,
              weakenEnemyNodes: { nodeIds: ['iznik_hisar', 'demirkapi_kale'], pct: 0.15 },
              logText: '⚔️ İznik ve Demirkapı ikmal geçitleri sabote edildi (KALICI -%15 düşman gücü) + Cengname (Komuta)!',
            },
          },
          {
            id: 'tp_seal_share',
            label: '🤝 İhaneti Tüm Obalara İfşa Et (KALICI BİRLİK ÖZELLİĞİ)',
            hint: 'KALICI: «Türkmen Birliği Çağrısı» (+20 Müttefik Gücü) • Tüm Obalar +22 İlişki!',
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              nam: 22,
              moral: 10,
              allTribesRelationDelta: 22,
              grantTrait: 'birlik_cagrisi',
              logText: '🏛️ KALICI MÜHÜR: «Türkmen Birliği Çağrısı» açıldı! Tüm Türkmen obaları (+22 İlişki) sancağına kenetlendi!',
            },
          },
        ],
      },
    };
  }

  // 3. Grand Beyliks Summit in Your Otağ (Permanent War/Trade Seal + Active Decree!)
  if (!seen.includes('tp_beylik_kurultay') && (rankIdx >= 2 || state.battlesWon >= 6)) {
    return {
      milestoneId: 'tp_beylik_kurultay',
      event: {
        id: 'tp_beylik_kurultay',
        title: '🦅 DÖNÜM NOKTASI — Anadolu Beylikleri Kurultayı',
        speakerName: 'Karaman & Germiyan Heyeti',
        speakerRole: 'Büyük Beylikler Elçileri',
        portrait: 'komutan',
        sceneKind: 'divan',
        divanGuestTag: '🦅 BEY OTAĞINDA BÜYÜK KURULTAY',
        text:
          `"${getRankDef(state.rank).honorific}, Sungur Ocağı’nın yeniden dirildiğini bütün Anadolu duydu! Germiyanoğulları seni büyük kervan ittifakına çağırıyor; Karamanoğulları ise Moğol ve Tekfur kıskacına karşı bağımsız savaş cephesi kurmanı istiyor.\n\n` +
          `Otağında vereceğin bu karar beyliğine KALICI bir mühür ve ferman kazandıracak!"`,
        choices: [
          {
            id: 'tp_kurultay_karaman',
            label: '🔥 Bağımsız Uç Sancağı (KALICI +%12 GÜÇ)',
            hint: 'KALICI: +%12 Ordu Gücü, Zaferde +5 Dirlik • 8g Seferberlik • Karaman +25, Obalar +12',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              nam: 28,
              moral: 10,
              factionId: 'karaman',
              factionRelationDelta: 25,
              allTribesRelationDelta: 12,
              giveConsumableId: 'boru',
              grantTrait: 'bagimsiz_sancak',
              activateDecree: 'seferberlik',
              logText: '🏛️ KALICI MÜHÜR: «Bağımsız Uç Sancağı» (+%12 Ordu Gücü) & Seferberlik Fermanı ilan edildi!',
            },
          },
          {
            id: 'tp_kurultay_germiyan',
            label: '🐪 Büyük Kervan İttifakı (KALICI +%25 KERVAN)',
            hint: 'KALICI: +%25 Kervan Geliri, -%10 Pazar • 10g Kervan Yasası • +140 Akçe, +8 Demir',
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              akce: 140,
              demir: 8,
              factionId: 'germiyan',
              factionRelationDelta: 25,
              grantTrait: 'kervan_ittifaki',
              activateDecree: 'kervan_koruma',
              logText: '🏛️ KALICI MÜHÜR: «Büyük Kervan İttifakı» (+%25 Kervan, -%10 Pazar) & +140 Akçe!',
            },
          },
        ],
      },
    };
  }

  // 4. Noyan's Bloody Ultimatum (Torn Half of Father's Banner — Spawns Treasure Caravan or Unites Frontier!)
  if (!seen.includes('tp_ilhanli_paiza') && (state.activeRegionId === 'kuzey_sinir' || conqueredCount >= 3)) {
    return {
      milestoneId: 'tp_ilhanli_paiza',
      event: {
        id: 'tp_ilhanli_paiza',
        title: '🐺 DÖNÜM NOKTASI — Noyan’ın Kanlı Ultimatomu',
        speakerName: 'Noyan Elçisi Timurtaş',
        speakerRole: 'Kızıl Bozkır Ordugâhı',
        portrait: 'komutan',
        sceneKind: 'divan',
        divanGuestTag: '🐺 BEY OTAĞINDA SON MEYDAN OKUMA',
        text:
          `"*Noyan elçisi otağ halısının ortasına baban Bey Sungur’un yırtık sancağından koparılmış kanlı bir bez fırlatır!* Dinle ${state.playerName}! Babanın mührünün ikinci yarısı Kızıl Bozkır’da efendim Noyan’ın elindedir. Ya şimdi diz çöküp haraç ödersin, ya da bütün obanı kül ederiz!"`,
        choices: [
          {
            id: 'tp_paiza_defy',
            label: '⚔️ Elçiyi Kov & Noyan’ın Hazine Kervanına Pusu Kur!',
            hint: 'Haritada «Noyan Hazine Kervanı» çıkar • 8g Seferberlik • +36 Nam, Obalar +15!',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              nam: 36,
              moral: 15,
              allTribesRelationDelta: 15,
              factionId: 'ilhanli',
              factionRelationDelta: -25,
              giveConsumableId: 'bileme',
              activateDecree: 'seferberlik',
              spawnTreasureCaravan: true,
              logText: '🐺 Noyan elçisine meydan okudun! Haritada «Noyan Hazine Kervanı» belirdi ve Seferberlik ilan edildi!',
            },
          },
          {
            id: 'tp_paiza_rally',
            label: '🛡️ Sınırları Tahkim Et & Tüm Birliğini Şifala',
            hint: 'Tüm askerler tam iyileşir • 9g İmar Fermanı • Tüm Obalar +18 İlişki, +24 Nam',
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              nam: 24,
              moral: 12,
              healAll: true,
              allTribesRelationDelta: 18,
              activateDecree: 'demir_seferi',
              logText: 'Otağdan büyük direniş çağrısı yaptın: tüm birlik iyileşti, İmar Fermanı ilan edildi!',
            },
          },
        ],
      },
    };
  }

  // 5. Post-Uç Beyi Endgame: Great Beyliks Sultanate Challenge (Unlocks once Uç Beyi!)
  if (!seen.includes('tp_sultan_challenge') && rankIdx >= 4) {
    return {
      milestoneId: 'tp_sultan_challenge',
      event: {
        id: 'tp_sultan_challenge',
        title: '👑 SULTANLIK İMTİHANI — Büyük Anadolu Beylikleri',
        speakerName: 'Germiyan & Karaman Ulu Heyeti',
        speakerRole: 'Büyük Anadolu Beylikleri',
        portrait: 'komutan',
        sceneKind: 'divan',
        divanGuestTag: '👑 ANADOLU SULTANLIĞI YOLUNDA BÜYÜK İMTİHAN',
        text:
          `"Ulu Uç Beyim ${state.playerName}, Kızıl Bozkır’ı ve Tekfurları dize getirdin — ama Anadolu Sultanlığı tacı kolay verilmez! Germiyan ve Karaman beyleri ya büyük bir Anadolu Toyu kurup ittifakla birleşmeni, ya da meydanda en seçkin alaylarına karşı kudretini ispatlamanı ister!"`,
        choices: [
          {
            id: 'tp_sultan_feast',
            label: '🤝 Büyük Anadolu Toyu Kur & Beylikleri Birleştir (-180 Akçe)',
            hint: '+90 Nam, Germiyan +35, Karaman +35, Tüm Obalar +25 İlişki, 10g Kervan Yasası!',
            tone: 'diplomatic',
            disabled: state.akce < 180,
            action: 'event_effect',
            effect: {
              akce: -180,
              nam: 90,
              moral: 18,
              factionId: 'germiyan',
              factionRelationDelta: 35,
              allTribesRelationDelta: 25,
              activateDecree: 'kervan_koruma',
              logText: '👑 Büyük Anadolu Toyu kuruldu! Germiyan, Karaman ve tüm obalar Sultanlık yolunda sana el verdi (+90 Nam)!',
            },
          },
          {
            id: 'tp_sultan_duel_army',
            label: '⚔️ Kılıçla İspatla — Meydan Okuma Alayını Çağır!',
            hint: 'Haritada seçkin «Büyük Beylik Meydan Okuma Alayı» belirir • 8g Seferberlik • +65 Nam & +1 Cengname!',
            tone: 'bold',
            action: 'event_effect',
            effect: {
              nam: 65,
              moral: 14,
              giveConsumableId: 'cengname_komuta',
              activateDecree: 'seferberlik',
              spawnEliteChallenger: true,
              logText: '⚔️ Büyük Beyliklere meydan okudun! Haritada «Büyük Beylik Meydan Okuma Alayı» belirdi!',
            },
          },
        ],
      },
    };
  }

  return null;
}

/**
 * Autonomous Living World Simulation — Independent Beyliks, Empires & Tribes act on their own every few days!
 */
export function simulateWorldDiplomacy(state: GameState): {
  worldFactions: Record<WorldFactionId, WorldFaction>;
  newsEntry: WorldNewsEntry;
  tribePatch?: { id: 'bozok' | 'kizilkaya' | 'yaylaci'; relDelta: number };
  playerMoralDelta?: number;
} {
  const baseFactions: Record<WorldFactionId, WorldFaction> = state.worldFactions
    ? JSON.parse(JSON.stringify(state.worldFactions))
    : JSON.parse(JSON.stringify(INITIAL_WORLD_FACTIONS));

  const scenarios: (() => {
    news: Omit<WorldNewsEntry, 'id' | 'day'>;
    mutate: () => { tribePatch?: { id: 'bozok' | 'kizilkaya' | 'yaylaci'; relDelta: number }; playerMoralDelta?: number };
  })[] = [
    () => ({
      news: {
        icon: '⚔️',
        headline: 'Bizans İznik Tekfurluğu ile Bozok Obası sınırda çarpıştı!',
        detail: 'Tekfur Mikhail’in öncüleri kuzey yaylalarına akın düzenledi; Kara Timur Bey karşılık verdi.',
        tone: 'war',
      },
      mutate: () => {
        baseFactions.bizans.strength = Math.max(55, baseFactions.bizans.strength - 2);
        baseFactions.bizans.activeStatus = 'Bozok Obası ile sınır çatışmasında';
        return { tribePatch: { id: 'bozok', relDelta: 3 } };
      },
    }),
    () => ({
      news: {
        icon: '🤝',
        headline: 'Germiyanoğulları ile Kızılkaya Obası demir ticareti imzaladı!',
        detail: 'Yakup Bey kervanlarını İç Bozkır’a yönlendirdi; Germiyan nüfuzu artıyor.',
        tone: 'pact',
      },
      mutate: () => {
        baseFactions.germiyan.strength = Math.min(98, baseFactions.germiyan.strength + 3);
        baseFactions.germiyan.activeStatus = 'Kızılkaya ile ticaret anlaşması yürüyor';
        return {};
      },
    }),
    () => ({
      news: {
        icon: '🔥',
        headline: 'Karamanoğulları, Konya yolunda İlhanlı devriyesini püskürttü!',
        detail: 'Şemseddin Mehmet Bey’in atlıları Moğol tahsildarlarını dağıttı; Türkmen obalarında umut yükseldi.',
        tone: 'war',
      },
      mutate: () => {
        baseFactions.karaman.strength = Math.min(96, baseFactions.karaman.strength + 3);
        baseFactions.ilhanli.strength = Math.max(68, baseFactions.ilhanli.strength - 3);
        baseFactions.karaman.activeStatus = 'İlhanlı kollarına karşı zafer kazandı';
        return { playerMoralDelta: 3 };
      },
    }),
    () => ({
      news: {
        icon: '🕊️',
        headline: 'Pir Umur Dede ve Ahiler, Söğüt–Karahisar kervan yolunu güvenceye aldı!',
        detail: 'Esnaf loncaları dayanışma ilan etti; çarşılarda huzur ve bereket arttı.',
        tone: 'economy',
      },
      mutate: () => {
        baseFactions.ahiler.strength = Math.min(95, baseFactions.ahiler.strength + 2);
        baseFactions.ahiler.activeStatus = 'Kervan yollarında barış ve adalet gözetiyor';
        return { playerMoralDelta: 3 };
      },
    }),
    () => ({
      news: {
        icon: '🐺',
        headline: 'İlhanlı Valiliği, Anadolu Selçuklu Divanı’ndan ağır vergi talep etti!',
        detail: 'Vezir Emir Pervane güç durumda; uç beylerinin bağımsızlığı daha da belirginleşiyor.',
        tone: 'omen',
      },
      mutate: () => {
        baseFactions.selcuklu.strength = Math.max(35, baseFactions.selcuklu.strength - 3);
        baseFactions.ilhanli.strength = Math.min(98, baseFactions.ilhanli.strength + 2);
        baseFactions.selcuklu.activeStatus = 'İlhanlı baskısı altında zor günler geçiriyor';
        return {};
      },
    }),
    () => ({
      news: {
        icon: '🛡️',
        headline: 'Konstantiniyye’den İznik ve Demirkapı surlarına takviye birlikler ulaştı!',
        detail: 'Bizans Tekfurları kuzey kalelerini güçlendirdi; yalnız saldıran beyleri çetin bir savunma bekliyor.',
        tone: 'war',
      },
      mutate: () => {
        baseFactions.bizans.strength = Math.min(96, baseFactions.bizans.strength + 3);
        baseFactions.bizans.activeStatus = 'Konstantiniyye takviyeleriyle surları pekiştirdi';
        return {};
      },
    }),
    () => ({
      news: {
        icon: '⚖️',
        headline: 'Germiyanoğulları ile Karamanoğulları arasında sınır gerginliği tırmandı!',
        detail: 'İki büyük Türkmen beyliği nüfuz yarışına girdi; tarafsız obalar yeni bir birleştirici lider arıyor.',
        tone: 'omen',
      },
      mutate: () => {
        baseFactions.germiyan.stance = 'gergin';
        baseFactions.karaman.stance = 'gergin';
        baseFactions.germiyan.activeStatus = 'Karamanoğulları ile nüfuz mücadelesinde';
        return {};
      },
    }),
    () => ({
      news: {
        icon: '🏴',
        headline: 'Sınır Haramileri kervan geçitlerinde yeni pusu noktaları kurdu!',
        detail: 'Kızıl Dere ve Sarpkaya çeteleri tüccarları tedirgin ediyor; devriyeler alarma geçti.',
        tone: 'war',
      },
      mutate: () => {
        if (baseFactions.haramiler) {
          baseFactions.haramiler.strength = Math.min(85, baseFactions.haramiler.strength + 3);
          baseFactions.haramiler.activeStatus = 'Söğüt–Karahisar geçitlerinde pusu kuruyor';
        }
        return {};
      },
    }),
    () => ({
      news: {
        icon: '⚔️',
        headline: 'Latin Paralı Alayı, Bizans altınıyla İç Bozkır geçitlerine akın yaptı!',
        detail: 'Kaptan Roger’ın ağır zırhlı paralı askerleri Kızılkaya demircileriyle çatıştı.',
        tone: 'war',
      },
      mutate: () => {
        if (baseFactions.katalan) {
          baseFactions.katalan.strength = Math.min(92, baseFactions.katalan.strength + 2);
          baseFactions.katalan.activeStatus = 'Karadağ ve Demirkapı hattında devriye geziyor';
        }
        return { tribePatch: { id: 'kizilkaya', relDelta: 3 } };
      },
    }),
  ];

  const picked = scenarios[Math.floor(Math.random() * scenarios.length)]();
  const extra = picked.mutate();
  const newsEntry: WorldNewsEntry = {
    id: `wn_${state.day}_${Math.random().toString(36).slice(2, 6)}`,
    day: state.day,
    ...picked.news,
  };
  return {
    worldFactions: baseFactions,
    newsEntry,
    ...extra,
  };
}
