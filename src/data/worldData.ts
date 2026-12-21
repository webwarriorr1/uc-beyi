import {
  BattleFormation,
  BuildingId,
  CompanionDef,
  CompanionId,
  ConsumableDef,
  ConsumableId,
  EquipmentItem,
  MapNode,
  PortraitKey,
  Quest,
  RankId,
  RegionDef,
  RegionId,
  Season,
  SoldierRole,
  TimeOfDay,
  TradeGoodId,
  TribeId,
  TribeState,
  WeatherType,
  WorldFaction,
  WorldFactionId,
} from '../types/game';

export const PORTRAIT_PATHS: Record<PortraitKey, string> = {
  hero: './assets/hero_alp.jpg',
  bilge: './assets/bilge.jpg',
  komutan: './assets/komutan.jpg',
  elci: './assets/elci.jpg',
  hatun: './assets/selcan_hatun.jpg',
};

export const SCENE_ASSETS = {
  anatoliaMap: './assets/bg_anatolia_map.jpg',
  regionMap: './assets/bg_region_frontier.jpg',
  obaScene: './assets/scene_oba.jpg',
  cityScene: './assets/scene_sogut.jpg',
  battleSteppe: './assets/battle_steppe_clear.jpg',
  battleFortress: './assets/battle_fortress_clear.jpg',
};

export const BATTLEFIELD_ASSETS = {
  steppeClear: './assets/battle_steppe_clear.jpg',
  steppeRain: './assets/battle_steppe_rain.jpg',
  steppeSnow: './assets/battle_steppe_snow.jpg',
  forestClear: './assets/battle_forest_clear.jpg',
  fortressClear: './assets/battle_fortress_clear.jpg',
  nightFire: './assets/battle_night_fire.jpg',
  siegeCourtyard: './assets/battle_siege_courtyard.jpg',
  siegeKeep: './assets/battle_siege_keep.jpg',
  campAssault: './assets/battle_camp_assault.jpg',
};

export interface EnemyFactionVisuals {
  faction: 'byzantine' | 'mongol' | 'rebel' | 'bandit';
  label: string;
  icon: string;
  primary: string;
  trim: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  aura: string;
}

export function getEnemyFactionVisuals(name: string, nodeType?: string): EnemyFactionVisuals {
  const lower = name.toLocaleLowerCase('tr-TR');
  if (
    nodeType === 'mongol' ||
    lower.includes('moğol') ||
    lower.includes('mogol') ||
    lower.includes('noyan') ||
    lower.includes('bozkır ordugâh')
  ) {
    return {
      faction: 'mongol',
      label: 'Moğol',
      icon: '🐺',
      primary: '#18181b',
      trim: '#a1a1aa',
      badgeBg: 'rgba(16, 16, 18, 0.96)',
      badgeBorder: '#71717a',
      badgeText: '#d4d4d8',
      aura: 'rgba(161, 161, 170, 0.30)',
    };
  }
  if (
    nodeType === 'fortress' ||
    nodeType === 'mine' ||
    lower.includes('tekfur') ||
    lower.includes('bizans') ||
    lower.includes('katafrakt') ||
    lower.includes('imparatorluk') ||
    lower.includes('iznik') ||
    lower.includes('demirkapı') ||
    lower.includes('vasili')
  ) {
    return {
      faction: 'byzantine',
      label: 'Bizans',
      icon: '🦅',
      primary: '#6b21a8',
      trim: '#facc15',
      badgeBg: 'rgba(76, 29, 149, 0.95)',
      badgeBorder: '#c084fc',
      badgeText: '#f3e8ff',
      aura: 'rgba(168, 85, 247, 0.28)',
    };
  }
  if (
    lower.includes('rakip') ||
    lower.includes('isyancı') ||
    lower.includes('akıncı') ||
    lower.includes('uç beyi')
  ) {
    return {
      faction: 'rebel',
      label: 'Rakip Bey',
      icon: '🔥',
      primary: '#c2410c',
      trim: '#fde047',
      badgeBg: 'rgba(124, 45, 18, 0.95)',
      badgeBorder: '#fb923c',
      badgeText: '#ffedd5',
      aura: 'rgba(249, 115, 22, 0.28)',
    };
  }
  return {
    faction: 'bandit',
    label: 'Harami',
    icon: '☠️',
    primary: '#881337',
    trim: '#fda4af',
    badgeBg: 'rgba(105, 16, 36, 0.95)',
    badgeBorder: '#fb7185',
    badgeText: '#ffe4e6',
    aura: 'rgba(225, 29, 72, 0.24)',
  };
}

export function pickBattlefieldBackground(
  terrain: string,
  weather: WeatherType,
  timeOfDay: TimeOfDay,
  season: Season
): { src: string; label: string } {
  if (timeOfDay === 'gece') {
    return { src: BATTLEFIELD_ASSETS.nightFire, label: 'Gece Meşaleli Meydan' };
  }
  if (weather === 'kar' || weather === 'tipi' || season === 'kis') {
    return { src: BATTLEFIELD_ASSETS.steppeSnow, label: 'Karlı Kış Meydanı' };
  }
  if (weather === 'yagmur') {
    return { src: BATTLEFIELD_ASSETS.steppeRain, label: 'Yağmurlu & Çamurlu Meydan' };
  }
  if (terrain === 'kale') {
    return { src: BATTLEFIELD_ASSETS.fortressClear, label: 'Selçuklu Hisarı Kuşatma Önü' };
  }
  if (terrain === 'orman') {
    return { src: BATTLEFIELD_ASSETS.forestClear, label: 'Anadolu Çam Ormanı Açıklığı' };
  }
  return { src: BATTLEFIELD_ASSETS.steppeClear, label: 'Güneşli Anadolu Bozkırı' };
}

export const REGION_MAP_ASSETS: Record<RegionId, string> = {
  bati_uc: './assets/bg_region_frontier.jpg',
  ic_bozkir: './assets/bg_region_steppe.jpg',
  kuzey_sinir: './assets/bg_region_marmara.jpg',
};

export const SETTLEMENT_SCENE_ASSETS: Record<string, string> = {
  player_oba: './assets/scene_oba.jpg',
  yaylaci_oba: './assets/scene_oba_yaylaci.jpg',
  kizilkaya_oba: './assets/scene_oba_kizilkaya.jpg',
  bozok_oba: './assets/scene_oba_bozok.jpg',
  sogut_sehri: './assets/scene_sogut.jpg',
  karahisar_sehri: './assets/scene_karahisar.jpg',
};

export const REGIONS: RegionDef[] = [
  {
    id: 'bati_uc',
    name: 'Batı Uç Boyu',
    subtitle: 'Söğüt, Bilecik & Bursa Hattı',
    description: 'Marmara’nın güneyindeki başlangıç toprakların. Kendi oban, Söğüt şehri, Yaylacı obası ve ilk eşkıya inleri burada yer alır.',
    x: 0.35,
    y: 0.43,
    entryNodeId: 'player_oba',
    tintColor: 'rgba(56, 120, 62, 0.06)',
    difficulty: 'Başlangıç',
  },
  {
    id: 'ic_bozkir',
    name: 'İç Bozkır & Kervan Hattı',
    subtitle: 'Eskişehir, Kütahya & Karahisar',
    description: 'Anadolu ticaretinin kalbi. Karahisar şehri, Kızılkaya demircileri, Han-ı Kebir ve zengin demir madenleri.',
    x: 0.61,
    y: 0.56,
    entryNodeId: 'karahisar_sehri',
    tintColor: 'rgba(195, 130, 50, 0.1)',
    difficulty: 'Orta',
  },
  {
    id: 'kuzey_sinir',
    name: 'Marmara & İznik Sınırı',
    subtitle: 'İznik, Kocaeli & İstanbul Kapıları',
    description: 'Konstantiniyye (İstanbul) Boğazı’nın hemen karşısındaki sert sınır hattı. Bozok savaşçıları, Tekfur kaleleri ve nihai ordugâh.',
    x: 0.33,
    y: 0.21,
    entryNodeId: 'bozok_oba',
    tintColor: 'rgba(65, 95, 135, 0.12)',
    difficulty: 'Zor / Nihai',
  },
];

export interface RankDef {
  id: RankId;
  tier: number;
  icon: string;
  title: string;
  honorific: string;
  minNam: number;
  minBattles?: number;
  minStrongholds?: number;
  minObaLevels?: number;
  baseCap: number;
  badgeColor: string;
  primaryColor: string;
  trimColor: string;
  dailyTributeAkce: number;
  powerBonusPct: number;
  startKpBonus: number;
  marketDiscount: number;
  mapMounted: boolean;
  mapHasBanner: boolean;
  mapEscorts: number;
  description: string;
  unlocks: string[];
}

