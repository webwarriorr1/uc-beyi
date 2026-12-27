import {
  BEYLIK_CHARTERS,
  BEYLIK_TRAIT_DEFS,
  BOOK_TACTIC_ORDER,
  BUILDINGS,
  CARAVAN_COST,
  CARAVAN_TIERS,
  CaravanTierSpec,
  COMPANIONS,
  CONSUMABLES,
  DAYS_PER_SEASON,
  DECREE_DEFS,
  DIFFICULTY_DEFS,
  EMPTY_CONSUMABLES,
  EQUIPMENT_CATALOG,
  GARRISON_SPECS,
  getRankDef,
  getRankIndex,
  hasReachedRank,
  INITIAL_NODES,
  INITIAL_QUESTS,
  INITIAL_TRIBES,
  INITIAL_WORLD_FACTIONS,
  MAX_CARAVANS,
  RankDef,
  RANKS,
  REGIONS,
  SEASON_INFO,
  SIEGE_PREP_SPECS,
  SOLDIER_ROLES,
  TIME_INFO,
  TRADE_GOODS,
  WAR_TACTICS,
  WEATHER_INFO,
} from '../data/worldData';
import {
  buildPreBattleParley,
  buildQuestCompletionDialogue,
  computeQuickSquadPower,
  estimateEnemyCount,
  getDirlikEffects,
  getEffectiveAllyBonusPower,
  getEffectiveNodeStrength,
  getKostantiniyeSiegeStatus,
  getWorldFactionEffects,
  rollDivanPetition,
  rollTurningPointEvent,
  simulateWorldDiplomacy,
} from '../data/events';
import { getWarlordByNodeId, pickLiveWarlordRumor } from '../data/warlords';
import {
  BattleCombatStats,
  BattleFormation,
  BattleResultSummary,
  BattleResultTier,
  BuildingConstruction,
  BuildingId,
  CompanionId,
  ConsumableId,
  DialogueChoice,
  DifficultyId,
  EquipmentItem,
  GameState,
  LogEntry,
  MapNode,
  Quest,
  RankId,
  RegionId,
  RoamingEntity,
  Season,
  SiegePrepId,
  Soldier,
  SoldierRole,
  TimeOfDay,
  TradeGoodId,
  TribeId,
  WeatherType,
} from '../types/game';

const SAVE_KEY = 'uc_beyi_save_v2';
const SEASONS: Season[] = ['ilkbahar', 'yaz', 'sonbahar', 'kis'];
const TIMES: TimeOfDay[] = ['sabah', 'ogle', 'aksam', 'gece'];

