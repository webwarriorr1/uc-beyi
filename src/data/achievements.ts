import { GameState } from '../types/game';
import { getRankDef } from './worldData';
import {
  computeQuickSquadPower,
  getConqueredStrongholdsCount,
  getTotalObaLevel,
} from '../engine/gameLogic';

export type AchievementCategory = 'savas' | 'fetih' | 'yonetim' | 'destan';

export interface AchievementProgress {
  current: number;
  target: number;
  ratio: number; // 0..1
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  icon: string;
  category: AchievementCategory;
  tier: 'bronz' | 'gumus' | 'altin' | 'efsane';
  getProgress: (state: GameState) => AchievementProgress;
}

export interface CampaignGrade {
  letter: 'S' | 'A' | 'B' | 'C' | 'D';
  title: string;
  color: string;
  score: number;
}

export interface CampaignReportSummary {
  day: number;
  battlesWon: number;
  battlesLost: number;
  winRate: number;
  conqueredCount: number;
  totalStrongholds: number;
  currentPower: number;
  peakPower: number;
  tournamentsWon: number;
  totalObaLevel: number;
  allyTribesCount: number;
  companionsCount: number;
  booksReadCount: number;
  totalFallen: number;
  unlockedCount: number;
  totalAchievements: number;
  grade: CampaignGrade;
}

function clampProgress(current: number, target: number): AchievementProgress {
  const safeCur = Math.max(0, Math.floor(current));
  const safeTarget = Math.max(1, target);
  return {
    current: Math.min(safeCur, safeTarget),
    target: safeTarget,
    ratio: Math.min(1, safeCur / safeTarget),
  };
}

function getBooksReadCount(state: GameState): number {
  const tracked = state.campaignStats?.booksRead || 0;
  // Backfill at least 1 if an older save already completed a Cengname book
  return Math.max(tracked, state.lastCompletedBook ? 1 : 0);
}