export const RANKS: RankDef[] = [
  {
    id: 'adsiz_alp',
    tier: 1,
    icon: '⚔️',
    title: 'Adsız Savaşçı',
    honorific: 'Genç Er',
    minNam: 0,
    baseCap: 4,
    badgeColor: '#a8a29e',
    primaryColor: '#6b4c35',
    trimColor: '#d6c3a5',
    dailyTributeAkce: 0,
    powerBonusPct: 0,
    startKpBonus: 0,
    marketDiscount: 0,
    mapMounted: false,
    mapHasBanner: false,
    mapEscorts: 0,
    description: 'Ne atın var ne sancağın; elinde yalın bir kılıç ve atalarının vasiyetiyle sıfırdan yola çıktın.',
    unlocks: [
      'Yaya başlangıç (4 kişilik küçük mangaya komuta)',
      'Yaya Acemi ve Kalkanlı Alp toplama yetkisi',
    ],
  },
  {
    id: 'bolukbasi',
    tier: 2,
    icon: '🛡️',
    title: 'Bölük Komutanı',
    honorific: 'Komutan',
    minNam: 85,
    minBattles: 2,
    baseCap: 7,
    badgeColor: '#60a5fa',
    primaryColor: '#8c2d19',
    trimColor: '#e2e8f0',
    dailyTributeAkce: 6,
    powerBonusPct: 8,
    startKpBonus: 1,
    marketDiscount: 0,
    mapMounted: true,
    mapHasBanner: false,
    mapEscorts: 1,
    description: 'İlk meydan zaferlerini kazandın! Artık savaş atına binip Söğüt’te «Komutan» diye anılıyorsun.',
    unlocks: [
      '🐎 Savaş Atı & Haritada 1 Atlı Yaver eşliği!',
      '🏹 Kemankeş (Okçu) ve Atlı Akıncı alımı açılır',
      '⚔️ +%8 Ordu Gücü • +1 Başlangıç KP • +6 Akçe/gün dirlik',
    ],
  },
  {
    id: 'akinci_beyi',
    tier: 3,
    icon: '🚩',
    title: 'Oba Beyi',
    honorific: 'Beyim',
    minNam: 220,
    minBattles: 5,
    minObaLevels: 2,
    baseCap: 11,
    badgeColor: '#2dd4bf',
    primaryColor: '#b91c1c',
    trimColor: '#fbbf24',
    dailyTributeAkce: 15,
    powerBonusPct: 15,
    startKpBonus: 1,
    marketDiscount: 0.05,
    mapMounted: true,
    mapHasBanner: true,
    mapEscorts: 2,
    description: 'Oban yeniden dirildi, kendi sancağın göğe çekildi! Obalar ve tüccarlar sana artık «Beyim» diyor.',
    unlocks: [
      '🚩 Altın İşlemeli Bey Sancağı & 2 Süvari Muhafız!',
      '🐪 Kendi İpek Yolu Ticaret Kervanlarını kurma yetkisi açılır',
      '💰 +15 Akçe/gün Oba Vergisi • +%15 Ordu Gücü • %5 Pazar İndirimi',
    ],
  },
  {
    id: 'sancak_beyi',
    tier: 4,
    icon: '🦅',
    title: 'Sancak Beyi',
    honorific: 'Sancak Beyim',
    minNam: 440,
    minBattles: 9,
    minStrongholds: 2,
    baseCap: 15,
    badgeColor: '#f59e0b',
    primaryColor: '#991b1b',
    trimColor: '#fde047',
    dailyTributeAkce: 32,
    powerBonusPct: 22,
    startKpBonus: 2,
    marketDiscount: 0.09,
    mapMounted: true,
    mapHasBanner: true,
    mapEscorts: 2,
    description: 'Fethettiğin topraklar, zırhlı sipahilerin ve çelik disiplininle tüm Anadolu yollarında nam saldın.',
    unlocks: [
      '🛡️ Elit Ağır Sipahi & Bölükbaşı alımı açılır!',
      '⚡ Savaşta Yeni 3. Güç: «Sancak Hücumu» (5 KP — Şok Dalgası & Kalkan Kırma)',
      '💰 +32 Akçe/gün Sancak Vergisi • +%22 Ordu Gücü • +2 Başlangıç KP',
    ],
  },
  {
    id: 'uc_beyi',
    tier: 5,
    icon: '👑',
    title: 'Uç Beyi',
    honorific: 'Ulu Uç Beyim',
    minNam: 760,
    minBattles: 14,
    minStrongholds: 4,
    baseCap: 19,
    badgeColor: '#ef4444',
    primaryColor: '#7f1d1d',
    trimColor: '#fef08a',
    dailyTributeAkce: 60,
    powerBonusPct: 30,
    startKpBonus: 2,
    marketDiscount: 0.14,
    mapMounted: true,
    mapHasBanner: true,
    mapEscorts: 3,
    description: 'Atalarının asırlık hayali gerçek oldu! Anadolu sınır boyunun büyük hakimi ve Uç Beyi sensin.',
    unlocks: [
      '👑 Uç Beyliği Fermanı & 3 Zırhlı Muhafız Alayı eşliği!',
      '💰 +60 Akçe/gün Uç Beyliği Vergisi • %14 Şehir Pazar İndirimi',
      '⚔️ +%30 Ordu Gücü • Saltanat Hilali Taktiği & 19 Asker Kapasitesi',
    ],
  },
  {
    id: 'sultan',
    tier: 6,
    icon: '🌟',
    title: 'Anadolu Sultanı',
    honorific: 'Sultanım',
    minNam: 1200,
    minBattles: 20,
    minStrongholds: 6,
    baseCap: 24,
    badgeColor: '#fbbf24',
    primaryColor: '#0f766e',
    trimColor: '#fef08a',
    dailyTributeAkce: 120,
    powerBonusPct: 42,
    startKpBonus: 3,
    marketDiscount: 0.22,
    mapMounted: true,
    mapHasBanner: true,
    mapEscorts: 4,
    description: 'Atalarının ocağından çıkıp Anadolu tahtına oturdun! Bütün beyler, kaleler ve şehirler önünde diz çöker.',
    unlocks: [
      '🌟 İmparatorluk Turkuaz-Altın Zırhı, Sultan Tuğu & 4 Hassa Muhafızı!',
      '👑 Savaşta «Sultan Fermanı» (5 KP — Gökten Ok Tufanı + Tam Ordu Şifası!)',
      '💰 +120 Akçe/gün Saltanat Hazinesi • +%42 Ordu Gücü • %22 İndirim',
    ],
  },
];

export function getRankDef(rankId: RankId): RankDef {
  return RANKS.find((r) => r.id === rankId) || RANKS[0];
}

export function getRankIndex(rankId: RankId): number {
  const idx = RANKS.findIndex((r) => r.id === rankId);
  return idx >= 0 ? idx : 0;
}

export function hasReachedRank(current: RankId, required?: RankId): boolean {
  if (!required) return true;
  return getRankIndex(current) >= getRankIndex(required);
}

export interface RoleDef {
  id: SoldierRole;
  name: string;
  short: string;
  maxHp: number;
  atk: number;
  def: number;
  upkeepAkce: number;
  recruitCost: number;
  isRanged?: boolean;
  isMounted?: boolean;
  minRank?: RankId;
  promotesTo: SoldierRole[];
  requiresBuilding?: { id: BuildingId; level: number };
  description: string;
}

export const SOLDIER_ROLES: Record<SoldierRole, RoleDef> = {
  bey: {
    id: 'bey',
    name: 'Uç Bey Adayı',
    short: 'Bey',
    maxHp: 94,
    atk: 13,
    def: 8,
    upkeepAkce: 0,
    recruitCost: 0,
    isMounted: true,
    promotesTo: [],
    description: 'Senin karakterin. Ekipmanlarınla güçlenir, savaş meydanında sancağı taşır.',
  },
  acemi: {
    id: 'acemi',
    name: 'Yaya Acemi',
    short: 'Acemi',
    maxHp: 62,
    atk: 9,
    def: 5,
    upkeepAkce: 2,
    recruitCost: 28,
    promotesTo: ['alp', 'kemankes'],
    description: 'Hanlarda ve obalarda bulunan gönüllü sınır eri.',
  },
  alp: {
    id: 'alp',
    name: 'Kalkanlı Alp',
    short: 'Alp',
    maxHp: 100,
    atk: 14,
    def: 13,
    upkeepAkce: 4,
    recruitCost: 62,
    promotesTo: ['sipahi', 'bolukbasi'],
    description: 'Ön safların demir duvarı. Ağır kalkanıyla hücumları göğüsler.',
  },
  kemankes: {
    id: 'kemankes',
    name: 'Kemankeş',
    short: 'Okçu',
    maxHp: 74,
    atk: 17,
    def: 6,
    upkeepAkce: 4,
    recruitCost: 58,
    isRanged: true,
    minRank: 'bolukbasi',
    promotesTo: ['akinci'],
    description: 'Usta Türk yayıyla düşmanı daha yaklaşmadan yıpratır.',
  },
  akinci: {
    id: 'akinci',
    name: 'Atlı Akıncı',
    short: 'Akıncı',
    maxHp: 108,
    atk: 24,
    def: 11,
    upkeepAkce: 7,
    recruitCost: 115,
    isRanged: true,
    isMounted: true,
    minRank: 'bolukbasi',
    promotesTo: [],
    requiresBuilding: { id: 'ahir', level: 1 },
    description: 'Hızlı ve ölümcül atlı okçu. Hilal taktiğinde düşmanı nefes aldırmaz.',
  },
  sipahi: {
    id: 'sipahi',
    name: 'Ağır Sipahi',
    short: 'Sipahi',
    maxHp: 140,
    atk: 23,
    def: 19,
    upkeepAkce: 8,
    recruitCost: 130,
    isMounted: true,
    minRank: 'sancak_beyi',
    promotesTo: [],
    requiresBuilding: { id: 'ahir', level: 1 },
    description: 'Zırhlı ağır süvari. Hücumda düşman saflarını yarar.',
  },
  bolukbasi: {
    id: 'bolukbasi',
    name: 'Bölükbaşı',
    short: 'Subay',
    maxHp: 132,
    atk: 21,
    def: 17,
    upkeepAkce: 7,
    recruitCost: 120,
    minRank: 'sancak_beyi',
    promotesTo: [],
    requiresBuilding: { id: 'demirci', level: 1 },
    description: 'Tecrübeli subay. Savaşta birliğin direncini yükseltir.',
  },
};

export const TURKMEN_NAMES = [
  'Turgut', 'Bamsı', 'Sungur', 'Kaya', 'Demir', 'Kutlu', 'Alparslan', 'Gökçe',
  'Yavuz', 'Balaban', 'Doğan', 'Saltuk', 'Korkut', 'Dündar', 'Savcı', 'Baybars',
  'Orhan', 'Aykut', 'Karaca', 'Sarıca', 'Tuğrul', 'Ertuğ', 'Bozkurt', 'Akça',
  'Tekin', 'Arslan', 'Batu', 'Kılıç', 'Çakır', 'Yalçın', 'Sancar', 'Oğuz',
];

export interface BuildingDef {
  id: BuildingId;
  name: string;
  maxLevel: number;
  icon: string;
  effectShort: string;
  levels: {
    title: string;
    desc: string;
    costAkce: number;
    costKereste: number;
    costDemir: number;
    buildDays: number;
  }[];
}