export function createSoldier(
  role: SoldierRole,
  customName?: string,
  isHero = false,
  opts?: { isCompanion?: boolean; companionId?: CompanionId; isNonCombatant?: boolean; fromOwnOba?: boolean }
): Soldier {
  const def = SOLDIER_ROLES[role];
  const fromOwnOba = !!opts?.fromOwnOba;
  const isCompanion = !!opts?.isCompanion;
  // Regular soldiers use clean unit-type titles (no random personal names); only hero & companions carry personal names.
  const name = customName || def.name;
  const maxHp = def.maxHp + (fromOwnOba ? 10 : 0) + (isCompanion && !opts?.isNonCombatant ? 14 : 0);
  return {
    id: opts?.companionId ? `comp_${opts.companionId}` : `sol_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    role,
    hp: maxHp,
    maxHp,
    atk: def.atk + (fromOwnOba ? 2 : 0) + (isCompanion && !opts?.isNonCombatant ? 3 : 0),
    def: def.def + (fromOwnOba ? 1 : 0) + (isCompanion && !opts?.isNonCombatant ? 2 : 0),
    xp: fromOwnOba ? 15 : 0,
    maxXp: 50,
    woundedDays: 0,
    upkeepAkce: isCompanion ? 0 : def.upkeepAkce,
    kills: 0,
    isHero,
    isCompanion,
    companionId: opts?.companionId,
    isNonCombatant: opts?.isNonCombatant,
    fromOwnOba,
  };
}

export function createCompanionSoldier(cid: CompanionId): Soldier {
  const def = COMPANIONS[cid];
  return createSoldier(def.combatRole, def.name, false, {
    isCompanion: true,
    companionId: cid,
    isNonCombatant: !def.isCombatant,
    fromOwnOba: cid === 'turgut',
  });
}

/** Ensures every owned companion in `state.companions` is represented in `state.soldiers` (roster count & battlefield). */
export function ensureCompanionsInSoldiers(state: GameState): GameState {
  const owned = state.companions || ['turgut'];
  let changed = false;
  // Tag legacy Turgut soldier entries with companionId and sync display name ('Demirkan')
  const soldiers = state.soldiers.map((s) => {
    if (s.companionId === 'turgut' && s.name === 'Turgut') {
      changed = true;
      return { ...s, name: COMPANIONS.turgut.name };
    }
    if (!s.companionId && (s.isCompanion || s.name === 'Turgut')) {
      const matched = (Object.keys(COMPANIONS) as CompanionId[]).find(
        (cid) => COMPANIONS[cid].name === s.name || (cid === 'turgut' && s.name === 'Turgut')
      );
      if (matched) {
        changed = true;
        return {
          ...s,
          name: COMPANIONS[matched].name,
          isCompanion: true,
          companionId: matched,
          isNonCombatant: !COMPANIONS[matched].isCombatant,
          upkeepAkce: 0,
        };
      }
    }
    return s;
  });

  for (const cid of owned) {
    const def = COMPANIONS[cid];
    if (!def) continue;
    const exists = soldiers.some(
      (s) => s.companionId === cid || (s.isCompanion && s.name === def.name)
    );
    if (!exists) {
      soldiers.push(createCompanionSoldier(cid));
      changed = true;
    }
  }
  return changed ? { ...state, soldiers } : state;
}

export function getRecruitCost(role: SoldierRole, fromOwnOba = false): number {
  const base = SOLDIER_ROLES[role].recruitCost;
  return fromOwnOba
    ? Math.max(15, Math.round(base * 0.85))
    : Math.max(18, Math.round(base * 1.12));
}

/** Effective daily Akçe upkeep: Yurt Alpleri (fromOwnOba) cost -25% less; outside mercenaries cost +20% more */
export function getSoldierEffectiveUpkeep(s: Soldier): number {
  if (s.isHero || s.isCompanion || s.upkeepAkce <= 0) return 0;
  return s.fromOwnOba
    ? Math.max(1, Math.round(s.upkeepAkce * 0.75))
    : Math.max(2, Math.round(s.upkeepAkce * 1.2));
}

/** Recruit cost factoring in active Beylik Decrees (Seferberlik / Halk Adaleti) & permanent Traits (Adalet Ocağı)! */
export function getEffectiveRecruitCost(
  state: GameState,
  role: SoldierRole,
  fromOwnOba = false
): number {
  let cost = getRecruitCost(role, fromOwnOba);
  if (state.activeDecree?.id === 'seferberlik') cost *= 0.75;
  if (fromOwnOba && state.activeDecree?.id === 'halk_adaleti') cost *= 0.8;
  if (state.beylikTraits?.includes('adalet_ocagi')) cost *= 0.9;
  return Math.max(12, Math.round(cost));
}

export function getPromotableSoldiersCount(state: GameState): number {
  return state.soldiers.filter(
    (s) => !s.isHero && !s.isNonCombatant && s.xp >= s.maxXp && (SOLDIER_ROLES[s.role]?.promotesTo.length || 0) > 0
  ).length;
}

export function rollWeatherForSeason(season: Season): WeatherType {
  const r = Math.random();
  if (season === 'kis') {
    if (r < 0.45) return 'kar';
    if (r < 0.8) return 'tipi';
    return 'sis';
  }
  if (season === 'sonbahar') {
    if (r < 0.42) return 'yagmur';
    if (r < 0.7) return 'sis';
    return 'acik';
  }
  if (season === 'yaz') {
    if (r < 0.58) return 'acik';
    if (r < 0.88) return 'sicak';
    return 'yagmur';
  }
  // ilkbahar
  if (r < 0.55) return 'acik';
  if (r < 0.85) return 'yagmur';
  return 'sis';
}

export function getTravelDetails(state: GameState): { phases: number; durationMs: number; label: string } {
  const w = WEATHER_INFO[state.weather || 'acik'];
  const t = TIME_INFO[state.timeOfDay || 'ogle'];
  const ahirSpeed = state.buildings.ahir >= 2 ? 0.88 : 1.0;
  const kayaSpeed = state.companions?.includes('kaya') ? 0.78 : 1.0;
  // Normal travel = 1 vakit (1/4 day); snow/blizzard = 2 vakit (half day, visibly slower!)
  const phases = w.travelDays;
  const durationMs = Math.round((1050 / w.marchSpeedMult) * t.travelDelayMult * ahirSpeed * kayaSpeed);
  const label =
    phases > 1
      ? `${phases} Vakit (${w.name})`
      : state.timeOfDay === 'gece'
        ? '1 Vakit (Gece Yavaş)'
        : '1 Vakit';
  return { phases, durationMs, label };
}

/**
 * Computes proportional in-game time (vakit / days) and real-time march duration
 * from the normalized map distance (0..1) traveled between two points!
 */
export function getDistanceTravelDetails(
  state: GameState,
  distNorm: number
): { phases: number; durationMs: number; label: string } {
  const w = WEATHER_INFO[state.weather || 'acik'];
  const t = TIME_INFO[state.timeOfDay || 'ogle'];
  const ahirSpeed = state.buildings.ahir >= 2 ? 0.88 : 1.0;
  const kayaSpeed = state.companions?.includes('kaya') ? 0.78 : 1.0;
  const d = Math.max(0.04, distNorm);

  let basePhases = 1;
  if (d >= 0.72) basePhases = 5;
  else if (d >= 0.52) basePhases = 4;
  else if (d >= 0.34) basePhases = 3;
  else if (d >= 0.17) basePhases = 2;
  else basePhases = 1;

  const weatherExtra = w.travelDays > 1 && d >= 0.12 ? 1 : 0;
  const phases = Math.min(6, basePhases + weatherExtra);

  const rawMs = (820 + d * 2650) / w.marchSpeedMult;
  const durationMs = Math.max(1050, Math.min(3600, Math.round(rawMs * t.travelDelayMult * ahirSpeed * kayaSpeed)));

  let baseLabel = '1 Vakit';
  if (phases === 2) baseLabel = '2 Vakit (Yarım Gün)';
  else if (phases === 3) baseLabel = '3 Vakit';
  else if (phases === 4) baseLabel = '1 Gün (4 Vakit)';
  else if (phases === 5) baseLabel = '1 Gün + 1 Vakit';
  else if (phases >= 6) baseLabel = '1.5 Gün (6 Vakit)';

  const label = weatherExtra > 0 ? `${baseLabel} • ${w.name}` : baseLabel;
  return { phases, durationMs, label };
}

/**
 * Persists the player's exact open-field map position (no teleporting back to previous settlement!)
 * and advances in-game time proportionally to the distance marched.
 */
export function advanceMarchToFieldPos(
  state: GameState,
  x: number,
  y: number,
  distNorm: number,
  targetLabel?: string
): { state: GameState; phases: number; label: string } {
  const clampedX = Math.max(0.06, Math.min(0.94, x));
  const clampedY = Math.max(0.1, Math.min(0.9, y));
  let next: GameState = {
    ...state,
    insideNodeId: null,
    playerMapPos: { x: clampedX, y: clampedY, regionId: state.activeRegionId },
  };
  if (distNorm < 0.045) {
    return { state: next, phases: 0, label: 'Yakın temas' };
  }
  const travel = getDistanceTravelDetails(next, distNorm);
  next = advanceDay(next, travel.phases);
  if (targetLabel && travel.phases >= 2) {
    next.logs = addLog(
      next,
      `🐎 ${targetLabel} yönüne yürüyüş ${travel.label} sürdü (Gün ${next.day}).`,
      'info'
    );
  }
  return { state: next, phases: travel.phases, label: travel.label };
}

/**
 * Progressive Regional Unlocking so new players focus on Batı Uç Boyu first:
 * - Region 1 (Batı Uç Boyu): Rank 1 (Adsız Savaşçı)
 * - Region 2 (İç Bozkır & Kervan Hattı): Rank 2 (Bölük Komutanı)
 * - Region 3 (Marmara & İznik) & Region 4 (Kostantiniye & Boğaz): Rank 3 (Oba Beyi)
 */
export function getRegionUnlockRank(regionId: RegionId): RankId {
  if (regionId === 'bati_uc') return 'adsiz_alp';
  if (regionId === 'ic_bozkir') return 'bolukbasi';
  return 'akinci_beyi';
}

export function isRegionUnlocked(state: GameState, regionId: RegionId): boolean {
  return hasReachedRank(state.rank, getRegionUnlockRank(regionId));
}

export type ProgressiveFeatureId = 'diplomacy' | 'advanced_trade' | 'smithy' | 'caravans';

/** Progressive Feature Unlocking to keep Rank 1 clean & welcoming while rewarding every Rank-Up! */
export function isFeatureUnlocked(state: GameState, feature: ProgressiveFeatureId): boolean {
  if (feature === 'caravans') return hasReachedRank(state.rank, 'akinci_beyi');
  // Diplomacy (Taraflar), Advanced Market (Trade Goods / Contracts / Cengname Books), and Smithy (+ Forge) unlock at Rank 2!
  return hasReachedRank(state.rank, 'bolukbasi');
}

export function getRegionTravelDetails(
  state: GameState,
  fromRegionId: RegionId,
  toRegionId: RegionId
): { phases: number; durationMs: number; label: string } {
  const w = WEATHER_INFO[state.weather || 'acik'];
  const t = TIME_INFO[state.timeOfDay || 'ogle'];
  const ahirSpeed = state.buildings.ahir >= 2 ? 0.88 : 1.0;
  const kayaSpeed = state.companions?.includes('kaya') ? 0.82 : 1.0;

  // Cross-Anatolia expeditions feel genuinely substantial both in-game and in real time!
  const isLongCross =
    (fromRegionId === 'ic_bozkir' && (toRegionId === 'kuzey_sinir' || toRegionId === 'kostantiniye')) ||
    ((fromRegionId === 'kuzey_sinir' || fromRegionId === 'kostantiniye') && toRegionId === 'ic_bozkir') ||
    (fromRegionId === 'bati_uc' && toRegionId === 'kostantiniye') ||
    (fromRegionId === 'kostantiniye' && toRegionId === 'bati_uc');
  const basePhases = isLongCross ? 6 : 4; // 1 full day (4 vakit) adjacent, 1.5 days (6 vakit) across Anatolia
  const weatherExtra = w.travelDays > 1 ? 2 : 0; // +2 vakit in snow/blizzard
  const phases = basePhases + weatherExtra;

  // Real-time march animation: ~3.8s (adjacent clear) up to ~6.4s (long winter march)
  const baseMs = isLongCross ? 4900 : 3800;
  const durationMs = Math.round((baseMs / w.marchSpeedMult) * t.travelDelayMult * ahirSpeed * kayaSpeed);

  const daysText =
    phases === 4
      ? '1 Gün (4 Vakit)'
      : phases === 6
        ? '1.5 Gün (6 Vakit)'
        : `${phases / 4} Gün (${phases} Vakit)`;
  const label = weatherExtra > 0 ? `${daysText} • ${w.name}` : daysText;
  return { phases, durationMs, label };
}

export function getCargoWeightAndCap(state: GameState): { used: number; cap: number } {
  const tradeWeight = Object.values(state.cargo).reduce((a, b) => a + b * 2, 0);
  const resWeight = Math.ceil(state.azik * 0.25 + state.demir * 0.5 + state.kereste * 0.4);
  const invWeight = state.inventory.reduce((acc, it) => acc + (it.weight || 2), 0);
  const mountBonus =
    state.equipped.mount?.id === 'rahvan_kulliyat'
      ? 25
      : state.equipped.mount
        ? 15
        : 0;
  const cap = 28 + state.soldiers.length * 5 + mountBonus;
  return { used: tradeWeight + resWeight + invWeight, cap };
}

export function spawnRegionWarbands(
  nodes: GameState['nodes'],
  regionId: RegionId,
  existing: RoamingEntity[],
  rank: RankId = 'adsiz_alp',
  playerPower = 60,
  tribes?: GameState['tribes'],
  buildings?: GameState['buildings'],
  worldFactions?: GameState['worldFactions']
): RoamingEntity[] {
  const regionNodes = nodes.filter((n) => n.regionId === regionId);
  if (regionNodes.length < 2) return existing;

  const list = [...existing];
  const patrolsHere = list.filter((r) => r.regionId === regionId && r.kind === 'patrol' && r.faction !== 'ally');
  const allyPatrolsHere = list.filter((r) => r.regionId === regionId && r.kind === 'patrol' && r.faction === 'ally');
  const caravansHere = list.filter((r) => r.regionId === regionId && r.kind === 'caravan');
  const rIdx = getRankIndex(rank);

  const warbandTemplates: Record<RegionId, { names: string[]; minP: number; maxP: number }> = {
    bati_uc: {
      names: [
        'Kızıl Dere Çapulcuları',
        'Orman Haydutları',
        'Sınır Yağmacıları',
        'Çamlıbel Eşkıyaları',
        'Bozdağ Çetesi',
        'Kaçak Harami Kolu',
      ],
      minP: 28,
      maxP: 62,
    },
    ic_bozkir: {
      names: [
        'Sarpkaya Haramileri',
        'Kervan Basan Çete',
        'Demir Yolu Eşkıyası',
        'Bozkır Akıncı Çetesi',
        'Karadağ Yağmacıları',
        'Kervansaray Haydutları',
      ],
      minP: 62,
      maxP: 118,
    },
    kuzey_sinir: {
      names: [
        'Tekfur Keşif Müfrezesi',
        'İznik Süvari Kolu',
        'Kuzey Akıncı Haydutları',
        'Bizans Sınır Devriyesi',
        'Moğol Öncü Müfrezesi',
        'Hisar Kolcusu',
      ],
      minP: 112,
      maxP: 190,
    },
    kostantiniye: {
      names: [
        'İmparatorluk Katafrakt Alayı',
        'Vareg Baltacı Müfrezesi',
        'Ceneviz Zırhlı Devriyesi',
        'Boğaz Muhafız Birliği',
        'Theodosius Sur Kolcusu',
      ],
      minP: 1350,
      maxP: 2150,
    },
  };

  // Rank-scaled Elite Challengers so higher-ranked Beys & Sultans ALWAYS face worthy, thrilling armies!
  const eliteByRank: { names: string[]; minP: number; maxP: number }[] = [
    { names: ['Kızıl Dere Öncüleri', 'Çamlıbel Çetesi'], minP: 46, maxP: 74 },
    { names: ['Tekfur Sınır Müfrezesi', 'Zırhlı Harami Kolu'], minP: 72, maxP: 112 },
    { names: ['Tekfur Öncü Alayı', 'Kervan Avcıları'], minP: 105, maxP: 158 },
    { names: ['Zırhlı Tekfur Alayı', 'Rakip Sancak Akıncıları'], minP: 168, maxP: 248 },
    { names: ['Bizans Katafrakt Birliği', 'Moğol Noyan Öncüleri'], minP: 248, maxP: 350 },
    { names: ['İmparatorluk Katafrakt Ordusu', 'Büyük Moğol Tümeni', 'İsyancı Uç Beyi Alayı'], minP: 340, maxP: 470 },
  ];

  const tmpl = warbandTemplates[regionId];
  const eliteTmpl = eliteByRank[Math.min(eliteByRank.length - 1, rIdx)];

  // Dynamic Enemy Density: scales directly with enemy vs. friendly settlements in this region!
  // More enemy settlements => denser patrols & more elites; conquering strongholds visibly pacifies the region.
  const enemyNodes = regionNodes.filter((n) => n.controlledBy === 'enemy');
  const friendlyNodes = regionNodes.filter((n) => n.controlledBy === 'player' || n.controlledBy === 'neutral');
  const enemyNodeCount = enemyNodes.length;
  const friendlyNodeCount = friendlyNodes.length;

  const targetPatrols =
    enemyNodeCount === 0
      ? Math.max(1, 2 - Math.floor(friendlyNodeCount / 5))
      : Math.max(2, Math.min(8, Math.round(2 + enemyNodeCount * 1.9 - friendlyNodeCount * 0.42)));
  const targetElites =
    enemyNodeCount === 0
      ? 0
      : enemyNodeCount >= 3
        ? rIdx >= 1
          ? 3
          : 2
        : enemyNodeCount >= 2
          ? rIdx >= 1
            ? 2
            : 1
          : 1;

  // Trim excess patrols when enemy settlements have been conquered so map density drops dynamically!
  if (patrolsHere.length > targetPatrols) {
    let toRemove = patrolsHere.length - targetPatrols;
    const removable = [...patrolsHere].sort((a, b) => Number(!!b.isElite) - Number(!!a.isElite));
    const dropIds = new Set<string>();
    for (const p of removable) {
      if (toRemove <= 0) break;
      dropIds.add(p.id);
      toRemove--;
    }
    for (let i = list.length - 1; i >= 0; i--) {
      if (dropIds.has(list[i].id)) list.splice(i, 1);
    }
  }

  const remainingPatrolsHere = list.filter(
    (r) => r.regionId === regionId && r.kind === 'patrol' && r.faction !== 'ally'
  );
  const eliteCount = remainingPatrolsHere.filter((p) => p.isElite).length;
  let needed = Math.max(0, targetPatrols - remainingPatrolsHere.length);
  let elitesNeeded = Math.max(0, targetElites - eliteCount);

  while (needed > 0) {
    // Prefer originating enemy patrols near enemy-held strongholds when enemy settlements exist
    const originPool = enemyNodes.length > 0 && Math.random() < 0.72 ? enemyNodes : regionNodes;
    const a = originPool[Math.floor(Math.random() * originPool.length)];
    const others = regionNodes.filter((n) => n.id !== a.id);
    const b = others[Math.floor(Math.random() * others.length)];
    const makeElite = elitesNeeded > 0;
    if (makeElite) elitesNeeded--;

    const src = makeElite ? eliteTmpl : tmpl;
    // High Regional Base + Low Scaling Slope (0.08..0.24):
    // Early-region bands stay weak as the player ascends so progression feels genuinely rewarding!
    const excessPow = Math.max(0, playerPower - 80);
    const regionBand =
      regionId === 'bati_uc'
        ? {
            normBase: 34 + Math.random() * 22,
            normSlope: 0.07 + Math.random() * 0.03,
            eliteBase: 62 + Math.random() * 26,
            eliteSlope: 0.1 + Math.random() * 0.03,
          }
        : regionId === 'ic_bozkir'
          ? {
              normBase: 210 + Math.random() * 85,
              normSlope: 0.14 + Math.random() * 0.03,
              eliteBase: 330 + Math.random() * 100,
              eliteSlope: 0.17 + Math.random() * 0.03,
            }
          : regionId === 'kostantiniye'
            ? {
                normBase: 1450 + Math.random() * 260,
                normSlope: 0.16 + Math.random() * 0.03,
                eliteBase: 1950 + Math.random() * 300,
                eliteSlope: 0.18 + Math.random() * 0.03,
              }
            : {
                normBase: 680 + Math.random() * 180,
                normSlope: 0.19 + Math.random() * 0.03,
                eliteBase: 960 + Math.random() * 220,
                eliteSlope: 0.21 + Math.random() * 0.03,
              };

    const scoutMult = !makeElite && needed % 2 === 0 ? 0.86 : 1.0;
    const power = makeElite
      ? Math.round(regionBand.eliteBase + excessPow * regionBand.eliteSlope)
      : Math.max(28, Math.round((regionBand.normBase + excessPow * regionBand.normSlope) * scoutMult));

    list.push({
      id: `roam_pat_${regionId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      kind: 'patrol',
      regionId,
      name: src.names[Math.floor(Math.random() * src.names.length)],
      power,
      fromNodeId: a.id,
      toNodeId: b.id,
      progress: 0.08 + Math.random() * 0.84,
      speed: makeElite ? 0.011 + Math.random() * 0.004 : 0.0085 + Math.random() * 0.0055,
      isElite: makeElite,
    });
    needed--;
  }

  // Keep up to 2 passing neutral merchant caravans per region (carrying tradeable goods!)
  const neutralCaravansHere = caravansHere.filter((c) => c.faction !== 'enemy');
  const enemyCaravansHere = caravansHere.filter((c) => c.faction === 'enemy');
  const safeNodes = regionNodes.filter((n) => n.controlledBy !== 'enemy');
  const cargoPool: TradeGoodId[] = ['tuz', 'kurk', 'hali', 'baharat', 'demir_kulce'];
  let caravansNeeded = Math.max(0, 2 - neutralCaravansHere.length);
  while (caravansNeeded > 0 && safeNodes.length >= 2) {
    const a = safeNodes[Math.floor(Math.random() * safeNodes.length)];
    const others = safeNodes.filter((n) => n.id !== a.id);
    const b = others[Math.floor(Math.random() * others.length)];
    const names = ['İpek Kervanı', 'Tuz & Baharat Kervanı', 'Halı Tüccarları', 'Kervansaray Kolu'];
    list.push({
      id: `roam_car_${regionId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      kind: 'caravan',
      faction: 'neutral',
      regionId,
      name: names[Math.floor(Math.random() * names.length)],
      power: 25,
      fromNodeId: a.id,
      toNodeId: b.id,
      progress: 0.1 + Math.random() * 0.78,
      speed: 0.007 + Math.random() * 0.0035,
      cargoGoodId: cargoPool[Math.floor(Math.random() * cargoPool.length)],
    });
    caravansNeeded--;
  }

  // Spawn / Trim Enemy Supply Caravans dynamically based on enemy stronghold count!
  const targetEnemyCaravans = enemyNodeCount >= 2 ? 2 : enemyNodeCount === 1 ? 1 : 0;
  if (enemyCaravansHere.length > targetEnemyCaravans) {
    let dropEc = enemyCaravansHere.length - targetEnemyCaravans;
    const dropIds = new Set<string>();
    for (const ec of enemyCaravansHere) {
      if (dropEc <= 0) break;
      dropIds.add(ec.id);
      dropEc--;
    }
    for (let i = list.length - 1; i >= 0; i--) {
      if (dropIds.has(list[i].id)) list.splice(i, 1);
    }
  }
  const remainingEnemyCaravans = list.filter(
    (r) => r.regionId === regionId && r.kind === 'caravan' && r.faction === 'enemy'
  );
  let enemyCaravansNeeded = Math.max(0, targetEnemyCaravans - remainingEnemyCaravans.length);
  const enemyCaravanTemplates: Record<RegionId, { names: string[]; minP: number; maxP: number; goods: TradeGoodId[] }> = {
    bati_uc: {
      names: ['Tekfur İkmal Kervanı', 'Harami Ganimet Kolu', 'Sınır Cephane Kervanı'],
      minP: 38,
      maxP: 64,
      goods: ['demir_kulce', 'tuz', 'kurk'],
    },
    ic_bozkir: {
      names: ['Tekfur Zırh Kervanı', 'Sarpkaya İkmal Kolu', 'Bozkır Vergi Kervanı'],
      minP: 72,
      maxP: 118,
      goods: ['demir_kulce', 'baharat', 'hali'],
    },
    kuzey_sinir: {
      names: ['Bizans Cephane Kervanı', 'Moğol Erzak Kervanı', 'İznik Hazine Kervanı'],
      minP: 118,
      maxP: 180,
      goods: ['baharat', 'kurk', 'demir_kulce'],
    },
    kostantiniye: {
      names: ['İmparatorluk Hazine Kervanı', 'Ceneviz Zırh İkmal Kolu', 'Boğaz Cephane Konvoyu'],
      minP: 1300,
      maxP: 1850,
      goods: ['baharat', 'hali', 'demir_kulce'],
    },
  };
  const ecTmpl = enemyCaravanTemplates[regionId];
  while (enemyCaravansNeeded > 0 && enemyNodes.length >= 1) {
    const srcEnemy = enemyNodes[Math.floor(Math.random() * enemyNodes.length)];
    const otherEnemies = enemyNodes.filter((n) => n.id !== srcEnemy.id);
    const destPool = otherEnemies.length > 0 ? otherEnemies : regionNodes.filter((n) => n.id !== srcEnemy.id);
    const destNode = destPool[Math.floor(Math.random() * destPool.length)];
    const ecExcess = Math.max(0, playerPower - 80);
    const ecRegionCfg =
      regionId === 'bati_uc'
        ? { base: 44 + Math.random() * 22, slope: 0.09 }
        : regionId === 'ic_bozkir'
          ? { base: 240 + Math.random() * 80, slope: 0.15 }
          : regionId === 'kostantiniye'
            ? { base: 1420 + Math.random() * 260, slope: 0.17 }
            : { base: 720 + Math.random() * 200, slope: 0.2 };
    const ecPower = Math.round(ecRegionCfg.base + ecExcess * ecRegionCfg.slope);
    list.push({
      id: `roam_ecar_${regionId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      kind: 'caravan',
      faction: 'enemy',
      regionId,
      name: ecTmpl.names[Math.floor(Math.random() * ecTmpl.names.length)],
      power: ecPower,
      fromNodeId: srcEnemy.id,
      toNodeId: destNode.id,
      progress: 0.12 + Math.random() * 0.76,
      speed: 0.0068 + Math.random() * 0.003,
      supplyTargetNodeId: srcEnemy.id,
      cargoGoodId: ecTmpl.goods[Math.floor(Math.random() * ecTmpl.goods.length)],
    });
    enemyCaravansNeeded--;
  }

  // Spawn Friendly / Allied Patrols from Allied Tribes (relation >= 60) & Player Garrisoned Strongholds / Oba Kışla!
  const desiredAllies: { key: string; name: string; originNodeId: string; power: number; tribeId?: TribeId }[] = [];
  if (tribes) {
    (Object.keys(tribes) as TribeId[]).forEach((tid) => {
      const tr = tribes[tid];
      if (tr.regionId === regionId && tr.relation >= 60) {
        const scaledAllyPatrol = Math.max(
          Math.round(tr.allyBonusPower + rIdx * 14),
          Math.round(playerPower * (regionId === 'kuzey_sinir' ? 0.68 : regionId === 'ic_bozkir' ? 0.52 : 0.34))
        );
        desiredAllies.push({
          key: `tribe_${tid}`,
          name: `${tr.name.replace(' Obası', '')} Müttefik Devriyesi`,
          originNodeId: tr.nodeId,
          power: scaledAllyPatrol,
          tribeId: tid,
        });
      }
    });
  }
  const playerGarrisonNode = regionNodes.find(
    (n) =>
      n.controlledBy === 'player' &&
      ((n.id === 'player_oba' && ((buildings?.kisla || 0) >= 1 || rIdx >= 1)) ||
        (n.id !== 'player_oba' && (n.garrisonLevel || 0) >= 1))
  );
  if (playerGarrisonNode) {
    desiredAllies.push({
      key: `player_${playerGarrisonNode.id}`,
      name:
        playerGarrisonNode.id === 'player_oba'
          ? 'Sungur Sancak Devriyesi'
          : `${playerGarrisonNode.name} Garnizon Devriyesi`,
      originNodeId: playerGarrisonNode.id,
      power: Math.max(46, Math.round(playerPower * 0.65 + (playerGarrisonNode.garrisonLevel || 1) * 14)),
    });
  }
  if (regionId === 'ic_bozkir' && (worldFactions?.karaman?.relationWithPlayer ?? 0) >= 25) {
    const entryNode = regionNodes.find((n) => n.id === 'karahisar_sehri') || regionNodes[0];
    if (entryNode) {
      desiredAllies.push({
        key: 'faction_karaman',
        name: 'Karaman Müttefik Devriyesi',
        originNodeId: entryNode.id,
        power: Math.max(68, Math.round(playerPower * 0.72)),
      });
    }
  }
  // If at war with Germiyan (<= -30), an enemy Germiyan raider band can patrol İç Bozkır!
  if (
    regionId === 'ic_bozkir' &&
    (worldFactions?.germiyan?.relationWithPlayer ?? 0) <= -30 &&
    !list.some((r) => r.regionId === 'ic_bozkir' && r.name === 'Germiyan Akıncı Kolu')
  ) {
    const a = regionNodes[0];
    const b = regionNodes[regionNodes.length - 1];
    if (a && b && a.id !== b.id) {
      list.push({
        id: `roam_germiyan_${Date.now()}`,
        kind: 'patrol',
        faction: 'enemy',
        regionId: 'ic_bozkir',
        name: 'Germiyan Akıncı Kolu',
        power: Math.max(85, Math.round(playerPower * 1.02)),
        fromNodeId: a.id,
        toNodeId: b.id,
        progress: 0.25,
        speed: 0.01,
        isElite: true,
      });
    }
  }

  // Trim friendly patrols if their source ally/garrison no longer qualifies
  if (allyPatrolsHere.length > desiredAllies.length) {
    let dropAlly = allyPatrolsHere.length - desiredAllies.length;
    const dropIds = new Set<string>();
    for (const ap of allyPatrolsHere) {
      if (dropAlly <= 0) break;
      dropIds.add(ap.id);
      dropAlly--;
    }
    for (let i = list.length - 1; i >= 0; i--) {
      if (dropIds.has(list[i].id)) list.splice(i, 1);
    }
  }

  const remainingAllies = list.filter(
    (r) => r.regionId === regionId && r.kind === 'patrol' && r.faction === 'ally'
  );
  for (const spec of desiredAllies) {
    const alreadyExists = remainingAllies.some((a) => a.name === spec.name || (spec.tribeId && a.tribeId === spec.tribeId));
    if (!alreadyExists && remainingAllies.length < 2) {
      const others = regionNodes.filter((n) => n.id !== spec.originNodeId);
      const dest = others[Math.floor(Math.random() * others.length)] || regionNodes[0];
      const spawned: RoamingEntity = {
        id: `roam_ally_${regionId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'patrol',
        faction: 'ally',
        tribeId: spec.tribeId,
        regionId,
        name: spec.name,
        power: spec.power,
        fromNodeId: spec.originNodeId,
        toNodeId: dest.id,
        progress: 0.15 + Math.random() * 0.7,
        speed: 0.0095 + Math.random() * 0.003,
      };
      list.push(spawned);
      remainingAllies.push(spawned);
    }
  }

  return list;
}

export function createInitialState(difficulty: DifficultyId = 'normal'): GameState {
  const diffDef = DIFFICULTY_DEFS[difficulty] || DIFFICULTY_DEFS.normal;
  const starterSword = EQUIPMENT_CATALOG.find((e) => e.id === 'pasli_kilic') || null;
  const starterHelm = EQUIPMENT_CATALOG.find((e) => e.id === 'kurt_bork') || null;
  const initNodes = INITIAL_NODES.map((n) => ({ ...n, connections: [...n.connections] }));
  let initRoamers: RoamingEntity[] = [];
  initRoamers = spawnRegionWarbands(initNodes, 'bati_uc', initRoamers);
  initRoamers = spawnRegionWarbands(initNodes, 'ic_bozkir', initRoamers);
  initRoamers = spawnRegionWarbands(initNodes, 'kuzey_sinir', initRoamers);
  initRoamers = spawnRegionWarbands(initNodes, 'kostantiniye', initRoamers);

  return {
    started: false,
    difficulty,
    day: 1,
    season: 'ilkbahar',
    timeOfDay: 'sabah',
    weather: 'acik',
    playerName: 'Alptekin',
    rank: 'adsiz_alp',

    akce: 110 + diffDef.startAkceBonus,
    azik: 22,
    demir: 4,
    kereste: 8,
    moral: 82,
    nam: 5,

    cargo: { tuz: 0, kurk: 0, hali: 0, baharat: 0, demir_kulce: 0 },
    equipped: { weapon: starterSword ? { ...starterSword, upgradeLevel: 0 } : null, armor: null, helmet: starterHelm ? { ...starterHelm, upgradeLevel: 0 } : null, mount: null },
    inventory: [],
    consumables: { ...EMPTY_CONSUMABLES, merhem: 2, bileme: 1, kimiz: 1, sandik: 1 },
    battleBuffs: { atkBoost: false, startKpBonus: 0, merhemProtected: false },
    activeBookReading: null,
    lastCompletedBook: null,

    activeRegionId: 'bati_uc',
    currentNodeId: 'player_oba',
    previousNodeId: 'player_oba',
    playerMapPos: null,
    insideNodeId: null,
    nodes: initNodes,
    soldiers: [
      createSoldier('bey', 'Alptekin (Sen)', true),
      createCompanionSoldier('turgut'),
      createSoldier('kemankes', undefined, false, { fromOwnOba: true }),
    ],
    buildings: { otag: 0, kisla: 0, demirci: 0, ahir: 0, sifahane: 0, ambar: 0, sur: 0 },
    tribes: JSON.parse(JSON.stringify(INITIAL_TRIBES)),
    worldFactions: JSON.parse(JSON.stringify(INITIAL_WORLD_FACTIONS)),
    worldNews: [
      {
        id: 'wn_init_1',
        day: 1,
        icon: '🦅',
        headline: 'Anadolu Selçuklu zayıflarken sınır boyunda yeni beylikler yükseliyor!',
        detail: 'Germiyan ve Karaman büyürken Bizans Tekfurları kuzey surlarını tahkim ediyor.',
        tone: 'omen',
      },
    ],
    lastWorldSimDay: 1,
    triggeredMilestones: [],
    quests: INITIAL_QUESTS.map((q) => ({ ...q })),
    companions: ['turgut'],
    caravans: [],
    roamingEntities: initRoamers,
    activeRaid: null,
    tournamentsWon: 0,
    lastTournamentDay: 0,
    unlockedTactics: ['hucum'],
    pendingDivan: null,
    pendingDivanDeadlineDay: null,
    lastDivanDay: 0,
    activeDecree: null,
    beylikTraits: [],

    battlesWon: 0,
    roamingBattlesWon: 0,
    battlesLost: 0,
    totalFallen: 0,
    campaignWon: false,
    ucBeyiCeremonySeen: false,
    beylikCharter: null,
    kostantiniyePrep: {},
    kostantiniyeConquered: false,
    pendingFatihFinale: false,

    activeDialogue: {
      id: 'intro_briefing',
      title: 'Küllerdeki Sır — Bey Sungur’un Yarım Kalan Yemini',
      speakerName: 'Aksakallı Dede',
      speakerRole: 'Oba İhtiyarı',
      portrait: 'bilge',
      text:
        '"Dinle evlat... On yıl önce baban Bey Sungur’un otağı gece yarısı yakıldığında herkes bunu sıradan bir eşkıya baskını sandı. Oysa ben biliyorum: o gece babanın iki parçalı Uç Mührü ortadan kayboldu ve geçidi düşmana sınırın içinden biri açtı!\n\n' +
        'Küllenen ocaktan geriye şu kılıç, o geceden sağ çıkan kan kardeşin Demirkan ve bir kemankeş kaldı. Söğüt’teki Subaşı Hasan Bey yıllardır babanın ocağına ihanet edenlere dair mühim bir sırrı saklar — önce Söğüt’e yürü ve Hasan Bey’le yüz yüze görüş; gerçek hikâyen şimdi başlıyor!"',
      choices: [
        {
          id: 'start_adventure',
          label: 'O Gecenin Sırrını Çözeceğim! (Yola Çık)',
          hint: 'Demirkan ve kemankeşinle sancağını açıyorsun...',
          tone: 'quest',
          action: 'close',
        },
      ],
    },
    activeBattleNodeId: null,
    activeSkirmish: null,
    lastBattleResult: null,
    pendingUcBeyiFinale: null,
    lastAutoClaimedQuest: null,
    logs: [
      {
        id: 'log_0',
        day: 1,
        text: 'Batı Uç Boyunda 3 yiğitle sancağını açtın! Haritada gezen düşmanları avla veya Söğüt Şehrine git.',
        kind: 'info',
      },
    ],

    knownMarketPrices: {},
    completedTradeContracts: {},
    muted: false,
    pipMode: false,
  };
}

export function saveGame(state: GameState) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

/** Seamlessly merges 4th Region (Kostantiniye) nodes & finale quests into existing saves without touching any existing progress! */
export function ensureKostantiniyeContent(state: GameState): GameState {
  const existingNodeIds = new Set((state.nodes || []).map((n) => n.id));
  const missingNodes = INITIAL_NODES.filter((n) => !existingNodeIds.has(n.id)).map((n) => ({
    ...n,
    connections: [...n.connections],
  }));
  const existingQuestIds = new Set((state.quests || []).map((q) => q.id));
  const missingQuests = INITIAL_QUESTS.filter((q) => !existingQuestIds.has(q.id)).map((q) => ({
    ...q,
  }));

  let next = state;
  if (missingNodes.length > 0 || missingQuests.length > 0 || !state.kostantiniyePrep) {
    next = {
      ...state,
      nodes: missingNodes.length > 0 ? [...state.nodes, ...missingNodes] : state.nodes,
      quests: missingQuests.length > 0 ? [...state.quests, ...missingQuests] : state.quests,
      kostantiniyePrep: state.kostantiniyePrep || {},
    };
  }
  return next;
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = ensureKostantiniyeContent(JSON.parse(raw) as GameState);
    if (!parsed || !Array.isArray(parsed.nodes) || !parsed.activeRegionId) return null;
    if (!parsed.weather) parsed.weather = rollWeatherForSeason(parsed.season || 'ilkbahar');
    // Harmonize existing roaming enemy patrols to the High-Base + Low-Slope 4-region bands
    if (Array.isArray(parsed.roamingEntities) && parsed.roamingEntities.length > 0) {
      const pPow = computeQuickSquadPower(parsed);
      const excess = Math.max(0, pPow - 80);
      parsed.roamingEntities = parsed.roamingEntities.map((re) => {
        if (re.faction === 'ally' || (re.kind === 'caravan' && re.faction !== 'enemy')) return re;
        const band =
          re.regionId === 'bati_uc'
            ? re.isElite
              ? { min: Math.round(60 + excess * 0.09), max: Math.round(92 + excess * 0.13) }
              : { min: Math.round(32 + excess * 0.06), max: Math.round(62 + excess * 0.11) }
            : re.regionId === 'ic_bozkir'
              ? re.isElite
                ? { min: Math.round(320 + excess * 0.16), max: Math.round(440 + excess * 0.2) }
                : { min: Math.round(200 + excess * 0.13), max: Math.round(310 + excess * 0.17) }
              : re.regionId === 'kostantiniye'
                ? re.isElite
                  ? { min: Math.round(1850 + excess * 0.16), max: Math.round(2350 + excess * 0.21) }
                  : { min: Math.round(1350 + excess * 0.14), max: Math.round(1800 + excess * 0.19) }
                : re.isElite
                  ? { min: Math.round(940 + excess * 0.2), max: Math.round(1200 + excess * 0.24) }
                  : { min: Math.round(660 + excess * 0.18), max: Math.round(880 + excess * 0.22) };
        if (re.power < band.min || re.power > band.max) {
          return { ...re, power: Math.max(band.min, Math.min(band.max, re.power)) };
        }
        return re;
      });
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

export function isQuestUnlocked(state: GameState, q: Quest): boolean {
  if (q.failed) return false;
  if (q.accepted || q.claimed) return true;
  if (q.unlockAfterQuestId) {
    const req = state.quests.find((x) => x.id === q.unlockAfterQuestId);
    if (req && !req.claimed && !req.failed) return false;
  }
  if (q.minNam && state.nam < q.minNam) return false;
  if (q.minBattlesWon && state.battlesWon < q.minBattlesWon) return false;
  if (q.minRank && !hasReachedRank(state.rank, q.minRank)) return false;
  return true;
}

const MAX_TOTAL_OBA_LEVELS = (Object.keys(BUILDINGS) as BuildingId[]).reduce(
  (sum, bid) => sum + BUILDINGS[bid].maxLevel,
  0
);

/**
 * Captures the player's baseline when a quest is accepted/unlocked so prior progress
 * is NEVER pre-counted! (Exception: if all relevant structures/caravans/companions/strongholds
 * are ALREADY completed/maxed before accepting, returns `preCompleted: true`.)
 */
function captureQuestBaseline(
  state: GameState,
  q: Quest
): { startValue?: number; secondaryStartValue?: number; preCompleted?: boolean; adjustedTarget?: number } {
  if (q.kind === 'win_tournament') {
    return { startValue: state.tournamentsWon || 0 };
  }
  if (q.kind === 'win_battles') {
    return { startValue: state.battlesWon || 0 };
  }
  if (q.kind === 'hunt_roaming') {
    return { startValue: state.roamingBattlesWon || 0 };
  }
  if (q.kind === 'build_oba') {
    if (q.targetBuildingId) {
      const curLv = state.buildings[q.targetBuildingId] || 0;
      const maxLv = BUILDINGS[q.targetBuildingId].maxLevel;
      if (curLv >= maxLv) {
        return { startValue: curLv, preCompleted: true };
      }
      return {
        startValue: curLv,
        adjustedTarget: Math.min(q.targetCount, maxLv - curLv),
      };
    }
    const curTotal = getTotalObaLevel(state);
    if (curTotal >= MAX_TOTAL_OBA_LEVELS) {
      return { startValue: curTotal, preCompleted: true };
    }
    return {
      startValue: curTotal,
      adjustedTarget: Math.min(q.targetCount, MAX_TOTAL_OBA_LEVELS - curTotal),
    };
  }
  if (q.kind === 'launch_caravan') {
    const curCaravans = (state.caravans || []).length;
    if (curCaravans >= getMaxCaravans(state) && getMaxCaravans(state) > 0) {
      return { startValue: curCaravans, preCompleted: true };
    }
    return { startValue: curCaravans };
  }
  if (q.kind === 'conquer_count') {
    const totalEnemyCapable = state.nodes.filter(
      (n) => n.type === 'bandit' || n.type === 'fortress' || n.type === 'mongol'
    ).length;
    const curConquered = getConqueredStrongholdsCount(state);
    if (curConquered >= totalEnemyCapable) {
      return { startValue: curConquered, preCompleted: true };
    }
    return {
      startValue: curConquered,
      adjustedTarget: Math.min(q.targetCount, totalEnemyCapable - curConquered),
    };
  }
  if (q.kind === 'recruit_companion') {
    const owned = (state.companions || ['turgut']).length;
    const totalComps = Object.keys(COMPANIONS).length;
    if (q.id === 'main_3b_companions') {
      // 2-stage story quest: Stage 1 recruit 1 new companion (auto-passed if all 5 already owned), Stage 2 win 1 battle!
      if (owned >= totalComps) {
        return { startValue: owned, secondaryStartValue: state.battlesWon || 0 };
      }
      return { startValue: owned };
    }
    if (owned >= totalComps) {
      return { startValue: owned, preCompleted: true };
    }
    return { startValue: owned };
  }
  return {};
}

export function getActiveMainQuest(state: GameState): Quest | null {
  return (
    state.quests.find((q) => q.category === 'main' && !q.claimed && isQuestUnlocked(state, q)) ||
    null
  );
}

export function getDailyActionUsage(state: GameState): {
  hunt: number;
  maxHunt: number;
  train: number;
  maxTrain: number;
  bilgeHeal: number;
  maxBilgeHeal: number;
} {
  const sameDay = state.dailyActionCounts?.day === state.day;
  const maxHunt = state.companions?.includes('kaya') ? 2 : 1;
  return {
    hunt: sameDay ? state.dailyActionCounts?.hunt || 0 : 0,
    maxHunt,
    train: sameDay ? state.dailyActionCounts?.train || 0 : 0,
    maxTrain: 1,
    bilgeHeal: sameDay ? state.dailyActionCounts?.bilgeHeal || 0 : 0,
    maxBilgeHeal: 1,
  };
}

function incrementDailyAction(
  state: GameState,
  field: 'hunt' | 'train' | 'bilgeHeal'
): NonNullable<GameState['dailyActionCounts']> {
  const cur =
    state.dailyActionCounts?.day === state.day
      ? { ...state.dailyActionCounts }
      : { day: state.day, hunt: 0, train: 0, bilgeHeal: 0 };
  cur[field] = (cur[field] || 0) + 1;
  return cur;
}

export function getSquadCap(state: GameState): number {
  const rankDef = RANKS.find((r) => r.id === state.rank) || RANKS[0];
  const otagBonus =
    state.buildings.otag === 1 ? 2 : state.buildings.otag === 2 ? 4 : state.buildings.otag >= 3 ? 7 : 0;
  const kislaLv = state.buildings.kisla || 0;
  const kislaBonus = kislaLv === 1 ? 3 : kislaLv === 2 ? 6 : kislaLv >= 3 ? 10 : 0;
  return rankDef.baseCap + otagBonus + kislaBonus;
}

/**
 * Returns the probability (0..100%) of a ranked unit being available to recruit,
 * boosted significantly by the Oba Kışlası level! Basic 'acemi' is always 100%.
 */
export function getRankedRecruitChance(
  state: GameState,
  role: SoldierRole,
  isOwnOba: boolean
): number {
  if (role === 'acemi') return 100;
  const kislaLv = state.buildings.kisla || 0;
  const isMidTier = role === 'alp' || role === 'kemankes';
  if (isOwnOba) {
    if (isMidTier) {
      return kislaLv === 0 ? 40 : kislaLv === 1 ? 75 : kislaLv === 2 ? 95 : 100;
    }
    return kislaLv === 0 ? 20 : kislaLv === 1 ? 45 : kislaLv === 2 ? 75 : 95;
  }
  // Other cities / tribes also get a milder reputation boost from your Kışla training standards
  if (isMidTier) {
    return Math.min(95, 35 + kislaLv * 18);
  }
  return Math.min(85, 18 + kislaLv * 18);
}

/** Deterministic daily availability roll per settlement + role so UI never flickers within the same day! */
export function isRankedRecruitAvailableToday(
  state: GameState,
  nodeId: string,
  role: SoldierRole
): boolean {
  if (role === 'acemi') return true;
  const node = state.nodes.find((n) => n.id === nodeId);
  const isOwnOba = node?.id === 'player_oba' || node?.type === 'oba';
  const chance = getRankedRecruitChance(state, role, isOwnOba);
  if (chance >= 100) return true;

  const seedStr = `${state.day}_${nodeId}_${role}_${state.buildings.kisla || 0}`;
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const roll = (Math.abs(h) % 100);
  return roll < chance;
}

/** Max trade caravans allowed by current Rank (Oba Beyi: 2, Sancak Beyi: 3, Uç Beyi / Sultan: 4) */
export function getMaxCaravans(state: GameState): number {
  if (!hasReachedRank(state.rank, 'akinci_beyi')) return 0;
  if (hasReachedRank(state.rank, 'uc_beyi')) return 4;
  if (hasReachedRank(state.rank, 'sancak_beyi')) return 3;
  return 2;
}

export function getNextCaravanSpec(currentCount: number): CaravanTierSpec | null {
  return CARAVAN_TIERS[currentCount] || null;
}

/** Tribe trade pact daily income scales with your Rank and conquered strongholds so late-game pacts stay meaningful! */
export function getTribeTradePactIncome(
  state: GameState,
  tribeId: TribeId
): { akce: number; demir: number; azik: number } {
  const rankIdx = getRankIndex(state.rank);
  const conquered = getConqueredStrongholdsCount(state);
  const scale = 1 + rankIdx * 0.35 + Math.min(6, conquered) * 0.15;
  const baseAkce = tribeId === 'bozok' ? 10 : 6;
  return {
    akce: Math.round(baseAkce * scale),
    demir: tribeId === 'kizilkaya' ? 1 : 0,
    azik: tribeId === 'yaylaci' ? 4 : 0,
  };
}

export function getDailyUpkeep(state: GameState): {
  akce: number;
  azik: number;
  kereste: number;
  troopAkce: number;
  garrisonAkce: number;
} {
  const troopAkce = state.soldiers.reduce((acc, s) => acc + getSoldierEffectiveUpkeep(s), 0);
  // Light daily upkeep for garrison buildings + half-pay for stationed garrison defenders
  let garrisonAkce = 0;
  for (const n of state.nodes) {
    if (n.controlledBy === 'player' && n.id !== 'player_oba') {
      if (n.garrisonLevel && n.garrisonLevel > 0) {
        const gSpec = GARRISON_SPECS[n.garrisonLevel - 1];
        if (gSpec) garrisonAkce += gSpec.dailyUpkeep;
      }
      for (const gs of n.garrisonSoldiers || []) {
        garrisonAkce += Math.max(1, Math.round(getSoldierEffectiveUpkeep(gs) * 0.5));
      }
    }
  }
  const akce = troopAkce + garrisonAkce;
  const seasonMult = SEASON_INFO[state.season].foodMult;
  const weatherMult = WEATHER_INFO[state.weather || 'acik'].foodMult;
  const ahirDiscount = state.buildings.ahir >= 3 ? 0.65 : state.buildings.ahir === 2 ? 0.8 : 1.0;
  const ambarWinterShield = state.season === 'kis' && state.buildings.ambar >= 3 ? 0.78 : 1.0;
  const decreeFoodMult = state.activeDecree?.id === 'seferberlik' ? 1.2 : 1.0;
  const rawFood = Math.max(
    1,
    state.soldiers.length *
      1.05 *
      seasonMult *
      (0.7 + weatherMult * 0.3) *
      ahirDiscount *
      ambarWinterShield *
      decreeFoodMult
  );
  const kereste = state.season === 'kis' || state.weather === 'tipi' ? 1 : 0;
  return { akce, azik: Math.ceil(rawFood), kereste, troopAkce, garrisonAkce };
}

export function getDailyPassiveIncome(state: GameState): {
  akce: number;
  azik: number;
  demir: number;
  kereste: number;
  nam: number;
} {
  let akce = getRankDef(state.rank).dailyTributeAkce;
  let azik = 0;
  let demir = 0;
  let kereste = 0;
  let nam = 0;

  if (state.buildings.otag === 1) nam += 1;
  else if (state.buildings.otag === 2) nam += 2;
  else if (state.buildings.otag >= 3) nam += 4;

  if (state.buildings.ambar === 1) azik += 4;
  else if (state.buildings.ambar === 2) {
    azik += 9;
    kereste += 1;
  } else if (state.buildings.ambar >= 3) {
    azik += 16;
    kereste += 1;
  }

  if (state.buildings.sur === 1) akce += 6;
  else if (state.buildings.sur === 2) akce += 14;
  else if (state.buildings.sur >= 3) akce += 26;

  for (const n of state.nodes) {
    if (n.controlledBy === 'player') {
      const govTaxMult = n.governorId === 'yunus' ? 1.35 : 1.0;
      if (n.dailyIncome) {
        akce += Math.round((n.dailyIncome.akce || 0) * govTaxMult);
        azik += n.dailyIncome.azik || 0;
        demir += n.dailyIncome.demir || 0;
        kereste += n.dailyIncome.kereste || 0;
      }
      if (n.garrisonLevel && n.garrisonLevel > 0) {
        const gSpec = GARRISON_SPECS[n.garrisonLevel - 1];
        if (gSpec) akce += Math.round(gSpec.dailyTax * govTaxMult);
      }
    }
  }

  (['bozok', 'kizilkaya', 'yaylaci'] as TribeId[]).forEach((tid) => {
    if (state.tribes[tid]?.tradePact) {
      const inc = getTribeTradePactIncome(state, tid);
      akce += inc.akce;
      demir += inc.demir;
      azik += inc.azik;
    }
  });

  // Own Trade Caravans income (boosted by Tüccar Yunus, Kervan Koruma Decree, Kervan İttifakı Trait & Germiyan!)
  const factionFx = getWorldFactionEffects(state);
  const yunusMult = state.companions?.includes('yunus') ? 1.25 : 1.0;
  const caravanDecreeMult = state.activeDecree?.id === 'kervan_koruma' ? 1.3 : 1.0;
  const caravanTraitMult = state.beylikTraits?.includes('kervan_ittifaki') ? 1.25 : 1.0;
  for (const cv of state.caravans || []) {
    if (cv.active) {
      akce += Math.round(
        cv.dailyAkce * yunusMult * caravanDecreeMult * caravanTraitMult * factionFx.germiyanCaravanMult
      );
      azik += cv.dailyAzik;
    }
  }

  // Great Powers passive contributions (Selçuklu legitimacy tribute, Germiyan iron supply)
  akce += factionFx.selcukluDailyAkce;
  demir += factionFx.germiyanDailyDemir;

  // İmar & Tahkimat Fermanı daily timber & iron supply!
  if (state.activeDecree?.id === 'demir_seferi') {
    demir += 2;
    kereste += 2;
  }

  // Dirlik (Morale), Decrees, Traits & Beylik Charter significantly affect tax & economic productivity!
  const dirlikFx = getDirlikEffects(state.moral);
  const charterIncomeMult = state.beylikCharter === 'ticaret' ? 1.25 : 1.0;
  const taxDecreeMult = state.activeDecree?.id === 'halk_adaleti' ? 0.75 : 1.0;
  const taxTraitMult = state.beylikTraits?.includes('adalet_ocagi') ? 1.15 : 1.0;
  akce = Math.round(akce * dirlikFx.incomeMult * charterIncomeMult * taxDecreeMult * taxTraitMult);

  if (state.beylikCharter === 'adalet') {
    nam += 2;
  }

  return { akce, azik, demir, kereste, nam };
}

export function getConqueredStrongholdsCount(state: GameState): number {
  return state.nodes.filter((n) => n.controlledBy === 'player' && n.id !== 'player_oba').length;
}

/**
 * Alliance Balance (Optional, never quest-locked, but going solo in late game brings real geopolitical weight!)
 */
export function getAlliancePressureInfo(
  state: GameState,
  targetNode?: { id: string; type: string; isBoss?: boolean; regionId: RegionId } | null
): {
  allyCount: number;
  soloLatePenalty: boolean;
  enemyPowerMult: number;
  warningText: string | null;
} {
  const allyCount = Object.values(state.tribes).filter((t) => t.relation >= 60).length;
  const isMajorLateTarget =
    !!targetNode &&
    (targetNode.type === 'fortress' ||
      targetNode.type === 'mongol' ||
      targetNode.isBoss ||
      targetNode.regionId === 'kuzey_sinir' ||
      targetNode.regionId === 'kostantiniye');
  const soloLatePenalty = allyCount === 0 && isMajorLateTarget;
  return {
    allyCount,
    soloLatePenalty,
    enemyPowerMult: soloLatePenalty ? 1.18 : 1.0,
    warningText: soloLatePenalty
      ? '⚠️ YALNIZ SEFER: Müttefik oban olmadığı için düşman çevre kalelerden takviye çekti (+%18 Düşman Gücü)! İttifak zorunlu değildir ama komşu obalarla birlik olmak büyük kuşatmaları ciddi ölçüde kolaylaştırır.'
      : null,
  };
}

export function meetsRankRequirements(state: GameState, rankDef: RankDef): boolean {
  if (state.nam < rankDef.minNam) return false;
  if (rankDef.minAkce && state.akce < rankDef.minAkce) return false;
  if (rankDef.minObaLevels && getTotalObaLevel(state) < rankDef.minObaLevels) return false;
  if (rankDef.minBattles && state.battlesWon < rankDef.minBattles) return false;
  if (rankDef.minStrongholds && getConqueredStrongholdsCount(state) < rankDef.minStrongholds) return false;
  return true;
}

export function getTotalObaLevel(state: GameState): number {
  return Object.values(state.buildings).reduce((a, b) => a + b, 0);
}

export function getObaStageName(state: GameState): string {
  const total = getTotalObaLevel(state);
  if (state.rank === 'sultan' && total >= 4) return 'Anadolu Saltanat Sarayı';
  if (state.buildings.sur >= 3) return 'Uç Beyliği Hisarı';
  if (state.buildings.sur >= 2 || total >= 8) return 'Taş Kale & Oba';
  if (total >= 3) return 'Sancaklı Türkmen Obası';
  if (total >= 1) return 'Küçük Sınır Obası';
  return 'Senin Oban';
}

export function getRelationLabel(rel: number): { label: string; color: string } {
  if (rel >= 60) return { label: 'Müttefik', color: '#34d399' };
  if (rel >= 25) return { label: 'Dost', color: '#60a5fa' };
  if (rel >= -15) return { label: 'Mesafeli', color: '#d1d5db' };
  return { label: 'Düşman', color: '#f87171' };
}

export function addLog(state: GameState, text: string, kind: LogEntry['kind'] = 'info'): LogEntry[] {
  const entry: LogEntry = {
    id: `l_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    day: state.day,
    text,
    kind,
  };
  return [entry, ...state.logs].slice(0, 30);
}

export function syncRankAndQuests(state: GameState): GameState {
  let next = { ...state };

  // Rank check — Real multi-milestone Ascension (Nam + Battles + Oba/Strongholds) so progression feels earned!
  let newRank: RankId = state.rank;
  for (const r of RANKS) {
    if (meetsRankRequirements(next, r) && getRankIndex(r.id) > getRankIndex(newRank)) {
      newRank = r.id;
    }
  }
  const prevIdx = getRankIndex(state.rank);
  const nextIdx = getRankIndex(newRank);
  if (nextIdx > prevIdx) {
    const tiersGained = nextIdx - prevIdx;
    const rDef = getRankDef(newRank);
    next.rank = newRank;
    next.moral = Math.min(100, next.moral + 12);
    // If ascending directly to Uç Beyi, trigger the grand Uç Beyi Finale ceremony instead of generic modal!
    if (newRank === 'uc_beyi' && !next.ucBeyiCeremonySeen) {
      next.pendingUcBeyiFinale = { reason: 'rank' };
    } else {
      next.pendingRankUp = { fromRank: state.rank, toRank: newRank };
    }
    // Permanent personal growth for your Hero on every promotion!
    next.soldiers = next.soldiers.map((s) =>
      s.isHero
        ? {
            ...s,
            maxHp: s.maxHp + 14 * tiersGained,
            hp: s.maxHp + 14 * tiersGained,
            atk: s.atk + 3 * tiersGained,
            def: s.def + 2 * tiersGained,
            woundedDays: 0,
          }
        : s
    );
    next.logs = addLog(
      next,
      `${rDef.icon} RÜTBE YÜKSELİŞİ: Artık ${rDef.title} oldun! (+${rDef.powerBonusPct}% Ordu Gücü, +${rDef.dailyTributeAkce} Akçe/gün dirlik)`,
      'good'
    );
  }

  // Update Oba name dynamically
  const obaName = getObaStageName(next);
  next.nodes = next.nodes.map((n) => (n.id === 'player_oba' ? { ...n, name: obaName } : n));

  const totalBuildings = getTotalObaLevel(next);
  const allyCount = Object.values(next.tribes).filter((t) => t.relation >= 60).length;

  next.quests = next.quests.map((q) => {
    if (q.failed) return q;
    // Auto-unlock and accept Main Story chapters as previous chapters are completed!
    let accepted = q.accepted;
    let startValue = q.startValue;
    let secondaryStartValue = q.secondaryStartValue;
    let targetCount = q.targetCount;
    let shortObjective = q.shortObjective;
    let preCompleted = false;

    if (q.category === 'main' && !accepted && !q.claimed && isQuestUnlocked(next, q)) {
      accepted = true;
      const base = captureQuestBaseline(next, q);
      if (base.startValue !== undefined) startValue = base.startValue;
      if (base.secondaryStartValue !== undefined) secondaryStartValue = base.secondaryStartValue;
      if (base.adjustedTarget !== undefined) targetCount = base.adjustedTarget;
      if (base.preCompleted) preCompleted = true;
    }

    // Safety migration for already-accepted quests from older saves missing a baseline
    if (
      accepted &&
      !q.completed &&
      !q.claimed &&
      startValue === undefined &&
      (q.kind === 'win_tournament' ||
        q.kind === 'win_battles' ||
        q.kind === 'hunt_roaming' ||
        q.kind === 'build_oba' ||
        q.kind === 'launch_caravan' ||
        q.kind === 'conquer_count' ||
        q.kind === 'recruit_companion')
    ) {
      const base = captureQuestBaseline(next, q);
      if (base.startValue !== undefined) startValue = base.startValue;
      if (base.secondaryStartValue !== undefined) secondaryStartValue = base.secondaryStartValue;
      if (base.adjustedTarget !== undefined) targetCount = base.adjustedTarget;
      if (base.preCompleted) preCompleted = true;
    }

    if (!accepted || q.completed) {
      return accepted !== q.accepted ||
        startValue !== q.startValue ||
        secondaryStartValue !== q.secondaryStartValue ||
        targetCount !== q.targetCount
        ? { ...q, accepted, startValue, secondaryStartValue, targetCount }
        : q;
    }

    let progress = q.progress;
    if (preCompleted) {
      progress = targetCount;
    } else if (q.kind === 'capture_node' && q.targetNodeId) {
      const target = next.nodes.find((n) => n.id === q.targetNodeId);
      progress = target?.controlledBy === 'player' ? 1 : 0;
    } else if (q.kind === 'build_oba') {
      const base = startValue ?? 0;
      if (q.targetBuildingId) {
        const curLv = next.buildings[q.targetBuildingId] || 0;
        const maxLv = BUILDINGS[q.targetBuildingId].maxLevel;
        progress = curLv >= maxLv ? targetCount : Math.min(targetCount, Math.max(0, curLv - base));
      } else {
        progress =
          totalBuildings >= MAX_TOTAL_OBA_LEVELS
            ? targetCount
            : Math.min(targetCount, Math.max(0, totalBuildings - base));
      }
    } else if (q.kind === 'hunt_roaming') {
      const base = startValue || 0;
      progress = Math.min(targetCount, Math.max(0, (next.roamingBattlesWon || 0) - base));
    } else if (q.kind === 'trade_pact') {
      if (q.targetNodeId === 'yaylaci_oba') {
        progress = next.tribes.yaylaci.tradePact ? 1 : 0;
      } else {
        progress = Object.values(next.tribes).some((t) => t.tradePact) ? 1 : 0;
      }
    } else if ((q.kind === 'visit_node' || q.kind === 'deliver_letter') && q.targetNodeId) {
      if (next.insideNodeId === q.targetNodeId || next.currentNodeId === q.targetNodeId) {
        progress = 1;
      }
    } else if (q.kind === 'supply_azik') {
      progress = Math.min(targetCount, next.azik);
    } else if (q.kind === 'win_tournament') {
      const base = startValue || 0;
      progress = Math.min(targetCount, Math.max(0, (next.tournamentsWon || 0) - base));
    } else if (q.kind === 'recruit_companion') {
      const owned = (next.companions || ['turgut']).length;
      const totalComps = Object.keys(COMPANIONS).length;
      const base = startValue ?? 1;
      if (q.id === 'main_3b_companions') {
        // 2-Stage Story Quest: Stage 1 = recruit 1 new companion (or already own all 5), Stage 2 = win 1 battle using their clue!
        const stage1Done = owned > base || owned >= totalComps;
        if (!stage1Done) {
          progress = 0;
          shortObjective = '1/2: Söğüt’ten Hekim Lokman’ı (veya yeni bir yoldaşı) bölüğüne kat';
        } else {
          if (secondaryStartValue === undefined) {
            secondaryStartValue = next.battlesWon || 0;
            next.logs = addLog(
              next,
              '📜 YOLDAŞ İTİRAFI: Yeni yoldaşın o karanlık geceden kritik bir iz hatırladı — haritada 1 düşman birliğini yenip şifreli haritayı ele geçir!',
              'good'
            );
          }
          const stage2Done = (next.battlesWon || 0) - secondaryStartValue >= 1;
          progress = stage2Done ? 2 : 1;
          shortObjective = stage2Done
            ? '2/2: Şifreli Kara Kartal ulak haritası ele geçirildi!'
            : '2/2: Yeni yoldaşının verdiği izle 1 düşman birliğini yenip şifreli haritayı ele geçir!';
        }
      } else {
        progress = owned >= totalComps ? targetCount : Math.min(targetCount, Math.max(0, owned - base));
      }
    } else if (q.kind === 'launch_caravan') {
      const curCaravans = (next.caravans || []).length;
      const base = startValue || 0;
      progress = curCaravans >= MAX_CARAVANS ? targetCount : Math.min(targetCount, Math.max(0, curCaravans - base));
    } else if (q.kind === 'ally_tribe') {
      progress = Math.min(targetCount, allyCount);
    } else if (q.kind === 'reach_squad_size') {
      progress = Math.min(targetCount, next.soldiers.length);
    } else if (q.kind === 'reach_nam') {
      const base = startValue || 0;
      progress = Math.min(targetCount, Math.max(0, next.nam - base));
    } else if (q.kind === 'win_battles') {
      const base = startValue || 0;
      progress = Math.min(targetCount, Math.max(0, next.battlesWon - base));
    } else if (q.kind === 'hoard_akce') {
      progress = Math.min(targetCount, next.akce);
    } else if (q.kind === 'conquer_count') {
      const totalEnemyCapable = next.nodes.filter(
        (n) => n.type === 'bandit' || n.type === 'fortress' || n.type === 'mongol'
      ).length;
      const curConq = getConqueredStrongholdsCount(next);
      const base = startValue || 0;
      progress = curConq >= totalEnemyCapable ? targetCount : Math.min(targetCount, Math.max(0, curConq - base));
    } else if (q.kind === 'reach_rank' && q.targetRankId) {
      progress = hasReachedRank(next.rank, q.targetRankId) ? 1 : 0;
    }
    const completed = progress >= targetCount;
    return { ...q, accepted, startValue, secondaryStartValue, targetCount, shortObjective, progress, completed };
  });

  const mogol = next.nodes.find((n) => n.id === 'mogol_karargah');
  if (mogol?.controlledBy === 'player' && !next.campaignWon) {
    next.campaignWon = true;
    // Ensure conquering the final boss crowns the player at least Uç Beyi with grand ceremony!
    if (getRankIndex(next.rank) < getRankIndex('uc_beyi')) {
      next.rank = 'uc_beyi';
    }
    if (!next.ucBeyiCeremonySeen) {
      next.pendingUcBeyiFinale = { reason: 'campaign' };
    }
    next.logs = addLog(next, '👑 ZAFER! Kızıl Bozkır Ordugâhı düştü — Atalarının hayali gerçek oldu, Anadolu’nun Uç Beyi sensin!', 'good');
  }

  // Organic Hidden Battle Tactic Discovery (NO spoiler count shown — learned from battle experience & ascension!)
  const knownTactics: BattleFormation[] =
    next.unlockedTactics && next.unlockedTactics.length > 0 ? [...next.unlockedTactics] : ['hucum'];
  let newlyLearned: { id: BattleFormation; reason: string } | null = null;
  if (next.battlesWon >= 2 && !knownTactics.includes('kalkan')) {
    knownTactics.push('kalkan');
    newlyLearned = { id: 'kalkan', reason: 'Meydan muharebelerindeki tecrübenden yeni taktik keşfettin!' };
  } else if (next.battlesWon >= 5 && !knownTactics.includes('pusu')) {
    knownTactics.push('pusu');
    newlyLearned = { id: 'pusu', reason: 'Bozkır savaşlarının kadim sırrını meydanda bizzat çözdün!' };
  } else if (hasReachedRank(next.rank, 'uc_beyi') && !knownTactics.includes('saltanat_hilali')) {
    knownTactics.push('saltanat_hilali');
    newlyLearned = { id: 'saltanat_hilali', reason: 'Yüksek komutanlık rütbenle büyük Saltanat düzenini öğrendin!' };
  }
  next.unlockedTactics = knownTactics;
  if (newlyLearned) {
    const td = WAR_TACTICS[newlyLearned.id];
    next.pendingTacticUnlock = newlyLearned;
    next.logs = addLog(next, `📜 YENİ SAVAŞ TAKTİĞİ ÖĞRENDİN: ${td.name} (${td.bonus})!`, 'good');
  }

  return next;
}

/**
 * Advances time naturally by `phases` (Sabah -> Gündüz -> Akşam -> Gece -> Next Day Sabah!).
 * Full daily upkeep, passive income, season rotation & raid checks trigger cleanly once per new day (at Sabah).
 */
export function advanceDay(state: GameState, phases = 1): GameState {
  let next = { ...state };

  for (let p = 0; p < phases; p++) {
    const timeIdx = TIMES.indexOf(next.timeOfDay);
    const nextTimeIdx = (timeIdx + 1) % TIMES.length;
    next.timeOfDay = TIMES[nextTimeIdx];

    // Only when rolling from Gece -> Sabah does a full new day begin!
    if (nextTimeIdx !== 0) {
      // Small chance for weather shift midday
      if (Math.random() < 0.16) {
        const nextWeather = rollWeatherForSeason(next.season);
        if (nextWeather !== next.weather) {
          next.weather = nextWeather;
          next.logs = addLog(
            next,
            `Hava değişti: ${WEATHER_INFO[nextWeather].icon} ${WEATHER_INFO[nextWeather].name}.`,
            nextWeather === 'tipi' || nextWeather === 'kar' ? 'warn' : 'info'
          );
        }
      }
      continue;
    }

    next.day += 1;
    const seasonIdx = Math.floor((next.day - 1) / DAYS_PER_SEASON) % SEASONS.length;
    const newSeason = SEASONS[seasonIdx];
    if (newSeason !== next.season) {
      next.season = newSeason;
      next.weather = rollWeatherForSeason(newSeason);
      next.logs = addLog(
        next,
        `Mevsim değişti: ${SEASON_INFO[newSeason].icon} ${SEASON_INFO[newSeason].name} (${WEATHER_INFO[next.weather].name})!`,
        newSeason === 'kis' ? 'warn' : 'info'
      );
    } else if (Math.random() < 0.42) {
      const nextWeather = rollWeatherForSeason(next.season);
      if (nextWeather !== next.weather) {
        next.weather = nextWeather;
        next.logs = addLog(
          next,
          `Yeni günün havası: ${WEATHER_INFO[nextWeather].icon} ${WEATHER_INFO[nextWeather].name}.`,
          nextWeather === 'tipi' || nextWeather === 'kar' ? 'warn' : 'info'
        );
      }
    }

    const inc = getDailyPassiveIncome(next);
    next.akce += inc.akce;
    next.azik += inc.azik;
    next.demir += inc.demir;
    next.kereste += inc.kereste;
    next.nam += inc.nam;

    const up = getDailyUpkeep(next);
    if (next.akce >= up.akce) {
      next.akce -= up.akce;
    } else {
      next.akce = 0;
      next.moral = Math.max(5, next.moral - 7);
      next.logs = addLog(next, 'Ulufe ödenemedi! Askerler huzursuz (-7 Moral).', 'warn');
    }

    if (up.kereste > 0) {
      if (next.kereste >= up.kereste) {
        next.kereste -= up.kereste;
      } else {
        next.moral = Math.max(5, next.moral - 6);
        next.logs = addLog(next, 'Kış soğuğunda yakacak odun yok! Askerler üşüyor (-6 Dirlik).', 'warn');
      }
    }

    if (next.azik >= up.azik) {
      next.azik -= up.azik;
    } else {
      next.azik = 0;
      next.moral = Math.max(5, next.moral - 12);
      next.soldiers = next.soldiers.map((s) => ({
        ...s,
        hp: Math.max(Math.round(s.maxHp * 0.25), s.hp - 8),
      }));
      next.logs = addLog(next, 'Azık tükendi! Birlik açlık çekiyor (-12 Moral).', 'warn');
    }

    const healRate = (next.buildings.sifahane >= 1 ? 2 : 1) + (next.companions?.includes('lokman') ? 1 : 0);
    const dirlikDayFx = getDirlikEffects(next.moral);
    const highDirlikHeal = dirlikDayFx.tier === 'coskulu' ? 4 : 0;
    const atOba = next.currentNodeId === 'player_oba';
    next.soldiers = next.soldiers.map((s) => {
      const woundedDays = Math.max(0, s.woundedDays - (atOba ? healRate : next.companions?.includes('lokman') ? 2 : 1));
      const hpGain =
        (atOba && next.buildings.sifahane >= 2 ? s.maxHp : atOba ? 14 : 6) +
        (next.companions?.includes('lokman') ? 8 : 0) +
        highDirlikHeal;
      return {
        ...s,
        woundedDays,
        hp: Math.min(s.maxHp, s.hp + hpGain),
      };
    });

    // Adalet Charter daily Dirlik harmony bonus
    if (next.beylikCharter === 'adalet') {
      next.moral = Math.min(100, next.moral + 3);
    }

    // Critical low Dirlik (< 30) causes real desertion risk ONLY among outside mercenaries — Yurt Alpleri stay loyal!
    if (dirlikDayFx.desertionChance > 0) {
      const outsideMercIdx = next.soldiers.findIndex(
        (s) => !s.isHero && !s.isCompanion && s.name !== 'Turgut' && !s.fromOwnOba
      );
      const effectiveDesertChance = Math.min(0.65, dirlikDayFx.desertionChance * 1.25);
      if (outsideMercIdx >= 0 && Math.random() < effectiveDesertChance) {
        const deserter = next.soldiers[outsideMercIdx];
        const remainingTroops = [...next.soldiers];
        remainingTroops.splice(outsideMercIdx, 1);
        next.soldiers = remainingTroops;
        const loyalRemaining = remainingTroops.some((s) => s.fromOwnOba && !s.isHero);
        next.logs = addLog(
          next,
          `⚠️ DİRLİK ÇÖKTÜ! Dışarıdan toplanan 1 paralı ${deserter.name} gece karanlığında firar etti${loyalRemaining ? ' (Yurt Alplerin sancağına sadık kaldı!)' : ''}!`,
          'warn'
        );
      }
    }

    // Always maintain active roaming enemy warbands (rank-scaled elites + local bands) & caravans!
    let currentRoamers = (next.roamingEntities || [])
      .filter((r) => r.progress < 0.85)
      .map((r) => ({ ...r, progress: r.progress + 0.25 }));
    const curPow = computeQuickSquadPower(next);
    currentRoamers = spawnRegionWarbands(
      next.nodes,
      next.activeRegionId,
      currentRoamers,
      next.rank,
      curPow,
      next.tribes,
      next.buildings,
      next.worldFactions
    );
    next.roamingEntities = currentRoamers;

    // Autonomous Living World Diplomacy Simulation (every 2-3 days independent beyliks/empires act!)
    if (!next.worldFactions) {
      next.worldFactions = JSON.parse(JSON.stringify(INITIAL_WORLD_FACTIONS));
    }
    if (next.day - (next.lastWorldSimDay || 0) >= 2 && Math.random() < 0.72) {
      const sim = simulateWorldDiplomacy(next);
      next.worldFactions = sim.worldFactions;
      const warlordRumor = Math.random() < 0.36 ? pickLiveWarlordRumor(next) : null;
      const newsEntry = warlordRumor
        ? {
            id: `wl_${next.day}_${warlordRumor.warlord.id}_${Math.random().toString(36).slice(2, 6)}`,
            day: next.day,
            icon: '☠️',
            headline: warlordRumor.headline,
            detail: `${warlordRumor.warlord.name} (${warlordRumor.warlord.epithet}): ${warlordRumor.detail}`,
            tone: 'war' as const,
          }
        : sim.newsEntry;
      next.worldNews = [newsEntry, ...(next.worldNews || [])].slice(0, 18);
      next.lastWorldSimDay = next.day;
      if (sim.tribePatch) {
        const tr = next.tribes[sim.tribePatch.id];
        next.tribes = {
          ...next.tribes,
          [sim.tribePatch.id]: {
            ...tr,
            relation: Math.max(-100, Math.min(100, tr.relation + sim.tribePatch.relDelta)),
          },
        };
      }
      if (sim.playerMoralDelta) {
        next.moral = Math.min(100, next.moral + sim.playerMoralDelta);
      }
      next.logs = addLog(next, `🌍 ANADOLU HABERİ: ${newsEntry.headline}`, warlordRumor ? 'warn' : 'info');
    }

    // Active Beylik Decree countdown & passive daily Dirlik from Decrees / Permanent Traits!
    if (next.activeDecree) {
      if (next.activeDecree.id === 'halk_adaleti') {
        next.moral = Math.min(100, next.moral + 3);
      }
      const leftDecree = next.activeDecree.daysRemaining - 1;
      if (leftDecree <= 0) {
        next.logs = addLog(next, `📜 Ferman süresi doldu: ${next.activeDecree.title}.`, 'info');
        next.activeDecree = null;
      } else {
        next.activeDecree = { ...next.activeDecree, daysRemaining: leftDecree };
      }
    }
    if (next.beylikTraits?.includes('adalet_ocagi')) {
      next.moral = Math.min(100, next.moral + 2);
    }
    const dailyFactionFx = getWorldFactionEffects(next);
    if (dailyFactionFx.ahilerDailyDirlik > 0) {
      next.moral = Math.min(100, next.moral + dailyFactionFx.ahilerDailyDirlik);
    }

    // Expire overdue pending Oba Divan gently if ignored past deadline (resets cooldown cleanly!)
    if (next.pendingDivan && next.pendingDivanDeadlineDay && next.day > next.pendingDivanDeadlineDay) {
      next.logs = addLog(
        next,
        `📜 Obadaki Divan bekleyen elçiler ayrıldı (${next.pendingDivan.speakerName}) — ileride yeniden otağ toplanır.`,
        'info'
      );
      next.pendingDivan = null;
      next.pendingDivanDeadlineDay = null;
      next.lastDivanDay = next.day;
    }

    // Surprise Turning Points & Mystery Milestones — Summoned to Your Oba's Bey Otağı!
    if (
      !next.pendingDivan &&
      !next.activeDialogue &&
      !next.activeBattleNodeId &&
      !next.activeSkirmish &&
      next.day - (next.lastDivanDay || 0) >= 5
    ) {
      const tp = rollTurningPointEvent(next);
      if (tp) {
        next.pendingDivan = tp.event;
        next.pendingDivanDeadlineDay = next.day + 12;
        next.lastDivanDay = next.day;
        next.triggeredMilestones = [...(next.triggeredMilestones || []), tp.milestoneId];
        next.logs = addLog(
          next,
          `✨ DÖNÜM NOKTASI: ${tp.event.title} — Kendi obandaki Bey Otağı’nda seni bekliyor!`,
          'good'
        );
      }
    }

    // Tick multi-day Garrison Fortification constructions on player strongholds!
    let completedGarrisonBuild: { nodeName: string; title: string; level: number } | null = null;
    next.nodes = next.nodes.map((n) => {
      if (n.controlledBy !== 'player' || !n.garrisonConstruction) return n;
      const rem = n.garrisonConstruction.daysRemaining - 1;
      if (rem <= 0) {
        completedGarrisonBuild = {
          nodeName: n.name,
          title: n.garrisonConstruction.title,
          level: n.garrisonConstruction.targetLevel,
        };
        return {
          ...n,
          garrisonLevel: n.garrisonConstruction.targetLevel,
          garrisonConstruction: null,
        };
      }
      return {
        ...n,
        garrisonConstruction: { ...n.garrisonConstruction, daysRemaining: rem },
      };
    });
    if (completedGarrisonBuild) {
      const done = completedGarrisonBuild as { nodeName: string; title: string; level: number };
      next.nam += 12;
      next.lastCompletedBuild = {
        id: 'sur',
        name: `${done.nodeName} Garnizonu`,
        title: done.title,
        level: done.level,
        ts: Date.now() + Math.random(),
      };
      next.logs = addLog(
        next,
        `🏰 GARNİZON İNŞAATI TAMAMLANDI! ${done.nodeName} artık ${done.title} (Sv.${done.level}) ile korunuyor (+12 Nam)!`,
        'good'
      );
    }

    // Meaningful Bey Otağı Divan Council Petition (strict minimum 7 full days after last Divan finished!)
    if (
      hasReachedRank(next.rank, 'bolukbasi') &&
      !next.pendingDivan &&
      next.day - (next.lastDivanDay || 0) >= 7 &&
      Math.random() < 0.22
    ) {
      next.pendingDivan = rollDivanPetition(next);
      next.pendingDivanDeadlineDay = next.day + 10;
      next.lastDivanDay = next.day;
      next.logs = addLog(
        next,
        `📜 OBADA DİVAN BEKLİYOR: ${next.pendingDivan.speakerName} Bey Otağı’nda huzuruna çıkmak istiyor!`,
        'info'
      );
    }

    // Fortress Raid countdown or new Garrison-Deterred Raid event on captured player strongholds!
    // Cooldown prevents raid spam (min 9 days, or 7 days if solo late-game without allies).
    // Strong garrison level, stationed soldiers, and defense power dramatically reduce raid likelihood!
    const activeAlliesForRaid = Object.values(next.tribes).filter((t) => t.relation >= 60).length;
    const playerHoldingsCount = next.nodes.filter((n) => n.controlledBy === 'player' && n.id !== 'player_oba').length;
    const soloCoalitionRaid = activeAlliesForRaid === 0 && playerHoldingsCount >= 2;
    const minRaidCooldownDays = soloCoalitionRaid ? 7 : 9;
    const daysSinceLastRaid = next.day - (next.lastRaidDay || 0);
    const baseRaidChance = (soloCoalitionRaid ? 0.13 : 0.09) * getWorldFactionEffects(next).bizansRaidMult;
    if (next.activeRaid) {
      const left = next.activeRaid.daysLeft - 1;
      if (left <= 0) {
        const raidNode = next.nodes.find((n) => n.id === next.activeRaid!.nodeId);
        if (raidNode && raidNode.id !== 'player_oba' && raidNode.controlledBy === 'player') {
          const gLv = raidNode.garrisonLevel || 0;
          const garrisonPow = getNodeGarrisonDefensePower(raidNode, next);
          const stationed = raidNode.garrisonSoldiers || [];
          // Stationed troops + Garrison walls genuinely fight to hold the stronghold!
          const holdRatio = garrisonPow / Math.max(1, next.activeRaid.enemyPower);
          if (holdRatio >= 0.85 || (gLv >= 2 && holdRatio >= 0.55 && Math.random() < 0.6)) {
            const lostAkce = Math.min(next.akce, 35);
            const losses = holdRatio >= 1.25 ? 0 : Math.min(stationed.length, holdRatio >= 0.95 ? 1 : 2);
            const survivingStationed = stationed.slice(losses);
            next.akce -= lostAkce;
            next.totalFallen += losses;
            next.moral = Math.max(5, next.moral - (losses > 0 ? 4 : 1));
            next.nodes = next.nodes.map((n) =>
              n.id === raidNode.id
                ? {
                    ...n,
                    garrisonSoldiers: survivingStationed,
                    garrisonLevel: holdRatio < 0.95 && gLv > 0 ? gLv - 1 : gLv,
                  }
                : n
            );
            next.logs = addLog(
              next,
              `🛡️ GARNİZON DAYANDI! ${raidNode.name} garnizonu (Güç ${garrisonPow}) baskını püskürttü${losses > 0 ? ` (${losses} garnizon askeri şehit, -${lostAkce} Akçe)` : ' (kayıpsız savunma!)'}!`,
              losses > 0 ? 'warn' : 'good'
            );
            next.activeRaid = null;
            next.lastRaidDay = next.day;
          } else {
            const lostTroops = stationed.length;
            next.totalFallen += lostTroops;
            next.lastRaidDay = next.day;
            next = applySettlementLossToEnemy(
              next,
              raidNode.id,
              `⚠️ YERLEŞKE KAYBEDİLDİ! ${raidNode.name} zamanında savunulamadığı için düşman eline geçti${lostTroops > 0 ? ` (${lostTroops} garnizon askeri kaybedildi)` : ''}! (-12 Dirlik, -15 Nam)`
            );
          }
        } else {
          next.activeRaid = null;
          next.lastRaidDay = next.day;
        }
      } else {
        next.activeRaid = { ...next.activeRaid, daysLeft: left };
      }
    } else if (next.day > 8 && daysSinceLastRaid >= minRaidCooldownDays) {
      const playerStrongholds = next.nodes.filter(
        (n) => n.controlledBy === 'player' && n.id !== 'player_oba'
      );
      if (playerStrongholds.length > 0) {
        // Weight raid target choice toward LESS defended strongholds; fortified strongholds deter raiders!
        const scored = playerStrongholds.map((n) => ({
          node: n,
          risk: getNodeRaidRiskInfo(next, n),
        }));
        const totalWeight = scored.reduce((sum, x) => sum + x.risk.deterrenceMult, 0);
        let pickRoll = Math.random() * Math.max(0.01, totalWeight);
        let chosen = scored[0];
        for (const item of scored) {
          pickRoll -= item.risk.deterrenceMult;
          if (pickRoll <= 0) {
            chosen = item;
            break;
          }
        }
        const effectiveRaidRoll = baseRaidChance * chosen.risk.deterrenceMult;
        if (Math.random() < effectiveRaidRoll) {
          const target = chosen.node;
          const gLv = target.garrisonLevel || 0;
          const gMult = gLv > 0 ? GARRISON_SPECS[gLv - 1].raidMult : 1.0;
          const balabanGovMult = target.governorId === 'balaban' ? 0.72 : 1.0;
          const soloMult = soloCoalitionRaid ? 1.18 : 1.0;
          const effTargetPow = getEffectiveNodeStrength(next, target).power;
          const rawRaidPower = Math.max(
            42,
            Math.round(effTargetPow * 0.64 * gMult * balabanGovMult * soloMult)
          );
          const garrisonDefPower = getNodeGarrisonDefensePower(target, next);
          const stationedCount = (target.garrisonSoldiers || []).length;
          next.lastRaidDay = next.day;

          // Strong stationed garrison + walls automatically repel weak raids!
          if (
            garrisonDefPower >= rawRaidPower * 1.15 ||
            gLv >= 3 ||
            (gLv >= 2 && target.governorId === 'balaban')
          ) {
            next.akce += 35;
            next.nam += 8;
            next.logs = addLog(
              next,
              `🏰 GARNİZON ZAFERİ! ${target.name} savunmacıların (${stationedCount} er • Güç ${garrisonDefPower}) düşman baskınını püskürttü (+35 Akçe, +8 Nam)!`,
              'good'
            );
          } else {
            // Stationed troops still weaken incoming raiders before the player arrives!
            const effectiveRaidPower = Math.max(32, rawRaidPower - Math.round(garrisonDefPower * 0.35));
            next.activeRaid = {
              nodeId: target.id,
              nodeName: target.name,
              regionId: target.regionId,
              enemyPower: effectiveRaidPower,
              enemyName: soloCoalitionRaid
                ? `${target.name} Düşman Koalisyon Baskını`
                : getRankIndex(next.rank) >= 4
                  ? `${target.name} Tekfur Akıncıları`
                  : `${target.name} Baskıncıları`,
              daysLeft: gLv >= 1 || stationedCount >= 2 ? 5 : 4,
            };
            next.logs = addLog(
              next,
              soloCoalitionRaid
                ? `🚨 KOALİSYON SALDIRISI! Düşman ${target.name} üzerine yürüdü — ${next.activeRaid.daysLeft} gün içinde yerleşkeye gidip savunmalısın!`
                : `🚨 YERLEŞKE SALDIRISI! Düşman ${target.name} üzerine yürüyor — ${next.activeRaid.daysLeft} gün içinde yerleşkeye gidip savunmazsan düşer!`,
              'warn'
            );
          }
        }
      }
    }

    if (next.buildings.sifahane >= 3) {
      next.moral = Math.min(100, next.moral + 2);
    }

    const updatedTribes = { ...next.tribes };
    (Object.keys(updatedTribes) as TribeId[]).forEach((tid) => {
      if (updatedTribes[tid].allyCooldownDays > 0) {
        updatedTribes[tid] = {
          ...updatedTribes[tid],
          allyCooldownDays: updatedTribes[tid].allyCooldownDays - 1,
        };
      }
    });
    next.tribes = updatedTribes;

    // Progress Oba constructions SEQUENTIALLY (FIFO queue: first ordered finishes first, cumulative total time!)
    if (next.activeConstructions && next.activeConstructions.length > 0) {
      const [first, ...rest] = next.activeConstructions;
      const left = first.daysRemaining - 1;
      if (left <= 0) {
        const bDef = BUILDINGS[first.buildingId];
        const nextBuildings = {
          ...next.buildings,
          [first.buildingId]: Math.max(next.buildings[first.buildingId], first.targetLevel),
        };
        const namBonus = 12 * first.targetLevel;
        next.buildings = nextBuildings;
        next.nam += namBonus;
        next.moral = Math.min(100, next.moral + 4);
        next.logs = addLog(
          next,
          `🏗️ İNŞAAT TAMAMLANDI! ${bDef.name} → ${first.title} (Sv.${first.targetLevel}) yükseldi (+${namBonus} Nam)!${
            rest.length > 0 ? ` Sırada: ${BUILDINGS[rest[0].buildingId].name} (${rest[0].daysRemaining} gün).` : ''
          }`,
          'good'
        );
        next.lastCompletedBuild = {
          id: first.buildingId,
          name: bDef.name,
          title: first.title,
          level: first.targetLevel,
          ts: Date.now() + Math.random(),
        };
        next.activeConstructions = rest;
      } else {
        next.activeConstructions = [{ ...first, daysRemaining: left }, ...rest];
      }
    }

    // Progress multi-day Cengname book reading each new day!
    if (next.activeBookReading) {
      const left = next.activeBookReading.daysRemaining - 1;
      if (left <= 0) {
        next = completeBookReading(next, next.activeBookReading.bookId);
      } else {
        next.activeBookReading = { ...next.activeBookReading, daysRemaining: left };
      }
    }

    // Expire overdue NPC character quests — PERMANENTLY failed (cannot re-accept) with real gameplay relation penalties!
    const expiredIds: string[] = [];
    next.quests = next.quests.map((q) => {
      if (q.category === 'npc' && q.accepted && !q.claimed && !q.failed && q.deadlineDay && next.day > q.deadlineDay) {
        expiredIds.push(q.id);
        return { ...q, accepted: false, completed: false, failed: true, deadlineDay: undefined };
      }
      return q;
    });
    if (expiredIds.length > 0) {
      for (const eid of expiredIds) {
        const eq = state.quests.find((q) => q.id === eid);
        if (!eq) continue;
        const giverNode = next.nodes.find((n) => n.id === eq.giverNodeId);
        const penParts: string[] = ['-10 Nam', '-7 Dirlik'];
        next.nam = Math.max(0, next.nam - 10);
        next.moral = Math.max(5, next.moral - 7);

        const targetTribeId = eq.rewardTribeId || giverNode?.tribeId;
        if (targetTribeId && next.tribes[targetTribeId]) {
          const tr = next.tribes[targetTribeId];
          const newRel = Math.max(-100, tr.relation - 18);
          const brokePact = tr.tradePact && newRel < 25;
          next.tribes = {
            ...next.tribes,
            [targetTribeId]: {
              ...tr,
              relation: newRel,
              tradePact: brokePact ? false : tr.tradePact,
            },
          };
          penParts.push(`${tr.name} -18 İlişki${brokePact ? ' (Anlaşma Bozuldu!)' : ''}`);
        } else if (giverNode?.type === 'city') {
          // Failing a City Lord (Subaşı Hasan / Emir Alâeddin) hurts Selçuklu & Ahiler relations -> higher city prices & lower Nam!
          const curFactions = next.worldFactions
            ? { ...next.worldFactions }
            : JSON.parse(JSON.stringify(INITIAL_WORLD_FACTIONS));
          for (const fid of ['selcuklu', 'ahiler'] as const) {
            if (curFactions[fid]) {
              const nr = Math.max(-100, curFactions[fid].relationWithPlayer - 14);
              curFactions[fid] = {
                ...curFactions[fid],
                relationWithPlayer: nr,
                stance: nr >= 40 ? 'muttefik' : nr >= 5 ? 'baris' : nr >= -30 ? 'gergin' : 'savas',
              };
            }
          }
          next.worldFactions = curFactions;
          const updTribes = { ...next.tribes };
          (Object.keys(updTribes) as TribeId[]).forEach((tid) => {
            updTribes[tid] = { ...updTribes[tid], relation: Math.max(-100, updTribes[tid].relation - 5) };
          });
          next.tribes = updTribes;
          penParts.push('Selçuklu & Ahiler -14 İlişki, Obalar -5');
        } else {
          // Failing Aksakallı's Oba quest hurts Ahiler & all neighbor tribes!
          const curFactions = next.worldFactions
            ? { ...next.worldFactions }
            : JSON.parse(JSON.stringify(INITIAL_WORLD_FACTIONS));
          if (curFactions.ahiler) {
            const nr = Math.max(-100, curFactions.ahiler.relationWithPlayer - 10);
            curFactions.ahiler = {
              ...curFactions.ahiler,
              relationWithPlayer: nr,
              stance: nr >= 40 ? 'muttefik' : nr >= 5 ? 'baris' : nr >= -30 ? 'gergin' : 'savas',
            };
          }
          next.worldFactions = curFactions;
          const updTribes = { ...next.tribes };
          (Object.keys(updTribes) as TribeId[]).forEach((tid) => {
            updTribes[tid] = { ...updTribes[tid], relation: Math.max(-100, updTribes[tid].relation - 8) };
          });
          next.tribes = updTribes;
          penParts.push('Ahiler -10, Tüm Obalar -8 İlişki');
        }

        const penaltySummary = penParts.join(' • ');
        next.lastExpiredQuest = {
          title: eq.title,
          giverName: eq.giverName,
          penaltySummary,
          ts: Date.now() + Math.random(),
        };
        next.logs = addLog(
          next,
          `⌛ GÖREV TAMAMLANAMADI! «${eq.title}» (${eq.giverName}) süresi dolduğu için iptal oldu — tekrar alınamaz! (${penaltySummary})`,
          'warn'
        );
      }
    }
  }

  return syncRankAndQuests(next);
}

export function travelToRegion(state: GameState, regionId: RegionId): GameState {
  if (regionId === state.activeRegionId) return state;
  const reg = REGIONS.find((r) => r.id === regionId);
  if (!reg) return state;

  let next: GameState = {
    ...state,
    activeRegionId: regionId,
    previousNodeId: state.currentNodeId,
    currentNodeId: reg.entryNodeId,
    playerMapPos: null,
    insideNodeId: null,
    lastBattleResult: null,
  };
  const regTravel = getRegionTravelDetails(state, state.activeRegionId, regionId);
  next = advanceDay(next, regTravel.phases);
  next.roamingEntities = spawnRegionWarbands(
    next.nodes,
    regionId,
    next.roamingEntities || [],
    next.rank,
    computeQuickSquadPower(next)
  );
  next.logs = addLog(
    next,
    `${reg.name} bölgesine uzun seferle ulaşıldı (${regTravel.label}, ${WEATHER_INFO[next.weather].name}).`,
    'info'
  );
  return syncRankAndQuests(next);
}

export function travelToNode(state: GameState, targetNodeId: string): GameState {
  const inFieldHere = !!(state.playerMapPos && state.playerMapPos.regionId === state.activeRegionId);
  if (targetNodeId === state.currentNodeId && !inFieldHere) return state;
  const target = state.nodes.find((n) => n.id === targetNodeId);
  if (!target) return state;

  const curNode = state.nodes.find((n) => n.id === state.currentNodeId);
  const startX = inFieldHere ? state.playerMapPos!.x : (curNode?.x ?? target.x);
  const startY = inFieldHere ? state.playerMapPos!.y : (curNode?.y ?? target.y);
  const distNorm = Math.hypot(target.x - startX, target.y - startY);

  let next: GameState = {
    ...state,
    activeRegionId: target.regionId,
    previousNodeId: state.currentNodeId,
    currentNodeId: targetNodeId,
    playerMapPos: null,
    insideNodeId: null,
    lastBattleResult: null,
  };

  const travel = getDistanceTravelDetails(next, distNorm);
  next = advanceDay(next, travel.phases);
  if (target.marketPrices) {
    next.knownMarketPrices = {
      ...(next.knownMarketPrices || {}),
      [target.id]: { nodeName: target.name, day: next.day, prices: { ...target.marketPrices } },
    };
  }
  next.logs = addLog(
    next,
    `${target.name} konumuna ulaşıldı (${travel.label}).`,
    travel.phases >= 3 ? 'info' : 'info'
  );

  if (target.controlledBy === 'enemy') {
    next.activeDialogue = buildPreBattleParley(next, target);
    return next;
  }

  return syncRankAndQuests(next);
}

export function enterSettlement(state: GameState, nodeId: string): GameState {
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node || !node.walkable) return state;
  let next: GameState = {
    ...state,
    playerMapPos: null,
    insideNodeId: nodeId,
    knownMarketPrices: node.marketPrices
      ? {
          ...(state.knownMarketPrices || {}),
          [node.id]: { nodeName: node.name, day: state.day, prices: { ...node.marketPrices } },
        }
      : state.knownMarketPrices,
  };
  next = syncRankAndQuests(next);
  return next;
}

export function leaveSettlement(state: GameState): GameState {
  return {
    ...state,
    insideNodeId: null,
  };
}

export function performCampAction(
  state: GameState,
  action: 'rest' | 'hunt' | 'train'
): GameState {
  let next = { ...state };
  const node = next.nodes.find((n) => n.id === next.currentNodeId);
  const usage = getDailyActionUsage(next);

  if (action === 'rest') {
    const atOwnOba =
      next.currentNodeId === 'player_oba' &&
      !(next.playerMapPos && next.playerMapPos.regionId === next.activeRegionId);
    const healBonus = (atOwnOba ? 42 : 26) + getWorldFactionEffects(next).ahilerRestHealBonus;
    next.soldiers = next.soldiers.map((s) => ({
      ...s,
      hp: Math.min(s.maxHp, s.hp + healBonus + next.buildings.sifahane * 12),
      woundedDays: Math.max(0, s.woundedDays - (next.buildings.sifahane >= 2 ? 3 : 2)),
    }));
    next.moral = Math.min(100, next.moral + 10);
    // Resting visibly advances 2 vakit (half a day!)
    next = advanceDay(next, 2);
    next.logs = addLog(next, '⛺ Kamp ateşi yakıldı; yarım gün dinlenildi (+10 Dirlik, zaman ilerledi).', 'good');
  } else if (action === 'hunt') {
    if (usage.hunt >= usage.maxHunt) return state;
    const isForest = node?.terrain === 'orman';
    const baseFood = isForest ? 13 : 7;
    const bonusFood = Math.floor(Math.random() * (isForest ? 7 : 5));
    const winterPenalty = next.season === 'kis' ? 0.65 : 1;
    const kayaMult = next.companions?.includes('kaya') ? 1.35 : 1;
    const foodFound = Math.max(3, Math.round((baseFood + bonusFood) * winterPenalty * kayaMult));
    const woodFound = isForest ? 3 + Math.floor(Math.random() * 3) : 1;
    next.azik += foodFound;
    next.kereste += woodFound;
    next.dailyActionCounts = incrementDailyAction(next, 'hunt');
    next = advanceDay(next, 1);
    next.logs = addLog(next, `🏹 Av & odun başarılı: +${foodFound} Azık, +${woodFound} Kereste.`, 'good');
  } else if (action === 'train') {
    if (usage.train >= usage.maxTrain) return state;
    next.soldiers = next.soldiers.map((s) => ({
      ...s,
      xp: Math.min(s.maxXp, s.xp + 24),
    }));
    next.moral = Math.min(100, next.moral + 4);
    next.dailyActionCounts = incrementDailyAction(next, 'train');
    next = advanceDay(next, 1);
    next.logs = addLog(next, '⚔️ Talim yapıldı; tüm askerler +24 Tecrübe kazandı.', 'good');
  }

  return next;
}

export function resolveDialogueChoice(state: GameState, choice: DialogueChoice): GameState {
  const dialogue = state.activeDialogue;
  if (!dialogue) return state;

  let next: GameState = { ...state, activeDialogue: null };

  if (choice.action === 'close') {
    if (dialogue.battleNodeId) {
      next.currentNodeId = next.previousNodeId;
      next.logs = addLog(next, 'Çatışmaya girmeden geri çekildin.', 'info');
    }
    return next;
  }

  if (choice.action === 'accept_quest' && choice.questId) {
    const q = next.quests.find((x) => x.id === choice.questId);
    if (q && !q.failed) {
      const patch = choice.dynamicQuestPatch || {};
      const mergedQ: Quest = { ...q, ...patch };
      const finalTitle = mergedQ.title;
      const durDays = mergedQ.category === 'npc' ? mergedQ.durationDays || 10 : undefined;
      const deadlineDay = durDays ? next.day + durDays : undefined;
      const base = captureQuestBaseline(next, mergedQ);
      const startValue = patch.startValue !== undefined ? patch.startValue : base.startValue;
      const targetCount = base.adjustedTarget !== undefined ? base.adjustedTarget : mergedQ.targetCount;
      const preCompleted = !!base.preCompleted;

      next.quests = next.quests.map((x) =>
        x.id === choice.questId
          ? {
              ...x,
              ...patch,
              accepted: true,
              completed: preCompleted,
              progress: preCompleted ? targetCount : 0,
              startValue,
              targetCount,
              deadlineDay,
            }
          : x
      );
      next.logs = addLog(
        next,
        `Yeni Görev Alındı: ${finalTitle} (${q.giverName}${durDays ? ` • Süre: ${durDays} gün` : ''})`,
        'good'
      );
    }
    return syncRankAndQuests(next);
  }

  if (choice.action === 'recruit_companion' && choice.companionId) {
    return recruitCompanion(next, choice.companionId);
  }

  if (choice.action === 'tribe_diplo' && choice.tribeDiplo) {
    return tribeDiplomacyAction(next, choice.tribeDiplo.tribeId, choice.tribeDiplo.action);
  }

  if (choice.action === 'claim_quest' && choice.questId) {
    return claimQuestReward(next, choice.questId);
  }

  if (choice.action === 'complete_talk_quest' && choice.questId) {
    const tq = next.quests.find((x) => x.id === choice.questId);
    if (tq && !tq.claimed) {
      next.quests = next.quests.map((x) =>
        x.id === choice.questId ? { ...x, accepted: true, progress: x.targetCount, completed: true } : x
      );
      return claimQuestReward(next, choice.questId);
    }
    return syncRankAndQuests(next);
  }

  if (choice.action === 'start_battle' && dialogue.battleNodeId) {
    next.activeBattleNodeId = dialogue.battleNodeId;
    return next;
  }

  if (choice.action === 'start_skirmish' && choice.skirmish) {
    next.activeSkirmish = choice.skirmish;
    return next;
  }

  if (choice.action === 'pay_toll' && dialogue.battleNodeId) {
    const node = next.nodes.find((n) => n.id === dialogue.battleNodeId);
    const effPow = node ? getEffectiveNodeStrength(next, node).power : 45;
    const toll = Math.max(25, Math.round(20 + Math.pow(Math.max(15, effPow), 0.7) * 2.2));
    next.akce = Math.max(0, next.akce - toll);
    next.moral = Math.max(10, next.moral - 5);
    next.currentNodeId = next.previousNodeId;
    next.logs = addLog(next, `${toll} Akçe haraç verip çekildin (-5 Moral).`, 'warn');
    return next;
  }

  if (choice.action === 'offer_surrender' || choice.action === 'intimidate') {
    const isIntimidate = choice.action === 'intimidate';
    const chance = choice.surrenderChance ?? (isIntimidate ? 0.55 : 0.45);
    const succeeded = Math.random() < chance;

    // 1. Settlement / Bandit Camp / Stronghold node parley
    if (dialogue.battleNodeId) {
      const node = next.nodes.find((n) => n.id === dialogue.battleNodeId);
      if (node) {
        if (succeeded) {
          next.nodes = next.nodes.map((n) =>
            n.id === node.id ? { ...n, controlledBy: 'player' } : n
          );
          next.roamingEntities = spawnRegionWarbands(
            next.nodes,
            node.regionId,
            next.roamingEntities || [],
            next.rank,
            computeQuickSquadPower(next)
          );
          const reward = node.captureReward || { akce: 45, azik: 6, demir: 2, kereste: 2, nam: 18 };
          const gainedAkce = Math.round(reward.akce * (isIntimidate ? 0.65 : 0.58));
          const gainedNam = Math.round(reward.nam * (isIntimidate ? 0.75 : 0.6));
          next.akce += gainedAkce;
          next.nam += gainedNam;
          next.moral = Math.min(100, next.moral + 8);
          next.logs = addLog(
            next,
            isIntimidate
              ? `👑 DÜŞMAN TESLİM OLDU! ${node.enemyLeaderName || 'Düşman'} namından ürküp silah bıraktı — ${node.name} sancağına geçti (+${gainedAkce}🪙, +${gainedNam} Nam)!`
              : `🏳️ DÜŞMAN TESLİM OLDU! ${node.enemyLeaderName || 'Düşman'} teklifini kabul edip ${node.name} mevkiini bıraktı (+${gainedAkce}🪙, +${gainedNam} Nam)!`,
            'good'
          );
          next.activeDialogue = {
            id: `surrender_ok_${node.id}_${Date.now()}`,
            title: isIntimidate ? '👑 NAMINDAN ÜRKEN DÜŞMAN TESLİM OLDU!' : '🏳️ DÜŞMAN TESLİM OLDU!',
            speakerName: node.enemyLeaderName || 'Düşman Komutanı',
            speakerRole: `${node.name} — Silah Bıraktı`,
            portrait: 'komutan',
            eventVisual: 'envoy',
            text: isIntimidate
              ? `"Durun! Kılıçları indirin! ${state.playerName} adını duyunca erlerimin dizleri çözüldü... Kan dökmeden ${node.name} toprağını sancağına bırakıyoruz, canımızı bağışla!"\n\n🚩 ${node.name} artık senin kontrolünde! (+${gainedAkce}🪙 Akçe • +${gainedNam}👑 Nam • +8🔥 Dirlik)`
              : `"Haklısın ${state.playerName}... Bu güç karşısında direnmek yalnızca boşuna kan dökmektir. Kılıçlarımızı bırakıyor ve ${node.name} mevkiini sana teslim ediyoruz!"\n\n🚩 ${node.name} artık senin kontrolünde! (+${gainedAkce}🪙 Akçe • +${gainedNam}👑 Nam • +8🔥 Dirlik)`,
            choices: [
              {
                id: 'surrender_ack',
                label: '✓ Teslimiyeti Kabul Et & Sancağı Dik',
                tone: 'quest',
                action: 'close',
              },
            ],
          };
          return syncRankAndQuests(next);
        }

        // Refused! Show clear refusal dialogue & go to battle or retreat
        next.logs = addLog(
          next,
          isIntimidate
            ? `⚔️ ${node.enemyLeaderName || 'Düşman'} gözdağına boyun eğmedi — savaş başlıyor!`
            : `⚔️ ${node.enemyLeaderName || 'Düşman'} teslim olma teklifini reddetti!`,
          'warn'
        );
        next.activeDialogue = {
          id: `surrender_ref_${node.id}_${Date.now()}`,
          title: isIntimidate ? '⚔️ GÖZDAĞI TUTMADI — DÜŞMAN DİRENİYOR!' : '⚔️ TESLİM TEKLİFİ REDDEDİLDİ!',
          speakerName: node.enemyLeaderName || 'Düşman Komutanı',
          speakerRole: node.enemyTitle || 'Düşman Komutanı',
          portrait: 'komutan',
          eventVisual: 'ambush',
          battleNodeId: node.id,
          text: isIntimidate
            ? `"Büyük namın bizi korkutmaz ${state.playerName}! ${node.name} kolay lokma değildir — kılıcın keskinse meydanda göster!"`
            : `"Teslim olmak mı?! ${node.enemyTitle || 'Birliğimiz'} kimseye diz çökmez! Kılıçları çekin, ya zafer ya ölüm!"`,
          choices: [
            {
              id: 'refused_fight_node',
              label: '⚔️ Kılıçları Çek! (Meydan Savaşına Gir)',
              tone: 'bold',
              action: 'start_battle',
            },
            {
              id: 'refused_retreat_node',
              label: 'Geri Çekil',
              tone: 'neutral',
              action: 'close',
            },
          ],
        };
        return next;
      }
    }

    // 2. Roaming enemy warband surrender offer
    if (choice.surrenderReward) {
      const rew = choice.surrenderReward;
      const bandName = choice.skirmish?.name || 'Düşman Birliği';
      if (succeeded) {
        next.akce += rew.akce;
        next.nam += rew.nam;
        next.moral = Math.min(100, next.moral + 5);
        if (rew.removeRoamingId) {
          next.roamingEntities = (next.roamingEntities || []).filter((r) => r.id !== rew.removeRoamingId);
          next.roamingBattlesWon = (next.roamingBattlesWon || 0) + 1;
        }
        let extraNote = '';
        if (choice.skirmish?.isEnemyCaravan) {
          const goodId: TradeGoodId = choice.skirmish.cargoGoodId || 'demir_kulce';
          next.cargo = { ...next.cargo, [goodId]: (next.cargo[goodId] || 0) + 2 };
          next.azik += 5;
          next.demir += 2;
          extraNote += ` • +2 ${TRADE_GOODS[goodId].name} • +5🍞 Azık`;
          if (choice.skirmish.supplyDisruptNodeId) {
            const targetStronghold = next.nodes.find(
              (n) => n.id === choice.skirmish!.supplyDisruptNodeId && n.controlledBy === 'enemy'
            );
            if (targetStronghold) {
              next.nodes = next.nodes.map((n) =>
                n.id === targetStronghold.id
                  ? {
                      ...n,
                      enemyPower: Math.max(28, Math.round((n.enemyPower || 60) * 0.88)),
                      powerModifier: Math.max(0.72, Number(((n.powerModifier ?? 1) * 0.88).toFixed(3))),
                    }
                  : n
              );
              extraNote += `\n🏴 ${targetStronghold.name} ikmal hattı kesildi (-%12 Düşman Gücü)!`;
            }
          }
        }
        next.logs = addLog(
          next,
          `🏳️ DÜŞMAN TESLİM OLDU! ${bandName} silah bırakıp dağıldı (+${rew.akce}🪙 Akçe, +${rew.nam} Nam)!`,
          'good'
        );
        next.activeDialogue = {
          id: `surrender_roam_ok_${Date.now()}`,
          title: '🏳️ DÜŞMAN BİRLİĞİ TESLİM OLDU!',
          speakerName: choice.skirmish?.leaderName || 'Düşman Komutanı',
          speakerRole: `${bandName} — Silah Bıraktı`,
          portrait: 'komutan',
          eventVisual: 'envoy',
          text: `"Aman Beyim! Gücün karşısında duracak halimiz yok. ${bandName} olarak silahlarımızı bırakıyor, kesemizi teslim edip bozkıra dağılıyoruz!"\n\n✨ Kazanç: +${rew.akce}🪙 Akçe • +${rew.nam}👑 Nam • +5🔥 Dirlik${extraNote}`,
          choices: [
            {
              id: 'surrender_roam_ack',
              label: '✓ Ganimeti Al & Yola Devam Et',
              tone: 'quest',
              action: 'close',
            },
          ],
        };
        return syncRankAndQuests(next);
      }

      // Roaming enemy refused surrender!
      next.logs = addLog(next, `⚔️ ${bandName} teslim olma teklifini reddetti!`, 'warn');
      next.activeDialogue = {
        id: `surrender_roam_ref_${Date.now()}`,
        title: '⚔️ TESLİM TEKLİFİ REDDEDİLDİ!',
        speakerName: choice.skirmish?.leaderName || 'Düşman Komutanı',
        speakerRole: bandName,
        portrait: 'komutan',
        eventVisual: 'ambush',
        text: `"Teslim olmak mı?! ${bandName} canını ucuz vermez — kılıçları çekin, çarpışma başlasın!"`,
        choices: [
          ...(choice.skirmish
            ? [
                {
                  id: 'refused_fight_roam',
                  label: '⚔️ Meydan Muharebesine Gir!',
                  tone: 'bold' as const,
                  action: 'start_skirmish' as const,
                  skirmish: choice.skirmish,
                },
              ]
            : []),
          {
            id: 'refused_leave_roam',
            label: 'Atları Sür & Uzaklaş',
            tone: 'neutral',
            action: 'close',
          },
        ],
      };
      return next;
    }

    return syncRankAndQuests(next);
  }

  if (choice.action === 'duel' && dialogue.battleNodeId) {
    const node = next.nodes.find((n) => n.id === dialogue.battleNodeId);
    const hero = next.soldiers.find((s) => s.isHero);
    if (node && hero) {
      const heroScore =
        hero.atk +
        (next.equipped.weapon?.atkBonus || 0) +
        (next.equipped.armor?.defBonus || 0) * 0.6 +
        next.buildings.demirci * 3 +
        Math.random() * 14;
      const effPow = getEffectiveNodeStrength(next, node).power;
      const enemyBossScore = Math.pow(Math.max(20, effPow), 0.56) * 2.1 + Math.random() * 12;

      if (heroScore >= enemyBossScore) {
        next.nodes = next.nodes.map((n) =>
          n.id === node.id ? { ...n, controlledBy: 'player' } : n
        );
        next.roamingEntities = spawnRegionWarbands(
          next.nodes,
          node.regionId,
          next.roamingEntities || [],
          next.rank,
          computeQuickSquadPower(next)
        );
        const reward = node.captureReward || { akce: 60, azik: 8, demir: 3, kereste: 3, nam: 30 };
        next.akce += reward.akce;
        next.azik += reward.azik;
        next.demir += reward.demir;
        next.nam += reward.nam + 12;
        next.moral = Math.min(100, next.moral + 14);
        next.battlesWon += 1;
        next.soldiers = next.soldiers.map((s) =>
          s.isHero ? { ...s, hp: Math.max(20, s.hp - 18), kills: s.kills + 1, xp: s.xp + 30 } : s
        );
        next.logs = addLog(next, `TEKE TEK ZAFER! ${node.enemyLeaderName} devrildi; ${node.name} ele geçirildi!`, 'good');
      } else {
        const lostAkce = Math.round(next.akce * 0.22);
        next.akce = Math.max(0, next.akce - lostAkce);
        next.moral = Math.max(10, next.moral - 14);
        next.currentNodeId = next.previousNodeId;
        next.soldiers = next.soldiers.map((s) =>
          s.isHero ? { ...s, hp: 18, woundedDays: 3 } : s
        );
        next.logs = addLog(next, `Teke tek dövüşü kaybettin! Yaralanıp ${lostAkce} Akçe bırakarak çekildin.`, 'warn');
      }
    }
    return syncRankAndQuests(next);
  }

  if (choice.action === 'event_effect' && choice.effect) {
    const rawEffect = choice.effect;
    const riskTriggered =
      !!rawEffect.riskChance &&
      !!rawEffect.riskFailEffect &&
      Math.random() < rawEffect.riskChance;
    const e: NonNullable<DialogueChoice['effect']> = riskTriggered
      ? { ...rawEffect.riskFailEffect! }
      : rawEffect;
    if (e.akce) next.akce = Math.max(0, next.akce + e.akce);
    if (e.azik) next.azik = Math.max(0, next.azik + e.azik);
    if (e.demir) next.demir = Math.max(0, next.demir + e.demir);
    if (e.kereste) next.kereste = Math.max(0, next.kereste + e.kereste);
    if (e.moral) next.moral = Math.max(5, Math.min(100, next.moral + e.moral));
    if (e.nam) next.nam = Math.max(0, next.nam + e.nam);

    if (e.relationTribeId && e.relationDelta) {
      const t = next.tribes[e.relationTribeId];
      next.tribes = {
        ...next.tribes,
        [e.relationTribeId]: {
          ...t,
          relation: Math.max(-100, Math.min(100, t.relation + e.relationDelta)),
        },
      };
    }

    if (e.allTribesRelationDelta) {
      const upd = { ...next.tribes };
      (Object.keys(upd) as TribeId[]).forEach((tid) => {
        upd[tid] = {
          ...upd[tid],
          relation: Math.max(-100, Math.min(100, upd[tid].relation + e.allTribesRelationDelta!)),
        };
      });
      next.tribes = upd;
    }

    if (e.factionId && e.factionRelationDelta) {
      const curFactions = next.worldFactions
        ? { ...next.worldFactions }
        : JSON.parse(JSON.stringify(INITIAL_WORLD_FACTIONS));
      const f = curFactions[e.factionId];
      if (f) {
        const newRel = Math.max(-100, Math.min(100, f.relationWithPlayer + e.factionRelationDelta));
        curFactions[e.factionId] = {
          ...f,
          relationWithPlayer: newRel,
          stance: newRel >= 40 ? 'muttefik' : newRel >= 5 ? 'baris' : newRel >= -30 ? 'gergin' : 'savas',
        };
        next.worldFactions = curFactions;
      }
    }

    if (e.healAll) {
      next.soldiers = next.soldiers.map((s) => ({ ...s, hp: s.maxHp, woundedDays: 0 }));
    }

    if (e.partialHeal && e.partialHeal > 0) {
      next.soldiers = next.soldiers.map((s) => ({
        ...s,
        hp: Math.min(s.maxHp, s.hp + e.partialHeal!),
        woundedDays: Math.max(0, s.woundedDays - 1),
      }));
    }

    if (e.trackBilgeHeal) {
      next.dailyActionCounts = incrementDailyAction(next, 'bilgeHeal');
    }

    let extraEffectNote = '';
    if (e.sacrificeRandomItem && next.inventory.length > 0) {
      const idx = Math.floor(Math.random() * next.inventory.length);
      const lost = next.inventory[idx];
      const nextInv = [...next.inventory];
      nextInv.splice(idx, 1);
      next.inventory = nextInv;
      extraEffectNote = ` (Bırakılan eşya: ${lost.name})`;
    }

    if (e.sacrificeRegularSoldier) {
      const regIdx = next.soldiers.findIndex(
        (s) => !s.isHero && !s.isCompanion && s.name !== 'Turgut'
      );
      if (regIdx >= 0) {
        const lostSol = next.soldiers[regIdx];
        const rem = [...next.soldiers];
        rem.splice(regIdx, 1);
        next.soldiers = rem;
        next.totalFallen += 1;
        extraEffectNote = ` (Artçı kalan: 1 ${SOLDIER_ROLES[lostSol.role].name})`;
      }
    }

    if (e.addRecruit) {
      if (next.soldiers.length < getSquadCap(next)) {
        next.soldiers = [...next.soldiers, createSoldier('acemi')];
      } else {
        next.akce += 25;
      }
    }

    if (e.damageSquad) {
      next.soldiers = next.soldiers.map((s) => ({
        ...s,
        hp: Math.max(12, s.hp - e.damageSquad!),
      }));
    }

    if (e.giveItemId) {
      const item = EQUIPMENT_CATALOG.find((it) => it.id === e.giveItemId);
      if (item) next.inventory = [...next.inventory, { ...item, upgradeLevel: 0 }];
    }

    if (e.giveConsumableId) {
      const curCons = { ...EMPTY_CONSUMABLES, ...(next.consumables || {}) };
      next.consumables = {
        ...curCons,
        [e.giveConsumableId]: (curCons[e.giveConsumableId] || 0) + 1,
      };
    }

    if (e.giveCargo) {
      next.cargo = {
        ...next.cargo,
        [e.giveCargo.id]: (next.cargo[e.giveCargo.id] || 0) + e.giveCargo.qty,
      };
    }

    if (e.sellAllCargoBonusPct && e.sellAllCargoBonusPct > 0) {
      let earned = 0;
      const cleared = { ...next.cargo };
      (Object.keys(cleared) as TradeGoodId[]).forEach((gid) => {
        const qty = cleared[gid] || 0;
        if (qty > 0) {
          const unitVal = Math.round(TRADE_GOODS[gid].basePrice * (1 + e.sellAllCargoBonusPct! / 100));
          earned += qty * unitVal;
          cleared[gid] = 0;
        }
      });
      if (earned > 0) {
        next.cargo = cleared;
        next.akce += earned;
        next.nam += 4;
      }
    }

    if (e.disruptNodeId) {
      const dn = next.nodes.find((n) => n.id === e.disruptNodeId && n.controlledBy === 'enemy');
      if (dn) {
        next.nodes = next.nodes.map((n) =>
          n.id === dn.id
            ? {
                ...n,
                enemyPower: Math.max(28, Math.round((n.enemyPower || 60) * 0.88)),
                powerModifier: Math.max(0.72, Number(((n.powerModifier ?? 1) * 0.88).toFixed(3))),
              }
            : n
        );
      }
    }

    if (e.removeRoamingId) {
      next.roamingEntities = (next.roamingEntities || []).filter((r) => r.id !== e.removeRoamingId);
    }

    if (e.unlockTacticId) {
      const known: BattleFormation[] =
        next.unlockedTactics && next.unlockedTactics.length > 0 ? [...next.unlockedTactics] : ['hucum'];
      if (!known.includes(e.unlockTacticId)) {
        known.push(e.unlockTacticId);
        next.unlockedTactics = known;
        next.pendingTacticUnlock = {
          id: e.unlockTacticId,
          reason: 'Kadim savaş bilgisinden yeni taktik öğrendin!',
        };
      }
    }

    if (e.activateDecree) {
      const dDef = DECREE_DEFS[e.activateDecree];
      if (dDef) {
        next.activeDecree = {
          id: dDef.id,
          title: dDef.title,
          icon: dDef.icon,
          summary: dDef.summary,
          daysRemaining: dDef.durationDays,
          totalDays: dDef.durationDays,
        };
      }
    }

    if (e.grantTrait) {
      const curTraits = next.beylikTraits || [];
      if (!curTraits.includes(e.grantTrait)) {
        next.beylikTraits = [...curTraits, e.grantTrait];
        if (e.grantTrait === 'birlik_cagrisi') {
          const updTribes = { ...next.tribes };
          (Object.keys(updTribes) as TribeId[]).forEach((tid) => {
            updTribes[tid] = {
              ...updTribes[tid],
              allyBonusPower: updTribes[tid].allyBonusPower + 20,
            };
          });
          next.tribes = updTribes;
        }
      }
    }

    if (e.weakenEnemyNodes && e.weakenEnemyNodes.nodeIds.length > 0) {
      const idSet = new Set(e.weakenEnemyNodes.nodeIds);
      const mult = Math.max(0.6, 1 - e.weakenEnemyNodes.pct);
      next.nodes = next.nodes.map((n) =>
        idSet.has(n.id) && n.controlledBy === 'enemy'
          ? {
              ...n,
              enemyPower: Math.max(30, Math.round((n.enemyPower || 60) * mult)),
              powerModifier: Math.max(0.72, Number(((n.powerModifier ?? 1) * mult).toFixed(3))),
            }
          : n
      );
    }

    if (e.spawnTreasureCaravan) {
      const regNodes = next.nodes.filter((n) => n.regionId === next.activeRegionId);
      if (regNodes.length >= 2) {
        const a = regNodes[0];
        const b = regNodes[regNodes.length - 1];
        const pow = Math.max(48, Math.round(computeQuickSquadPower(next) * 0.92));
        const treasureCaravan: RoamingEntity = {
          id: `roam_treasure_${Date.now()}`,
          kind: 'caravan',
          faction: 'enemy',
          regionId: next.activeRegionId,
          name: next.activeRegionId === 'kuzey_sinir' ? 'Noyan Hazine Kervanı' : 'Tekfur Hazine Kervanı',
          power: pow,
          fromNodeId: a.id,
          toNodeId: b.id,
          progress: 0.35,
          speed: 0.006,
          isElite: true,
          cargoGoodId: 'baharat',
        };
        next.roamingEntities = [...(next.roamingEntities || []), treasureCaravan];
      }
    }

    if (e.spawnEliteChallenger) {
      const regNodes = next.nodes.filter((n) => n.regionId === next.activeRegionId);
      if (regNodes.length >= 2) {
        const a = regNodes[0];
        const b = regNodes[regNodes.length - 1];
        const pow = Math.max(260, Math.round(computeQuickSquadPower(next) * 1.12));
        const challenger: RoamingEntity = {
          id: `roam_sultan_chal_${Date.now()}`,
          kind: 'patrol',
          faction: 'enemy',
          regionId: next.activeRegionId,
          name: 'Büyük Beylik Meydan Okuma Alayı',
          power: pow,
          fromNodeId: a.id,
          toNodeId: b.id,
          progress: 0.45,
          speed: 0.011,
          isElite: true,
        };
        next.roamingEntities = [...(next.roamingEntities || []), challenger];
      }
    }

    next.logs = addLog(next, `${e.logText}${extraEffectNote}`, (e.moral || 0) < 0 ? 'warn' : 'good');

    // If this choice was made inside an Otağ Divan / Turning Point, show the celebratory Animated Decree Summary!
    const isDivanDecision =
      dialogue.sceneKind === 'divan' ||
      dialogue.id.startsWith('divan_') ||
      dialogue.id.startsWith('tp_');
    if (isDivanDecision) {
      const fxList: { label: string; tone: 'good' | 'warn' | 'info' }[] = [];
      if (e.activateDecree) {
        const dDef = DECREE_DEFS[e.activateDecree];
        if (dDef) fxList.push({ label: `${dDef.icon} Ferman: ${dDef.title} (${dDef.durationDays}g)`, tone: 'info' });
      }
      if (e.grantTrait) {
        const tDef = BEYLIK_TRAIT_DEFS[e.grantTrait];
        if (tDef) fxList.push({ label: `${tDef.icon} KALICI MÜHÜR: ${tDef.title}`, tone: 'good' });
      }
      if (e.weakenEnemyNodes && e.weakenEnemyNodes.nodeIds.length > 0) {
        const names = e.weakenEnemyNodes.nodeIds
          .map((nid) => next.nodes.find((n) => n.id === nid)?.name || nid)
          .join(', ');
        fxList.push({
          label: `🗡️ ${names} Kalıcı -%${Math.round(e.weakenEnemyNodes.pct * 100)} Güç`,
          tone: 'good',
        });
      }
      if (e.spawnTreasureCaravan) {
        fxList.push({ label: '🏴 Haritada Özel Hazine Kervanı Belirdi!', tone: 'info' });
      }
      if (e.spawnEliteChallenger) {
        fxList.push({ label: '⚔️ Haritada Meydan Okuma Alayı Belirdi!', tone: 'info' });
      }
      if (e.akce) fxList.push({ label: `${e.akce > 0 ? '+' : ''}${e.akce}🪙 Akçe`, tone: e.akce > 0 ? 'good' : 'warn' });
      if (e.nam) fxList.push({ label: `${e.nam > 0 ? '+' : ''}${e.nam}👑 Nam`, tone: e.nam > 0 ? 'good' : 'warn' });
      if (e.moral) fxList.push({ label: `${e.moral > 0 ? '+' : ''}${e.moral}🔥 Dirlik`, tone: e.moral > 0 ? 'good' : 'warn' });
      if (e.azik) fxList.push({ label: `${e.azik > 0 ? '+' : ''}${e.azik}🍞 Azık`, tone: e.azik > 0 ? 'good' : 'warn' });
      if (e.demir) fxList.push({ label: `${e.demir > 0 ? '+' : ''}${e.demir}⛓️ Demir`, tone: e.demir > 0 ? 'good' : 'warn' });
      if (e.kereste) fxList.push({ label: `${e.kereste > 0 ? '+' : ''}${e.kereste}🪵 Kereste`, tone: e.kereste > 0 ? 'good' : 'warn' });
      if (e.addRecruit) fxList.push({ label: '🛡️ +1 Yeni Gönüllü Asker', tone: 'good' });
      if (e.healAll) fxList.push({ label: '🌿 Tüm Birlik Tam İyileşti', tone: 'good' });
      if (e.giveConsumableId && CONSUMABLES[e.giveConsumableId]) {
        const c = CONSUMABLES[e.giveConsumableId];
        fxList.push({ label: `${c.icon} +1 ${c.name}`, tone: 'good' });
      }
      if (e.allTribesRelationDelta) {
        fxList.push({
          label: `🤝 Tüm Obalar ${e.allTribesRelationDelta > 0 ? '+' : ''}${e.allTribesRelationDelta} İlişki`,
          tone: e.allTribesRelationDelta > 0 ? 'good' : 'warn',
        });
      }
      if (e.factionId && e.factionRelationDelta) {
        const fName = (next.worldFactions || INITIAL_WORLD_FACTIONS)[e.factionId]?.name || e.factionId;
        fxList.push({
          label: `👑 ${fName.split(' ')[0]} ${e.factionRelationDelta > 0 ? '+' : ''}${e.factionRelationDelta} İlişki`,
          tone: e.factionRelationDelta > 0 ? 'good' : 'warn',
        });
      }

      const warnCount = fxList.filter((f) => f.tone === 'warn').length;
      const goodCount = fxList.filter((f) => f.tone === 'good' || f.tone === 'info').length;
      const isAdverse = riskTriggered || (warnCount > goodCount && !e.activateDecree && !e.grantTrait);

      next.lastDivanDecision = {
        id: `dec_${Date.now()}`,
        title: dialogue.title,
        speakerName: dialogue.speakerName,
        choiceLabel: choice.label,
        narrative: `${e.logText}${extraEffectNote}`,
        effects: fxList,
        isAdverse,
      };
    }
  }

  return syncRankAndQuests(next);
}

/** Convene a pending Divan / Turning Point IN PERSON inside the player's own Oba Bey Otağı (+Otağ Prestige!) */
export function conveneObaDivan(state: GameState): GameState {
  if (!state.pendingDivan) return state;
  const divanEvt = state.pendingDivan;
  const next: GameState = {
    ...state,
    activeDialogue: divanEvt,
    pendingDivan: null,
    pendingDivanDeadlineDay: null,
    lastDivanDay: state.day,
    nam: state.nam + 10,
    moral: Math.min(100, state.moral + 5),
    logs: addLog(
      state,
      `🏛️ Otağ Divanı bizzat kendi obanda toplandı (+10 Nam, +5 Dirlik prestij)!`,
      'good'
    ),
  };
  return syncRankAndQuests(next);
}

/** Postpone a pending Oba Divan by +5 days via messenger so distant campaigns are never interrupted! */
export function postponePendingDivan(state: GameState): GameState {
  if (!state.pendingDivan) return state;
  const baseDay = state.pendingDivanDeadlineDay || state.day + 10;
  return {
    ...state,
    pendingDivanDeadlineDay: baseDay + 5,
    logs: addLog(state, '🐎 Ulak gönderildi: Obadaki Divan 5 gün ertelendi.', 'info'),
  };
}

export function computeBattleResultTier(
  outcome: 'victory' | 'defeat' | 'retreat',
  playerHpRemainingRatio: number,
  killedCount: number,
  stats?: BattleCombatStats
): BattleResultTier {
  if (outcome === 'retreat') return 'taktik_ricat';

  const survivedRatio =
    stats && stats.playerTotal > 0 ? stats.playerSurvived / stats.playerTotal : playerHpRemainingRatio;

  if (outcome === 'victory') {
    if (playerHpRemainingRatio >= 0.7 && killedCount === 0 && survivedRatio >= 0.85) {
      return 'mutlak_zafer';
    }
    if (
      playerHpRemainingRatio <= 0.32 ||
      survivedRatio <= 0.45 ||
      (killedCount >= 2 && playerHpRemainingRatio < 0.5)
    ) {
      return 'pirus_zaferi';
    }
    return 'zafer';
  }

  const enemyHpRatio = stats?.enemyHpRemainingRatio ?? 0.5;
  const enemyDefeatedRatio =
    stats && stats.enemyTotal > 0 ? stats.enemiesDefeated / stats.enemyTotal : 1 - enemyHpRatio;
  const reachedFinalStage =
    stats && stats.totalStages && stats.totalStages > 1
      ? (stats.stageReached || 1) >= stats.totalStages
      : true;

  if ((reachedFinalStage && enemyHpRatio <= 0.28) || enemyDefeatedRatio >= 0.72) {
    return 'kilpayi_maglubiyet';
  }
  if (enemyHpRatio >= 0.65 && enemyDefeatedRatio <= 0.35) {
    return 'agir_yenilgi';
  }
  return 'maglubiyet';
}

function buildTieredNarrative(
  tier: BattleResultTier,
  stats?: BattleCombatStats
): BattleCombatStats | undefined {
  if (!stats) return undefined;
  const { durationSec: dur, enemiesDefeated, playerSurvived, decisiveTactic, blockedHits = 0 } = stats;
  const defNote = blockedHits >= 4 ? ` (${blockedHits} darbe kalkanla kırıldı)` : '';

  const textMap: Record<BattleResultTier, string> = {
    mutlak_zafer: `${dur} saniyede ezici bir üstünlük! «${decisiveTactic}» hamlen düşmanı dağıttı; ${enemiesDefeated} düşman devrilirken ordun neredeyse yara almadı${defNote}!`,
    zafer: `${dur} saniye süren çetin çarpışmada «${decisiveTactic}» belirleyici oldu; ${enemiesDefeated} düşman savaşçısı bozguna uğratıldı${defNote}!`,
    pirus_zaferi: `${dur} saniye süren kanlı çarpışmadan galip çıktın ama bedeli ağır oldu: ${enemiesDefeated} düşman düşerken yalnızca ${playerSurvived} yiğit ayakta kalabildi${defNote}.`,
    taktik_ricat: `${dur} saniye direndikten sonra ${playerSurvived} yiğit düzenli biçimde çekildi; ${enemiesDefeated} düşman etkisiz bırakıldı${defNote}.`,
    kilpayi_maglubiyet: `${dur} saniye destansı direniş! ${enemiesDefeated} düşman devrildi ve zafer neredeyse elindeydi, ancak son anda hat kırıldı${defNote}.`,
    maglubiyet: `${dur} saniye süren zorlu muharebede düşman baskısı ağır bastı; ${enemiesDefeated} düşman devrildi ancak ordu çekilmek zorunda kaldı${defNote}.`,
    agir_yenilgi: `${dur} saniye içinde düşman safları ordunu ezdi geçti; yalnızca ${enemiesDefeated} düşman düşürülebildi ve birlik ağır bozguna uğradı.`,
  };

  return {
    ...stats,
    narrative: textMap[tier],
  };
}

/** Shared heavy defeat consequence processor: captivity days, Akçe, items/consumables, cargo, fallen & captured soldiers! */
function applyHeavyDefeatPenalties(
  state: GameState,
  preTier: BattleResultTier,
  deathReduction: number
): {
  next: GameState;
  akceDelta: number;
  azikDelta: number;
  namDelta: number;
  lostCargoCount: number;
  killedNames: string[];
  woundedNames: string[];
  capturedSoldiers: string[];
  lostItems: string[];
  captivityDays: number;
} {
  const next: GameState = { ...state };
  const diffMult = (DIFFICULTY_DEFS[state.difficulty || 'normal'] || DIFFICULTY_DEFS.normal).defeatLossMult;
  const akceLossPct = Math.min(
    0.72,
    (preTier === 'kilpayi_maglubiyet' ? 0.26 : preTier === 'agir_yenilgi' ? 0.55 : 0.42) * diffMult
  );
  const azikLossPct = Math.min(
    0.65,
    (preTier === 'kilpayi_maglubiyet' ? 0.22 : preTier === 'agir_yenilgi' ? 0.45 : 0.35) * diffMult
  );
  const moralLoss = Math.round((preTier === 'kilpayi_maglubiyet' ? 12 : preTier === 'agir_yenilgi' ? 28 : 20) * diffMult);
  const cargoLossPct = Math.min(
    0.85,
    (preTier === 'kilpayi_maglubiyet' ? 0.35 : preTier === 'agir_yenilgi' ? 0.75 : 0.55) * diffMult
  );
  const baseDeathChance = Math.min(
    0.55,
    (preTier === 'kilpayi_maglubiyet' ? 0.26 : preTier === 'agir_yenilgi' ? 0.45 : 0.36) * diffMult
  );
  const captureChance = Math.min(
    0.5,
    (preTier === 'kilpayi_maglubiyet' ? 0.16 : preTier === 'agir_yenilgi' ? 0.42 : 0.28) * diffMult
  );

  const akceDelta = -Math.round(next.akce * akceLossPct);
  const azikDelta = -Math.min(next.azik, Math.max(3, Math.round(next.azik * azikLossPct)));
  next.akce = Math.max(0, next.akce + akceDelta);
  next.azik = Math.max(0, next.azik + azikDelta);
  next.moral = Math.max(5, next.moral - moralLoss);
  const namDelta =
    preTier === 'kilpayi_maglubiyet'
      ? 2
      : -Math.min(next.nam, preTier === 'agir_yenilgi' ? 18 : 12);
  next.nam = Math.max(0, next.nam + namDelta);

  let lostCargoCount = 0;
  const newCargo = { ...next.cargo };
  (Object.keys(newCargo) as TradeGoodId[]).forEach((g) => {
    if (newCargo[g] > 0) {
      const lost = Math.ceil(newCargo[g] * cargoLossPct);
      newCargo[g] -= lost;
      lostCargoCount += lost;
    }
  });
  next.cargo = newCargo;

  // Steal inventory equipment (or non-legendary equipped item if inventory is empty!) + 1 consumable
  const lostItems: string[] = [];
  const itemsToLose = preTier === 'agir_yenilgi' ? 2 : 1;
  const nextInv = [...next.inventory];
  for (let i = 0; i < itemsToLose && nextInv.length > 0; i++) {
    const idx = Math.floor(Math.random() * nextInv.length);
    const removed = nextInv.splice(idx, 1)[0];
    if (removed) lostItems.push(removed.name);
  }
  next.inventory = nextInv;

  if (lostItems.length === 0 && preTier !== 'kilpayi_maglubiyet' && Math.random() < 0.48) {
    const stealSlots: ('helmet' | 'armor' | 'weapon' | 'mount')[] = ['helmet', 'mount', 'armor', 'weapon'];
    const stealable = stealSlots.filter(
      (sl) => next.equipped[sl] && next.equipped[sl]!.rarity !== 'efsanevi'
    );
    if (stealable.length > 0) {
      const pickedSlot = stealable[Math.floor(Math.random() * stealable.length)];
      const stripped = next.equipped[pickedSlot]!;
      next.equipped = { ...next.equipped, [pickedSlot]: null };
      lostItems.push(`${stripped.name} (Kuşanılı)`);
    }
  }

  const consKeys = (Object.keys(next.consumables || {}) as ConsumableId[]).filter(
    (k) => (next.consumables?.[k] || 0) > 0
  );
  if (consKeys.length > 0) {
    const pickedCons = consKeys[Math.floor(Math.random() * consKeys.length)];
    next.consumables = {
      ...next.consumables,
      [pickedCons]: Math.max(0, (next.consumables[pickedCons] || 0) - 1),
    };
    lostItems.push(`1x ${CONSUMABLES[pickedCons].name}`);
  }

  // Captivity days (player held prisoner before escaping / being ransomed back to Oba!)
  const captivityDays =
    preTier === 'agir_yenilgi'
      ? 3 + Math.floor(Math.random() * 2) // 3-4 days
      : preTier === 'maglubiyet'
        ? 2 + Math.floor(Math.random() * 2) // 2-3 days
        : Math.random() < 0.55
          ? 1 + Math.floor(Math.random() * 2) // 1-2 days
          : 0;

  if (captivityDays > 0) {
    next.day += captivityDays;
    const seasonIdx = Math.floor((next.day - 1) / DAYS_PER_SEASON) % SEASONS.length;
    next.season = SEASONS[seasonIdx];
    next.timeOfDay = 'sabah';
    next.activeRegionId = 'bati_uc';
    next.currentNodeId = 'player_oba';
    next.playerMapPos = null;
  }

  // Fallen, Captured, and Wounded soldiers
  const killedNames: string[] = [];
  const woundedNames: string[] = [];
  const capturedSoldiers: string[] = [];
  const survivors: Soldier[] = [];
  for (const s of next.soldiers) {
    if (s.isHero) {
      woundedNames.push(s.name);
      survivors.push({ ...s, hp: Math.round(s.maxHp * 0.2), woundedDays: 3 });
      continue;
    }
    const isProtectedCompanion = s.isCompanion || s.name === 'Turgut';
    if (isProtectedCompanion) {
      woundedNames.push(s.name);
      survivors.push({ ...s, hp: Math.round(s.maxHp * 0.22), woundedDays: 4 });
      continue;
    }
    if (s.woundedDays > 0) {
      survivors.push(s);
      continue;
    }
    const deathChance = Math.max(0.14, baseDeathChance - deathReduction);
    const roll = Math.random();
    if (roll < deathChance) {
      killedNames.push(SOLDIER_ROLES[s.role].name);
      next.totalFallen += 1;
    } else if (roll < deathChance + captureChance) {
      capturedSoldiers.push(SOLDIER_ROLES[s.role].name);
    } else {
      woundedNames.push(SOLDIER_ROLES[s.role].name);
      survivors.push({ ...s, hp: Math.round(s.maxHp * 0.2), woundedDays: 4 });
    }
  }
  next.soldiers = survivors;

  return {
    next,
    akceDelta,
    azikDelta,
    namDelta,
    lostCargoCount,
    killedNames,
    woundedNames,
    capturedSoldiers,
    lostItems,
    captivityDays,
  };
}

/**
 * Battlefield-Synced Casualty, Mortality & Post-Battle HP Resolution
 * Connects actual battlefield deaths (`fallenSoldierIds`) and exact remaining HP (`soldierHpRatios`)
 * directly to the roster so hard battles carry real stakes, making Şifahane, Hekim Lokman,
 * troop armor upgrades, Oba Kışlası, and Akçe economy truly meaningful.
 */
function applyBattlefieldCasualties(params: {
  state: GameState;
  soldiers: Soldier[];
  playerHpRemainingRatio: number;
  stats?: BattleCombatStats;
  isSiege: boolean;
  isRetreat: boolean;
  deathReduction: number;
  gainedXp: number;
  killCreditChance: number;
}): {
  survivors: Soldier[];
  killedNames: string[];
  woundedNames: string[];
  fallenCount: number;
} {
  const {
    state,
    soldiers,
    playerHpRemainingRatio,
    stats,
    isSiege,
    isRetreat,
    deathReduction,
    gainedXp,
    killCreditChance,
  } = params;

  const hasExactFieldData =
    !!stats?.soldierHpRatios && Object.keys(stats.soldierHpRatios).length > 0;
  const fallenSet = new Set(stats?.fallenSoldierIds || []);
  const hpRatios = stats?.soldierHpRatios || {};
  const intensity = Math.max(0.08, 1 - playerHpRemainingRatio);
  const diffMod =
    state.difficulty === 'hard' ? 0.08 : state.difficulty === 'easy' ? -0.08 : 0;

  const killedNames: string[] = [];
  const woundedNames: string[] = [];
  const survivors: Soldier[] = [];
  let fallenCount = 0;

  for (const s of soldiers) {
    // Non-combatants & already-wounded soldiers did not take the field
    if ((s.woundedDays > 0 && !s.isHero) || s.isNonCombatant) {
      survivors.push(s);
      continue;
    }

    const displayName = s.isHero || s.isCompanion ? s.name : SOLDIER_ROLES[s.role].name;
    const roleTier =
      s.role === 'acemi'
        ? 1
        : s.role === 'bolukbasi' || s.role === 'sipahi' || s.role === 'usta_kemankes' || s.role === 'bey'
          ? 3
          : 2;
    // Unarmored raw recruits face higher lethality; heavily armored Tier 3 veterans survive better
    const tierMortalityMod = roleTier <= 1 ? 0.1 : roleTier >= 3 ? -0.09 : 0;

    // Determine exact battlefield fate (fallen to 0 HP or exact remaining HP ratio)
    let fellOnField = false;
    let remainingRatio = s.hp / Math.max(1, s.maxHp);

    if (hasExactFieldData && hpRatios[s.id] !== undefined) {
      fellOnField = fallenSet.has(s.id) || hpRatios[s.id] <= 0.001;
      remainingRatio = hpRatios[s.id];
    } else {
      // Realistic fallback if no per-soldier telemetry was supplied
      const mult = isSiege ? 0.85 + Math.random() * 0.75 : 0.72 + Math.random() * 0.7;
      const dmg = Math.round(s.maxHp * intensity * mult);
      const nextHp = Math.max(0, s.hp - dmg);
      fellOnField = nextHp <= 0;
      remainingRatio = nextHp / Math.max(1, s.maxHp);
    }

    // 1. Hero never permadies, but keeps authentic post-battle wounds/HP
    if (s.isHero) {
      const heroHp = fellOnField
        ? Math.max(12, Math.round(s.maxHp * 0.22))
        : Math.max(14, Math.round(s.maxHp * remainingRatio));
      survivors.push({
        ...s,
        hp: heroHp,
        xp: s.xp + gainedXp,
        kills: s.kills + (!isRetreat && Math.random() < killCreditChance ? 1 : 0),
      });
      continue;
    }

    // 2. Fallen to 0 HP on the battlefield!
    if (fellOnField) {
      if (s.isCompanion) {
        // Story companions are grievously wounded rather than permanently deleted
        woundedNames.push(displayName);
        survivors.push({
          ...s,
          hp: 14,
          woundedDays: isSiege ? 4 : 3,
          xp: s.xp + Math.round(gainedXp * 0.65),
        });
        continue;
      }

      const baseMortality = (isSiege ? 0.56 : 0.44) + (isRetreat ? 0.12 : 0);
      const loyalSurvivalEdge = s.fromOwnOba ? 0.08 : 0;
      const deathChance = Math.max(
        0.16,
        Math.min(0.82, baseMortality + tierMortalityMod + diffMod - deathReduction - loyalSurvivalEdge)
      );
      if (Math.random() < deathChance) {
        killedNames.push(displayName);
        fallenCount += 1;
        continue;
      } else {
        woundedNames.push(displayName);
        survivors.push({
          ...s,
          hp: 12,
          woundedDays: isSiege ? 4 : 3,
          xp: s.xp + Math.round(gainedXp * 0.6),
        });
        continue;
      }
    }

    // 3. Survived on the battlefield — apply real HP carryover & critical wound checks
    const carriedHp = Math.max(12, Math.round(s.maxHp * remainingRatio));

    // Barely clinging to life (<= 24% HP): real risk of heavy injury or succumbing in brutal sieges
    if (remainingRatio <= 0.24) {
      if (!s.isCompanion && (isSiege || remainingRatio <= 0.14)) {
        const bleedOutChance = Math.max(
          0.05,
          Math.min(0.32, (isSiege ? 0.22 : 0.15) + tierMortalityMod * 0.6 + diffMod - deathReduction * 0.7)
        );
        if (Math.random() < bleedOutChance) {
          killedNames.push(displayName);
          fallenCount += 1;
          continue;
        }
      }
      woundedNames.push(displayName);
      survivors.push({
        ...s,
        hp: carriedHp,
        woundedDays: isSiege ? 3 : 2,
        xp: s.xp + gainedXp,
        kills: s.kills + (!isRetreat && Math.random() < killCreditChance ? 1 : 0),
      });
      continue;
    }

    // Moderate battlefield wounds (25%..42% HP): keep low HP & occasional 1-day recovery
    const lightWoundDays = remainingRatio <= 0.42 && Math.random() < 0.3 ? 1 : 0;
    if (lightWoundDays > 0) {
      woundedNames.push(displayName);
    }

    survivors.push({
      ...s,
      hp: carriedHp,
      woundedDays: lightWoundDays,
      xp: s.xp + gainedXp,
      kills: s.kills + (!isRetreat && Math.random() < killCreditChance ? 1 : 0),
    });
  }

  return { survivors, killedNames, woundedNames, fallenCount };
}

/**
 * Dynamic Battle Reward Formula — Scales Akçe & Nam honestly by defeated enemy's
 * power, rank/tier, enemy type, and relative challenge vs the player's own army!
 * (Weak enemies yield modest spoils; elite/fortress/overwhelming foes yield rich glory!)
 */
function computeDynamicBattleRewards(params: {
  playerPower: number;
  enemyPower: number;
  enemyCount: number;
  enemyType: 'bandit' | 'patrol' | 'caravan' | 'elite' | 'raid' | 'fortress' | 'mongol' | 'boss';
  resultTier: BattleResultTier;
  baseAkceHint?: number;
  baseNamHint?: number;
}): { akce: number; nam: number } {
  const { playerPower, enemyPower, enemyCount, enemyType, resultTier, baseAkceHint, baseNamHint } = params;

  // 1. Challenge ratio: defeating a much weaker foe pays noticeably less; beating equal/stronger foes pays much more!
  const ratio = enemyPower / Math.max(35, playerPower);
  const challengeAkceMult =
    ratio < 0.5
      ? 0.42 + ratio * 0.4
      : ratio < 0.85
        ? 0.62 + (ratio - 0.5) * 0.95
        : ratio <= 1.2
          ? 0.96 + (ratio - 0.85) * 0.65
          : Math.min(1.85, 1.19 + (ratio - 1.2) * 0.72);
  const challengeNamMult =
    ratio < 0.5
      ? 0.32 + ratio * 0.36
      : ratio < 0.85
        ? 0.5 + (ratio - 0.5) * 1.1
        : ratio <= 1.2
          ? 0.9 + (ratio - 0.85) * 0.85
          : Math.min(2.0, 1.2 + (ratio - 1.2) * 0.85);

  // 2. Enemy class / rank type multipliers
  const typeWeights: Record<typeof enemyType, { akce: number; nam: number }> = {
    bandit: { akce: 0.76, nam: 0.72 },
    patrol: { akce: 0.92, nam: 0.92 },
    caravan: { akce: 1.48, nam: 0.7 },
    raid: { akce: 1.05, nam: 1.18 },
    elite: { akce: 1.32, nam: 1.42 },
    fortress: { akce: 1.38, nam: 1.5 },
    mongol: { akce: 1.52, nam: 1.62 },
    boss: { akce: 1.68, nam: 1.8 },
  };
  const tw = typeWeights[enemyType];

  // 3. Base value driven by actual enemy power & headcount (sublinear taper so high-power late strongholds never inflate economy!)
  const powerBaseAkce = 16 + Math.pow(Math.max(15, enemyPower), 0.72) * 3.1 + enemyCount * 2.2;
  const powerBaseNam = 4 + Math.pow(Math.max(15, enemyPower), 0.62) * 1.15 + enemyCount * 0.4;
  const blendedAkce = baseAkceHint ? powerBaseAkce * 0.68 + baseAkceHint * 0.32 : powerBaseAkce;
  const blendedNam = baseNamHint ? powerBaseNam * 0.72 + baseNamHint * 0.28 : powerBaseNam;

  // 4. Victory tier quality & subtle organic variance (±7%)
  const tierAkce = resultTier === 'mutlak_zafer' ? 1.16 : resultTier === 'pirus_zaferi' ? 0.82 : 1.0;
  const tierNam = resultTier === 'mutlak_zafer' ? 1.22 : resultTier === 'pirus_zaferi' ? 0.78 : 1.0;
  const variance = 0.93 + Math.random() * 0.14;

  const akce = Math.max(12, Math.round(blendedAkce * tw.akce * challengeAkceMult * tierAkce * variance));
  const nam = Math.max(3, Math.round(blendedNam * tw.nam * challengeNamMult * tierNam * variance));
  return { akce, nam };
}

export function resolveBattleOutcome(
  state: GameState,
  outcome: 'victory' | 'defeat' | 'retreat',
  allyTribeId: TribeId | null,
  playerHpRemainingRatio: number,
  stats?: BattleCombatStats
): GameState {
  const nodeId = state.activeBattleNodeId;
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node) return { ...state, activeBattleNodeId: null };

  let next: GameState = {
    ...state,
    activeBattleNodeId: null,
    battleBuffs: { atkBoost: false, startKpBonus: 0, merhemProtected: false },
  };

  let allyHelped: string | undefined;
  if (allyTribeId) {
    const tr = next.tribes[allyTribeId];
    allyHelped = tr.name;
    next.tribes = {
      ...next.tribes,
      [allyTribeId]: { ...tr, allyCooldownDays: 6 },
    };
  }

  const killedNames: string[] = [];
  const woundedNames: string[] = [];
  let capturedSoldiers: string[] = [];
  let lostItems: string[] = [];
  let captivityDays = 0;
  let akceDelta = 0;
  let azikDelta = 0;
  let demirDelta = 0;
  let keresteDelta = 0;
  let namDelta = 0;
  let lostCargoCount = 0;
  let lootedItem: EquipmentItem | undefined;
  let capturedNode = false;

  const deathReduction =
    (next.buildings.sifahane === 1 ? 0.06 : next.buildings.sifahane === 2 ? 0.12 : next.buildings.sifahane >= 3 ? 0.18 : 0) +
    (next.companions?.includes('lokman') ? 0.1 : 0) +
    (state.battleBuffs?.merhemProtected ? 0.18 : 0);

  if (outcome === 'victory') {
    next.battlesWon += 1;
    capturedNode = true;
    next.nodes = next.nodes.map((n) =>
      n.id === node.id ? { ...n, controlledBy: 'player' } : n
    );
    const defeatedWarlord = getWarlordByNodeId(node.id);
    if (defeatedWarlord) {
      next.worldNews = [
        {
          id: `wldown_${next.day}_${defeatedWarlord.id}`,
          day: next.day,
          icon: '🏆',
          headline: `${defeatedWarlord.name} Bertaraf Edildi!`,
          detail: defeatedWarlord.defeatEpitaph,
          tone: 'omen' as const,
        },
        ...(next.worldNews || []),
      ].slice(0, 18);
    }
    next.roamingEntities = spawnRegionWarbands(
      next.nodes,
      node.regionId,
      next.roamingEntities || [],
      next.rank,
      computeQuickSquadPower(next)
    );

    const dirlikXpMult = getDirlikEffects(next.moral).xpMult;
    const effNodeStrForXp = getEffectiveNodeStrength(state, node);
    const gainedXp = Math.round(
      (24 + Math.round(Math.pow(Math.max(15, effNodeStrForXp.power), 0.58) * 1.45)) * dirlikXpMult
    );
    const cas = applyBattlefieldCasualties({
      state: next,
      soldiers: next.soldiers,
      playerHpRemainingRatio,
      stats,
      isSiege: true,
      isRetreat: false,
      deathReduction,
      gainedXp,
      killCreditChance: 0.6,
    });
    next.soldiers = cas.survivors;
    killedNames.push(...cas.killedNames);
    woundedNames.push(...cas.woundedNames);
    next.totalFallen += cas.fallenCount;

    const resultTier = computeBattleResultTier('victory', playerHpRemainingRatio, killedNames.length, stats);
    const rew = node.captureReward || { akce: 80, azik: 10, demir: 3, kereste: 4, nam: 28 };
    const effNodeStr = getEffectiveNodeStrength(state, node);
    const enemyPow = effNodeStr.power;
    const enemyCnt = effNodeStr.count;
    const enemyType: 'bandit' | 'fortress' | 'mongol' | 'boss' = node.isBoss
      ? 'boss'
      : node.type === 'mongol'
        ? 'mongol'
        : node.type === 'fortress'
          ? 'fortress'
          : 'bandit';
    const dynRew = computeDynamicBattleRewards({
      playerPower: computeQuickSquadPower(state),
      enemyPower: enemyPow,
      enemyCount: enemyCnt,
      enemyType,
      resultTier,
      baseAkceHint: rew.akce,
      baseNamHint: rew.nam,
    });
    const namBonusMult =
      (next.beylikTraits?.includes('demir_intikam') ? 1.15 : 1.0) *
      (DIFFICULTY_DEFS[next.difficulty || 'normal']?.namMult || 1.0) *
      getWorldFactionEffects(next).selcukluNamMult;
    const moralGain =
      (resultTier === 'mutlak_zafer' ? 16 : resultTier === 'pirus_zaferi' ? 3 : 12) +
      (next.beylikTraits?.includes('bagimsiz_sancak') ? 5 : 0);

    akceDelta = dynRew.akce;
    azikDelta = rew.azik;
    demirDelta = rew.demir;
    keresteDelta = rew.kereste;
    namDelta = Math.max(4, Math.round(dynRew.nam * namBonusMult));

    next.akce += akceDelta;
    next.azik += azikDelta;
    next.demir += demirDelta;
    next.kereste += keresteDelta;
    next.nam += namDelta;
    next.moral = Math.min(100, next.moral + moralGain);

    // Equipment drops are rare and capped at Sv.1-Sv.2 — Sv.3 Usta & Sv.4 Efsanevi gear are Market-only!
    const battleDropChance = node.isBoss ? 0.22 : resultTier === 'mutlak_zafer' ? 0.12 : 0.07;
    if (Math.random() < battleDropChance) {
      const tier: EquipmentItem['rarity'][] = node.isBoss
        ? ['seckin']
        : Math.random() < 0.78
          ? ['siradan']
          : ['seckin'];
      const candidates = EQUIPMENT_CATALOG.filter((e) => tier.includes(e.rarity));
      if (candidates.length > 0) {
        lootedItem = { ...candidates[Math.floor(Math.random() * candidates.length)], upgradeLevel: 0 };
        next.inventory = [...next.inventory, lootedItem];
      }
    }

    let lootedConsumable: ConsumableId | undefined;
    const dropPool: ConsumableId[] = ['sandik', 'merhem', 'bileme', 'kimiz', 'boru'];
    lootedConsumable = dropPool[Math.floor(Math.random() * dropPool.length)];
    const curCons = { ...EMPTY_CONSUMABLES, ...(next.consumables || {}) };
    next.consumables = {
      ...curCons,
      [lootedConsumable]: (curCons[lootedConsumable] || 0) + 1,
    };

    const logHead =
      resultTier === 'mutlak_zafer'
        ? 'MUTLAK ZAFER!'
        : resultTier === 'pirus_zaferi'
          ? 'PİRUS ZAFERİ!'
          : 'ZAFER!';
    next.logs = addLog(next, `${logHead} ${node.name} fethedildi (+${akceDelta} Akçe, +${namDelta} Nam).`, 'battle');
    if (node.id === 'kostantiniye_sur' && !next.kostantiniyeConquered) {
      next.kostantiniyeConquered = true;
      next.pendingFatihFinale = true;
      next.campaignWon = true;
      next.logs = addLog(
        next,
        `👑 TARİH YAZILDI! ${next.playerName}, Theodosius Surlarını aşıp KOSTANTİNİYE’Yİ FETHETTİ!`,
        'good'
      );
    }
    const summaryWin: BattleResultSummary = {
      outcome,
      resultTier,
      nodeId: node.id,
      nodeName: node.name,
      killedNames,
      woundedNames,
      akceDelta,
      azikDelta,
      demirDelta,
      keresteDelta,
      namDelta,
      lostCargoCount,
      lootedItem,
      lootedConsumable,
      capturedNode,
      allyHelped,
      stats: buildTieredNarrative(resultTier, stats),
    };
    next.lastBattleResult = summaryWin;
    return syncRankAndQuests(next);
  } else if (outcome === 'retreat') {
    azikDelta = -Math.min(next.azik, 4);
    next.azik += azikDelta;
    next.moral = Math.max(10, next.moral - 10);
    next.currentNodeId = next.previousNodeId;
    const retreatCas = applyBattlefieldCasualties({
      state: next,
      soldiers: next.soldiers,
      playerHpRemainingRatio,
      stats,
      isSiege: true,
      isRetreat: true,
      deathReduction,
      gainedXp: 6,
      killCreditChance: 0,
    });
    next.soldiers = retreatCas.survivors;
    killedNames.push(...retreatCas.killedNames);
    woundedNames.push(...retreatCas.woundedNames);
    next.totalFallen += retreatCas.fallenCount;
    const casNote =
      killedNames.length > 0 || woundedNames.length > 0
        ? ` (${killedNames.length} şehit, ${woundedNames.length} yaralı)`
        : '';
    next.logs = addLog(next, `Taktik Ricat! ${node.name} önünden çekildin${casNote}.`, 'warn');
  } else {
    next.battlesLost += 1;
    const preTier = computeBattleResultTier('defeat', playerHpRemainingRatio, 0, stats);
    const pen = applyHeavyDefeatPenalties(next, preTier, deathReduction);
    next = pen.next;
    akceDelta = pen.akceDelta;
    azikDelta = pen.azikDelta;
    namDelta = pen.namDelta;
    lostCargoCount = pen.lostCargoCount;
    killedNames.push(...pen.killedNames);
    woundedNames.push(...pen.woundedNames);
    capturedSoldiers = pen.capturedSoldiers;
    lostItems = pen.lostItems;
    captivityDays = pen.captivityDays;
    next.activeRegionId = 'bati_uc';
    next.currentNodeId = 'player_oba';
    next.playerMapPos = null;

    const logHead =
      preTier === 'kilpayi_maglubiyet'
        ? 'KILPAYI MAĞLUBİYET!'
        : preTier === 'agir_yenilgi'
          ? 'AĞIR YENİLGİ!'
          : 'YENİLGİ!';
    next.logs = addLog(
      next,
      `${logHead} ${node.name}’da bozgun!${captivityDays > 0 ? ` ⛓️ ${captivityDays} gün esir düştün,` : ''} ${Math.abs(akceDelta)} Akçe, ${killedNames.length} şehit, ${capturedSoldiers.length} esir, ${lostItems.length} eşya kaybedildi!`,
      'warn'
    );
  }

  const finalTier = computeBattleResultTier(outcome, playerHpRemainingRatio, killedNames.length, stats);
  const summary: BattleResultSummary = {
    outcome,
    resultTier: finalTier,
    nodeId: node.id,
    nodeName: node.name,
    killedNames,
    woundedNames,
    akceDelta,
    azikDelta,
    demirDelta,
    keresteDelta,
    namDelta,
    lostCargoCount,
    lootedItem,
    capturedNode,
    captivityDays: captivityDays > 0 ? captivityDays : undefined,
    lostItems: lostItems.length > 0 ? lostItems : undefined,
    capturedSoldiers: capturedSoldiers.length > 0 ? capturedSoldiers : undefined,
    allyHelped,
    stats: buildTieredNarrative(finalTier, stats),
  };

  next.lastBattleResult = summary;
  return syncRankAndQuests(next);
}

