import { DifficultyId, GameState } from '../types/game';
import { EMPTY_CONSUMABLES, INITIAL_QUESTS, INITIAL_WORLD_FACTIONS, RANKS, SEASON_INFO } from '../data/worldData';
import {
  computeQuickSquadPower,
  ensureCompanionsInSoldiers,
  ensureKostantiniyeContent,
  rollWeatherForSeason,
  spawnRegionWarbands,
  syncRankAndQuests,
} from './gameLogic';

export type SaveSlotId = 1 | 2 | 3;

export interface SaveSlotSummary {
  slotId: SaveSlotId;
  playerName: string;
  rankTitle: string;
  day: number;
  seasonIcon: string;
  seasonName: string;
  locationName: string;
  akce: number;
  soldierCount: number;
  difficulty?: DifficultyId;
  savedAt: number; // epoch ms
  autoSaved: boolean;
}

export interface StoredSlot {
  summary: SaveSlotSummary;
  state: GameState;
}

const SLOT_PREFIX = 'uc_beyi_slot_v2_';
const LAST_SLOT_KEY = 'uc_beyi_last_slot_v2';
const LEGACY_KEY = 'uc_beyi_save_v2';

/** Returns raw StoredSlot (summary + clean state) for cloud sync comparison */
export function getStoredSlot(slotId: SaveSlotId): StoredSlot | null {
  try {
    const raw = localStorage.getItem(`${SLOT_PREFIX}${slotId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSlot;
    if (!parsed?.summary || !parsed?.state || !Array.isArray(parsed.state.nodes)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Writes a cloud-downloaded StoredSlot preserving its exact savedAt timestamp */
export function writeCloudDownloadedSlot(slotId: SaveSlotId, record: StoredSlot): SaveSlotSummary | null {
  try {
    const cleanState: GameState = {
      ...record.state,
      started: true,
      activeBattleNodeId: null,
      activeSkirmish: null,
    };
    const summary: SaveSlotSummary = {
      ...record.summary,
      slotId,
    };
    localStorage.setItem(`${SLOT_PREFIX}${slotId}`, JSON.stringify({ summary, state: cleanState }));
    return summary;
  } catch {
    return null;
  }
}

export function buildSlotSummary(
  slotId: SaveSlotId,
  state: GameState,
  autoSaved: boolean
): SaveSlotSummary {
  const rankDef = RANKS.find((r) => r.id === state.rank) || RANKS[0];
  const seasonDef = SEASON_INFO[state.season] || SEASON_INFO.ilkbahar;
  const curNode = state.nodes.find((n) => n.id === state.currentNodeId);
  return {
    slotId,
    playerName: state.playerName || 'Alptekin',
    rankTitle: rankDef.title,
    day: state.day,
    seasonIcon: seasonDef.icon,
    seasonName: seasonDef.name,
    locationName: curNode?.name || 'Senin Oban',
    akce: state.akce,
    soldierCount: state.soldiers.length,
    difficulty: state.difficulty || 'normal',
    savedAt: Date.now(),
    autoSaved,
  };
}

/** Migrates any existing single-save v2 session into Slot 1 automatically so player loses nothing */
export function migrateLegacySaveIfNeeded() {
  try {
    if (localStorage.getItem(`${SLOT_PREFIX}1`)) return;
    const legacyRaw = localStorage.getItem(LEGACY_KEY);
    if (!legacyRaw) return;
    const parsed = JSON.parse(legacyRaw) as GameState;
    if (!parsed || !Array.isArray(parsed.nodes) || !parsed.activeRegionId) return;
    if (!parsed.weather) parsed.weather = rollWeatherForSeason(parsed.season || 'ilkbahar');
    saveToSlot(1, parsed, true);
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // ignore
  }
}

export function saveToSlot(slotId: SaveSlotId, state: GameState, autoSaved = true): SaveSlotSummary | null {
  try {
    // Save clean state (don't trap user inside an ephemeral battle modal on reload)
    const cleanState: GameState = {
      ...state,
      started: true,
      activeBattleNodeId: null,
      activeSkirmish: null,
    };
    const summary = buildSlotSummary(slotId, cleanState, autoSaved);
    const payload: StoredSlot = { summary, state: cleanState };
    localStorage.setItem(`${SLOT_PREFIX}${slotId}`, JSON.stringify(payload));
    localStorage.setItem(LAST_SLOT_KEY, String(slotId));
    return summary;
  } catch {
    return null;
  }
}

export function loadFromSlot(slotId: SaveSlotId): GameState | null {
  try {
    const raw = localStorage.getItem(`${SLOT_PREFIX}${slotId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSlot;
    if (!parsed?.state || !Array.isArray(parsed.state.nodes)) return null;
    if (!parsed.state.weather) {
      parsed.state.weather = rollWeatherForSeason(parsed.state.season || 'ilkbahar');
    }
    if (!Array.isArray(parsed.state.companions)) parsed.state.companions = ['turgut'];
    if (!Array.isArray(parsed.state.caravans)) parsed.state.caravans = [];
    if (!Array.isArray(parsed.state.roamingEntities)) parsed.state.roamingEntities = [];
    if (parsed.state.activeRaid === undefined) parsed.state.activeRaid = null;
    if (typeof parsed.state.tournamentsWon !== 'number') parsed.state.tournamentsWon = 0;
    if (typeof parsed.state.lastTournamentDay !== 'number') parsed.state.lastTournamentDay = 0;
    if (parsed.state.equipped && parsed.state.equipped.helmet === undefined) {
      parsed.state.equipped.helmet = null;
    }
    if (!parsed.state.consumables) {
      parsed.state.consumables = { ...EMPTY_CONSUMABLES, merhem: 2, bileme: 1, kimiz: 1, sandik: 1 };
    } else {
      parsed.state.consumables = { ...EMPTY_CONSUMABLES, ...parsed.state.consumables };
    }
    if (parsed.state.activeBookReading === undefined) {
      parsed.state.activeBookReading = null;
    }
    if (!Array.isArray(parsed.state.beylikTraits)) {
      parsed.state.beylikTraits = [];
    }
    if (parsed.state.activeDecree === undefined) {
      parsed.state.activeDecree = null;
    }
    if (!parsed.state.difficulty) {
      parsed.state.difficulty = 'normal';
    }
    if (!parsed.state.knownMarketPrices) {
      parsed.state.knownMarketPrices = {};
    }
    if (parsed.state.tribes?.yaylaci?.beyName === 'Selcan Hatun') {
      parsed.state.tribes.yaylaci.beyName = 'Aybüke Hatun';
    }
    if (parsed.state.worldFactions?.ahiler?.leaderName === 'Şeyh Edebali') {
      parsed.state.worldFactions.ahiler.name = 'Ahilik & Erenler Ocağı';
      parsed.state.worldFactions.ahiler.leaderName = 'Pir Umur Dede';
    }
    // Seamlessly merge newly added enemy factions (Haramiler, Katalan) into existing saves!
    parsed.state.worldFactions = {
      ...JSON.parse(JSON.stringify(INITIAL_WORLD_FACTIONS)),
      ...(parsed.state.worldFactions || {}),
    };
    if (!Array.isArray(parsed.state.unlockedTactics) || parsed.state.unlockedTactics.length === 0) {
      parsed.state.unlockedTactics = ['hucum'];
    }
    if (!parsed.state.battleBuffs) {
      parsed.state.battleBuffs = { atkBoost: false, startKpBonus: 0 };
    }
    if (parsed.state.buildings && typeof parsed.state.buildings.kisla !== 'number') {
      parsed.state.buildings.kisla = 0;
    }
    parsed.state.activeSkirmish = null;
    // Repair past typos baked into older saves & migrate character names smoothly
    parsed.state.nodes = (parsed.state.nodes || []).map((n) => ({
      ...n,
      name: n.name.replace(/ə/g, 'i').replace(/Haramiliri/g, 'Haramileri'),
      lordName: n.lordName === 'Selcan Hatun' ? 'Aybüke Hatun' : n.lordName,
      enemyTitle: n.enemyTitle ? n.enemyTitle.replace(/ə/g, 'i').replace(/Haramiliri/g, 'Haramileri') : n.enemyTitle,
    }));
    parsed.state = ensureKostantiniyeContent(parsed.state);
    // Harmonize existing roaming enemy patrols to the High-Base + Low-Slope 4-region bands
    const livePlayerPower = computeQuickSquadPower(parsed.state);
    const excessPow = Math.max(0, livePlayerPower - 80);
    if (Array.isArray(parsed.state.roamingEntities) && parsed.state.roamingEntities.length > 0) {
      parsed.state.roamingEntities = parsed.state.roamingEntities.map((re) => {
        if (re.faction === 'ally' || (re.kind === 'caravan' && re.faction !== 'enemy')) return re;
        const band =
          re.regionId === 'bati_uc'
            ? re.isElite
              ? { min: Math.round(60 + excessPow * 0.09), max: Math.round(92 + excessPow * 0.13) }
              : { min: Math.round(32 + excessPow * 0.06), max: Math.round(62 + excessPow * 0.11) }
            : re.regionId === 'ic_bozkir'
              ? re.isElite
                ? { min: Math.round(320 + excessPow * 0.16), max: Math.round(440 + excessPow * 0.2) }
                : { min: Math.round(200 + excessPow * 0.13), max: Math.round(310 + excessPow * 0.17) }
              : re.regionId === 'kostantiniye'
                ? re.isElite
                  ? { min: Math.round(1850 + excessPow * 0.16), max: Math.round(2350 + excessPow * 0.21) }
                  : { min: Math.round(1350 + excessPow * 0.14), max: Math.round(1800 + excessPow * 0.19) }
                : re.isElite
                  ? { min: Math.round(940 + excessPow * 0.2), max: Math.round(1200 + excessPow * 0.24) }
                  : { min: Math.round(660 + excessPow * 0.18), max: Math.round(880 + excessPow * 0.22) };
        if (re.power < band.min || re.power > band.max) {
          return { ...re, power: Math.max(band.min, Math.min(band.max, re.power)) };
        }
        return re;
      });
    }
    // Ensure live rank-scaled enemy & friendly patrols exist on loaded saves too!
    parsed.state.roamingEntities = spawnRegionWarbands(
      parsed.state.nodes,
      parsed.state.activeRegionId,
      parsed.state.roamingEntities || [],
      parsed.state.rank,
      livePlayerPower,
      parsed.state.tribes,
      parsed.state.buildings,
      parsed.state.worldFactions
    );
    // Existing veteran saves never get interrupted by the beginner guide unless manually opened from menu
    if (parsed.state.tutorialDismissed === undefined) {
      parsed.state.tutorialDismissed = parsed.state.day > 1 || (parsed.state.battlesWon || 0) > 0;
    }
    if (typeof parsed.state.roamingBattlesWon !== 'number') {
      parsed.state.roamingBattlesWon = 0;
    }
    // Seamlessly merge any newly added progressive quests into existing saves & migrate updated story flow!
    const existingIds = new Set((parsed.state.quests || []).map((q) => q.id));
    const existingBandit = (parsed.state.quests || []).find((q) => q.id === 'main_2_bandit');
    const banditAlreadyStarted = !!(existingBandit && (existingBandit.accepted || existingBandit.completed || existingBandit.claimed));
    const missingQuests = INITIAL_QUESTS.filter((q) => !existingIds.has(q.id)).map((q) => {
      if (q.id === 'main_2a_patrols' && banditAlreadyStarted) {
        return { ...q, accepted: true, completed: true, claimed: true, progress: q.targetCount };
      }
      return { ...q };
    });
    const mergedQuests = [...(parsed.state.quests || []), ...missingQuests].map((q) => {
      if (q.id === 'main_1_sogut' && !q.claimed && q.kind === 'visit_node') {
        const fresh = INITIAL_QUESTS.find((x) => x.id === 'main_1_sogut');
        return fresh ? { ...fresh, accepted: q.accepted } : q;
      }
      if (q.id === 'main_2_bandit' && !banditAlreadyStarted) {
        return { ...q, unlockAfterQuestId: 'main_2a_patrols' };
      }
      return q;
    });
    parsed.state.quests = mergedQuests;
    const synced = syncRankAndQuests(ensureCompanionsInSoldiers({ ...parsed.state, started: true }));
    localStorage.setItem(LAST_SLOT_KEY, String(slotId));
    return synced;
  } catch {
    return null;
  }
}

export function deleteSlot(slotId: SaveSlotId) {
  try {
    localStorage.removeItem(`${SLOT_PREFIX}${slotId}`);
    if (localStorage.getItem(LAST_SLOT_KEY) === String(slotId)) {
      localStorage.removeItem(LAST_SLOT_KEY);
    }
  } catch {
    // ignore
  }
}

export function listSaveSlots(): Record<SaveSlotId, SaveSlotSummary | null> {
  migrateLegacySaveIfNeeded();
  const result: Record<SaveSlotId, SaveSlotSummary | null> = { 1: null, 2: null, 3: null };
  ([1, 2, 3] as SaveSlotId[]).forEach((id) => {
    try {
      const raw = localStorage.getItem(`${SLOT_PREFIX}${id}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredSlot;
      if (parsed?.summary) result[id] = parsed.summary;
    } catch {
      result[id] = null;
    }
  });
  return result;
}

export function getLastUsedSlotId(): SaveSlotId | null {
  try {
    const raw = localStorage.getItem(LAST_SLOT_KEY);
    if (raw === '1' || raw === '2' || raw === '3') {
      const id = Number(raw) as SaveSlotId;
      if (localStorage.getItem(`${SLOT_PREFIX}${id}`)) return id;
    }
    const slots = listSaveSlots();
    const occupied = ([1, 2, 3] as SaveSlotId[])
      .map((id) => slots[id])
      .filter((s): s is SaveSlotSummary => s !== null)
      .sort((a, b) => b.savedAt - a.savedAt);
    return occupied[0]?.slotId || null;
  } catch {
    return null;
  }
}

export function formatSavedTime(ts: number): string {
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 45) return 'Az önce';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} dk önce`;
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

const BACKUP_PREFIX = 'UCBEYI1:';

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToUtf8(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/** Exports a clean portable backup code (`UCBEYI1:...`) for the given GameState. */
export function exportStateBackupCode(state: GameState): string {
  const cleanState: GameState = {
    ...state,
    started: true,
    activeBattleNodeId: null,
    activeSkirmish: null,
  };
  const json = JSON.stringify({ v: 1, state: cleanState });
  return `${BACKUP_PREFIX}${utf8ToBase64(json)}`;
}

/** Exports a portable backup code directly from a stored slot. */
export function exportSlotBackupCode(slotId: SaveSlotId): string | null {
  const loaded = loadFromSlot(slotId);
  if (!loaded) return null;
  return exportStateBackupCode(loaded);
}

/**
 * Validates and imports either a `UCBEYI1:...` backup code or raw JSON backup file
 * directly into the chosen save slot without touching other slots!
 */
export function importBackupCodeToSlot(
  slotId: SaveSlotId,
  rawInput: string
): { ok: true; summary: SaveSlotSummary } | { ok: false; error: string } {
  try {
    const trimmed = (rawInput || '').trim();
    if (!trimmed) {
      return { ok: false, error: 'Önce geçerli bir yedek kodu yapıştır veya dosya seç.' };
    }

    let jsonText = trimmed;
    if (trimmed.startsWith(BACKUP_PREFIX)) {
      const b64 = trimmed.slice(BACKUP_PREFIX.length).replace(/\s+/g, '');
      jsonText = base64ToUtf8(b64);
    }

    const parsed = JSON.parse(jsonText) as { state?: GameState } & Partial<GameState>;
    const candidate = (parsed?.state || parsed) as GameState;

    if (
      !candidate ||
      !Array.isArray(candidate.nodes) ||
      candidate.nodes.length < 4 ||
      !Array.isArray(candidate.soldiers) ||
      !candidate.activeRegionId ||
      typeof candidate.day !== 'number'
    ) {
      return { ok: false, error: 'Yedek kodu geçersiz veya eksik görünüyor.' };
    }

    const summary = saveToSlot(slotId, candidate, false);
    if (!summary) {
      return { ok: false, error: 'Tarayıcı hafızasına yazılamadı (depolama dolu olabilir).' };
    }
    return { ok: true, summary };
  } catch {
    return { ok: false, error: 'Yedek kodu çözülemedi — tamamını eksiksiz kopyaladığından emin ol.' };
  }
}