export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  otag: {
    id: 'otag',
    name: 'Bey Otağı',
    maxLevel: 3,
    icon: '⛺',
    effectShort: '+Birlik Kapasitesi & Günlük Nam',
    levels: [
      { title: 'Keçe Çadır', desc: '+2 birlik kapasitesi, +1 günlük Nam', costAkce: 75, costKereste: 6, costDemir: 2, buildDays: 2 },
      { title: 'Sancaklı Otağ', desc: '+4 birlik kapasitesi, +2 günlük Nam', costAkce: 220, costKereste: 16, costDemir: 7, buildDays: 4 },
      { title: 'Uç Beyi Divanı', desc: '+7 birlik kapasitesi, +4 günlük Nam', costAkce: 480, costKereste: 30, costDemir: 16, buildDays: 7 },
    ],
  },
  demirci: {
    id: 'demirci',
    name: 'Demirci Ocağı',
    maxLevel: 3,
    icon: '⚒️',
    effectShort: '+Tüm Askerlere Saldırı/Zırh',
    levels: [
      { title: 'Körük & Örs', desc: 'Tüm birliğe +3 Saldırı, +2 Zırh (Bölükbaşı açar)', costAkce: 95, costKereste: 6, costDemir: 6, buildDays: 2 },
      { title: 'Çelik Dökümhane', desc: 'Tüm birliğe +6 Saldırı, +4 Zırh', costAkce: 250, costKereste: 12, costDemir: 18, buildDays: 4 },
      { title: 'Usta Silahhane', desc: 'Tüm birliğe +10 Saldırı, +7 Zırh', costAkce: 520, costKereste: 20, costDemir: 32, buildDays: 6 },
    ],
  },
  ahir: {
    id: 'ahir',
    name: 'Ahır & Hara',
    maxLevel: 3,
    icon: '🐎',
    effectShort: 'Atlı Birimler & Azık Tasarrufu',
    levels: [
      { title: 'Bozkır Tavlası', desc: 'Atlı Akıncı ve Sipahi terfisi açılır', costAkce: 110, costKereste: 10, costDemir: 3, buildDays: 2 },
      { title: 'Rahvan Harası', desc: 'Sefer azık tüketimi %20 azalır', costAkce: 270, costKereste: 18, costDemir: 10, buildDays: 4 },
      { title: 'Akıncı Sürüsü', desc: 'Sefer azık tüketimi %35 azalır', costAkce: 540, costKereste: 28, costDemir: 18, buildDays: 6 },
    ],
  },
  sifahane: {
    id: 'sifahane',
    name: 'Şifahane Çadırı',
    maxLevel: 3,
    icon: '🌿',
    effectShort: 'Hızlı Tedavi & Düşük Ölüm Riski',
    levels: [
      { title: 'Lokman Ocağı', desc: 'Yaralılar 2x hızlı iyileşir, ölüm riski -%8', costAkce: 85, costKereste: 7, costDemir: 2, buildDays: 2 },
      { title: 'Darüşşifa', desc: 'Oba dinlenmesinde tam iyileşme, ölüm riski -%15', costAkce: 230, costKereste: 16, costDemir: 8, buildDays: 4 },
      { title: 'Büyük Şifahane', desc: 'Savaşta ölüm riski -%22, her gün +2 Moral', costAkce: 450, costKereste: 25, costDemir: 14, buildDays: 6 },
    ],
  },
  ambar: {
    id: 'ambar',
    name: 'Ambar & Tarla',
    maxLevel: 3,
    icon: '🌾',
    effectShort: 'Günlük Azık & Kış Güvencesi',
    levels: [
      { title: 'Tahıl Kuyusu', desc: 'Her gün +4 Azık üretir', costAkce: 75, costKereste: 8, costDemir: 1, buildDays: 2 },
      { title: 'Bereket Tarlaları', desc: 'Her gün +9 Azık ve +1 Kereste üretir', costAkce: 210, costKereste: 18, costDemir: 5, buildDays: 4 },
      { title: 'Büyük Zahire Ambarı', desc: 'Her gün +16 Azık, kış cezası yarıya iner', costAkce: 440, costKereste: 28, costDemir: 12, buildDays: 6 },
    ],
  },
  sur: {
    id: 'sur',
    name: 'Taş Sur & Kule',
    maxLevel: 3,
    icon: '🏰',
    effectShort: 'Obanı Hisara Dönüştür & Vergi',
    levels: [
      { title: 'Ahşap Kazık Çit', desc: 'Oban güçlenir, +10 Akçe günlük vergi', costAkce: 130, costKereste: 16, costDemir: 5, buildDays: 3 },
      { title: 'Gözetleme Kulesi', desc: 'Oban Kaleye döner, +22 Akçe/gün + harita keşfi', costAkce: 340, costKereste: 24, costDemir: 16, buildDays: 5 },
      { title: 'Uç Beyliği Hisarı', desc: 'Görkemli Taş Hisar! +45 Akçe/gün, +5 Moral', costAkce: 680, costKereste: 38, costDemir: 30, buildDays: 7 },
    ],
  },
};

export interface TradeGoodDef {
  id: TradeGoodId;
  name: string;
  icon: string;
  basePrice: number;
  hint: string;
}

export const CONSUMABLES: Record<ConsumableId, ConsumableDef> = {
  merhem: {
    id: 'merhem',
    name: 'Şifa Merhemi',
    icon: '🌿',
    price: 22,
    description: 'Tüm askerlere anında +35 Can verir ve yaralı iyileşmesini 2 gün hızlandırır.',
    useLabel: 'Sür (+35 Can)',
  },
  bileme: {
    id: 'bileme',
    name: 'Kılıç Bileme Taşı',
    icon: '🪨',
    price: 28,
    description: 'Bir sonraki meydan savaşında tüm birliğine +%25 Saldırı Hasarı kazandırır!',
    useLabel: 'Bile (+%25 Hasar)',
  },
  kimiz: {
    id: 'kimiz',
    name: 'Kımız & Bal Tulumu',
    icon: '🍯',
    price: 20,
    description: 'Birliğe anında +22 Dirlik ve yüksek savaş morali kazandırır.',
    useLabel: 'İkram Et (+22 Dirlik)',
  },
  boru: {
    id: 'boru',
    name: 'Altın Savaş Borusu',
    icon: '📯',
    price: 35,
    description: 'Bir sonraki savaşa +4 Komutan Puanı (KP) dolu başlayıp erken emir verirsin!',
    useLabel: 'Hazırla (+4 KP)',
  },
  sandik: {
    id: 'sandik',
    name: 'Ganimet Sandığı',
    icon: '🎁',
    price: 999,
    description: 'Savaşlardan ve yol olaylarından düşen kilitli sandık — açınca Akçe, Demir ve sürpriz ekipman çıkar!',
    useLabel: 'Sandığı Aç!',
  },
  cengname: {
    id: 'cengname',
    name: 'Cengname (Savaş Kitabı)',
    icon: '📜',
    price: 95,
    description: 'Eski komutanların savaş hatıraları ve gizli meydan taktikleri. Envanterde okuyarak yeni bir savaş taktiği keşfet!',
    useLabel: 'Kitabı Oku 📖',
  },
};

export interface WarTacticDef {
  id: BattleFormation;
  name: string;
  bonus: string;
  desc: string;
  defaults: ['duvar' | 'hucum' | 'geri', 'yaylim' | 'serbest' | 'geri', 'kanat' | 'yarma' | 'ricat'];
  infHpMult?: number;
  infAtkMult?: number;
  arcAtkMult?: number;
  cavAtkMult?: number;
  cavHpMult?: number;
  extraKp?: number;
}

export const WAR_TACTICS: Record<BattleFormation, WarTacticDef> = {
  hucum: {
    id: 'hucum',
    name: '⚔️ Öncü Safı',
    bonus: '+%12 Yakın Hasar',
    desc: 'Temel meydan düzeni: piyade ve atlılar doğrudan düşman hattına yürür.',
    defaults: ['hucum', 'serbest', 'yarma'],
    infAtkMult: 1.12,
    cavAtkMult: 1.12,
  },
  kalkan: {
    id: 'kalkan',
    name: '🛡️ Kalkan Duvarı',
    bonus: '+%24 Piyade Canı',
    desc: 'Kalkanları kenetleyip düşman hücumunu kırar, arkadan yaylım ateşi açar.',
    defaults: ['duvar', 'yaylim', 'ricat'],
    infHpMult: 1.24,
  },
  hilal: {
    id: 'hilal',
    name: '🌙 Hilal & Kanat',
    bonus: '+%18 Süvari Hasarı',
    desc: 'Piyade merkezi oyalarken atlılar kanatlardan düşman okçularını sarar.',
    defaults: ['duvar', 'serbest', 'kanat'],
    cavAtkMult: 1.18,
    cavHpMult: 1.12,
  },
  pusu: {
    id: 'pusu',
    name: '🏹 Sahte Ricat',
    bonus: '+%22 Okçu • +2 KP',
    desc: 'Geri çekilir gibi yapıp düşmanı yoğun ok menziline ve pusu ateşine çeker.',
    defaults: ['geri', 'yaylim', 'ricat'],
    arcAtkMult: 1.22,
    extraKp: 2,
  },
  ates_kiskac: {
    id: 'ates_kiskac',
    name: '🔥 Ateşli Kıskaç',
    bonus: '+%18 Okçu • +%14 Piyade',
    desc: 'Yoğun ok yaylımıyla düşman düzenini dağıtıp iki yandan sıkıştırır.',
    defaults: ['hucum', 'yaylim', 'kanat'],
    arcAtkMult: 1.18,
    infAtkMult: 1.14,
  },
  demir_kama: {
    id: 'demir_kama',
    name: '⚡ Demir Kama',
    bonus: '+%26 Süvari • +%15 Piyade',
    desc: 'Ağır zırhlı kama dizilişiyle düşmanın merkezini tek darbede yarar.',
    defaults: ['hucum', 'serbest', 'yarma'],
    cavAtkMult: 1.26,
    infAtkMult: 1.15,
  },
  saltanat_hilali: {
    id: 'saltanat_hilali',
    name: '👑 Saltanat Hilali',
    bonus: '+%24 Tüm Ordu • +2 KP',
    desc: 'Büyük Uç Beyleri ve Sultanların kusursuz üç kollu meydan kuşatması.',
    defaults: ['duvar', 'yaylim', 'kanat'],
    infHpMult: 1.22,
    infAtkMult: 1.24,
    arcAtkMult: 1.24,
    cavAtkMult: 1.24,
    cavHpMult: 1.16,
    extraKp: 2,
  },
};

export const BOOK_TACTIC_ORDER: BattleFormation[] = ['hilal', 'ates_kiskac', 'demir_kama'];

export const GARRISON_SPECS = [
  { level: 1, title: 'Gözcü Garnizonu', akce: 65, kereste: 4, demir: 2, dailyTax: 10, raidMult: 0.85 },
  { level: 2, title: 'Zırhlı Kule Muhafızı', akce: 145, kereste: 8, demir: 6, dailyTax: 22, raidMult: 0.68 },
  { level: 3, title: 'Aşılmaz Hisar Alayı', akce: 260, kereste: 14, demir: 12, dailyTax: 40, raidMult: 0.45 },
];

export const TRADE_GOODS: Record<TradeGoodId, TradeGoodDef> = {
  tuz: { id: 'tuz', name: 'Kaya Tuzu', icon: '🧂', basePrice: 18, hint: 'Büyük şehir ve hanlarda ucuz, obalarda kârlı.' },
  kurk: { id: 'kurk', name: 'Bozkır Kürkü', icon: '🦊', basePrice: 32, hint: 'Yaylacı obasında ucuz, Söğüt ve Karahisar’da pahalı.' },
  hali: { id: 'hali', name: 'Türkmen Halısı', icon: '🧶', basePrice: 46, hint: 'Obalarda dokunur, şehir çarşılarında yüksek fiyat görür.' },
  baharat: { id: 'baharat', name: 'Şark Baharatı', icon: '🌶️', basePrice: 58, hint: 'Han-ı Kebir’den alıp sınır şehirlerine sat.' },
  demir_kulce: { id: 'demir_kulce', name: 'Demir Külçe', icon: '⛓️', basePrice: 40, hint: 'Kızılkaya’da ucuz, Bozok ve şehir demircilerinde aranan mal.' },
};