export function upgradeBuilding(state: GameState, id: BuildingId): GameState {
  const def = BUILDINGS[id];
  const curLv = state.buildings[id];
  if (curLv >= def.maxLevel) return state;
  const activeList = state.activeConstructions || [];
  if (activeList.some((c) => c.buildingId === id)) return state;

  const spec = def.levels[curLv];
  const disc =
    (state.companions?.includes('balaban') ? 0.85 : 1.0) *
    (state.activeDecree?.id === 'demir_seferi' ? 0.8 : 1.0);
  const costAkce = Math.round(spec.costAkce * disc);
  const costKereste = spec.costKereste > 0 ? Math.max(1, Math.round(spec.costKereste * disc)) : 0;
  const costDemir = spec.costDemir > 0 ? Math.max(1, Math.round(spec.costDemir * disc)) : 0;
  if (state.akce < costAkce || state.kereste < costKereste || state.demir < costDemir) {
    return state;
  }

  const totalDays = Math.max(1, spec.buildDays || curLv * 2 + 2);
  const job: BuildingConstruction = {
    buildingId: id,
    targetLevel: curLv + 1,
    title: spec.title,
    daysRemaining: totalDays,
    totalDays,
  };
  const nextQueue = [...activeList, job];
  const queuePos = nextQueue.length;
  const cumulativeDays = nextQueue.reduce((sum, item) => sum + item.daysRemaining, 0);

  const next: GameState = {
    ...state,
    akce: state.akce - costAkce,
    kereste: state.kereste - costKereste,
    demir: state.demir - costDemir,
    activeConstructions: nextQueue,
    logs: addLog(
      state,
      queuePos > 1
        ? `🔨 ${def.name} (${spec.title}) inşaat kuyruğuna eklendi (#${queuePos} sıra • Kendi süresi ${totalDays}g • Toplam ${cumulativeDays} gün).`
        : `🔨 ${def.name} (${spec.title}) inşaatı başladı — ${totalDays} oyun günü sürecek.`,
      'info'
    ),
  };

  return syncRankAndQuests(next);
}