function getAllyTribesCount(state: GameState): number {
  return Object.values(state.tribes || {}).filter((t) => t.relation >= 60).length;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  // ---- SAVAŞ ----
  {
    id: 'ilk_zafer',
    title: 'İlk Kılıç Hakkı',
    desc: 'İlk meydan savaşını veya düşman baskınını zafere ulaştır.',
    icon: '⚔️',
    category: 'savas',
    tier: 'bronz',
    getProgress: (s) => clampProgress(s.battlesWon || 0, 1),
  },
  {
    id: 'gazi_komutan',
    title: 'On Meydanın Gazisi',
    desc: 'Toplam 10 muharebeden zaferle çık.',
    icon: '🛡️',
    category: 'savas',
    tier: 'gumus',
    getProgress: (s) => clampProgress(s.battlesWon || 0, 10),
  },
  {
    id: 'yenilmez_akinci',
    title: 'Bozkırın Fırtınası',
    desc: 'Toplam 25 muharebeden zaferle çık.',
    icon: '🐎',
    category: 'savas',
    tier: 'altin',
    getProgress: (s) => clampProgress(s.battlesWon || 0, 25),
  },
  {
    id: 'turnuva_sampiyonu',
    title: 'Meydanın Başpehlivanı',
    desc: 'İlk şehir turnuvasında tüm rakiplerini yenip şampiyon ol.',
    icon: '🏆',
    category: 'savas',
    tier: 'bronz',
    getProgress: (s) => clampProgress(s.tournamentsWon || 0, 1),
  },
  {
    id: 'ceng_ustasi',
    title: 'Üç Meydanın Şampiyonu',
    desc: 'Toplam 3 şehir turnuvasında şampiyonluk kupasını kaldır.',
    icon: '🥇',
    category: 'savas',
    tier: 'altin',
    getProgress: (s) => clampProgress(s.tournamentsWon || 0, 3),
  },

  // ---- FETİH ----
  {
    id: 'ilk_fetih',
    title: 'İlk Sancak',
    desc: 'İlk düşman inini veya kalesini fethedip sancağını dik.',
    icon: '🚩',
    category: 'fetih',
    tier: 'bronz',
    getProgress: (s) => clampProgress(getConqueredStrongholdsCount(s), 1),
  },
  {
    id: 'kale_fatihi',
    title: 'Kaleler Fatihi',
    desc: '3 farklı düşman yerleşkesini fethedip beyliğine kat.',
    icon: '🏰',
    category: 'fetih',
    tier: 'gumus',
    getProgress: (s) => clampProgress(getConqueredStrongholdsCount(s), 3),
  },
  {
    id: 'anadolu_hakimi',
    title: 'Sınır Boyunun Hâkimi',
    desc: '6 veya daha fazla düşman yerleşkesini beyliğinin hükmüne al.',
    icon: '👑',
    category: 'fetih',
    tier: 'efsane',
    getProgress: (s) => clampProgress(getConqueredStrongholdsCount(s), 6),
  },

  // ---- YÖNETİM ----
  {
    id: 'oba_mimari',
    title: 'Oba Mimarı',
    desc: 'Obadaki yapıların toplam geliştirme seviyesini 6’ya çıkar.',
    icon: '🔨',
    category: 'yonetim',
    tier: 'bronz',
    getProgress: (s) => clampProgress(getTotalObaLevel(s), 6),
  },
  {
    id: 'ulu_oba',
    title: 'Dört Yanı Mamur Yurt',
    desc: 'Obadaki yapıların toplam geliştirme seviyesini 12’ye çıkar.',
    icon: '⛺',
    category: 'yonetim',
    tier: 'altin',
    getProgress: (s) => clampProgress(getTotalObaLevel(s), 12),
  },
  {
    id: 'altin_hazine',
    title: 'Dolgun Beylik Hazinesi',
    desc: 'Beylik hazinende aynı anda 1.500 Akçe biriktir.',
    icon: '🪙',
    category: 'yonetim',
    tier: 'gumus',
    getProgress: (s) => clampProgress(s.akce || 0, 1500),
  },
  {
    id: 'sadik_yoldaslar',
    title: 'Sadık Yoldaşlar Meclisi',
    desc: 'En az 3 özel yoldaşı bölüğüne ve otağına kazandır.',
    icon: '🤝',
    category: 'yonetim',
    tier: 'gumus',
    getProgress: (s) => clampProgress((s.companions || ['turgut']).length, 3),
  },

  // ---- DESTAN ----
  {
    id: 'buyuk_ittifak',
    title: 'Türkmen Boyları Birliği',
    desc: 'En az 2 komşu Türkmen obasıyla dostluk/ittifak kur (60+ ilişki).',
    icon: '🔥',
    category: 'destan',
    tier: 'gumus',
    getProgress: (s) => clampProgress(getAllyTribesCount(s), 2),
  },
  {
    id: 'cengname_alimi',
    title: 'Cengname Âlimi',
    desc: 'İlk Cengname savaş kitabını baştan sona okuyup ilmini kuşan.',
    icon: '📖',
    category: 'destan',
    tier: 'bronz',
    getProgress: (s) => clampProgress(getBooksReadCount(s), 1),
  },
  {
    id: 'sancak_beyi',
    title: 'Sancak Beyi Makamı',
    desc: 'Sancak Beyi rütbesine yükselerek Anadolu’da adını duyur.',
    icon: '🦅',
    category: 'destan',
    tier: 'altin',
    getProgress: (s) => clampProgress(getRankDef(s.rank).tier, 4),
  },
  {
    id: 'uc_beyi_efsanesi',
    title: 'Anadolu Uç Beyi',
    desc: 'Uç Beyi makamına eriş veya büyük seferi zafere ulaştır.',
    icon: '🌟',
    category: 'destan',
    tier: 'efsane',
    getProgress: (s) => {
      const tier = getRankDef(s.rank).tier;
      return clampProgress(s.campaignWon ? 5 : tier, 5);
    },
  },
  {
    id: 'kostantiniye_fatihi',
    title: 'Kostantiniye Fatihi',
    desc: 'Üç katlı Theodosius Surlarını aşıp Kostantiniye’yi fethederek çağ aç.',
    icon: '👑',
    category: 'destan',
    tier: 'efsane',
    getProgress: (s) =>
      clampProgress(
        s.kostantiniyeConquered ||
          s.nodes.some((n) => n.id === 'kostantiniye_sur' && n.controlledBy === 'player')
          ? 1
          : 0,
        1
      ),
  },
];