export const EQUIPMENT_CATALOG: EquipmentItem[] = [
  {
    id: 'pasli_kilic',
    name: 'Eski Bozkır Kılıcı',
    slot: 'weapon',
    atkBonus: 4,
    defBonus: 1,
    moraleBonus: 0,
    weight: 2,
    value: 32,
    rarity: 'siradan',
    description: 'Sıfırdan başlayan genç bir alpin yoldaşı.',
  },
  {
    id: 'celik_yatagan',
    name: 'Usta Çelik Yatağan',
    slot: 'weapon',
    atkBonus: 11,
    defBonus: 2,
    moraleBonus: 3,
    weight: 3,
    value: 165,
    rarity: 'usta',
    description: 'Kızılkaya ustalarının dövdüğü keskin yatağan.',
  },
  {
    id: 'selcuklu_semsiri',
    name: 'Selçuklu Şemşiri',
    slot: 'weapon',
    atkBonus: 19,
    defBonus: 4,
    moraleBonus: 8,
    weight: 3,
    value: 360,
    rarity: 'efsanevi',
    description: 'Altın kakmalı, Sultan fermanıyla verilen efsanevi kılıç.',
  },
  {
    id: 'deri_zırh',
    name: 'Keçe & Deri Yelek',
    slot: 'armor',
    atkBonus: 0,
    defBonus: 5,
    moraleBonus: 0,
    weight: 3,
    value: 52,
    rarity: 'siradan',
    description: 'Soğuğa ve hafif ok darbelerine karşı temel koruma.',
  },
  {
    id: 'orme_zincir',
    name: 'Örme Zincir Zırh',
    slot: 'armor',
    atkBonus: 1,
    defBonus: 12,
    moraleBonus: 4,
    weight: 6,
    value: 195,
    rarity: 'usta',
    description: 'Şehir demircilerinden edinilen sağlam zincir zırh.',
  },
  {
    id: 'bey_kugusu',
    name: 'Uç Beyi Çelik Zırhı',
    slot: 'armor',
    atkBonus: 3,
    defBonus: 20,
    moraleBonus: 10,
    weight: 8,
    value: 410,
    rarity: 'efsanevi',
    description: 'Savaş meydanında heybet ve ok geçirmeyen çelik koruma.',
  },
  {
    id: 'kurt_bork',
    name: 'Kürklü Türkmen Börkü',
    slot: 'helmet',
    atkBonus: 0,
    defBonus: 3,
    moraleBonus: 3,
    weight: 1,
    value: 40,
    rarity: 'siradan',
    description: 'Kış soğuğuna dayanıklı geleneksel sınır börkü.',
  },
  {
    id: 'celik_tolga',
    name: 'Anadolu Çelik Tolgası',
    slot: 'helmet',
    atkBonus: 1,
    defBonus: 8,
    moraleBonus: 4,
    weight: 2,
    value: 135,
    rarity: 'usta',
    description: 'Burunluklu, ok ve kılıç darbesine karşı dövme çelik miğfer.',
  },
  {
    id: 'bey_tolgasi',
    name: 'Altın Kakmalı Bey Tolgası',
    slot: 'helmet',
    atkBonus: 2,
    defBonus: 14,
    moraleBonus: 9,
    weight: 3,
    value: 295,
    rarity: 'efsanevi',
    description: 'Tuğlu ve altın işli gerçek Uç Beyi miğferi.',
  },
  {
    id: 'bozkir_ati',
    name: 'Dayanıklı Bozkır Atı',
    slot: 'mount',
    atkBonus: 3,
    defBonus: 2,
    moraleBonus: 3,
    weight: 0,
    value: 115,
    rarity: 'siradan',
    description: 'Uzun Anadolu yollarında yorulmayan sadık binek (+15 Heybe Kapasitesi).',
  },
  {
    id: 'rahvan_kulliyat',
    name: 'Akıncı Rahvan Küheylanı',
    slot: 'mount',
    atkBonus: 9,
    defBonus: 6,
    moraleBonus: 8,
    weight: 0,
    value: 290,
    rarity: 'efsanevi',
    description: 'Hücumda rüzgâr gibi esen seçkin savaş atı (+25 Heybe Kapasitesi).',
  },
];

export const INITIAL_TRIBES: Record<TribeId, TribeState> = {
  bozok: {
    id: 'bozok',
    name: 'Bozok Obası',
    beyName: 'Kara Timur Bey',
    nodeId: 'bozok_oba',
    regionId: 'kuzey_sinir',
    specialty: 'Atlı Akıncı & Kuşatma Desteği',
    description: 'Kuzey sınırının sert savaşçıları. Müttefik olursan kale kuşatmalarında atlılarıyla yanında çarpışırlar.',
    bannerColor: '#dc2626',
    relation: 10,
    tradePact: false,
    allyCooldownDays: 0,
    allyBonusPower: 85,
    allyUnitName: 'Bozok Akıncıları',
  },
  kizilkaya: {
    id: 'kizilkaya',
    name: 'Kızılkaya Obası',
    beyName: 'Demirci Oğuz Bey',
    nodeId: 'kizilkaya_oba',
    regionId: 'ic_bozkir',
    specialty: 'Demir, Silah & Zırh Ustaları',
    description: 'İç Bozkır’da çelik döven zanaatkâr oba. Ticaret anlaşmasıyla her gün demir sağlar.',
    bannerColor: '#d97706',
    relation: 10,
    tradePact: false,
    allyCooldownDays: 0,
    allyBonusPower: 70,
    allyUnitName: 'Kızılkaya Alpleri',
  },
  yaylaci: {
    id: 'yaylaci',
    name: 'Yaylacı Obası',
    beyName: 'Selcan Hatun',
    nodeId: 'yaylaci_oba',
    regionId: 'bati_uc',
    specialty: 'Azık, Kürk & Binek Atı',
    description: 'Söğüt yakınlarındaki bereketli yayla obası. Kışa girmeden dost olmak hayat kurtarır.',
    bannerColor: '#059669',
    relation: 15,
    tradePact: false,
    allyCooldownDays: 0,
    allyBonusPower: 60,
    allyUnitName: 'Yaylacı Okçuları',
  },
};

export const INITIAL_WORLD_FACTIONS: Record<WorldFactionId, WorldFaction> = {
  selcuklu: {
    id: 'selcuklu',
    name: 'Anadolu Selçuklu Divanı',
    leaderName: 'Vezir Emir Pervane',
    leaderTitle: 'Konya Saltanat Naibi',
    icon: '🦅',
    color: '#0d9488',
    strength: 58,
    relationWithPlayer: 15,
    stance: 'baris',
    activeStatus: 'Konya’da otoritesini korumaya çalışıyor',
    description: 'Zayıflayan kadim saltanat. Uç beylerine ferman ve meşruiyet verir, ancak İlhanlı baskısı altındadır.',
  },
  germiyan: {
    id: 'germiyan',
    name: 'Germiyanoğulları Beyliği',
    leaderName: 'Yakup Bey',
    leaderTitle: 'Kütahya Ulu Beyi',
    icon: '🐎',
    color: '#d97706',
    strength: 82,
    relationWithPlayer: -5,
    stance: 'gergin',
    activeStatus: 'Batı Anadolu’da nüfuzunu genişletiyor',
    description: 'Kütahya merkezli güçlü Türkmen beyliği. Küçük obaları himayesine almak ister; yükselişini yakından izliyor.',
  },
  karaman: {
    id: 'karaman',
    name: 'Karamanoğulları Beyliği',
    leaderName: 'Şemseddin Mehmet Bey',
    leaderTitle: 'Karaman Beyi',
    icon: '🔥',
    color: '#dc2626',
    strength: 76,
    relationWithPlayer: 10,
    stance: 'baris',
    activeStatus: 'İlhanlı vergi tahsildarlarına direniyor',
    description: 'Selçuklu mirasının en ateşli savunucusu. Moğol baskısına karşı sert duruşuyla tanınır.',
  },
  bizans: {
    id: 'bizans',
    name: 'Bizans İznik Tekfurluğu',
    leaderName: 'Tekfur Mikhail Paleologos',
    leaderTitle: 'Marmara Sınır Valisi',
    icon: '🛡️',
    color: '#7e22ce',
    strength: 84,
    relationWithPlayer: -45,
    stance: 'savas',
    activeStatus: 'İznik ve Demirkapı surlarını tahkim ediyor',
    description: 'Konstantiniyye adına Marmara kapılarını tutan imparatorluk tekfurları. Yalnız kalan uç beylerine acımaz.',
  },
  ilhanli: {
    id: 'ilhanli',
    name: 'İlhanlı Moğol Valiliği',
    leaderName: 'Baycu Noyan Vekili',
    leaderTitle: 'Anadolu Tümen Kumandanı',
    icon: '🐺',
    color: '#52525b',
    strength: 92,
    relationWithPlayer: -60,
    stance: 'savas',
    activeStatus: 'Kuzey bozkırından haraç ve sefer baskısı kuruyor',
    description: 'Doğu’dan gelen demir disiplinli büyük istila ordusu. Beylikler arasındaki bölünmüşlükten beslenir.',
  },
  ahiler: {
    id: 'ahiler',
    name: 'Ahilik & Şeyh Edebali Ocağı',
    leaderName: 'Şeyh Edebali',
    leaderTitle: 'Söğüt & Bilecik Manevi Önderi',
    icon: '☪️',
    color: '#16a34a',
    strength: 66,
    relationWithPlayer: 25,
    stance: 'muttefik',
    activeStatus: 'Söğüt ve Karahisar çarşılarında adalet gözetiyor',
    description: 'Anadolu esnafını, zanaatkârlarını ve gönül erlerini birleştiren manevi güç. Adil beylere büyük meşruiyet kazandırır.',
  },
};