export function restInStronghold(state: GameState, nodeId: string): GameState {
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node || node.controlledBy !== 'player') return state;
  let next: GameState = {
    ...state,
    moral: Math.min(100, state.moral + 10),
    soldiers: state.soldiers.map((s) => ({
      ...s,
      hp: Math.min(s.maxHp, s.hp + 38 + (node.garrisonLevel || 0) * 10),
      woundedDays: Math.max(0, s.woundedDays - 2),
    })),
  };
  next = advanceDay(next, 2);
  next.logs = addLog(next, `🏰 ${node.name} yerleşkende yarım gün dinlenildi ve yaralar sarıldı (+10 Dirlik).`, 'good');
  return next;
}

export function removeRoamingEntity(state: GameState, entityId: string): GameState {
  return {
    ...state,
    roamingEntities: (state.roamingEntities || []).filter((r) => r.id !== entityId),
  };
}

/** Per-settlement recruit limit & multi-day replenishment cooldown */
export function getSettlementRecruitQuota(
  state: GameState,
  nodeId: string
): {
  maxBatch: number;
  cooldownDays: number;
  taken: number;
  remaining: number;
  daysUntilReset: number;
  onCooldown: boolean;
} {
  const node = state.nodes.find((n) => n.id === nodeId);
  const isOwnOba = nodeId === 'player_oba' || node?.type === 'oba';
  const maxBatch = isOwnOba
    ? 4 + (state.buildings.kisla || 0)
    : node?.type === 'city' || node?.type === 'tribe'
      ? 3
      : 2;
  const cooldownDays = isOwnOba ? 3 : 4;
  const rec = state.settlementRecruitState?.[nodeId];
  if (!rec) {
    return { maxBatch, cooldownDays, taken: 0, remaining: maxBatch, daysUntilReset: 0, onCooldown: false };
  }
  if (rec.cooldownUntilDay > state.day) {
    return {
      maxBatch,
      cooldownDays,
      taken: maxBatch,
      remaining: 0,
      daysUntilReset: rec.cooldownUntilDay - state.day,
      onCooldown: true,
    };
  }
  const taken = rec.cooldownUntilDay > 0 && state.day >= rec.cooldownUntilDay ? 0 : rec.taken;
  return {
    maxBatch,
    cooldownDays,
    taken,
    remaining: Math.max(0, maxBatch - taken),
    daysUntilReset: 0,
    onCooldown: false,
  };
}