export const ACHIEVEMENT_CATEGORY_LABELS: Record<'all' | AchievementCategory, string> = {
  all: 'Tümü',
  savas: 'Savaş',
  fetih: 'Fetih',
  yonetim: 'Yönetim',
  destan: 'Destan',
};

/** Evaluates which achievements are earned in the current GameState without mutating state */
export function evaluateNewAchievements(state: GameState): {
  newlyUnlocked: AchievementDef[];
  nextUnlockedMap: Record<string, number>;
} {
  const existing = state.unlockedAchievements || {};
  const nextUnlockedMap: Record<string, number> = { ...existing };
  const newlyUnlocked: AchievementDef[] = [];

  for (const ach of ACHIEVEMENTS) {
    if (existing[ach.id] !== undefined) continue;
    const prog = ach.getProgress(state);
    if (prog.ratio >= 1) {
      nextUnlockedMap[ach.id] = state.day || 1;
      newlyUnlocked.push(ach);
    }
  }

  return { newlyUnlocked, nextUnlockedMap };
}

/** Computes the complete Sefer Karnesi report card & overall grade */
export function buildCampaignReportCard(state: GameState): CampaignReportSummary {
  const battlesWon = state.battlesWon || 0;
  const battlesLost = state.battlesLost || 0;
  const totalBattles = battlesWon + battlesLost;
  const winRate = totalBattles > 0 ? Math.round((battlesWon / totalBattles) * 100) : 100;
  const conqueredCount = getConqueredStrongholdsCount(state);
  const totalStrongholds = state.nodes.filter(
    (n) => n.id !== 'player_oba' && (n.controlledBy === 'enemy' || n.controlledBy === 'player')
  ).length;
  const currentPower = computeQuickSquadPower(state);
  const peakPower = Math.max(currentPower, state.campaignStats?.peakPower || 0);
  const tournamentsWon = state.tournamentsWon || 0;
  const totalObaLevel = getTotalObaLevel(state);
  const allyTribesCount = getAllyTribesCount(state);
  const companionsCount = (state.companions || ['turgut']).length;
  const booksReadCount = getBooksReadCount(state);
  const totalFallen = state.totalFallen || 0;

  // Count both already-recorded and currently-qualifying achievements so display is always fresh
  const existing = state.unlockedAchievements || {};
  let unlockedCount = 0;
  for (const ach of ACHIEVEMENTS) {
    if (existing[ach.id] !== undefined || ach.getProgress(state).ratio >= 1) {
      unlockedCount += 1;
    }
  }

  // Weighted campaign grade score (0..100)
  const rankTier = getRankDef(state.rank).tier;
  const achScore = (unlockedCount / ACHIEVEMENTS.length) * 45;
  const rankScore = Math.min(25, (rankTier / 5) * 25);
  const conquestScore = Math.min(18, conqueredCount * 3);
  const battleScore = Math.min(12, battlesWon * 0.6);
  const score = Math.min(100, Math.round(achScore + rankScore + conquestScore + battleScore));

  let grade: CampaignGrade;
  if (score >= 82 || (state.campaignWon && unlockedCount >= 11)) {
    grade = { letter: 'S', title: 'Efsanevi Uç Beyi', color: '#fde047', score };
  } else if (score >= 62) {
    grade = { letter: 'A', title: 'Ulu Gazi Bey', color: '#fbbf24', score };
  } else if (score >= 42) {
    grade = { letter: 'B', title: 'Sancak Sahibi', color: '#38bdf8', score };
  } else if (score >= 22) {
    grade = { letter: 'C', title: 'Yükselen Akıncı', color: '#4ade80', score };
  } else {
    grade = { letter: 'D', title: 'Genç Alp', color: '#d6d3d1', score };
  }

  return {
    day: state.day || 1,
    battlesWon,
    battlesLost,
    winRate,
    conqueredCount,
    totalStrongholds,
    currentPower,
    peakPower,
    tournamentsWon,
    totalObaLevel,
    allyTribesCount,
    companionsCount,
    booksReadCount,
    totalFallen,
    unlockedCount,
    totalAchievements: ACHIEVEMENTS.length,
    grade,
  };
}