export const INITIAL_NODES: MapNode[] = [
  /* ===== REGION 1: BATI UÇ BOYU ===== */
  {
    id: 'player_oba',
    regionId: 'bati_uc',
    name: 'Senin Oban',
    subtitle: 'Başlangıç Kampın → Uç Hisarı',
    type: 'oba',
    terrain: 'bozkir',
    x: 0.48,
    y: 0.78,
    connections: ['sogut_sehri', 'yaylaci_oba', 'camlibel_orman', 'kizildere_haydut'],
    discovered: true,
    controlledBy: 'player',
    walkable: true,
    description: 'Sınır boyundaki kendi toprağın. İçeri girip gezebilir, Turgut ve Aksakallı ile konuşup obanı taş hisara dönüştürebilirsin.',
  },
  {
    id: 'sogut_sehri',
    regionId: 'bati_uc',
    name: 'Söğüt Şehri',
    subtitle: 'Sınır Kasabası & Çarşı',
    type: 'city',
    terrain: 'bozkir',
    x: 0.77,
    y: 0.67,
    connections: ['player_oba', 'yaylaci_oba', 'kizildere_haydut'],
    discovered: true,
    controlledBy: 'neutral',
    walkable: true,
    lordName: 'Subaşı Hasan Bey',
    lordTitle: 'Söğüt Şehir Beyi',
    marketPrices: { tuz: 15, baharat: 54, kurk: 39, hali: 56, demir_kulce: 46 },
    description: 'Canlı bir uç kasabası. Sokaklarında yürüyüp Çarşıda ticaret yapabilir, Han’dan asker toplayabilir ve Subaşı Hasan Bey’den görev alabilirsin.',
  },
  {
    id: 'yaylaci_oba',
    regionId: 'bati_uc',
    name: 'Yaylacı Obası',
    subtitle: 'Komşu Türkmen Obası',
    type: 'tribe',
    terrain: 'bozkir',
    x: 0.72,
    y: 0.36,
    connections: ['player_oba', 'sogut_sehri', 'kizildere_haydut'],
    discovered: true,
    controlledBy: 'tribe',
    walkable: true,
    tribeId: 'yaylaci',
    lordName: 'Selcan Hatun',
    lordTitle: 'Yaylacı Oba Beyi',
    marketPrices: { kurk: 24, hali: 36, tuz: 24, baharat: 66, demir_kulce: 45 },
    description: 'Selcan Hatun’un bereketli obası. İçeri girip konuşabilir, ticaret anlaşması kurup özel görevler alabilirsin.',
  },
  {
    id: 'camlibel_orman',
    regionId: 'bati_uc',
    name: 'Çamlıbel Ormanı',
    subtitle: 'Avlak & Kereste Ormanı',
    type: 'forest',
    terrain: 'orman',
    x: 0.2,
    y: 0.68,
    connections: ['player_oba', 'kizildere_haydut'],
    discovered: true,
    controlledBy: 'neutral',
    description: 'Gür çam ormanı. Kamp kurup avlanarak azık ve oba inşası için bol kereste toplayabilirsin.',
  },
  {
    id: 'kizildere_haydut',
    regionId: 'bati_uc',
    name: 'Kızıl Dere İni',
    subtitle: 'Eşkıya Kampı',
    type: 'bandit',
    terrain: 'orman',
    x: 0.33,
    y: 0.38,
    connections: ['player_oba', 'camlibel_orman', 'sogut_sehri', 'yaylaci_oba'],
    discovered: true,
    controlledBy: 'enemy',
    enemyPower: 46,
    enemyCount: 3,
    enemyTitle: 'Kızıl Dere Çapulcuları',
    enemyLeaderName: 'Kör İshak',
    dailyIncome: { akce: 12, kereste: 1 },
    captureReward: { akce: 75, azik: 10, demir: 3, kereste: 5, nam: 26 },
    description: 'Söğüt yolunu kesen eşkıya inidir. Temizlersen hem ganimet hem düzenli gelir kazanırsın.',
  },

  /* ===== REGION 2: İÇ BOZKIR & KERVAN HATTI ===== */
  {
    id: 'karahisar_sehri',
    regionId: 'ic_bozkir',
    name: 'Karahisar Şehri',
    subtitle: 'Büyük Selçuklu Ticaret Şehri',
    type: 'city',
    terrain: 'bozkir',
    x: 0.48,
    y: 0.72,
    connections: ['kizilkaya_oba', 'han_kebir', 'sarpkaya_eskiya'],
    discovered: true,
    controlledBy: 'neutral',
    walkable: true,
    lordName: 'Emir Alâeddin',
    lordTitle: 'Karahisar Valisi',
    marketPrices: { tuz: 16, baharat: 48, kurk: 41, hali: 58, demir_kulce: 48 },
    description: 'Sarp kayalıkların eteğindeki büyük şehir. Vali Emir Alâeddin ile konuşup yüksek ödüllü Sultan fermanları alabilirsin.',
  },
  {
    id: 'kizilkaya_oba',
    regionId: 'ic_bozkir',
    name: 'Kızılkaya Obası',
    subtitle: 'Demirci Türkmen Obası',
    type: 'tribe',
    terrain: 'dag',
    x: 0.2,
    y: 0.56,
    connections: ['karahisar_sehri', 'karadag_maden'],
    discovered: true,
    controlledBy: 'tribe',
    walkable: true,
    tribeId: 'kizilkaya',
    lordName: 'Demirci Oğuz Bey',
    lordTitle: 'Kızılkaya Beyi',
    marketPrices: { demir_kulce: 28, tuz: 24, kurk: 36, hali: 50, baharat: 68 },
    description: 'Anadolu’nun en iyi çelik ustaları. İçeri girip Demirci Oğuz Bey ile görüşebilir, ucuza demir külçe alabilirsin.',
  },
  {
    id: 'han_kebir',
    regionId: 'ic_bozkir',
    name: 'Han-ı Kebir',
    subtitle: 'Büyük Kervansaray',
    type: 'caravanserai',
    terrain: 'bozkir',
    x: 0.8,
    y: 0.62,
    connections: ['karahisar_sehri', 'sarpkaya_eskiya'],
    discovered: true,
    controlledBy: 'neutral',
    marketPrices: { tuz: 13, baharat: 44, kurk: 42, hali: 58, demir_kulce: 47 },
    description: 'Doğu’dan gelen baharat ve tuzun merkezi. Büyük ticaret kârları burada başlar.',
  },
  {
    id: 'sarpkaya_eskiya',
    regionId: 'ic_bozkir',
    name: 'Sarpkaya Haramiliri',
    subtitle: 'Ağır Haydut Sığınağı',
    type: 'bandit',
    terrain: 'dag',
    x: 0.64,
    y: 0.36,
    connections: ['karahisar_sehri', 'han_kebir', 'karadag_maden'],
    discovered: true,
    controlledBy: 'enemy',
    enemyPower: 86,
    enemyCount: 5,
    enemyTitle: 'Sarpkaya Haramiliri',
    enemyLeaderName: 'Kara Rüstem',
    dailyIncome: { akce: 22, azik: 3 },
    captureReward: { akce: 135, azik: 16, demir: 5, kereste: 6, nam: 45 },
    description: 'Kervanları haraca bağlayan tehlikeli haydut kampı.',
  },
  {
    id: 'karadag_maden',
    regionId: 'ic_bozkir',
    name: 'Karadağ Demir Madeni',
    subtitle: 'Zengin Cevher Ocağı',
    type: 'mine',
    terrain: 'dag',
    x: 0.27,
    y: 0.28,
    connections: ['kizilkaya_oba', 'sarpkaya_eskiya'],
    discovered: true,
    controlledBy: 'enemy',
    enemyPower: 118,
    enemyCount: 6,
    enemyTitle: 'Maden Muhafızları',
    enemyLeaderName: 'Yüzbaşı Vasili',
    dailyIncome: { akce: 18, demir: 3 },
    captureReward: { akce: 160, azik: 12, demir: 16, kereste: 5, nam: 62 },
    description: 'Ele geçiren beye her gün saf demir sağlayan hayati maden.',
  },

  /* ===== REGION 3: KUZEY TEKFUR SINIRI ===== */
  {
    id: 'bozok_oba',
    regionId: 'kuzey_sinir',
    name: 'Bozok Obası',
    subtitle: 'Savaşçı Akıncı Obası',
    type: 'tribe',
    terrain: 'bozkir',
    x: 0.78,
    y: 0.72,
    connections: ['gumusgecit_han', 'demirkapi_kale'],
    discovered: true,
    controlledBy: 'tribe',
    walkable: true,
    tribeId: 'bozok',
    lordName: 'Kara Timur Bey',
    lordTitle: 'Bozok Oba Beyi',
    marketPrices: { hali: 36, kurk: 36, demir_kulce: 64, baharat: 74, tuz: 24 },
    description: 'Kara Timur Bey’in akıncı obası. İçeri girip ittifak kurarsan kalelere birlikte hücum edersiniz.',
  },
  {
    id: 'gumusgecit_han',
    regionId: 'kuzey_sinir',
    name: 'Gümüşgeçit Hanı',
    subtitle: 'Kuzey Sınır Durağı',
    type: 'caravanserai',
    terrain: 'bozkir',
    x: 0.48,
    y: 0.68,
    connections: ['bozok_oba', 'iznik_hisar', 'demirkapi_kale'],
    discovered: true,
    controlledBy: 'neutral',
    marketPrices: { tuz: 14, baharat: 48, kurk: 52, hali: 70, demir_kulce: 60 },
    description: 'Kuşatmalar öncesi son güvenli ikmal ve paralı alp durağı.',
  },
  {
    id: 'iznik_hisar',
    regionId: 'kuzey_sinir',
    name: 'İznik Sınır Kalesi',
    subtitle: 'Batı Tekfur Kalesi',
    type: 'fortress',
    terrain: 'kale',
    x: 0.24,
    y: 0.44,
    connections: ['gumusgecit_han', 'mogol_karargah'],
    discovered: true,
    controlledBy: 'enemy',
    enemyPower: 255,
    enemyCount: 13,
    enemyTitle: 'İznik Garnizonu',
    enemyLeaderName: 'Tekfur Aleksios',
    isBoss: true,
    dailyIncome: { akce: 48, azik: 6, demir: 2 },
    captureReward: { akce: 290, azik: 25, demir: 14, kereste: 14, nam: 95 },
    description: 'Sarp surlu Tekfur kalesi. Kuşatma öncesi iyi hazırlan veya Bozok obasını yardıma çağır!',
  },
  {
    id: 'demirkapi_kale',
    regionId: 'kuzey_sinir',
    name: 'Demirkapı Hisarı',
    subtitle: 'Doğu Tekfur Hisarı',
    type: 'fortress',
    terrain: 'kale',
    x: 0.74,
    y: 0.42,
    connections: ['bozok_oba', 'gumusgecit_han', 'mogol_karargah'],
    discovered: true,
    controlledBy: 'enemy',
    enemyPower: 295,
    enemyCount: 15,
    enemyTitle: 'Demirkapı Şövalyeleri',
    enemyLeaderName: 'Tekfur Leon',
    isBoss: true,
    dailyIncome: { akce: 55, azik: 6, kereste: 3 },
    captureReward: { akce: 320, azik: 28, demir: 15, kereste: 16, nam: 105 },
    description: 'Kuzey geçidini tutan demir kapılı kale.',
  },
  {
    id: 'mogol_karargah',
    regionId: 'kuzey_sinir',
    name: 'Kızıl Bozkır Ordugâhı',
    subtitle: 'Nihai Sınır Ordusu',
    type: 'mongol',
    terrain: 'bozkir',
    x: 0.49,
    y: 0.22,
    connections: ['iznik_hisar', 'demirkapi_kale'],
    discovered: true,
    controlledBy: 'enemy',
    enemyPower: 320,
    enemyCount: 13,
    enemyTitle: 'Noyan’ın Öncü Tümeni',
    enemyLeaderName: 'Baycu Noyan Vekili',
    isBoss: true,
    dailyIncome: { akce: 85, azik: 10, demir: 4 },
    captureReward: { akce: 620, azik: 50, demir: 25, kereste: 25, nam: 185 },
    description: 'Sınır boyuna çöken büyük ordu. Bunu dağıtan bey, Anadolu’nun tartışmasız Uç Beyi olur!',
  },
];