export function recruitSoldier(
  state: GameState,
  role: SoldierRole,
  sourceNodeId?: string
): GameState {
  const def = SOLDIER_ROLES[role];
  if (state.soldiers.length >= getSquadCap(state)) return state;
  if (!hasReachedRank(state.rank, def.minRank)) return state;

  const activeNode =
    state.nodes.find((n) => n.id === (sourceNodeId || state.insideNodeId || state.currentNodeId)) || null;
  const fromOwnOba = activeNode?.id === 'player_oba' || activeNode?.type === 'oba';
  if (activeNode && !isRankedRecruitAvailableToday(state, activeNode.id, role)) return state;

  // Enforce per-settlement recruitment limit & multi-day replenishment cooldown
  const quotaNodeId = activeNode?.id || state.currentNodeId;
  const quota = getSettlementRecruitQuota(state, quotaNodeId);
  if (quota.onCooldown || quota.remaining <= 0) return state;

  const cost = getEffectiveRecruitCost(state, role, fromOwnOba);
  if (state.akce < cost) return state;
  if (def.requiresBuilding && state.buildings[def.requiresBuilding.id] < def.requiresBuilding.level) {
    return state;
  }

  const nextTaken = quota.taken + 1;
  const hitLimit = nextTaken >= quota.maxBatch;
  const nextRecruitMap = {
    ...(state.settlementRecruitState || {}),
    [quotaNodeId]: {
      taken: hitLimit ? 0 : nextTaken,
      cooldownUntilDay: hitLimit ? state.day + quota.cooldownDays : 0,
    },
  };

  const sol = createSoldier(role, undefined, false, { fromOwnOba });
  const moralBonus = fromOwnOba ? 2 : 0;
  return syncRankAndQuests({
    ...state,
    akce: state.akce - cost,
    moral: Math.min(100, state.moral + moralBonus),
    soldiers: [...state.soldiers, sol],
    settlementRecruitState: nextRecruitMap,
    logs: addLog(
      state,
      fromOwnOba
        ? `⛺ Kendi obandan sadık 1 ${def.name} bölüğüne katıldı (-${cost} Akçe, +2 Dirlik)${hitLimit ? ` • Yeni gönüllüler ${quota.cooldownDays} gün sonra hazır olacak.` : ''}`
        : `1 ${def.name} bölüğüne katıldı (-${cost} Akçe)${hitLimit ? ` • Bu yerleşkede yeni asker için ${quota.cooldownDays} gün bekleme başladı.` : ''}`,
      'good'
    ),
  });
}

export function promoteSoldier(state: GameState, soldierId: string, targetRole: SoldierRole): GameState {
  const targetDef = SOLDIER_ROLES[targetRole];
  const promoCost = Math.round(targetDef.recruitCost * 0.45);
  if (state.akce < promoCost) return state;
  if (
    targetDef.requiresBuilding &&
    state.buildings[targetDef.requiresBuilding.id] < targetDef.requiresBuilding.level
  ) {
    return state;
  }

  let promotedLabel = '';
  const soldiers = state.soldiers.map((s) => {
    if (s.id !== soldierId || s.xp < s.maxXp) return s;
    const keepPersonalName = s.isHero || s.isCompanion || s.name === 'Turgut';
    const obaHp = s.fromOwnOba ? 10 : 0;
    const obaAtk = s.fromOwnOba ? 2 : 0;
    const obaDef = s.fromOwnOba ? 1 : 0;
    promotedLabel = keepPersonalName ? s.name : SOLDIER_ROLES[s.role].name;
    return {
      ...s,
      name: keepPersonalName ? s.name : targetDef.name,
      role: targetRole,
      maxHp: targetDef.maxHp + obaHp,
      hp: targetDef.maxHp + obaHp,
      atk: targetDef.atk + obaAtk,
      def: targetDef.def + obaDef,
      upkeepAkce: targetDef.upkeepAkce,
      xp: 0,
      maxXp: 90,
    };
  });
  if (!promotedLabel) return state;

  return {
    ...state,
    akce: state.akce - promoCost,
    soldiers,
    nam: state.nam + 6,
    logs: addLog(state, `${promotedLabel} → ${targetDef.name} rütbesine terfi etti! (+6 Nam)`, 'good'),
  };
}

export function buyTradeGood(state: GameState, goodId: TradeGoodId, price: number): GameState {
  if (state.akce < price) return state;
  const { used, cap } = getCargoWeightAndCap(state);
  if (used + 2 > cap) return state;
  return {
    ...state,
    akce: state.akce - price,
    cargo: { ...state.cargo, [goodId]: state.cargo[goodId] + 1 },
    logs: addLog(state, `1 ${TRADE_GOODS[goodId].name} alındı (-${price} Akçe).`, 'info'),
  };
}

export function sellTradeGood(state: GameState, goodId: TradeGoodId, price: number): GameState {
  if (state.cargo[goodId] <= 0) return state;
  return syncRankAndQuests({
    ...state,
    akce: state.akce + price,
    cargo: { ...state.cargo, [goodId]: state.cargo[goodId] - 1 },
    logs: addLog(state, `1 ${TRADE_GOODS[goodId].name} satıldı (+${price} Akçe).`, 'good'),
  });
}

export interface LivingSupplyQuote {
  price: number;
  baseLocalPrice: number;
  surgePct: number;
  bulkSteps: number;
  localDiffPct: number; // negative = cheaper than average, positive = pricier
}

/** Returns each settlement's living economic character (cheaper local surplus vs scarcer imports) */
export function getSettlementEconomyProfile(
  state: GameState,
  node: MapNode
): {
  label: string;
  azikMult: number;
  keresteMult: number;
  demirMult: number;
} {
  let label = 'Dengeli Sınır Pazarı';
  let azikMult = 1.0;
  let keresteMult = 1.0;
  let demirMult = 1.0;

  if (node.id === 'yaylaci_oba' || node.id === 'player_oba') {
    label = '🌾 Yayla & Orman Bolluğu: Azık ve Kereste ucuz, Demir kıt';
    azikMult = 0.85;
    keresteMult = 0.86;
    demirMult = 1.18;
  } else if (node.id === 'kizilkaya_oba' || node.id === 'karadag_maden') {
    label = '⛏️ Maden Yakını: Demir çok avantajlı, Azık normal';
    azikMult = 1.05;
    keresteMult = 1.04;
    demirMult = 0.78;
  } else if (node.id === 'bozok_oba') {
    label = '🐎 Bozkır Obası: Azık uygun, maden ürünleri biraz pahalı';
    azikMult = 0.92;
    keresteMult = 1.08;
    demirMult = 1.1;
  } else if (node.type === 'city') {
    label = '🏛️ Büyük Şehir Çarşısı: Demir/Kereste bol, yoğun nüfusla Azık pahalı';
    azikMult = 1.14;
    keresteMult = 0.96;
    demirMult = 0.95;
  } else if (node.type === 'caravanserai') {
    label = '🐪 Kervansaray: Yol ikmal primi (Azık pahalı, ticaret malları canlı)';
    azikMult = 1.2;
    keresteMult = 1.06;
    demirMult = 1.06;
  } else {
    label = '🏰 Sınır Kalesi İkmali: Demir uygun, erzak taşımacılığı pahalı';
    azikMult = 1.16;
    keresteMult = 1.02;
    demirMult = 0.92;
  }

  // Seasonal & raid market pulses
  if (state.season === 'kis') {
    azikMult *= 1.18;
    label += ' • ❄️ Kış Kıtlığı (Azık +%18)';
  } else if (state.season === 'sonbahar') {
    azikMult *= 0.92;
  }

  if (state.activeRaid?.nodeId === node.id) {
    azikMult *= 1.25;
    keresteMult *= 1.2;
    demirMult *= 1.2;
    label = '🚨 Baskın Tehdidi: Pazar panikte — tüm malzemeler +%20-25!';
  }

  return { label, azikMult, keresteMult, demirMult };
}

export interface SettlementMarketGearStock {
  items: EquipmentItem[];
  tierBadge: string;
  description: string;
  daysUntilRefresh: number;
  prosperity: 'rich' | 'specialty' | 'modest';
}

function hashMarketSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 100;
}

/**
 * Dynamic, per-settlement rotating equipment stock:
 * - Refreshes every 4 game days per settlement (deterministic, zero flicker).
 * - Rich trade cities & caravanserais can carry Usta (Sv.3) and rare Efsanevi (Sv.4) pieces.
 * - Specialized obas excel in their craft (Kızılkaya: steel/armor, Bozok: warhorses/blades).
 * - Modest / poor / frontier settlements mostly stock Sıradan (Sv.1) & Seçkin (Sv.2).
 */
export function getSettlementMarketGear(
  state: GameState,
  node: MapNode
): SettlementMarketGearStock {
  const ROTATION_DAYS = 4;
  const safeDay = Math.max(1, state.day || 1);
  const cycle = Math.floor((safeDay - 1) / ROTATION_DAYS);
  const daysUntilRefresh = ROTATION_DAYS - ((safeDay - 1) % ROTATION_DAYS);

  type RarityOdds = Record<EquipmentItem['rarity'], number>;
  let tierBadge = 'Mütevazı Tezgâh';
  let description = 'Küçük sınır tezgâhı — çoğunlukla Sıradan ve Seçkin teçhizat bulunur.';
  let prosperity: SettlementMarketGearStock['prosperity'] = 'modest';
  let getOdds = (_slot: EquipmentItem['slot']): RarityOdds => ({
    siradan: 88,
    seckin: 42,
    usta: 6,
    efsanevi: 0,
  });

  if (node.id === 'kostantiniye_sur') {
    tierBadge = '👑 İmparatorluk Başkent Çarşısı';
    description = 'Fethedilmiş Kostantiniye’nin büyük çarşısı — en seçkin Usta İşi ve Efsanevi parçalar burada toplanır!';
    prosperity = 'rich';
    getOdds = () => ({ siradan: 55, seckin: 85, usta: 78, efsanevi: 46 });
  } else if (node.id === 'uskudar_ordugah') {
    tierBadge = '⚔️ Boğaz Sefer Çarşısı';
    description = 'Büyük kuşatma öncesi seçkin silah, zırh ve savaş atı tedarik merkezi.';
    prosperity = 'rich';
    getOdds = () => ({ siradan: 64, seckin: 82, usta: 68, efsanevi: 34 });
  } else if (node.id === 'karahisar_sehri') {
    tierBadge = 'Zengin Başkent Çarşısı';
    description = 'Anadolu’nun en büyük çarşısı — Seçkin, Usta İşi ve nadiren Efsanevi teçhizat düşer.';
    prosperity = 'rich';
    getOdds = () => ({ siradan: 72, seckin: 82, usta: 64, efsanevi: 34 });
  } else if (node.id === 'sogut_sehri') {
    tierBadge = 'Şehir Çarşısı';
    description = 'İşlek uç şehri pazarı — Sıradan & Seçkin bol, Usta İşi ve nadiren Efsanevi gelir.';
    prosperity = 'rich';
    getOdds = () => ({ siradan: 84, seckin: 76, usta: 46, efsanevi: 18 });
  } else if (node.type === 'caravanserai') {
    tierBadge = 'Kervansaray Çarşısı';
    description = 'Doğu-batı kervanlarının uğrak noktası — her birkaç günde farklı nadide parçalar gelir.';
    prosperity = 'rich';
    getOdds = () => ({ siradan: 66, seckin: 76, usta: 54, efsanevi: 28 });
  } else if (node.id === 'kizilkaya_oba') {
    tierBadge = 'Çelik & Zırh Ustaları';
    description = 'Demirci Oğuz’un obası — silah ve zırhta Usta İşi güçlüdür, savaş atları sınırlıdır.';
    prosperity = 'specialty';
    getOdds = (slot) =>
      slot === 'mount'
        ? { siradan: 76, seckin: 36, usta: 8, efsanevi: 0 }
        : { siradan: 74, seckin: 78, usta: 60, efsanevi: 22 };
  } else if (node.id === 'bozok_oba') {
    tierBadge = 'Akıncı Harası';
    description = 'Bozok süvari obası — kılıç ve savaş atında üst seviye parçalar çıkar, ağır zırh azdır.';
    prosperity = 'specialty';
    getOdds = (slot) =>
      slot === 'mount' || slot === 'weapon'
        ? { siradan: 74, seckin: 78, usta: 56, efsanevi: 22 }
        : { siradan: 76, seckin: 42, usta: 12, efsanevi: 0 };
  } else if (node.id === 'yaylaci_oba') {
    tierBadge = 'Mütevazı Yayla Pazarı';
    description = 'Yayla harası — binek atları iyidir fakat üst seviye kılıç ve zırh bulmak zordur.';
    prosperity = 'modest';
    getOdds = (slot) =>
      slot === 'mount'
        ? { siradan: 84, seckin: 62, usta: 26, efsanevi: 8 }
        : { siradan: 85, seckin: 46, usta: 10, efsanevi: 0 };
  } else if (node.type === 'fortress' || node.type === 'mongol') {
    tierBadge = 'Hisar İkmal Pazarı';
    description = 'Askerî kale pazarı — temel ve seçkin donanım bulunur, Efsanevi çok nadirdir.';
    prosperity = 'specialty';
    getOdds = () => ({ siradan: 80, seckin: 68, usta: 34, efsanevi: 10 });
  }

  let picked: EquipmentItem[] = [];
  for (const item of EQUIPMENT_CATALOG) {
    const odds = getOdds(item.slot)[item.rarity] ?? 0;
    if (odds <= 0) continue;
    const roll = hashMarketSeed(`mkt_${node.id}_${cycle}_${item.id}`);
    if (roll < odds) {
      picked.push(item);
    }
  }

  // Cap Efsanevi items to at most 2 per settlement cycle so each appearance feels special
  const legendaries = picked.filter((i) => i.rarity === 'efsanevi');
  if (legendaries.length > 2) {
    const keptLegIds = new Set(
      [...legendaries]
        .sort(
          (a, b) =>
            hashMarketSeed(`leg_${node.id}_${cycle}_${a.id}`) -
            hashMarketSeed(`leg_${node.id}_${cycle}_${b.id}`)
        )
        .slice(0, 2)
        .map((x) => x.id)
    );
    picked = picked.filter((i) => i.rarity !== 'efsanevi' || keptLegIds.has(i.id));
  }

  // Guarantee at least 1 item per UI tab (weapon / armor+helmet / mount) so no tab is ever empty
  const ensureCat = (pred: (e: EquipmentItem) => boolean, catKey: string) => {
    if (picked.some(pred)) return;
    const allowedRarities: EquipmentItem['rarity'][] =
      prosperity === 'rich' ? ['siradan', 'seckin'] : ['siradan'];
    const pool = EQUIPMENT_CATALOG.filter((e) => pred(e) && allowedRarities.includes(e.rarity));
    const fallbackPool = pool.length > 0 ? pool : EQUIPMENT_CATALOG.filter(pred);
    if (fallbackPool.length > 0) {
      const idx = hashMarketSeed(`fb_${node.id}_${cycle}_${catKey}`) % fallbackPool.length;
      picked.push(fallbackPool[idx]);
    }
  };
  ensureCat((e) => e.slot === 'weapon', 'weapon');
  ensureCat((e) => e.slot === 'armor' || e.slot === 'helmet', 'armor');
  ensureCat((e) => e.slot === 'mount', 'mount');

  return {
    items: picked.sort((a, b) => a.value - b.value),
    tierBadge,
    description,
    daysUntilRefresh,
    prosperity,
  };
}

export interface SettlementTradeContract {
  id: string;
  nodeId: string;
  title: string;
  issuer: string;
  reqKind: 'cargo' | 'demir' | 'kereste' | 'azik';
  goodId?: TradeGoodId;
  qty: number;
  icon: string;
  itemName: string;
  rewardAkce: number;
  rewardNam: number;
  daysUntilRefresh: number;
  fulfilled: boolean;
  hint: string;
}

/**
 * Generates a rotating 5-day high-value merchant supply contract at Cities & Caravanserais.
 * Scales smoothly with player rank so trading & hauling goods remains lucrative in mid/late game!
 */
export function getSettlementTradeContract(
  state: GameState,
  node: MapNode
): SettlementTradeContract | null {
  if (node.type !== 'city' && node.type !== 'caravanserai') return null;

  const CYCLE_DAYS = 5;
  const safeDay = Math.max(1, state.day || 1);
  const cycle = Math.floor((safeDay - 1) / CYCLE_DAYS);
  const daysUntilRefresh = CYCLE_DAYS - ((safeDay - 1) % CYCLE_DAYS);
  const contractId = `tc_${node.id}_${cycle}`;
  const fulfilled = !!state.completedTradeContracts?.[contractId];

  const rankIdx = getRankIndex(state.rank);
  const roll = hashMarketSeed(`contract_${node.id}_${cycle}`);

  // Prefer goods that are genuinely valuable / scarce at this settlement so hauling from elsewhere pays off!
  type ContractTemplate = {
    reqKind: 'cargo' | 'demir' | 'kereste' | 'azik';
    goodId?: TradeGoodId;
    title: string;
    baseQty: number;
    unitValue: number;
    hint: string;
  };
  const pool: ContractTemplate[] =
    node.id === 'sogut_sehri'
      ? [
          { reqKind: 'cargo', goodId: 'kurk', title: 'Söğüt Kürkçü Loncası Siparişi', baseQty: 4, unitValue: 40, hint: 'Yaylacı veya Bozok obasında ucuza bulunur.' },
          { reqKind: 'cargo', goodId: 'baharat', title: 'Uç Beyi Sofrası Baharat Talebi', baseQty: 3, unitValue: 74, hint: 'Han-ı Kebir ve Gümüşgeçit kervanlarında ucuzdur.' },
          { reqKind: 'demir', title: 'Söğüt Silahhanesi Demir Tedariki', baseQty: 8, unitValue: 44, hint: 'Kızılkaya Obası veya Karadağ madeninden sağlanır.' },
        ]
      : node.id === 'karahisar_sehri'
        ? [
            { reqKind: 'cargo', goodId: 'hali', title: 'Karahisar Saray Halısı İhalesi', baseQty: 4, unitValue: 64, hint: 'Türkmen obalarında (Yaylacı/Bozok/Kızılkaya) ucuzdur.' },
            { reqKind: 'cargo', goodId: 'demir_kulce', title: 'Valilik Zırhhane Külçe Kontratı', baseQty: 4, unitValue: 56, hint: 'Kızılkaya Obası demircilerinde çok ucuzdur.' },
            { reqKind: 'kereste', title: 'Kale Tahkimat Kereste Sevkıyatı', baseQty: 10, unitValue: 38, hint: 'Çamlıbel Ormanı veya obandan toplanır.' },
          ]
        : node.id === 'han_kebir'
          ? [
              { reqKind: 'cargo', goodId: 'kurk', title: 'Doğu Kervanı Kürk Yüklemesi', baseQty: 4, unitValue: 48, hint: 'Yaylacı ve Bozok obalarından getir.' },
              { reqKind: 'cargo', goodId: 'hali', title: 'İpek Yolu Halı Sevkıyatı', baseQty: 4, unitValue: 62, hint: 'Obalarda dokunan halılar burada yüksek prim yapar.' },
              { reqKind: 'azik', title: 'Büyük Kervan Erzak İkmali', baseQty: 18, unitValue: 28, hint: 'Yaylacı Obası veya kendi ambarından tedarik et.' },
            ]
          : [
              { reqKind: 'cargo', goodId: 'hali', title: 'Kuzey Sınır Halı & Kumaş Kontratı', baseQty: 4, unitValue: 70, hint: 'İç Bozkır ve Batı obalarından taşınır.' },
              { reqKind: 'cargo', goodId: 'demir_kulce', title: 'Sınır Garnizonu Demir Külçe Talebi', baseQty: 4, unitValue: 60, hint: 'Kızılkaya Obası’ndan ucuza alınıp buraya getirilebilir.' },
              { reqKind: 'demir', title: 'Gümüşgeçit Örs & Ok Temreni İhalesi', baseQty: 9, unitValue: 46, hint: 'Maden ve demirci obalarından getir.' },
            ];

  const tpl = pool[roll % pool.length];
  // Scale quantity & payout cleanly by player rank (Early ~300-450 -> Late ~900-1.600 Akçe)
  const qtyMult = rankIdx <= 1 ? 1.0 : rankIdx === 2 ? 1.35 : rankIdx === 3 ? 1.75 : 2.2;
  const qty = Math.max(3, Math.round(tpl.baseQty * qtyMult));
  const yunusBonus = state.companions?.includes('yunus') ? 1.15 : 1.0;
  const payoutMult = 1.92 + Math.min(0.28, rankIdx * 0.05);
  const rewardAkce = Math.round((qty * tpl.unitValue * payoutMult * yunusBonus) / 10) * 10;
  const rewardNam = 6 + rankIdx * 2;

  const icon =
    tpl.reqKind === 'cargo' && tpl.goodId
      ? TRADE_GOODS[tpl.goodId].icon
      : tpl.reqKind === 'demir'
        ? '⛓️'
        : tpl.reqKind === 'kereste'
          ? '🪵'
          : '🍞';
  const itemName =
    tpl.reqKind === 'cargo' && tpl.goodId
      ? TRADE_GOODS[tpl.goodId].name
      : tpl.reqKind === 'demir'
        ? 'Demir'
        : tpl.reqKind === 'kereste'
          ? 'Kereste'
          : 'Azık';

  return {
    id: contractId,
    nodeId: node.id,
    title: tpl.title,
    issuer: node.lordName ? `${node.lordName} • Çarşı Loncası` : `${node.name} Kervanbaşı`,
    reqKind: tpl.reqKind,
    goodId: tpl.goodId,
    qty,
    icon,
    itemName,
    rewardAkce,
    rewardNam,
    daysUntilRefresh,
    fulfilled,
    hint: tpl.hint,
  };
}

export function fulfillTradeContract(state: GameState, nodeId: string): GameState {
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node) return state;
  const contract = getSettlementTradeContract(state, node);
  if (!contract || contract.fulfilled) return state;

  let next: GameState = { ...state };
  if (contract.reqKind === 'cargo' && contract.goodId) {
    const owned = state.cargo[contract.goodId] || 0;
    if (owned < contract.qty) return state;
    next.cargo = { ...state.cargo, [contract.goodId]: owned - contract.qty };
  } else if (contract.reqKind === 'demir') {
    if (state.demir < contract.qty) return state;
    next.demir = state.demir - contract.qty;
  } else if (contract.reqKind === 'kereste') {
    if (state.kereste < contract.qty) return state;
    next.kereste = state.kereste - contract.qty;
  } else if (contract.reqKind === 'azik') {
    if (state.azik < contract.qty) return state;
    next.azik = state.azik - contract.qty;
  }

  next.akce = state.akce + contract.rewardAkce;
  next.nam = state.nam + contract.rewardNam;
  next.moral = Math.min(100, state.moral + 3);
  next.completedTradeContracts = {
    ...(state.completedTradeContracts || {}),
    [contract.id]: state.day,
  };
  next.logs = addLog(
    state,
    `📜 Tedarik Sözleşmesi Teslim Edildi (${node.name}): ${contract.qty}× ${contract.itemName} → +${contract.rewardAkce} Akçe, +${contract.rewardNam} Nam!`,
    'good'
  );
  return syncRankAndQuests(next);
}

/** Computes live supply price combining settlement economy, season, discounts, and bulk-buy stock surge */
export function getLivingSupplyQuote(
  state: GameState,
  node: MapNode,
  kind: 'azik' | 'kereste' | 'demir',
  discount: number
): LivingSupplyQuote {
  const baseTable = { azik: 26, kereste: 34, demir: 42 };
  const profile = getSettlementEconomyProfile(state, node);
  const localMult =
    kind === 'azik' ? profile.azikMult : kind === 'kereste' ? profile.keresteMult : profile.demirMult;

  const entry = state.marketDemand?.[node.id];
  const elapsedDays = entry ? Math.max(0, state.day - entry.day) : 0;
  const rawSteps = entry?.[kind] || 0;
  // Market restocks naturally by 1 tier per passing game day
  const bulkSteps = Math.max(0, rawSteps - elapsedDays);
  const surgeMult =
    bulkSteps <= 0 ? 1.0 : bulkSteps === 1 ? 1.22 : bulkSteps === 2 ? 1.48 : 1.78 + (bulkSteps - 3) * 0.2;

  const baseLocalPrice = Math.max(10, Math.round(baseTable[kind] * localMult * discount));
  const price = Math.max(10, Math.round(baseLocalPrice * surgeMult));
  const surgePct = Math.round((surgeMult - 1) * 100);
  const localDiffPct = Math.round((localMult - 1) * 100);

  return { price, baseLocalPrice, surgePct, bulkSteps, localDiffPct };
}

export function buySupply(
  state: GameState,
  kind: 'azik' | 'demir' | 'kereste',
  amount: number,
  cost: number,
  nodeId?: string
): GameState {
  if (state.akce < cost) return state;
  let nextMarketDemand = state.marketDemand;
  if (nodeId) {
    const prev = state.marketDemand?.[nodeId];
    const elapsed = prev ? Math.max(0, state.day - prev.day) : 0;
    const cooledAzik = Math.max(0, (prev?.azik || 0) - elapsed);
    const cooledKer = Math.max(0, (prev?.kereste || 0) - elapsed);
    const cooledDem = Math.max(0, (prev?.demir || 0) - elapsed);
    nextMarketDemand = {
      ...(state.marketDemand || {}),
      [nodeId]: {
        day: state.day,
        azik: cooledAzik + (kind === 'azik' ? 1 : 0),
        kereste: cooledKer + (kind === 'kereste' ? 1 : 0),
        demir: cooledDem + (kind === 'demir' ? 1 : 0),
      },
    };
  }
  return syncRankAndQuests({
    ...state,
    akce: state.akce - cost,
    [kind]: state[kind] + amount,
    marketDemand: nextMarketDemand,
    logs: addLog(state, `+${amount} ${kind === 'azik' ? 'Azık' : kind === 'demir' ? 'Demir' : 'Kereste'} alındı (-${cost} Akçe).`, 'info'),
  });
}