export const INITIAL_QUESTS: Quest[] = [
  /* ===== 1. ANA SEFER GÖREVLERİ (9 BÖLÜMLÜ ADIM ADIM İLERLEYEN DESTAN) ===== */
  {
    id: 'main_1_sogut',
    category: 'main',
    title: 'Bölüm I: Ataların Vasiyeti & Söğüt',
    giverName: 'Turgut',
    giverRole: 'Sadık Yoldaşın',
    giverNodeId: 'player_oba',
    portrait: 'hero',
    description: 'Atalarının Anadolu’da adaletli bir Uç Beyliği kurma hayali artık senin omuzlarında. İlk adım olarak Söğüt Şehri’ne git ve içeri gir; Subaşı Hasan Bey’le tanışıp sınırın nabzını yokla.',
    shortObjective: 'Söğüt Şehri’ne git ve içeri gir',
    kind: 'visit_node',
    targetNodeId: 'sogut_sehri',
    targetCount: 1,
    progress: 0,
    rewardAkce: 65,
    rewardNam: 10,
    accepted: true,
    completed: false,
    claimed: false,
  },
  {
    id: 'main_1b_recruit',
    category: 'main',
    title: 'Bölüm II: İlk Bölüğünü Kur',
    giverName: 'Turgut',
    giverRole: 'Sadık Yoldaşın',
    giverNodeId: 'player_oba',
    portrait: 'hero',
    description: 'Tek başına eşkıya inine yürünmez! Kendi obanın Asker Ocağı’ndan (en sadık erler!) veya şehirlerin asker ocağından gönüllü alıp bölüğünü en az 4 askere çıkar.',
    shortObjective: 'Bölüğünü en az 4 askere çıkar',
    kind: 'reach_squad_size',
    targetCount: 4,
    progress: 2,
    rewardAkce: 85,
    rewardNam: 14,
    unlockAfterQuestId: 'main_1_sogut',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'main_2_bandit',
    category: 'main',
    title: 'Bölüm III: İlk Sancak & Zafer',
    giverName: 'Aksakallı Dede',
    giverRole: 'Sınır Bilgesi',
    giverNodeId: 'player_oba',
    portrait: 'bilge',
    description: 'Bölüğün artık savaşmaya hazır! Kızıl Dere’deki eşkıyalar Söğüt yolunu kesiyor — haritadan Kızıl Dere İni’ne yürü ve Kör İshak’ın inini dağıt!',
    shortObjective: 'Kızıl Dere İni’ni fethet',
    kind: 'capture_node',
    targetNodeId: 'kizildere_haydut',
    targetCount: 1,
    progress: 0,
    rewardAkce: 115,
    rewardNam: 22,
    rewardItemId: 'deri_zırh',
    unlockAfterQuestId: 'main_1b_recruit',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'main_3_oba',
    category: 'main',
    title: 'Bölüm IV: Ateşten Obaya',
    giverName: 'Turgut',
    giverRole: 'Sadık Yoldaşın',
    giverNodeId: 'player_oba',
    portrait: 'hero',
    description: 'İlk zaferin sınır boyunda duyuldu! Kendi Obanın içine girip Bey Otağı’ndan toplam 2 yapı seviyesi (Çadır, Demirci veya Ambar) inşa ederek atalarının ocağını yeniden ayağa kaldır.',
    shortObjective: 'Kendi obanda 2 bina seviyesi inşa et',
    kind: 'build_oba',
    targetNodeId: 'player_oba',
    targetCount: 2,
    progress: 0,
    rewardAkce: 150,
    rewardNam: 26,
    rewardItemId: 'celik_yatagan',
    unlockAfterQuestId: 'main_2_bandit',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'main_3b_companions',
    category: 'main',
    title: 'Bölüm V: Sadık Yoldaşlar Divanı',
    giverName: 'Turgut',
    giverRole: 'Sadık Yoldaşın',
    giverNodeId: 'player_oba',
    portrait: 'hero',
    description: 'Tek başına beylik kurulmaz! Söğüt Şehri’nin içine girip meydanda bekleyen Hekim Lokman ile doğrudan konuşarak (ya da Bölük → Yoldaşlar sekmesinden) bölüğüne kat.',
    shortObjective: 'Söğüt meydanındaki Hekim Lokman’ı (veya başka bir yoldaşı) kat',
    kind: 'recruit_companion',
    targetNodeId: 'sogut_sehri',
    targetCount: 2,
    progress: 1,
    rewardAkce: 150,
    rewardNam: 28,
    rewardItemId: 'celik_tolga',
    unlockAfterQuestId: 'main_3_oba',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'main_3c_caravan',
    category: 'main',
    title: 'Bölüm VI: İpek Yolu Kervanları',
    giverName: 'Aksakallı Dede',
    giverRole: 'Sınır Bilgesi',
    giverNodeId: 'player_oba',
    portrait: 'bilge',
    description: 'Savaşı kılıç kazanır ama beyliği ekonomi yaşatır. Oba Beyi rütbesine yükselip kendi obandaki Bey Otağı’ndan ilk Ticaret Kervanını yola çıkar — her gün düzenli akçe akacak!',
    shortObjective: 'Obandan 1 Ticaret Kervanı kur',
    kind: 'launch_caravan',
    targetNodeId: 'player_oba',
    targetCount: 1,
    progress: 0,
    rewardAkce: 180,
    rewardNam: 32,
    unlockAfterQuestId: 'main_3b_companions',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'main_3d_alliance',
    category: 'main',
    title: 'Bölüm VII: Büyük Sefere Hazırlık',
    giverName: 'Aksakallı Dede',
    giverRole: 'Sınır Bilgesi',
    giverNodeId: 'player_oba',
    portrait: 'bilge',
    description: 'Kuzeydeki Bizans surları ve Moğol öncüleri sıradan akıncılara benzemez. Savaş meydanında toplam 6 zafere ulaşarak ordunu pişir. İstersen komşu obaların beyleriyle yüz yüze görüşüp ittifak kur, istersen tek başına yürü — ama unutma, yalnız kalan bey kuzeyde çok ağır direnişle karşılaşır!',
    shortObjective: 'Toplam 6 muharebe zaferi kazan (İttifak isteğe bağlı ama tavsiye edilir)',
    kind: 'win_battles',
    targetCount: 6,
    progress: 0,
    rewardAkce: 220,
    rewardNam: 42,
    rewardItemId: 'rahvan_kulliyat',
    unlockAfterQuestId: 'main_3c_caravan',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'main_4_iznik',
    category: 'main',
    title: 'Bölüm VIII: Tekfur Surlarını Aş',
    giverName: 'Aksakallı Dede',
    giverRole: 'Sınır Bilgesi',
    giverNodeId: 'player_oba',
    portrait: 'bilge',
    description: 'Alttaki «Anadolu» haritasından Marmara & İznik Sınırı’na geç ve İznik Sınır Kalesi’ne sancağını dik.',
    shortObjective: 'Marmara Sınırı’nda İznik Kalesi’ni fethet',
    kind: 'capture_node',
    targetNodeId: 'iznik_hisar',
    targetCount: 1,
    progress: 0,
    rewardAkce: 300,
    rewardNam: 60,
    rewardItemId: 'selcuklu_semsiri',
    unlockAfterQuestId: 'main_3d_alliance',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'main_5_final',
    category: 'main',
    title: 'Bölüm IX: Uç Beyliği İlanı',
    giverName: 'Aksakallı Dede',
    giverRole: 'Sınır Bilgesi',
    giverNodeId: 'player_oba',
    portrait: 'bilge',
    description: 'Kuzeydeki Kızıl Bozkır Ordugâhı’nı dağıt! O gün atalarının asırlık hayali gerçekleşecek ve Anadolu sınır boyu senin Uç Beyliğin altında birleşecek.',
    shortObjective: 'Kızıl Bozkır Ordugâhı’nı yen',
    kind: 'capture_node',
    targetNodeId: 'mogol_karargah',
    targetCount: 1,
    progress: 0,
    rewardAkce: 600,
    rewardNam: 140,
    rewardItemId: 'bey_kugusu',
    unlockAfterQuestId: 'main_4_iznik',
    accepted: false,
    completed: false,
    claimed: false,
  },

  /* ===== 2. KARAKTER & ŞEHİR GÖREVLERİ (İLERLEDİKÇE AÇILAN 12 ÖZEL GÖREV!) ===== */
  {
    id: 'npc_hasan_letter',
    category: 'npc',
    title: 'Mühürlü Ferman: Karahisar’a Ulak',
    giverName: 'Subaşı Hasan Bey',
    giverRole: 'Söğüt Şehir Beyi',
    giverNodeId: 'sogut_sehri',
    portrait: 'elci',
    description: '"Evlat, İç Bozkır’daki Karahisar Valisi Emir Alâeddin’e acil mühürlü bir fermanım var. Karahisar Şehri’ne ulaştır, keseni doldurayım."',
    shortObjective: 'Karahisar Şehri’ne gidip fermanı ulaştır',
    kind: 'deliver_letter',
    targetNodeId: 'karahisar_sehri',
    targetCount: 1,
    progress: 0,
    rewardAkce: 125,
    rewardNam: 28,
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'npc_hasan_tournament',
    category: 'npc',
    title: 'Söğüt Meydanının Şampiyonu',
    giverName: 'Subaşı Hasan Bey',
    giverRole: 'Söğüt Şehir Beyi',
    giverNodeId: 'sogut_sehri',
    portrait: 'elci',
    description: '"Şehir halkı kılıç bileğini görmek ister! Meydandaki Turnuva Ağası’na çıkıp 3 turluk Kılıç Turnuvası’nda şampiyon ol, akçeni ve namını anında al!"',
    shortObjective: 'Turnuva Ağası’nda 1 Kılıç Turnuvası kazan',
    kind: 'win_tournament',
    targetCount: 1,
    progress: 0,
    rewardAkce: 115,
    rewardNam: 24,
    rewardItemId: 'celik_tolga',
    unlockAfterQuestId: 'npc_hasan_letter',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'npc_selcan_pact',
    category: 'npc',
    title: 'Yaylacı ile Kardeşlik Anlaşması',
    giverName: 'Selcan Hatun',
    giverRole: 'Yaylacı Oba Hatunu',
    giverNodeId: 'yaylaci_oba',
    portrait: 'hatun',
    description: '"Genç bey, kış kapıda. Obamızla dost olup bir Ticaret Anlaşması imzalarsan hem zahiren eksilmez hem de sana seçkin bir binek hediye ederim."',
    shortObjective: 'Yaylacı Obası ile Ticaret Anlaşması kur',
    kind: 'trade_pact',
    targetNodeId: 'yaylaci_oba',
    targetCount: 1,
    progress: 0,
    rewardAkce: 100,
    rewardNam: 25,
    rewardTribeId: 'yaylaci',
    rewardRelation: 20,
    rewardItemId: 'bozkir_ati',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'npc_selcan_winter_stock',
    category: 'npc',
    title: 'Kış Hazırlığı: Bereketli Kiler',
    giverName: 'Selcan Hatun',
    giverRole: 'Yaylacı Oba Hatunu',
    giverNodeId: 'yaylaci_oba',
    portrait: 'hatun',
    description: '"Bozkırın kışı yaman olur yiğidim. Avlanarak, ticaret yaparak ya da ambar kurarak yanında en az 35 Azık biriktir; tedbirli bey aç kalmaz!"',
    shortObjective: 'Envanterinde en az 35 Azık biriktir',
    kind: 'supply_azik',
    targetCount: 35,
    progress: 0,
    rewardAkce: 130,
    rewardNam: 30,
    rewardTribeId: 'yaylaci',
    rewardRelation: 18,
    unlockAfterQuestId: 'npc_selcan_pact',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'npc_bilge_fame',
    category: 'npc',
    title: 'Bilgenin İmtihanı: Bozkırda Nam Sal',
    giverName: 'Aksakallı Dede',
    giverRole: 'Sınır Bilgesi (Senin Oban)',
    giverNodeId: 'player_oba',
    portrait: 'bilge',
    description: '"Oğul, ilk zaferini kazandın ama büyük beyler seni henüz tanımaz. Turnuva, ticaret ve zaferlerle Namını 90’a çıkar ki sesin Konya’dan duyulsun!"',
    shortObjective: 'Toplam 90 Nam’a ulaş',
    kind: 'reach_nam',
    targetCount: 90,
    progress: 0,
    rewardAkce: 140,
    rewardNam: 35,
    rewardItemId: 'bozkir_ati',
    unlockAfterQuestId: 'main_2_bandit',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'npc_bilge_warband',
    category: 'npc',
    title: 'Sancak Altında Yiğitler',
    giverName: 'Aksakallı Dede',
    giverRole: 'Sınır Bilgesi (Senin Oban)',
    giverNodeId: 'player_oba',
    portrait: 'bilge',
    description: '"Küçük bir çete ile kale düşmez. Otağını büyüt ve bölüğünü en az 5 savaşçıya çıkar; o vakit düşman karşında titrer."',
    shortObjective: 'Bölüğünde en az 5 asker olsun',
    kind: 'reach_squad_size',
    targetCount: 5,
    progress: 0,
    rewardAkce: 165,
    rewardNam: 40,
    unlockAfterQuestId: 'npc_bilge_fame',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'npc_alaeddin_bandits',
    category: 'npc',
    title: 'Vali Emri: Sarpkaya Haramiliri',
    giverName: 'Emir Alâeddin',
    giverRole: 'Karahisar Valisi',
    giverNodeId: 'karahisar_sehri',
    portrait: 'elci',
    description: '"Han-ı Kebir kervanlarını vuran Kara Rüstem’in başı beladır. Sarpkaya sığınağını dağıt, hem akçeni hem zincir zırhını al!"',
    shortObjective: 'Sarpkaya Haramiliri kampını temizle',
    kind: 'capture_node',
    targetNodeId: 'sarpkaya_eskiya',
    targetCount: 1,
    progress: 0,
    rewardAkce: 185,
    rewardNam: 45,
    rewardItemId: 'orme_zincir',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'npc_alaeddin_grand_tourney',
    category: 'npc',
    title: 'Sultan Huzurunda Şampiyonluk',
    giverName: 'Emir Alâeddin',
    giverRole: 'Karahisar Valisi',
    giverNodeId: 'karahisar_sehri',
    portrait: 'elci',
    description: '"Karahisar ve Söğüt meydanlarında bileği bükülmeyen bir şampiyon ararım. Toplam 2 Turnuva Zaferi kazan, altın kakmalı bey tolgasını tak!"',
    shortObjective: 'Toplam 2 Kılıç Turnuvası kazan',
    kind: 'win_tournament',
    targetCount: 2,
    progress: 0,
    rewardAkce: 230,
    rewardNam: 65,
    rewardItemId: 'bey_tolgasi',
    unlockAfterQuestId: 'npc_alaeddin_bandits',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'npc_oguz_mine',
    category: 'npc',
    title: 'Kızılkaya’nın Kayıp Madeni',
    giverName: 'Demirci Oğuz Bey',
    giverRole: 'Kızılkaya Oba Beyi',
    giverNodeId: 'kizilkaya_oba',
    portrait: 'komutan',
    description: '"Karadağ demir ocağını paralı askerler bastı. Ocağı kurtarırsan Kızılkaya obası senin ebedî müttefikin olur!"',
    shortObjective: 'Karadağ Demir Madeni’ni kurtar',
    kind: 'capture_node',
    targetNodeId: 'karadag_maden',
    targetCount: 1,
    progress: 0,
    rewardAkce: 190,
    rewardNam: 50,
    rewardTribeId: 'kizilkaya',
    rewardRelation: 45,
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'npc_oguz_treasury',
    category: 'npc',
    title: 'Kervan Hazinesi: Büyük Ticaret',
    giverName: 'Demirci Oğuz Bey',
    giverRole: 'Kızılkaya Oba Beyi',
    giverNodeId: 'kizilkaya_oba',
    portrait: 'komutan',
    description: '"Maden açıldı, şimdi demirimizi tüm Anadolu’ya satma vakti! Hazinende en az 350 Akçe biriktirip tüccar gücünü göster."',
    shortObjective: 'Hazinende en az 350 Akçe biriktir',
    kind: 'hoard_akce',
    targetCount: 350,
    progress: 0,
    rewardAkce: 180,
    rewardNam: 55,
    rewardTribeId: 'kizilkaya',
    rewardRelation: 20,
    unlockAfterQuestId: 'npc_oguz_mine',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'npc_timur_fortress',
    category: 'npc',
    title: 'Bozok Kan Yemini: Demirkapı',
    giverName: 'Kara Timur Bey',
    giverRole: 'Bozok Oba Beyi',
    giverNodeId: 'bozok_oba',
    portrait: 'komutan',
    description: '"Demirkapı Hisarı’ndaki Tekfur Leon bize göz açtırmıyor. O kaleyi devir, Bozok atlıları ömür boyu sancağının altında yürüsün!"',
    shortObjective: 'Demirkapı Hisarı’nı fethet',
    kind: 'capture_node',
    targetNodeId: 'demirkapi_kale',
    targetCount: 1,
    progress: 0,
    rewardAkce: 260,
    rewardNam: 65,
    rewardTribeId: 'bozok',
    rewardRelation: 55,
    rewardItemId: 'rahvan_kulliyat',
    accepted: false,
    completed: false,
    claimed: false,
  },
  {
    id: 'npc_timur_five_wins',
    category: 'npc',
    title: 'Beş Zaferlik Akın Destanı',
    giverName: 'Kara Timur Bey',
    giverRole: 'Bozok Oba Beyi',
    giverNodeId: 'bozok_oba',
    portrait: 'komutan',
    description: '"Biz Bozoklar yalnızca harp meydanında pişen beye baş eğeriz. Toplam 5 muharebe zaferi kazan, efsane akın ganimetini al!"',
    shortObjective: 'Savaş meydanında toplam 5 zafer kazan',
    kind: 'win_battles',
    targetCount: 5,
    progress: 0,
    rewardAkce: 280,
    rewardNam: 90,
    rewardTribeId: 'bozok',
    rewardRelation: 25,
    minBattlesWon: 2,
    accepted: false,
    completed: false,
    claimed: false,
  },
];