export function equipItem(state: GameState, itemId: string): GameState {
  const idx = state.inventory.findIndex((i) => i.id === itemId);
  if (idx === -1) return state;
  const item = state.inventory[idx];
  const prev = state.equipped[item.slot];
  const newInv = [...state.inventory];
  newInv.splice(idx, 1);
  if (prev) newInv.push(prev);
  return {
    ...state,
    equipped: { ...state.equipped, [item.slot]: item },
    inventory: newInv,
    logs: addLog(state, `${item.name} kuşandın!`, 'good'),
  };
}

export function buyEquipment(state: GameState, item: EquipmentItem, discount = 1): GameState {
  const price = Math.round(item.value * discount);
  if (state.akce < price) return state;
  return {
    ...state,
    akce: state.akce - price,
    inventory: [...state.inventory, { ...item }],
    logs: addLog(state, `${item.name} satın alındı (-${price} Akçe).`, 'good'),
  };
}

export function tribeDiplomacyAction(
  state: GameState,
  tribeId: TribeId,
  action: 'gift' | 'pact' | 'feast'
): GameState {
  const tribe = state.tribes[tribeId];
  if (!tribe) return state;
  let next = { ...state };

  if (action === 'gift') {
    if (next.akce < 45) return state;
    next.akce -= 45;
    next.tribes = {
      ...next.tribes,
      [tribeId]: { ...tribe, relation: Math.min(100, tribe.relation + 18) },
    };
    next.logs = addLog(next, `${tribe.name}’na hediyeler sundun (+18 İlişki).`, 'good');
  } else if (action === 'feast') {
    if (next.azik < 12) return state;
    next.azik -= 12;
    next.moral = Math.min(100, next.moral + 6);
    next.tribes = {
      ...next.tribes,
      [tribeId]: { ...tribe, relation: Math.min(100, tribe.relation + 22) },
    };
    next.logs = addLog(next, `${tribe.name} ile ortak toy kuruldu (+22 İlişki).`, 'good');
  } else if (action === 'pact') {
    if (tribe.relation < 25 || tribe.tradePact || next.akce < 60) return state;
    next.akce -= 60;
    next.nam += 18;
    next.tribes = {
      ...next.tribes,
      [tribeId]: { ...tribe, tradePact: true, relation: Math.min(100, tribe.relation + 15) },
    };
    next.logs = addLog(next, `${tribe.name} ile Ticaret Anlaşması imzalandı!`, 'good');
  }
  return syncRankAndQuests(next);
}

export function claimQuestReward(state: GameState, questId: string): GameState {
  const q = state.quests.find((item) => item.id === questId);
  if (!q || !q.completed || q.claimed) return state;

  const diffNamMult =
    (DIFFICULTY_DEFS[state.difficulty || 'normal']?.namMult || 1.0) *
    getWorldFactionEffects(state).selcukluNamMult;
  const awardedNam = Math.round(q.rewardNam * diffNamMult);
  let next: GameState = {
    ...state,
    akce: state.akce + q.rewardAkce,
    nam: state.nam + awardedNam,
    moral: Math.min(100, nextMoral(state.moral, 8)),
    quests: state.quests.map((item) => (item.id === questId ? { ...item, claimed: true } : item)),
  };

  if (q.rewardItemId) {
    const item = EQUIPMENT_CATALOG.find((e) => e.id === q.rewardItemId);
    if (item) next.inventory = [...next.inventory, { ...item }];
  }

  if (q.rewardTribeId && q.rewardRelation) {
    const t = next.tribes[q.rewardTribeId];
    next.tribes = {
      ...next.tribes,
      [q.rewardTribeId]: {
        ...t,
        relation: Math.min(100, t.relation + q.rewardRelation),
      },
    };
  }

  next.logs = addLog(next, `Görev Ödülü Alındı: ${q.title} (+${q.rewardAkce} Akçe, +${awardedNam} Nam)!`, 'good');
  const synced = syncRankAndQuests(next);
  if (!synced.pendingUcBeyiFinale) {
    synced.activeDialogue = buildQuestCompletionDialogue(synced, q, awardedNam);
  }
  return synced;
}

function nextMoral(cur: number, delta: number) {
  return Math.max(5, Math.min(100, cur + delta));
}

export function recruitCompanion(state: GameState, id: CompanionId): GameState {
  const def = COMPANIONS[id];
  if (!def) return state;
  if (state.companions?.includes(id)) return state;
  if (state.akce < def.recruitCost) return state;
  if (state.soldiers.length >= getSquadCap(state)) return state;

  const alreadyInRoster = state.soldiers.some(
    (s) => s.companionId === id || (s.isCompanion && s.name === def.name)
  );
  const nextSoldiers = alreadyInRoster
    ? state.soldiers
    : [...state.soldiers, createCompanionSoldier(id)];

  return syncRankAndQuests({
    ...state,
    akce: state.akce - def.recruitCost,
    companions: [...(state.companions || ['turgut']), id],
    soldiers: nextSoldiers,
    nam: state.nam + 10,
    moral: Math.min(100, state.moral + 6),
    logs: addLog(
      state,
      `${def.name} (${def.title}) yoldaşın olarak bölüğe katıldı! (${def.perkTitle}${def.isCombatant ? ' • Savaşçı' : ' • Destek'})`,
      'good'
    ),
  });
}

export function unequipSlot(state: GameState, slot: 'weapon' | 'armor' | 'helmet' | 'mount'): GameState {
  const cur = state.equipped[slot];
  if (!cur) return state;
  return {
    ...state,
    equipped: { ...state.equipped, [slot]: null },
    inventory: [...state.inventory, cur],
    logs: addLog(state, `${cur.name} heybeye kaldırıldı.`, 'info'),
  };
}

export function sellInventoryItem(state: GameState, index: number): GameState {
  const item = state.inventory[index];
  if (!item) return state;
  const sellVal = Math.round(item.value * 0.48 * (state.companions?.includes('yunus') ? 1.15 : 1));
  const nextInv = [...state.inventory];
  nextInv.splice(index, 1);
  return syncRankAndQuests({
    ...state,
    akce: state.akce + sellVal,
    inventory: nextInv,
    logs: addLog(state, `${item.name} pazarda satıldı (+${sellVal} Akçe).`, 'good'),
  });
}

export function launchPlayerCaravan(state: GameState): GameState {
  const existing = state.caravans || [];
  const maxCaravans = getMaxCaravans(state);
  if (maxCaravans <= 0 || existing.length >= maxCaravans) return state;
  const spec = getNextCaravanSpec(existing.length);
  if (!spec || !hasReachedRank(state.rank, spec.minRank)) return state;
  if (state.akce < spec.costAkce) return state;

  return syncRankAndQuests({
    ...state,
    akce: state.akce - spec.costAkce,
    caravans: [
      ...existing,
      {
        id: `cv_${Date.now()}`,
        routeName: spec.routeName,
        regionId: spec.regionId,
        dailyAkce: spec.dailyAkce,
        dailyAzik: spec.dailyAzik,
        active: true,
      },
    ],
    nam: state.nam + 14 + existing.length * 4,
    logs: addLog(
      state,
      `🐪 Yeni Ticaret Kervanı yola çıktı: ${spec.routeName} (+${spec.dailyAkce} Akçe & +${spec.dailyAzik} Azık/gün)!`,
      'good'
    ),
  });
}

export function tavernFeast(state: GameState): GameState {
  if (state.akce < 20) return state;
  let next: GameState = {
    ...state,
    akce: state.akce - 20,
    moral: Math.min(100, state.moral + 16),
    soldiers: state.soldiers.map((s) => ({
      ...s,
      hp: Math.min(s.maxHp, s.hp + 18),
    })),
  };
  next = advanceDay(next, 1);
  next.logs = addLog(next, 'Handa askerlere sıcak aş ve şerbet ikram ettin (+16 Dirlik, +18 Can, 1 vakit geçti)!', 'good');
  return next;
}

/**
 * Reverts a conquered settlement back to enemy control when an enemy raid succeeds or defense fails.
 * The player's main home Oba ('player_oba') is ALWAYS protected and can NEVER be lost!
 */
export function applySettlementLossToEnemy(
  state: GameState,
  nodeId: string,
  reasonText: string
): GameState {
  if (nodeId === 'player_oba') return { ...state, activeRaid: null };
  const origNode = INITIAL_NODES.find((n) => n.id === nodeId);
  const curTarget = state.nodes.find((n) => n.id === nodeId);
  if (!curTarget || curTarget.controlledBy !== 'player') {
    return { ...state, activeRaid: null };
  }

  const restoredPower = origNode?.enemyPower
    ? Math.max(42, Math.round(origNode.enemyPower * 0.92))
    : Math.max(45, curTarget.enemyPower || 60);

  let next: GameState = {
    ...state,
    activeRaid: null,
    moral: Math.max(5, state.moral - 12),
    nam: Math.max(0, state.nam - 15),
    nodes: state.nodes.map((n) =>
      n.id === nodeId
        ? {
            ...n,
            controlledBy: 'enemy',
            garrisonLevel: 0,
            garrisonConstruction: null,
            garrisonSoldiers: [],
            governorId: null,
            enemyPower: restoredPower,
          }
        : n
    ),
    logs: addLog(state, reasonText, 'warn'),
  };

  // If the player was standing inside that fallen settlement, push them back to safe Oba!
  if (next.currentNodeId === nodeId && !next.playerMapPos) {
    next.currentNodeId = 'player_oba';
    next.insideNodeId = null;
  }

  return syncRankAndQuests(next);
}

export function resolveRaidByGarrison(state: GameState): GameState {
  if (!state.activeRaid || state.akce < 60) return state;
  const name = state.activeRaid.nodeName;
  return syncRankAndQuests({
    ...state,
    akce: state.akce - 60,
    nam: state.nam + 8,
    activeRaid: null,
    logs: addLog(state, `🐎 ${name} için acil takviye gönderildi; düşman saldırısı püskürtüldü (-60 Akçe, +8 Nam).`, 'good'),
  });
}

export function resolveRaidDefenseVictory(state: GameState): GameState {
  if (!state.activeRaid) return state;
  const name = state.activeRaid.nodeName;
  return syncRankAndQuests({
    ...state,
    akce: state.akce + 75,
    nam: state.nam + 28,
    moral: Math.min(100, state.moral + 10),
    battlesWon: state.battlesWon + 1,
    activeRaid: null,
    logs: addLog(state, `SAVUNMA ZAFERİ! ${name} baskıncıları dağıtıldı (+75 Akçe, +28 Nam)!`, 'battle'),
  });
}

export function resolveRaidDefenseDefeat(state: GameState): GameState {
  if (!state.activeRaid) return state;
  const name = state.activeRaid.nodeName;
  const lostAkce = Math.min(state.akce, 25);
  return syncRankAndQuests({
    ...state,
    akce: state.akce - lostAkce,
    moral: Math.max(5, state.moral - 6),
    soldiers: state.soldiers.map((s) => ({
      ...s,
      hp: Math.max(15, s.hp - 14),
    })),
    activeRaid: null,
    logs: addLog(
      state,
      `Çetin çarpışma! ${name} baskıncıları güçlükle püskürtüldü (-${lostAkce} Akçe, -6 Dirlik).`,
      'warn'
    ),
  });
}

export function resolveTournamentResult(
  state: GameState,
  won: boolean,
  wager: number,
  cityName: string,
  roundsCleared = 0,
  cityNodeId?: string
): GameState {
  const nextTourneyCooldowns = cityNodeId
    ? { ...(state.tournamentCooldowns || {}), [cityNodeId]: state.day + 4 }
    : state.tournamentCooldowns;

  if (won) {
    const netGain = wager <= 0 ? 40 : Math.round(40 + wager * 1.85);
    const namGain = wager <= 0 ? 6 : Math.min(22, 8 + Math.round(wager / 30));
    const prevReadyIds = new Set(
      state.quests.filter((q) => q.kind === 'win_tournament' && q.completed).map((q) => q.id)
    );
    const next = syncRankAndQuests({
      ...state,
      akce: state.akce + netGain,
      nam: state.nam + namGain,
      moral: Math.min(100, state.moral + 8),
      tournamentsWon: (state.tournamentsWon || 0) + 1,
      lastTournamentDay: state.day,
      tournamentCooldowns: nextTourneyCooldowns,
      logs: addLog(
        state,
        `🏆 ${cityName} 3 Aşamalı Turnuva Şampiyonu! (+${netGain} net Akçe, +${namGain} Nam)`,
        'good'
      ),
    });

    // Do NOT auto-claim NPC tournament quests: remind player to return to the quest-giver character to collect the reward!
    const newlyReadyTourney = next.quests.filter(
      (q) =>
        q.category === 'npc' &&
        q.kind === 'win_tournament' &&
        q.accepted &&
        q.completed &&
        !q.claimed &&
        !prevReadyIds.has(q.id)
    );
    if (newlyReadyTourney.length > 0) {
      const tq = newlyReadyTourney[0];
      next.logs = addLog(
        next,
        `🗣️ «${tq.title}» tamamlandı! Ödülünü teslim almak için ${tq.giverName} yanına git!`,
        'good'
      );
    }
    return next;
  }
  const consolationNam = roundsCleared >= 2 ? 3 : roundsCleared === 1 ? 1 : 0;
  return syncRankAndQuests({
    ...state,
    akce: Math.max(0, state.akce - wager),
    nam: state.nam + consolationNam,
    moral: Math.max(10, nextMoralOnLoss(state.moral, roundsCleared)),
    lastTournamentDay: state.day,
    tournamentCooldowns: nextTourneyCooldowns,
    logs: addLog(
      state,
      `${cityName} turnuvasında ${roundsCleared + 1}. turda elendin (${wager > 0 ? `-${wager} Akçe` : 'tecrübe kazandın'}${consolationNam > 0 ? `, +${consolationNam} Nam` : ''}).`,
      'warn'
    ),
  });
}

function nextMoralOnLoss(moral: number, roundsCleared: number): number {
  return Math.max(10, moral - (roundsCleared >= 2 ? 2 : 4));
}

export function completeUcBeyiFinale(
  state: GameState,
  charter: 'adalet' | 'akin' | 'ticaret'
): GameState {
  const ch = BEYLIK_CHARTERS[charter];
  let next: GameState = {
    ...state,
    ucBeyiCeremonySeen: true,
    pendingUcBeyiFinale: null,
    beylikCharter: charter,
    akce: state.akce + 400 + (charter === 'ticaret' ? 150 : 0),
    nam: state.nam + (charter === 'akin' ? 20 : 15),
    moral: 100,
  };

  // Reward tribes with historic Uç Beyliği prestige (+20 base, +35 with Adalet charter)
  const relGain = charter === 'adalet' ? 35 : 20;
  const nextTribes = { ...next.tribes };
  (Object.keys(nextTribes) as TribeId[]).forEach((tid) => {
    nextTribes[tid] = {
      ...nextTribes[tid],
      relation: Math.min(100, nextTribes[tid].relation + relGain),
    };
  });
  next.tribes = nextTribes;

  // Ensure Saltanat Hilali tactic is unlocked (Efsanevi armor is earned via Market Akçe, not granted free)
  const known: BattleFormation[] =
    next.unlockedTactics && next.unlockedTactics.length > 0 ? [...next.unlockedTactics] : ['hucum'];
  if (!known.includes('saltanat_hilali')) {
    known.push('saltanat_hilali');
    next.unlockedTactics = known;
  }

  next.logs = addLog(
    next,
    `👑 UÇ BEYLİĞİ İLAN EDİLDİ! «${ch.title}» mühürlendi (+${charter === 'ticaret' ? 550 : 400} Akçe, Dirlik 100, tüm obalarla +${relGain} ilişki)!`,
    'good'
  );
  return syncRankAndQuests(next);
}

export function resolveSkirmishOutcome(
  state: GameState,
  outcome: 'victory' | 'defeat' | 'retreat',
  allyTribeId: TribeId | null,
  playerHpRemainingRatio: number,
  stats?: BattleCombatStats
): GameState {
  const sk = state.activeSkirmish;
  if (!sk) return state;

  let next: GameState = {
    ...state,
    activeSkirmish: null,
    battleBuffs: { atkBoost: false, startKpBonus: 0, merhemProtected: false },
  };

  let allyHelped: string | undefined;
  if (allyTribeId) {
    const tr = next.tribes[allyTribeId];
    allyHelped = tr.name;
    next.tribes = {
      ...next.tribes,
      [allyTribeId]: { ...tr, allyCooldownDays: 6 },
    };
  }

  const killedNames: string[] = [];
  const woundedNames: string[] = [];
  let capturedSoldiers: string[] = [];
  let lostItems: string[] = [];
  let captivityDays = 0;
  let lostCargoCount = 0;
  let akceDelta = 0;
  let azikDelta = 0;
  let demirDelta = 0;
  let keresteDelta = 0;
  let namDelta = 0;
  let lootedItem: EquipmentItem | undefined;
  let lootedConsumable: ConsumableId | undefined;
  let savedSettlementName: string | undefined;
  let lostSettlementName: string | undefined;
  let disruptedStrongholdName: string | undefined;

  const deathReduction =
    (next.buildings.sifahane === 1 ? 0.06 : next.buildings.sifahane === 2 ? 0.12 : next.buildings.sifahane >= 3 ? 0.18 : 0) +
    (next.companions?.includes('lokman') ? 0.1 : 0) +
    (state.battleBuffs?.merhemProtected ? 0.18 : 0);

  let resultTier: BattleResultTier = outcome === 'retreat' ? 'taktik_ricat' : outcome === 'victory' ? 'zafer' : 'maglubiyet';

  if (outcome === 'victory') {
    next.battlesWon += 1;

    // Remove defeated roaming warband and count toward frontier patrol clearing quests!
    if (sk.roamingId) {
      next.roamingEntities = (next.roamingEntities || []).filter((r) => r.id !== sk.roamingId);
      next.roamingBattlesWon = (next.roamingBattlesWon || 0) + 1;
    }

    const skDirlikXp = getDirlikEffects(next.moral).xpMult;
    const skGainedXp = Math.round(
      (22 + Math.round(Math.pow(Math.max(15, sk.enemyPower), 0.56) * 1.35)) * skDirlikXp
    );
    const cas = applyBattlefieldCasualties({
      state: next,
      soldiers: next.soldiers,
      playerHpRemainingRatio,
      stats,
      isSiege: false,
      isRetreat: false,
      deathReduction,
      gainedXp: skGainedXp,
      killCreditChance: 0.55,
    });
    next.soldiers = cas.survivors;
    killedNames.push(...cas.killedNames);
    woundedNames.push(...cas.woundedNames);
    next.totalFallen += cas.fallenCount;

    resultTier = computeBattleResultTier('victory', playerHpRemainingRatio, killedNames.length, stats);
    const skEnemyType: 'bandit' | 'patrol' | 'caravan' | 'elite' | 'raid' | 'mongol' = sk.isEnemyCaravan
      ? 'caravan'
      : sk.raidNodeId
        ? 'raid'
        : sk.isElite || sk.enemyPower >= 145
          ? 'elite'
          : sk.name.toLocaleLowerCase('tr-TR').includes('moğol') || sk.name.toLocaleLowerCase('tr-TR').includes('noyan')
            ? 'mongol'
            : sk.enemyPower <= 55
              ? 'bandit'
              : 'patrol';
    const dynSk = computeDynamicBattleRewards({
      playerPower: computeQuickSquadPower(state),
      enemyPower: sk.enemyPower,
      enemyCount: sk.enemyCount,
      enemyType: skEnemyType,
      resultTier,
      baseAkceHint: sk.rewardAkce,
      baseNamHint: sk.rewardNam,
    });
    const namBonusMult =
      (next.beylikTraits?.includes('demir_intikam') ? 1.15 : 1.0) *
      (DIFFICULTY_DEFS[next.difficulty || 'normal']?.namMult || 1.0) *
      getWorldFactionEffects(next).selcukluNamMult;
    const moralGain =
      (resultTier === 'mutlak_zafer' ? 12 : resultTier === 'pirus_zaferi' ? 2 : 8) +
      (next.beylikTraits?.includes('bagimsiz_sancak') ? 5 : 0);

    akceDelta = dynSk.akce;
    azikDelta = (sk.isEnemyCaravan ? 8 : 4) + Math.floor(Math.random() * 4);
    demirDelta = (sk.isEnemyCaravan ? 3 : 1) + Math.floor(Math.random() * 2);
    keresteDelta = sk.isEnemyCaravan ? 3 : 0;
    namDelta = Math.max(3, Math.round(dynSk.nam * namBonusMult));

    next.akce += akceDelta;
    next.azik += azikDelta;
    next.demir += demirDelta;
    next.kereste += keresteDelta;
    next.nam += namDelta;
    next.moral = Math.min(100, next.moral + moralGain);

    // Enemy Supply Caravan Ambush: Rich trade cargo + weakens target enemy stronghold (-12%)!
    if (sk.isEnemyCaravan) {
      const goodId: TradeGoodId = sk.cargoGoodId || 'demir_kulce';
      const cargoQty = resultTier === 'mutlak_zafer' ? 3 : 2;
      next.cargo = { ...next.cargo, [goodId]: (next.cargo[goodId] || 0) + cargoQty };
      if (sk.supplyDisruptNodeId) {
        const targetStronghold = next.nodes.find(
          (n) => n.id === sk.supplyDisruptNodeId && n.controlledBy === 'enemy'
        );
        if (targetStronghold) {
          disruptedStrongholdName = targetStronghold.name;
          next.nodes = next.nodes.map((n) =>
            n.id === targetStronghold.id
              ? {
                  ...n,
                  enemyPower: Math.max(28, Math.round((n.enemyPower || 60) * 0.88)),
                  powerModifier: Math.max(0.72, Number(((n.powerModifier ?? 1) * 0.88).toFixed(3))),
                }
              : n
          );
          next.logs = addLog(
            next,
            `🏴 İKMAL HATTI KESİLDİ! ${targetStronghold.name} düşman gücü zayıfladı (-%12) ve +${cargoQty} ${TRADE_GOODS[goodId].name} ele geçirildi!`,
            'good'
          );
        }
      }
    }

    // Settlement Raid Defense Victory: Clears raid & saves the stronghold!
    if (sk.raidNodeId) {
      const raidNode = next.nodes.find((n) => n.id === sk.raidNodeId);
      savedSettlementName = raidNode?.name || next.activeRaid?.nodeName || sk.name;
      next.activeRaid = null;
      next.lastRaidDay = next.day;
      next.akce += 35;
      akceDelta += 35;
      next.nam += 12;
      namDelta += 12;
      next.logs = addLog(
        next,
        `🏰 SAVUNMA ZAFERİ! ${savedSettlementName} düşman saldırısından kurtarıldı!`,
        'good'
      );
    }

    // Guaranteed useful loot drop (Chest / Merhem / Bileme / Kımız / Boru) + equipment chance!
    const dropPool: ConsumableId[] = ['sandik', 'merhem', 'bileme', 'kimiz', 'boru'];
    lootedConsumable = dropPool[Math.floor(Math.random() * dropPool.length)];
    const curCons = { ...EMPTY_CONSUMABLES, ...(next.consumables || {}) };
    next.consumables = {
      ...curCons,
      [lootedConsumable]: (curCons[lootedConsumable] || 0) + 1,
    };

    // Low equipment drop chance on skirmishes so market purchases remain vital!
    const skirmishDropChance = resultTier === 'mutlak_zafer' ? 0.11 : 0.07;
    if (Math.random() < skirmishDropChance) {
      const targetRarity: EquipmentItem['rarity'] = Math.random() < 0.8 ? 'siradan' : 'seckin';
      const candidates = EQUIPMENT_CATALOG.filter((e) => e.rarity === targetRarity);
      if (candidates.length > 0) {
        lootedItem = { ...candidates[Math.floor(Math.random() * candidates.length)], upgradeLevel: 0 };
        next.inventory = [...next.inventory, lootedItem];
      }
    }

    const logHead =
      resultTier === 'mutlak_zafer'
        ? 'MUTLAK ZAFER!'
        : resultTier === 'pirus_zaferi'
          ? 'PİRUS ZAFERİ!'
          : 'ÇARPIŞMA ZAFERİ!';
    next.logs = addLog(
      next,
      `${logHead} ${sk.name} dağıtıldı (+${akceDelta} Akçe, +${demirDelta} Demir, +${CONSUMABLES[lootedConsumable].name})!`,
      'battle'
    );
  } else if (outcome === 'retreat') {
    resultTier = 'taktik_ricat';
    azikDelta = -Math.min(next.azik, 3);
    next.azik += azikDelta;
    next.moral = Math.max(10, next.moral - 7);
    const retreatCas = applyBattlefieldCasualties({
      state: next,
      soldiers: next.soldiers,
      playerHpRemainingRatio,
      stats,
      isSiege: false,
      isRetreat: true,
      deathReduction,
      gainedXp: 5,
      killCreditChance: 0,
    });
    next.soldiers = retreatCas.survivors;
    killedNames.push(...retreatCas.killedNames);
    woundedNames.push(...retreatCas.woundedNames);
    next.totalFallen += retreatCas.fallenCount;
    const casNote =
      killedNames.length > 0 || woundedNames.length > 0
        ? ` (${killedNames.length} şehit, ${woundedNames.length} yaralı)`
        : '';
    if (sk.raidNodeId && sk.raidNodeId !== 'player_oba') {
      const raidNode = next.nodes.find((n) => n.id === sk.raidNodeId);
      lostSettlementName = raidNode?.name || next.activeRaid?.nodeName || sk.name;
      next = applySettlementLossToEnemy(
        next,
        sk.raidNodeId,
        `⚠️ SAVUNMADAN ÇEKİLDİN! ${lostSettlementName} düşman eline geçti${casNote}! (-12 Dirlik, -15 Nam)`
      );
    } else {
      next.logs = addLog(next, `${sk.name} karşısından çekildin${casNote}.`, 'warn');
    }
  } else {
    next.battlesLost += 1;
    resultTier = computeBattleResultTier('defeat', playerHpRemainingRatio, 0, stats);
    const pen = applyHeavyDefeatPenalties(next, resultTier, deathReduction);
    next = pen.next;
    akceDelta = pen.akceDelta;
    azikDelta = pen.azikDelta;
    namDelta = pen.namDelta;
    lostCargoCount = pen.lostCargoCount;
    killedNames.push(...pen.killedNames);
    woundedNames.push(...pen.woundedNames);
    capturedSoldiers = pen.capturedSoldiers;
    lostItems = pen.lostItems;
    captivityDays = pen.captivityDays;

    const logHead =
      resultTier === 'kilpayi_maglubiyet'
        ? 'KILPAYI MAĞLUBİYET!'
        : resultTier === 'agir_yenilgi'
          ? 'AĞIR YENİLGİ!'
          : 'BOZGUN!';
    if (sk.raidNodeId && sk.raidNodeId !== 'player_oba') {
      const raidNode = next.nodes.find((n) => n.id === sk.raidNodeId);
      lostSettlementName = raidNode?.name || next.activeRaid?.nodeName || sk.name;
      next = applySettlementLossToEnemy(
        next,
        sk.raidNodeId,
        `⚠️ ${logHead} Savunma hattı kırıldı — ${lostSettlementName} düşman eline geçti!`
      );
    } else {
      next.logs = addLog(
        next,
        `${logHead} ${sk.name} bozgunu!${captivityDays > 0 ? ` ⛓️ ${captivityDays} gün esir düştün,` : ''} -${Math.abs(akceDelta)} Akçe, ${killedNames.length} şehit, ${capturedSoldiers.length} esir, ${lostItems.length} eşya kaybedildi!`,
        'warn'
      );
    }
  }

  next.lastBattleResult = {
    outcome,
    resultTier,
    nodeId: sk.id,
    nodeName: sk.name,
    killedNames,
    woundedNames,
    akceDelta,
    azikDelta,
    demirDelta,
    keresteDelta,
    namDelta,
    lostCargoCount,
    lootedItem,
    lootedConsumable,
    capturedNode: false,
    savedSettlementName,
    lostSettlementName,
    disruptedStrongholdName,
    captivityDays: captivityDays > 0 ? captivityDays : undefined,
    lostItems: lostItems.length > 0 ? lostItems : undefined,
    capturedSoldiers: capturedSoldiers.length > 0 ? capturedSoldiers : undefined,
    allyHelped,
    stats: buildTieredNarrative(resultTier, stats),
  };
  return syncRankAndQuests(next);
}

/** Max smithy (+) enhancement level allowed by Oba's Demirci Ocağı building level (0 -> 0, 1 -> +2, 2 -> +4, 3 -> +6) */
export function getMaxForgeLevel(demirciLevel = 0): number {
  if (demirciLevel <= 0) return 0;
  if (demirciLevel === 1) return 2;
  if (demirciLevel === 2) return 4;
  return 6;
}

export function getForgeCost(
  currentUpgradeLevel = 0,
  demirciLevel = 3,
  rarity: EquipmentItem['rarity'] = 'siradan'
): { akce: number; demir: number; kereste: number } | null {
  const maxLv = getMaxForgeLevel(demirciLevel);
  if (currentUpgradeLevel >= maxLv || currentUpgradeLevel >= 6) return null;
  // Base Akçe-heavy + light Demir cost scaling per (+) level (zero Kereste required)
  const table: { akce: number; demir: number; kereste: number }[] = [
    { akce: 85, demir: 1, kereste: 0 },  // 0 -> +1 (Demirci Sv.1)
    { akce: 165, demir: 2, kereste: 0 }, // +1 -> +2 (Demirci Sv.1)
    { akce: 275, demir: 3, kereste: 0 }, // +2 -> +3 (Demirci Sv.2)
    { akce: 420, demir: 4, kereste: 0 }, // +3 -> +4 (Demirci Sv.2)
    { akce: 610, demir: 5, kereste: 0 }, // +4 -> +5 (Demirci Sv.3)
    { akce: 860, demir: 7, kereste: 0 }, // +5 -> +6 (Demirci Sv.3)
  ];
  const base = table[currentUpgradeLevel];
  if (!base) return null;
  // Noticeable Akçe multiplier by equipment quality/tier (Demir stays light)
  const rarityAkceMult: Record<EquipmentItem['rarity'], number> = {
    siradan: 1.0,
    seckin: 1.55,
    usta: 2.3,
    efsanevi: 3.4,
  };
  const mult = rarityAkceMult[rarity] ?? 1.0;
  const scaledAkce = Math.round((base.akce * mult) / 5) * 5;
  return {
    akce: scaledAkce,
    demir: base.demir,
    kereste: base.kereste,
  };
}

export function forgeUpgradeEquipped(
  state: GameState,
  slot: 'weapon' | 'armor' | 'helmet' | 'mount'
): GameState {
  if (slot === 'mount') return state;
  const item = state.equipped[slot];
  if (!item) return state;
  const demirciLv = state.buildings.demirci || 0;
  const lv = item.upgradeLevel || 0;
  const cost = getForgeCost(lv, demirciLv, item.rarity);
  if (!cost) return state;
  if (state.akce < cost.akce || state.demir < cost.demir || state.kereste < cost.kereste) {
    return state;
  }

  const nextLv = lv + 1;
  const baseName = item.name.replace(/\s+\+\d+$/, '');
  const atkGain = slot === 'weapon' ? 3 : 1;
  const defGain = slot === 'armor' || slot === 'helmet' ? 3 : 1;
  const upgraded: EquipmentItem = {
    ...item,
    name: `${baseName} +${nextLv}`,
    atkBonus: item.atkBonus + atkGain,
    defBonus: item.defBonus + defGain,
    value: Math.round(item.value * 1.18),
    upgradeLevel: nextLv,
  };

  return syncRankAndQuests({
    ...state,
    akce: state.akce - cost.akce,
    demir: state.demir - cost.demir,
    kereste: state.kereste - cost.kereste,
    nam: state.nam + 6,
    equipped: { ...state.equipped, [slot]: upgraded },
    logs: addLog(
      state,
      `⚒️ Demircide ${upgraded.name} dövüldü (+${atkGain}⚔ +${defGain}🛡, +6 Nam)!`,
      'good'
    ),
  });
}

/** Applies permanent stat rewards when a multi-day Cengname book finishes reading! */
function completeBookReading(state: GameState, bookId: ConsumableId): GameState {
  const def = CONSUMABLES[bookId];
  let next: GameState = { ...state, activeBookReading: null };
  let statSummary = '';

  if (bookId === 'cengname_kilic') {
    next.soldiers = next.soldiers.map((s) =>
      s.isNonCombatant ? s : { ...s, atk: s.atk + 3 }
    );
    next.nam += 10;
    statSummary = 'Tüm savaşçılar +3 Saldırı (ATK) • +10 Nam';
  } else if (bookId === 'cengname_kalkan') {
    next.soldiers = next.soldiers.map((s) =>
      s.isNonCombatant ? s : { ...s, def: s.def + 3, maxHp: s.maxHp + 10, hp: Math.min(s.maxHp + 10, s.hp + 10) }
    );
    next.nam += 10;
    statSummary = 'Tüm savaşçılar +3 Zırh (DEF) & +10 Azami Can • +10 Nam';
  } else if (bookId === 'cengname_okculuk') {
    next.soldiers = next.soldiers.map((s) => {
      if (s.role === 'kemankes' || s.role === 'usta_kemankes') {
        return { ...s, atk: s.atk + 5 };
      }
      if (s.isHero) {
        return { ...s, atk: s.atk + 2, maxHp: s.maxHp + 15, hp: Math.min(s.maxHp + 15, s.hp + 15) };
      }
      return s;
    });
    next.nam += 10;
    statSummary = 'Tüm Okçular +5 Saldırı • Bey +2 Saldırı & +15 Can • +10 Nam';
  } else if (bookId === 'cengname_tip') {
    next.soldiers = next.soldiers.map((s) => ({
      ...s,
      maxHp: s.maxHp + 18,
      hp: Math.min(s.maxHp + 18, s.hp + 30),
    }));
    next.moral = Math.min(100, next.moral + 12);
    next.nam += 8;
    statSummary = 'Tüm birlik +18 Azami Can & +30 Şifa • +12 Dirlik • +8 Nam';
  } else {
    // cengname_komuta & legacy cengname: unlocks hidden War Tactic + Hero +2 ATK/+2 DEF + squad XP!
    const known: BattleFormation[] =
      next.unlockedTactics && next.unlockedTactics.length > 0 ? [...next.unlockedTactics] : ['hucum'];
    const nextBookTactic = BOOK_TACTIC_ORDER.find((tid) => !known.includes(tid));
    next.soldiers = next.soldiers.map((s) =>
      s.isHero
        ? { ...s, atk: s.atk + 2, def: s.def + 2 }
        : s.isNonCombatant
          ? s
          : { ...s, xp: s.xp + 25 }
    );
    next.nam += 15;
    if (nextBookTactic) {
      known.push(nextBookTactic);
      const td = WAR_TACTICS[nextBookTactic];
      next.unlockedTactics = known;
      next.pendingTacticUnlock = {
        id: nextBookTactic,
        reason: `${def?.name || 'Cengname'} mütalaa edilerek kadim bir meydan taktiği öğrenildi!`,
      };
      statSummary = `Yeni Taktik: ${td.name} • Bey +2 ATK/+2 DEF • Birlik +25 XP • +15 Nam`;
    } else {
      next.moral = Math.min(100, next.moral + 10);
      statSummary = 'Bey +2 ATK/+2 DEF • Birlik +25 XP • +10 Dirlik • +15 Nam';
    }
  }

  next.campaignStats = {
    ...(next.campaignStats || {}),
    booksRead: (next.campaignStats?.booksRead || 0) + 1,
  };
  next.lastCompletedBook = {
    title: def?.name || 'Cengname',
    statSummary,
    ts: Date.now() + Math.random(),
  };
  next.logs = addLog(next, `📖 KİTAP TAMAMLANDI: ${def?.name || 'Cengname'} (${statSummary})!`, 'good');
  return next;
}

export function useConsumable(state: GameState, id: ConsumableId): { state: GameState; message: string } {
  const curCons = { ...EMPTY_CONSUMABLES, ...(state.consumables || {}) };
  if ((curCons[id] || 0) <= 0) return { state, message: '' };

  const def = CONSUMABLES[id];
  // Multi-day Cengname war books: start reading over several in-game days instead of finishing instantly!
  if (def?.isBook) {
    if (state.activeBookReading) {
      return {
        state,
        message: `📖 Şu an «${state.activeBookReading.title}» okunuyor (⏳ ${state.activeBookReading.daysRemaining} gün kaldı)!`,
      };
    }
    const readDays = def.readDays || 3;
    const nextCons = { ...curCons, [id]: curCons[id] - 1 };
    const next: GameState = {
      ...state,
      consumables: nextCons,
      activeBookReading: {
        bookId: id,
        title: def.name,
        statTag: def.statTag || 'Savaş İlmi',
        daysRemaining: readDays,
        totalDays: readDays,
      },
      logs: addLog(
        state,
        `📖 «${def.name}» okunmaya başlandı — ${readDays} oyun günü içinde tamamlanacak (${def.statTag || 'Savaş İlmi'}).`,
        'info'
      ),
    };
    return {
      state: next,
      message: `📖 «${def.name}» okuması başladı! ⏳ ${readDays} oyun günü sürecek.`,
    };
  }

  const nextCons = { ...curCons, [id]: curCons[id] - 1 };

  if (id === 'merhem') {
    const curBuffs = state.battleBuffs || { atkBoost: false, startKpBonus: 0 };
    const next: GameState = {
      ...state,
      consumables: nextCons,
      battleBuffs: { ...curBuffs, merhemProtected: true },
      soldiers: state.soldiers.map((s) => ({
        ...s,
        hp: Math.min(s.maxHp, s.hp + 35),
        woundedDays: Math.max(0, s.woundedDays - 2),
      })),
      logs: addLog(
        state,
        '🌿 Şifa Merhemi sürüldü — tüm askerler +35 Can iyileşti ve sonraki savaşta şehit riski -%18 azaldı!',
        'good'
      ),
    };
    return { state: next, message: '🌿 +35 Can iyileşti & sonraki savaşta -%18 şehit riski!' };
  }

  if (id === 'bileme') {
    const next: GameState = {
      ...state,
      consumables: nextCons,
      battleBuffs: { ...(state.battleBuffs || { atkBoost: false, startKpBonus: 0 }), atkBoost: true },
      logs: addLog(state, '🪨 Kılıçlar bilendi! Sonraki savaşta +%25 Saldırı Hasarı aktif!', 'good'),
    };
    return { state: next, message: '🪨 Sonraki savaşta +%25 Hasar hazır!' };
  }

  if (id === 'kimiz') {
    const next: GameState = {
      ...state,
      consumables: nextCons,
      moral: Math.min(100, state.moral + 22),
      logs: addLog(state, '🍯 Kımız & Bal dağıtıldı — birlik coştu (+22 Dirlik)!', 'good'),
    };
    return { state: next, message: '🍯 Birliğe +22 Dirlik verildi!' };
  }

  if (id === 'boru') {
    const curBuffs = state.battleBuffs || { atkBoost: false, startKpBonus: 0 };
    const next: GameState = {
      ...state,
      consumables: nextCons,
      battleBuffs: { ...curBuffs, startKpBonus: Math.min(8, curBuffs.startKpBonus + 4) },
      logs: addLog(state, '📯 Savaş Borusu hazırlandı! Sonraki savaşa +4 KP ile başlarsın!', 'good'),
    };
    return { state: next, message: '📯 Sonraki savaşa +4 KP dolu başlayacaksın!' };
  }

  // sandik (Loot Chest!)
  const bonusAkce = 48 + Math.floor(Math.random() * 42);
  const bonusDemir = 2 + Math.floor(Math.random() * 3);
  let extraMsg = '';
  let nextInv = [...state.inventory];
  if (Math.random() < 0.18) {
    const pool = EQUIPMENT_CATALOG.filter((e) => e.rarity === 'siradan' || e.rarity === 'seckin');
    const found = { ...pool[Math.floor(Math.random() * pool.length)], upgradeLevel: 0 };
    nextInv = [...nextInv, found];
    extraMsg = ` + ⚔️ ${found.name}`;
  } else {
    const bonusCons: ConsumableId = Math.random() < 0.5 ? 'merhem' : 'bileme';
    nextCons[bonusCons] = (nextCons[bonusCons] || 0) + 1;
    extraMsg = ` + ${CONSUMABLES[bonusCons].icon} ${CONSUMABLES[bonusCons].name}`;
  }

  const next = syncRankAndQuests({
    ...state,
    akce: state.akce + bonusAkce,
    demir: state.demir + bonusDemir,
    consumables: nextCons,
    inventory: nextInv,
    logs: addLog(
      state,
      `🎁 Ganimet Sandığı açıldı: +${bonusAkce} Akçe, +${bonusDemir} Demir${extraMsg}!`,
      'good'
    ),
  });
  return { state: next, message: `🎁 +${bonusAkce}🪙, +${bonusDemir}⛓️${extraMsg}` };
}

export function buyConsumable(state: GameState, id: ConsumableId, discount = 1): GameState {
  const def = CONSUMABLES[id];
  if (!def || id === 'sandik') return state;
  const price = Math.round(def.price * discount);
  if (state.akce < price) return state;
  const curCons = { ...EMPTY_CONSUMABLES, ...(state.consumables || {}) };
  return {
    ...state,
    akce: state.akce - price,
    consumables: { ...curCons, [id]: (curCons[id] || 0) + 1 },
    logs: addLog(state, `${def.icon} ${def.name} alındı (-${price} Akçe).`, 'info'),
  };
}

export function getNodeGarrisonCap(node: MapNode): number {
  return 4 + (node.garrisonLevel || 0) * 3;
}

/** Computes how much fortress defense power a single soldier adds inside a garrisoned stronghold */
export function getSoldierGarrisonPower(
  s: Soldier,
  node: MapNode,
  state?: GameState
): number {
  const gLv = node.garrisonLevel || 0;
  // Wall & tower fortification multiplier makes stationed soldiers genuinely effective behind ramparts!
  const wallTroopMult = gLv === 0 ? 1.15 : gLv === 1 ? 1.35 : gLv === 2 ? 1.6 : 1.9;
  const tierMult =
    s.role === 'acemi'
      ? 0.85
      : s.role === 'alp' || s.role === 'kemankes'
        ? 1.12
        : 1.38;
  const dLv = state?.buildings?.demirci || 0;
  const smithAtk = dLv === 1 ? 3 : dLv === 2 ? 6 : dLv >= 3 ? 10 : 0;
  const smithDef = dLv === 1 ? 2 : dLv === 2 ? 4 : dLv >= 3 ? 7 : 0;
  const atk = s.atk + smithAtk;
  const def = s.def + smithDef;
  return Math.round((atk * 1.18 + def * 0.96 + s.maxHp * 0.14) * tierMult * wallTroopMult);
}

export function getNodeGarrisonDefensePower(node: MapNode, state?: GameState): number {
  const gLv = node.garrisonLevel || 0;
  const baseWallPow = gLv > 0 ? (GARRISON_SPECS[gLv - 1]?.wallPower || 0) : 0;
  // Stone fortresses & major citadels grant a natural +35% wall defense advantage once garrisoned
  const citadelMult = (node.type === 'fortress' || node.type === 'mongol') && gLv > 0 ? 1.35 : 1.0;
  const wallPow = Math.round(baseWallPow * citadelMult);
  const troopsPow = (node.garrisonSoldiers || []).reduce(
    (acc, s) => acc + getSoldierGarrisonPower(s, node, state),
    0
  );
  const govBonus = node.governorId === 'balaban' ? 110 : node.governorId ? 45 : 0;
  return wallPow + troopsPow + govBonus;
}

/**
 * Evaluates how strongly a captured stronghold's Garrison Level, Stationed Soldiers,
 * Defense Power, and Governor deter enemy raids!
 */
export function getNodeRaidRiskInfo(
  state: GameState,
  node: MapNode
): { deterrenceMult: number; label: string; color: string } {
  const gLv = node.garrisonLevel || 0;
  const stationedCount = (node.garrisonSoldiers || []).length;
  const defPow = getNodeGarrisonDefensePower(node, state);
  const localThreat = Math.max(80, getEffectiveNodeStrength(state, node).power * 0.6);

  const lvMult = gLv === 0 ? 1.0 : gLv === 1 ? 0.72 : gLv === 2 ? 0.46 : 0.24;
  const troopMult = Math.max(0.28, 1 - stationedCount * 0.09);
  const powRatio = defPow / localThreat;
  const powMult = powRatio >= 0.8 ? 0.28 : powRatio >= 0.5 ? 0.52 : powRatio >= 0.25 ? 0.76 : 1.0;
  const govMult = node.governorId === 'balaban' ? 0.75 : node.governorId ? 0.9 : 1.0;

  const deterrenceMult = Math.max(0.08, Math.min(1.0, lvMult * troopMult * powMult * govMult));
  if (deterrenceMult <= 0.22) {
    return { deterrenceMult, label: 'Çok Düşük', color: '#4ade80' };
  }
  if (deterrenceMult <= 0.45) {
    return { deterrenceMult, label: 'Düşük', color: '#86efac' };
  }
  if (deterrenceMult <= 0.72) {
    return { deterrenceMult, label: 'Orta', color: '#fbbf24' };
  }
  return { deterrenceMult, label: 'Yüksek', color: '#f87171' };
}

export function stationSoldierInNode(
  state: GameState,
  nodeId: string,
  soldierId: string
): GameState {
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node || node.controlledBy !== 'player' || node.id === 'player_oba') return state;
  const stationed = node.garrisonSoldiers || [];
  if (stationed.length >= getNodeGarrisonCap(node)) return state;
  const sol = state.soldiers.find((s) => s.id === soldierId && !s.isHero && !s.isCompanion && !s.isNonCombatant);
  if (!sol) return state;

  return {
    ...state,
    soldiers: state.soldiers.filter((s) => s.id !== soldierId),
    nodes: state.nodes.map((n) =>
      n.id === nodeId ? { ...n, garrisonSoldiers: [...stationed, sol] } : n
    ),
    logs: addLog(state, `🛡️ 1 ${SOLDIER_ROLES[sol.role].name}, ${node.name} garnizonuna bırakıldı.`, 'info'),
  };
}

export function withdrawSoldierFromNode(
  state: GameState,
  nodeId: string,
  soldierId: string
): GameState {
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node || node.controlledBy !== 'player') return state;
  if (state.soldiers.length >= getSquadCap(state)) return state;
  const stationed = node.garrisonSoldiers || [];
  const sol = stationed.find((s) => s.id === soldierId);
  if (!sol) return state;

  return {
    ...state,
    soldiers: [...state.soldiers, sol],
    nodes: state.nodes.map((n) =>
      n.id === nodeId ? { ...n, garrisonSoldiers: stationed.filter((s) => s.id !== soldierId) } : n
    ),
    logs: addLog(state, `⚔️ 1 ${SOLDIER_ROLES[sol.role].name}, ${node.name} garnizonundan bölüğüne geri alındı.`, 'info'),
  };
}

export function upgradeNodeGarrison(state: GameState, nodeId: string): GameState {
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node || node.controlledBy !== 'player' || node.id === 'player_oba') return state;
  if (node.garrisonConstruction) return state; // Already constructing!
  const curLv = node.garrisonLevel || 0;
  if (curLv >= GARRISON_SPECS.length) return state;
  const spec = GARRISON_SPECS[curLv];
  const disc = state.companions?.includes('balaban') ? 0.85 : 1.0;
  const akceCost = Math.round(spec.akce * disc);
  const keresteCost = Math.max(1, Math.round(spec.kereste * disc));
  const demirCost = Math.max(1, Math.round(spec.demir * disc));
  if (state.akce < akceCost || state.kereste < keresteCost || state.demir < demirCost) return state;

  const buildDays = spec.buildDays || (curLv === 0 ? 2 : curLv === 1 ? 4 : 6);
  return syncRankAndQuests({
    ...state,
    akce: state.akce - akceCost,
    kereste: state.kereste - keresteCost,
    demir: state.demir - demirCost,
    nodes: state.nodes.map((n) =>
      n.id === nodeId
        ? {
            ...n,
            garrisonConstruction: {
              targetLevel: curLv + 1,
              title: spec.title,
              daysRemaining: buildDays,
              totalDays: buildDays,
            },
          }
        : n
    ),
    logs: addLog(
      state,
      `🔨 ${node.name} için ${spec.title} (Sv.${curLv + 1}) garnizon inşaatı başladı — ⏳ ${buildDays} oyun günü sürecek!`,
      'info'
    ),
  });
}

export function assignNodeGovernor(
  state: GameState,
  nodeId: string,
  companionId: CompanionId | null
): GameState {
  const node = state.nodes.find((n) => n.id === nodeId);
  if (!node || node.controlledBy !== 'player' || node.id === 'player_oba') return state;
  if (companionId && !(state.companions || []).includes(companionId)) return state;
  const compName = companionId ? COMPANIONS[companionId].name : 'Vali Kaldırıldı';
  return {
    ...state,
    nodes: state.nodes.map((n) => {
      if (n.id === nodeId) return { ...n, governorId: companionId };
      // Each companion can govern 1 stronghold at a time
      if (companionId && n.governorId === companionId) return { ...n, governorId: null };
      return n;
    }),
    logs: addLog(
      state,
      companionId
        ? `👑 ${compName}, ${node.name} Valisi olarak atandı!`
        : `${node.name} valiliği boşaltıldı.`,
      'good'
    ),
  };
}

/** Smart 1-Tap Main Quest Wayfinder — keeps the player's purpose and next road step 100% clear at all times! */
export function getTacticalGuidance(state: GameState): {
  headline: string;
  advice: string;
  ctaLabel: string;
  actionType: 'claim' | 'quests' | 'recruit' | 'companions' | 'inventory' | 'oba' | 'diplomacy' | 'anatolia' | 'focus_node' | 'enter_current';
  targetNodeId?: string;
  claimQuestId?: string;
} {
  // 1A. Main Story chapter reward ready -> 1-tap claim
  const readyMainQuest = state.quests.find(
    (q) => q.category === 'main' && q.accepted && q.completed && !q.claimed
  );
  if (readyMainQuest) {
    return {
      headline: `✅ Bölüm Tamam: ${readyMainQuest.title}`,
      advice: `+${readyMainQuest.rewardAkce} Akçe • +${readyMainQuest.rewardNam} Nam${readyMainQuest.rewardItemId ? ' • 🎁 Ekipman' : ''} — Tek dokunuşla al!`,
      ctaLabel: 'Ödülü Al',
      actionType: 'claim',
      claimQuestId: readyMainQuest.id,
    };
  }

  // 1B. Completed NPC character quest -> MUST visit the quest-giver character to collect the reward in person!
  const readyNpcQuest = state.quests.find(
    (q) => q.category === 'npc' && q.accepted && q.completed && !q.claimed
  );
  if (readyNpcQuest) {
    const turnInNodeId =
      readyNpcQuest.kind === 'deliver_letter' && readyNpcQuest.targetNodeId
        ? readyNpcQuest.targetNodeId
        : readyNpcQuest.giverNodeId;
    const turnInNode = state.nodes.find((n) => n.id === turnInNodeId);
    const turnInWho =
      readyNpcQuest.kind === 'deliver_letter' && turnInNode?.lordName
        ? turnInNode.lordName
        : readyNpcQuest.giverName;
    const inField = !!(state.playerMapPos && state.playerMapPos.regionId === state.activeRegionId);
    if (turnInNode) {
      if (turnInNode.regionId !== state.activeRegionId) {
        const reg = REGIONS.find((r) => r.id === turnInNode.regionId);
        return {
          headline: `🗣️ Teslim Et: ${turnInWho}`,
          advice: `Anadolu’dan ${reg?.name || 'bölgeye'} geçip ${turnInNode.name} içinde ${turnInWho} ile görüş!`,
          ctaLabel: 'Anadolu →',
          actionType: 'anatolia',
        };
      }
      if (state.currentNodeId === turnInNode.id && !inField && turnInNode.walkable) {
        return {
          headline: `🗣️ Teslim Hazır: ${turnInWho}`,
          advice: `${turnInNode.name} içine girip ${turnInWho} ile konuşarak ödülünü teslim al!`,
          ctaLabel: 'İçeri Gir',
          actionType: 'enter_current',
          targetNodeId: turnInNode.id,
        };
      }
      return {
        headline: `🗣️ Teslim İçin Git: ${turnInWho}`,
        advice: `${turnInNode.name} yerleşkesine gidip ${turnInWho} yanından ödülünü al!`,
        ctaLabel: 'Göster →',
        actionType: 'focus_node',
        targetNodeId: turnInNode.id,
      };
    }
  }

  const allMain = state.quests.filter((q) => q.category === 'main');
  const activeMain = getActiveMainQuest(state);
  const power = computeQuickSquadPower(state);

  if (activeMain) {
    const stepNum = Math.max(1, allMain.findIndex((q) => q.id === activeMain.id) + 1);
    const totalSteps = Math.max(1, allMain.length);
    const chapTag = `[${stepNum}/${totalSteps}]`;

    // Visit a specific city/oba OR talk to a specific NPC inside (e.g. Bölüm I: Söğüt & Subaşı Hasan Bey)
    if ((activeMain.kind === 'visit_node' || activeMain.kind === 'talk_npc') && activeMain.targetNodeId) {
      const target = state.nodes.find((n) => n.id === activeMain.targetNodeId);
      if (target) {
        if (target.regionId !== state.activeRegionId) {
          const reg = REGIONS.find((r) => r.id === target.regionId);
          return {
            headline: `${chapTag} ${activeMain.title}`,
            advice: `Anadolu haritasından ${reg?.name || 'hedef bölgeye'} geç → ${target.name}`,
            ctaLabel: 'Anadolu →',
            actionType: 'anatolia',
          };
        }
        const inField = !!(state.playerMapPos && state.playerMapPos.regionId === state.activeRegionId);
        if (state.currentNodeId === target.id && !inField) {
          return {
            headline: `${chapTag} ${activeMain.title}`,
            advice:
              activeMain.kind === 'talk_npc'
                ? `${target.name} içine gir ve meydandaki ${target.lordName || activeMain.giverName} (!) ile konuş!`
                : `${target.name} kapısındasın — şimdi içeri girip gez!`,
            ctaLabel: 'İçeri Gir',
            actionType: 'enter_current',
            targetNodeId: target.id,
          };
        }
        return {
          headline: `${chapTag} ${activeMain.title}`,
          advice:
            activeMain.kind === 'talk_npc'
              ? `Haritada «${target.name}» şehrine git, içeri gir ve ${target.lordName || activeMain.giverName} ile konuş.`
              : `Haritada «${target.name}» noktasına yürü ve içeri gir.`,
          ctaLabel: 'Göster →',
          actionType: 'focus_node',
          targetNodeId: target.id,
        };
      }
    }

    // Hunt roaming enemy patrols to secure the frontier before raiding the bandit lair!
    if (activeMain.kind === 'hunt_roaming') {
      return {
        headline: `${chapTag} ${activeMain.title} (${activeMain.progress}/${activeMain.targetCount})`,
        advice: 'Haritada dolaşan kırmızı düşman birliklerine dokun, «Buraya Yönel» diyerek onları avla!',
        ctaLabel: 'Detay →',
        actionType: 'quests',
      };
    }

    // Recruit squad size (Bölüm II: İlk Bölüğünü Kur) — always recruit inside settlements (best at own Oba!)
    if (activeMain.kind === 'reach_squad_size') {
      const curNode = state.nodes.find((n) => n.id === state.currentNodeId);
      const canEnterRecruit =
        curNode && (curNode.type === 'oba' || curNode.type === 'city' || curNode.type === 'tribe');
      if (canEnterRecruit) {
        return {
          headline: `${chapTag} ${activeMain.title} (${state.soldiers.length}/${activeMain.targetCount})`,
          advice: `${curNode.name} içine girip Asker Ocağından yeni yiğitler topla!`,
          ctaLabel: 'İçeri Gir',
          actionType: 'enter_current',
          targetNodeId: curNode.id,
        };
      }
      return {
        headline: `${chapTag} ${activeMain.title} (${state.soldiers.length}/${activeMain.targetCount})`,
        advice: 'En sadık erleri toplamak için kendi obana veya bir şehre gir!',
        ctaLabel: 'Obaya Git',
        actionType: 'focus_node',
        targetNodeId: 'player_oba',
      };
    }

    // Build Oba / Launch Caravan
    if (activeMain.kind === 'build_oba' || activeMain.kind === 'launch_caravan') {
      const progTxt = `(${activeMain.progress}/${activeMain.targetCount})`;
      if (state.currentNodeId !== 'player_oba') {
        const obaNode = state.nodes.find((n) => n.id === 'player_oba');
        if (obaNode && obaNode.regionId !== state.activeRegionId) {
          return {
            headline: `${chapTag} ${activeMain.title} ${progTxt}`,
            advice: 'Anadolu haritasından Batı Uç Boyu’na dönüp kendi obana git.',
            ctaLabel: 'Anadolu →',
            actionType: 'anatolia',
          };
        }
        return {
          headline: `${chapTag} ${activeMain.title} ${progTxt}`,
          advice: 'Önce haritada kendi obana dön, sonra Bey Otağı’nı aç.',
          ctaLabel: 'Obaya Git',
          actionType: 'focus_node',
          targetNodeId: 'player_oba',
        };
      }
      return {
        headline: `${chapTag} ${activeMain.title} ${progTxt}`,
        advice:
          activeMain.kind === 'launch_caravan'
            ? 'Bey Otağı’nı açıp «Kervan Kur» butonuna dokun (85 Akçe).'
            : 'Bey Otağı’nı açıp Çadır, Demirci veya Kiler inşa et!',
        ctaLabel: activeMain.kind === 'launch_caravan' ? 'Kervan Kur' : 'İnşa Et',
        actionType: 'oba',
      };
    }

    // Recruit Companion — guide directly into Söğüt / Companion's town square where the NPC physically stands!
    if (activeMain.kind === 'recruit_companion') {
      const owned = state.companions || ['turgut'];
      const nextComp = (Object.keys(COMPANIONS) as CompanionId[]).find((cid) => !owned.includes(cid));
      const compDef = nextComp ? COMPANIONS[nextComp] : null;
      const compNode = compDef ? state.nodes.find((n) => n.id === compDef.recruitNodeId) : null;
      if (compDef && compNode) {
        if (state.currentNodeId === compNode.id && compNode.walkable) {
          return {
            headline: `${chapTag} ${activeMain.title} (${owned.length}/${activeMain.targetCount})`,
            advice: `${compNode.name} içine girip meydandaki ${compDef.name} (${compDef.recruitCost}🪙) ile konuş!`,
            ctaLabel: 'İçeri Gir',
            actionType: 'enter_current',
            targetNodeId: compNode.id,
          };
        }
        if (compNode.regionId === state.activeRegionId) {
          return {
            headline: `${chapTag} ${activeMain.title} (${owned.length}/${activeMain.targetCount})`,
            advice: `${compDef.name} (${compDef.recruitCost}🪙) ${compNode.name} meydanında bekliyor — haritadan oraya git!`,
            ctaLabel: 'Göster →',
            actionType: 'focus_node',
            targetNodeId: compNode.id,
          };
        }
      }
      return {
        headline: `${chapTag} ${activeMain.title} (${owned.length}/${activeMain.targetCount})`,
        advice: 'Söğüt Şehri’ne girip Hekim Lokman ile konuş veya Bölük → Yoldaşlar sekmesini aç!',
        ctaLabel: 'Yoldaşlar',
        actionType: 'companions',
      };
    }

    // Ally Tribe
    if (activeMain.kind === 'ally_tribe') {
      return {
        headline: `${chapTag} ${activeMain.title}`,
        advice: 'Yaylacı Obası’na gidip hediye ver, ticaret yap ve ilişkini 60+ yap!',
        ctaLabel: 'Diplomasi',
        actionType: 'diplomacy',
      };
    }

    // Capture Fortress / Bandit Camp / Final Boss
    if (activeMain.kind === 'capture_node' && activeMain.targetNodeId) {
      const target = state.nodes.find((n) => n.id === activeMain.targetNodeId);
      if (target) {
        if (target.regionId !== state.activeRegionId) {
          const reg = REGIONS.find((r) => r.id === target.regionId);
          return {
            headline: `${chapTag} ${activeMain.title}`,
            advice: `Anadolu haritasından «${reg?.name || 'Hedef Bölge'}» tarafına geç → ${target.name}`,
            ctaLabel: 'Anadolu →',
            actionType: 'anatolia',
          };
        }
        const neededPower = getEffectiveNodeStrength(state, target).power;
        const cap = getSquadCap(state);
        if (power < neededPower * 0.88) {
          if (state.soldiers.length < cap && state.akce >= 40) {
            const curNode = state.nodes.find((n) => n.id === state.currentNodeId);
            const atSettlement = curNode && (curNode.type === 'oba' || curNode.type === 'city' || curNode.type === 'tribe');
            return {
              headline: `${chapTag} Hazırlan: ${target.name} (Güç ${power}/${neededPower})`,
              advice: 'En sadık ve güçlü erleri kendi obandan veya şehirlerin asker ocağından topla!',
              ctaLabel: atSettlement ? 'İçeri Gir' : 'Obaya Git',
              actionType: atSettlement ? 'enter_current' : 'focus_node',
              targetNodeId: atSettlement ? curNode.id : 'player_oba',
            };
          }
          if ((state.consumables?.sandik || 0) > 0) {
            return {
              headline: `${chapTag} Hazırlan: ${target.name} (Güç ${power}/${neededPower})`,
              advice: 'Heybende Ganimet Sandığı var — Envanter’de açıp silahını güçlendir!',
              ctaLabel: 'Envanter',
              actionType: 'inventory',
            };
          }
          return {
            headline: `${chapTag} Hazırlan: ${target.name} (Güç ${power}/${neededPower})`,
            advice: 'Gezen kırmızı çeteleri avla, silahını döv veya asker topla!',
            ctaLabel: 'Hedefi Gör',
            actionType: 'focus_node',
            targetNodeId: target.id,
          };
        }
        return {
          headline: `${chapTag} Saldırıya Hazırsın: ${target.name}`,
          advice: `Gücün (${power}) yeterli — haritadan ${target.name} üzerine yürü!`,
          ctaLabel: 'Hedefe Git',
          actionType: 'focus_node',
          targetNodeId: target.id,
        };
      }
    }

    return {
      headline: `${chapTag} ${activeMain.title}`,
      advice: activeMain.shortObjective,
      ctaLabel: 'Detay →',
      actionType: 'quests',
    };
  }

  const remainingEnemies = state.nodes.filter((n) => n.controlledBy === 'enemy').length;
  return {
    headline: state.kostantiniyeConquered
      ? '👑 Kostantiniye Fatihi & Anadolu Sultanı!'
      : state.rank === 'sultan'
        ? '🌟 Anadolu Sultanı Sensin!'
        : '👑 Anadolu’nun Uç Beyi Sensin!',
    advice: state.kostantiniyeConquered
      ? `Kostantiniye Başkenti ve Anadolu emrinde • Kalan düşman noktası: ${remainingEnemies}`
      : state.rank === 'sultan'
        ? `Anadolu’da sancağın yükseliyor • 4. Bölge Kostantiniye’ye yürüyebilirsin (Kalan: ${remainingEnemies})`
        : `Sıradaki büyük hedef: Anadolu Sultanı makamı (1850 Nam, 1800 Akçe, 13 Oba Yapı, 6 Fetih)!`,
    ctaLabel: 'Karakter',
    actionType: 'quests',
  };
}

/** Builds one of the 3 strategic Kostantiniye Siege Preparations at Üsküdar Ordugâhı! */
export function buildKostantiniyeSiegePrep(state: GameState, prepId: SiegePrepId): GameState {
  const spec = SIEGE_PREP_SPECS.find((s) => s.id === prepId);
  if (!spec) return state;
  if (state.kostantiniyePrep?.[prepId]) return state;
  if (
    state.akce < spec.costAkce ||
    state.demir < spec.costDemir ||
    state.kereste < spec.costKereste
  ) {
    return state;
  }

  return syncRankAndQuests({
    ...state,
    akce: state.akce - spec.costAkce,
    demir: state.demir - spec.costDemir,
    kereste: state.kereste - spec.costKereste,
    nam: state.nam + 35,
    moral: Math.min(100, state.moral + 6),
    kostantiniyePrep: {
      ...(state.kostantiniyePrep || {}),
      [prepId]: true,
    },
    logs: addLog(
      state,
      `${spec.icon} KUŞATMA HAZIRLIĞI TAMAMLANDI: ${spec.title}! (Kostantiniye Sur Direnci -%${spec.powerReductionPct}, +35 Nam)`,
      'good'
    ),
  });
}

export function completeFatihFinale(state: GameState): GameState {
  return {
    ...state,
    pendingFatihFinale: false,
    kostantiniyeConquered: true,
    campaignWon: true,
    moral: 100,
  };
}

export {
  computeQuickSquadPower,
  estimateEnemyCount,
  getDirlikEffects,
  getEffectiveAllyBonusPower,
  getEffectiveNodeStrength,
  getKostantiniyeSiegeStatus,
  getWorldFactionEffects,
};