export const COMPANIONS: Record<CompanionId, CompanionDef> = {
  turgut: {
    id: 'turgut',
    name: 'Turgut',
    title: 'Savaş Ustası',
    portrait: 'hero',
    recruitNodeId: 'player_oba',
    recruitCost: 0,
    perkTitle: '+3 Birlik Saldırısı & +%12 KP',
    perkDesc: 'Savaş meydanında alplere önderlik eder, tüm birliğe +3 Saldırı ve hızlı Komuta Puanı kazandırır.',
    quote: '"Yolumuz uzun Beyim, baltam ve sözüm her daim yanındadır!"',
  },
  lokman: {
    id: 'lokman',
    name: 'Hekim Lokman',
    title: 'Sınır Şifacısı',
    portrait: 'bilge',
    recruitNodeId: 'sogut_sehri',
    recruitCost: 95,
    perkTitle: '-%15 Ölüm Riski & Hızlı Şifa',
    perkDesc: 'Savaşta düşen askerlerin şehit olma riskini %15 azaltır, yaralıları yolda bile iyileştirir.',
    quote: '"Kılıç yara açar, ilim can kurtarır. Beni bölüğüne al, yiğitlerin zayi olmasın."',
  },
  kaya: {
    id: 'kaya',
    name: 'Kılavuz Kaya',
    title: 'Bozkır İzcisi',
    portrait: 'komutan',
    recruitNodeId: 'yaylaci_oba',
    recruitCost: 110,
    perkTitle: '+%25 Sefer Hızı & +%35 Av',
    perkDesc: 'Karlı ve gece yollarında kestirmeleri bilir; seferleri hızlandırır ve avlanmada ekstra azık bulur.',
    quote: '"Rüzgârın yönünden kurdu, karın izinden düşmanı bilirim Beyim."',
  },
  yunus: {
    id: 'yunus',
    name: 'Tüccar Yunus',
    title: 'Kervan Ustası',
    portrait: 'elci',
    recruitNodeId: 'han_kebir',
    recruitCost: 120,
    perkTitle: '-%12 Alış, +%15 Satış & +%25 Kervan',
    perkDesc: 'Pazarlarda sıkı pazarlık yapar ve kurduğun ticaret kervanlarının günlük gelirini %25 artırır.',
    quote: '"Savaş kılıçla kazanılır ama devlet dolu hazineyle yaşar Beyim!"',
  },
  balaban: {
    id: 'balaban',
    name: 'Usta Balaban',
    title: 'Çelik & İnşa Ustası',
    portrait: 'komutan',
    recruitNodeId: 'kizilkaya_oba',
    recruitCost: 135,
    perkTitle: '+3 Birlik Zırhı & -%15 İnşa Maliyeti',
    perkDesc: 'Zırhları çelikle güçlendirir ve obandaki tüm yapıların Akçe/Demir maliyetini %15 düşürür.',
    quote: '"Çeliği tavında döven beyin ne suru yıkılır ne alpi düşer!"',
  },
  gokce: {
    id: 'gokce',
    name: 'Kemankeş Gökçe',
    title: 'Okçu Başı',
    portrait: 'hero',
    recruitNodeId: 'bozok_oba',
    recruitCost: 145,
    perkTitle: '+%22 Okçu Hasarı & Güçlü Ok Yağmuru',
    perkDesc: 'Kemankeş ve Atlı Akıncıların ok hasarını %22 artırır, Ok Yağmuru emrine +10 ekstra hasar ekler.',
    quote: '"Bozok yayından çıkan ok rüzgârı bile deler, emrin yeter Beyim!"',
  },
};

export const CARAVAN_COST = 220;
export const MAX_CARAVANS = 2;

export const DAYS_PER_SEASON = 10;

export const SEASON_INFO: Record<
  Season,
  { name: string; foodMult: number; icon: string; desc: string }
> = {
  ilkbahar: { name: 'İlkbahar', foodMult: 1.0, icon: '🌱', desc: 'Yollar açık, av %25 daha bereketli.' },
  yaz: { name: 'Yaz', foodMult: 1.0, icon: '☀️', desc: 'Güneşli uzun günler, hızlı ticaret.' },
  sonbahar: { name: 'Sonbahar', foodMult: 1.15, icon: '🍂', desc: 'Yağmurlar başlar; kış gelmeden ambarı doldur.' },
  kis: { name: 'Kış', foodMult: 1.55, icon: '❄️', desc: 'Kar ve tipi! Sefer yavaşlar, azık ve yakacak tüketimi artar.' },
};

export interface WeatherDef {
  id: WeatherType;
  name: string;
  icon: string;
  travelDays: number;
  marchSpeedMult: number; // Visual riding speed multiplier on map
  foodMult: number;
  rangedAtkMult: number;
  mountedSpeedMult: number;
  meleeAtkMult: number;
  ambushBonus: number;
  battleTip: string;
  travelTip: string;
}

export const WEATHER_INFO: Record<WeatherType, WeatherDef> = {
  acik: {
    id: 'acik',
    name: 'Açık Hava',
    icon: '☀️',
    travelDays: 1,
    marchSpeedMult: 1.05,
    foodMult: 1.0,
    rangedAtkMult: 1.08,
    mountedSpeedMult: 1.08,
    meleeAtkMult: 1.0,
    ambushBonus: 0,
    battleTip: 'Açık görüş: Okçular ve atlılar +%8 etkilidir.',
    travelTip: 'Yollar kuru ve açık (1 gün).',
  },
  sicak: {
    id: 'sicak',
    name: 'Kavurucu Sıcak',
    icon: '🔥',
    travelDays: 1,
    marchSpeedMult: 0.95,
    foodMult: 1.2,
    rangedAtkMult: 1.0,
    mountedSpeedMult: 0.92,
    meleeAtkMult: 0.95,
    ambushBonus: 0,
    battleTip: 'Ağır zırhlılar ve atlar çabuk yorulur (-%8 hız).',
    travelTip: 'Sıcak yüzünden su/azık tüketimi +%20 artar.',
  },
  yagmur: {
    id: 'yagmur',
    name: 'Sağanak Yağmur',
    icon: '🌧️',
    travelDays: 1,
    marchSpeedMult: 0.82,
    foodMult: 1.05,
    rangedAtkMult: 0.74,
    mountedSpeedMult: 0.88,
    meleeAtkMult: 1.06,
    ambushBonus: 0.08,
    battleTip: 'Yay kirişleri ıslandı! Ok hasarı -%26, yakın dövüş avantajlı.',
    travelTip: 'Çamurlu yollar birliği biraz yavaşlatır.',
  },
  sis: {
    id: 'sis',
    name: 'Yoğun Sis',
    icon: '🌫️',
    travelDays: 1,
    marchSpeedMult: 0.85,
    foodMult: 1.0,
    rangedAtkMult: 0.8,
    mountedSpeedMult: 0.92,
    meleeAtkMult: 1.0,
    ambushBonus: 0.22,
    battleTip: 'Görüş düştü: Okçular -%20, Pusu ve Kanat Kuşatması +%22 güçlü!',
    travelTip: 'Düşük görüş — dikkatli ilerleme gerekir.',
  },
  kar: {
    id: 'kar',
    name: 'Kar Yağışı',
    icon: '❄️',
    travelDays: 2,
    marchSpeedMult: 0.65,
    foodMult: 1.25,
    rangedAtkMult: 0.85,
    mountedSpeedMult: 0.78,
    meleeAtkMult: 0.95,
    ambushBonus: 0.05,
    battleTip: 'Karlı zemin: Atlılar -%22 yavaş, okçular -%15 etkili. Kalkan önerilir.',
    travelTip: 'Karlı yollar yüzünden sefer 2 gün sürer ve yakacak gerekir!',
  },
  tipi: {
    id: 'tipi',
    name: 'Kış Tipisi!',
    icon: '🌨️',
    travelDays: 2,
    marchSpeedMult: 0.5,
    foodMult: 1.4,
    rangedAtkMult: 0.7,
    mountedSpeedMult: 0.68,
    meleeAtkMult: 0.9,
    ambushBonus: 0.12,
    battleTip: 'Sert tipi! Okçular -%30, atlılar -%32 zayıf. Kalkan Duvarı hayat kurtarır!',
    travelTip: 'Tipide yolculuk çok ağır (2 gün) + ağır azık/odun tüketimi!',
  },
};

export const TIME_INFO: Record<
  TimeOfDay,
  { name: string; icon: string; effect: string; travelDelayMult: number; ambushBonus: number }
> = {
  sabah: { name: 'Sabah', icon: '🌅', effect: 'Taze başlangıç, dengeli şartlar.', travelDelayMult: 1.0, ambushBonus: 0 },
  ogle: { name: 'Gündüz', icon: '☀️', effect: 'En net görüş ve en hızlı sefer.', travelDelayMult: 0.95, ambushBonus: 0 },
  aksam: { name: 'Gün Batımı', icon: '🌇', effect: 'Hava kararıyor; kamp kurmak için ideal.', travelDelayMult: 1.05, ambushBonus: 0.08 },
  gece: { name: 'Gece', icon: '🌙', effect: 'Gece yürüyüşü yavaş (-%20), Pusu +%18 etkili.', travelDelayMult: 1.25, ambushBonus: 0.18 },
};

export interface StatGlossaryItem {
  id: 'dirlik' | 'nam' | 'guc' | 'akce' | 'azik' | 'kaynaklar' | 'muttefik' | 'rutbe';
  icon: string;
  name: string;
  shortRole: string;
  details: string;
  howToGain: string;
}

export const STAT_GLOSSARY: StatGlossaryItem[] = [
  {
    id: 'dirlik',
    icon: '🔥',
    name: 'Dirlik (Ordu Morali & Düzen)',
    shortRole: 'Savaş gücü, vergi verimi, asker tecrübesi ve sadakatini doğrudan belirler.',
    details:
      '80+ Coşkulu Dirlik: +%18 Savaş Gücü, +%20 Günlük Vergi Geliri, +%25 Asker XP, savaşta +1 Başlangıç KP ve ekstra günlük iyileşme! 55–79 Dengeli: +%6 Güç. 30–54 Huzursuz: -%12 Güç ve -%15 Vergi. 30’un altı Bozgun: -%26 Güç, -%35 Vergi ve her gün asker firar riski!',
    howToGain: 'Zafer kazanmak, handa aş & şerbet dağıtmak, Kımız tulumu kullanmak, obanda dinlenmek ve askerlerin ulufesini/azığını aksatmamak Dirliği yükseltir.',
  },
  {
    id: 'guc',
    icon: '⚔️',
    name: 'Ordu Gücü',
    shortRole: 'Bölüğünün toplam savaş etkinliği ve düşmanların senden kaçma/kovalama eşiği.',
    details:
      'Askerlerinin saldırı/zırh/can değerleri, Demirci Ocağı seviyesi, kuşandığın ekipmanlar, Yoldaş bonusları, Rütbe gücü ve Dirlik çarpanıyla hesaplanır. Haritadaki zayıf düşmanlar gücün yüksekse senden kaçar.',
    howToGain: 'Kendi obandan sadık asker topla, askerleri rütbe atlat, Demirci Ocağını geliştir, ekipman döv ve Dirliği 80+ tut.',
  },
  {
    id: 'nam',
    icon: '👑',
    name: 'Nam (Şan & İtibar)',
    shortRole: 'Adsız Savaşçı’dan Uç Beyi ve Anadolu Sultanı makamına yükselmenin temel ölçüsü.',
    details:
      'Yeni rütbeler açıldıkça asker kapasiten, günlük hazine gelirin, ordu güç bonusun, pazar indirimin ve özel savaş emirlerin büyür. Yüksek Nam bazı düşmanlara savaşmadan gözdağı vermeni de sağlar.',
    howToGain: 'Muharebe zaferleri, kale fetihleri, turnuva şampiyonlukları, görevler, oba inşaatları ve Meydan Tellalı bahşişleriyle Nam kazanılır.',
  },
  {
    id: 'akce',
    icon: '🪙',
    name: 'Akçe (Hazine)',
    shortRole: 'Asker ulufesi, yeni asker/yoldaş alımı, inşaat, kervan ve ticaretin bel kemiği.',
    details:
      'Her yeni günde askerlerinin günlük ulufesi ödenir. Akçe biterse askerler huzursuzlanır ve Dirlik sert düşer (-7 Dirlik/gün).',
    howToGain: 'Fethedilen yerleşkelerin vergisi, Ticaret Kervanları, şehirler arası mal ticareti, ganimetler, görevler ve turnuvalardan kazanılır.',
  },
  {
    id: 'azik',
    icon: '🍞',
    name: 'Azık (Erzak & İkmal)',
    shortRole: 'Bölüğünün günlük besini. Kışın ve kalabalık orduda tüketimi artar.',
    details:
      'Azık tükenirse her gün askerler can kaybeder ve Dirlik ağır düşer (-12 Dirlik). Ambar & Tarla kurarak kendi azığını üretebilir, Ahır ile sefer tüketimini düşürebilirsin.',
    howToGain: 'Orman/bozkırda avlanmak, Ambar inşa etmek, pazarlardan satın almak ve Yaylacı ile ticaret anlaşması yapmak.',
  },
  {
    id: 'kaynaklar',
    icon: '🪵',
    name: 'Kereste & Demir',
    shortRole: 'Oba binaları, kale garnizon tahkimatı, silah dövme ve kış ısınması için şarttır.',
    details:
      'Kış mevsiminde ve tipide ısınma için günde 1 Kereste tüketilir; yoksa birlik üşür (-6 Dirlik). Demir özellikle Demirci Ocağı, zırh dövme ve Taş Sur için kritiktir.',
    howToGain: 'Ormanda avlan & odun topla, maden/kale fethet, Kızılkaya anlaşması yap veya şehir çarşısından satın al.',
  },
  {
    id: 'muttefik',
    icon: '🤝',
    name: 'Oba İlişkileri & Müttefiklik',
    shortRole: 'Komşu Türkmen obalarıyla dostluk ve savaş desteği.',
    details:
      'İlişki 25+ olunca Ticaret Anlaşması (kalıcı günlük gelir + pazar indirimi), 60+ olunca tam Müttefiklik açılır — müttefik obalar büyük savaşlarda ordunun yanında çarpışır!',
    howToGain: 'Oba içine girip hediye sunmak, ortak toy kurmak ve oba beylerinin özel görevlerini tamamlamak.',
  },
  {
    id: 'rutbe',
    icon: '🚩',
    name: 'Rütbe Yükselişi & Uç Beyliği',
    shortRole: 'Her makam hem Nam hem de sahadaki gerçek başarılarla (zafer, oba, fetih) kazanılır.',
    details:
      'Bölük Komutanı → Oba Beyi → Sancak Beyi → Uç Beyi → Anadolu Sultanı! Her rütbe kalıcı kahraman gücü, daha büyük bölük kapasitesi, günlük vergi ve yeni birlik sınıfları açar.',
    howToGain: 'Gerekli Nam, muharebe zaferi, oba gelişimi ve fethedilmiş yerleşke şartlarını tamamla (detay: Bölük → Yükseliş).',
  },
];

export const BEYLIK_CHARTERS: Record<
  'adalet' | 'akin' | 'ticaret',
  { id: 'adalet' | 'akin' | 'ticaret'; icon: string; title: string; subtitle: string; bonus: string }
> = {
  adalet: {
    id: 'adalet',
    icon: '⚖️',
    title: 'Adalet & Dirlik Fermanı',
    subtitle: 'Ataların töresiyle mazlumu koruyan bilge yönetim',
    bonus: 'Her gün +3 Dirlik, +2 Nam ve tüm obalarla kalıcı +15 İlişki',
  },
  akin: {
    id: 'akin',
    icon: '⚔️',
    title: 'Gaza & Akın Fermanı',
    subtitle: 'Sınır boylarını çelik iradeyle genişleten akıncı töresi',
    bonus: 'Kalıcı +%15 Ordu Savaş Gücü ve savaşlarda +1 ekstra Başlangıç KP',
  },
  ticaret: {
    id: 'ticaret',
    icon: '🐪',
    title: 'İpek Yolu & Bereket Fermanı',
    subtitle: 'Anadolu kervan yollarını zenginleştiren devlet hazinesi',
    bonus: 'Tüm yerleşke, kervan ve beylik vergilerinde kalıcı +%25 Akçe Geliri',
  },
};
