export type Season = 'ilkbahar' | 'yaz' | 'sonbahar' | 'kis';
export type TimeOfDay = 'sabah' | 'ogle' | 'aksam' | 'gece';
export type WeatherType = 'acik' | 'yagmur' | 'sis' | 'kar' | 'tipi' | 'sicak';
export type DifficultyId = 'easy' | 'normal' | 'hard';

export type RegionId = 'bati_uc' | 'ic_bozkir' | 'kuzey_sinir' | 'kostantiniye';

export type SiegePrepId = 'sahi_topu' | 'kocbasi_kule' | 'halic_cikarma';
export type SiegePrepState = Partial<Record<SiegePrepId, boolean>>;

export type RankId =
  | 'adsiz_alp'
  | 'bolukbasi'
  | 'akinci_beyi'
  | 'sancak_beyi'
  | 'uc_beyi'
  | 'sultan';

export type SoldierRole =
  | 'bey'
  | 'acemi'
  | 'alp'
  | 'kemankes'
  | 'usta_kemankes'
  | 'akinci'
  | 'sipahi'
  | 'bolukbasi';

export interface Soldier {
  id: string;
  name: string;
  role: SoldierRole;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  xp: number;
  maxXp: number;
  woundedDays: number;
  upkeepAkce: number;
  kills: number;
  isHero?: boolean;
  isCompanion?: boolean;
  companionId?: CompanionId;
  isNonCombatant?: boolean;
  fromOwnOba?: boolean;
}

export type TradeGoodId = 'tuz' | 'kurk' | 'hali' | 'baharat' | 'demir_kulce';
export type ConsumableId =
  | 'merhem'
  | 'bileme'
  | 'kimiz'
  | 'boru'
  | 'sandik'
  | 'cengname'
  | 'cengname_kilic'
  | 'cengname_kalkan'
  | 'cengname_okculuk'
  | 'cengname_komuta'
  | 'cengname_tip';

export interface ConsumableDef {
  id: ConsumableId;
  name: string;
  icon: string;
  price: number;
  description: string;
  useLabel: string;
  isBook?: boolean;
  readDays?: number;
  statTag?: string; // Short area/stat tag shown next to Cengname (e.g. "Kılıç & Saldırı")
}

export interface ActiveBookReading {
  bookId: ConsumableId;
  title: string;
  statTag: string;
  daysRemaining: number;
  totalDays: number;
}

export interface EquipmentItem {
  id: string;
  name: string;
  slot: 'weapon' | 'armor' | 'helmet' | 'mount';
  atkBonus: number;
  defBonus: number;
  moraleBonus: number;
  weight: number;
  value: number;
  rarity: 'siradan' | 'seckin' | 'usta' | 'efsanevi';
  tier?: 1 | 2 | 3 | 4;
  description: string;
  upgradeLevel?: number; // 0..6 forged at Oba Demirci Ocağı (cap scales with Demirci level!)
}

export interface SkirmishTarget {
  id: string;
  name: string;
  leaderName: string;
  terrain: TerrainType;
  enemyPower: number;
  enemyCount: number;
  rewardAkce: number;
  rewardNam: number;
  roamingId?: string;
  isElite?: boolean;
  isEnemyCaravan?: boolean;
  supplyDisruptNodeId?: string;
  cargoGoodId?: TradeGoodId;
  raidNodeId?: string;
}

export type BuildingId = 'otag' | 'kisla' | 'demirci' | 'ahir' | 'sifahane' | 'ambar' | 'sur';
export type TribeId = 'bozok' | 'kizilkaya' | 'yaylaci';
export type CompanionId = 'turgut' | 'lokman' | 'kaya' | 'yunus' | 'balaban' | 'gokce';
export type WorldFactionId =
  | 'germiyan'
  | 'karaman'
  | 'bizans'
  | 'ilhanli'
  | 'selcuklu'
  | 'ahiler'
  | 'haramiler'
  | 'katalan';
export type DecreeId = 'seferberlik' | 'kervan_koruma' | 'halk_adaleti' | 'demir_seferi';
export type BeylikTraitId =
  | 'adalet_ocagi'
  | 'demir_intikam'
  | 'birlik_cagrisi'
  | 'bagimsiz_sancak'
  | 'kervan_ittifaki';

export interface ActiveDecree {
  id: DecreeId;
  title: string;
  icon: string;
  summary: string;
  daysRemaining: number;
  totalDays: number;
}

export interface DivanDecisionSummary {
  id: string;
  title: string;
  speakerName: string;
  choiceLabel: string;
  narrative: string;
  effects: { label: string; tone: 'good' | 'warn' | 'info' }[];
  isAdverse?: boolean;
}

export interface WorldFaction {
  id: WorldFactionId;
  name: string;
  leaderName: string;
  leaderTitle: string;
  icon: string;
  color: string;
  strength: number; // 40..100 geopolitical strength
  relationWithPlayer: number; // -100..100
  stance: 'baris' | 'gergin' | 'savas' | 'muttefik';
  activeStatus: string;
  description: string;
}

export interface WorldNewsEntry {
  id: string;
  day: number;
  icon: string;
  headline: string;
  detail: string;
  tone: 'war' | 'pact' | 'economy' | 'omen';
}

export type EventVisualKind =
  | 'ambush'
  | 'caravan'
  | 'wounded'
  | 'wreck'
  | 'dervish'
  | 'storm'
  | 'mystery'
  | 'envoy';

export interface CompanionDef {
  id: CompanionId;
  name: string;
  title: string;
  portrait: PortraitKey;
  recruitNodeId: string;
  recruitCost: number;
  isCombatant: boolean;
  combatRole: SoldierRole;
  perkTitle: string;
  perkDesc: string;
  quote: string;
}

export interface PlayerCaravan {
  id: string;
  routeName: string;
  regionId: RegionId;
  dailyAkce: number;
  dailyAzik: number;
  active: boolean;
}

export interface ActiveRaid {
  nodeId: string;
  nodeName: string;
  regionId: RegionId;
  enemyPower: number;
  enemyName: string;
  daysLeft: number;
}

export interface RoamingEntity {
  id: string;
  kind: 'caravan' | 'patrol';
  regionId: RegionId;
  name: string;
  power: number;
  fromNodeId: string;
  toNodeId: string;
  progress: number; // 0..1
  speed: number;
  isElite?: boolean;
  faction?: 'neutral' | 'enemy' | 'ally';
  tribeId?: TribeId;
  supplyTargetNodeId?: string;
  cargoGoodId?: TradeGoodId;
}

export interface TribeState {
  id: TribeId;
  name: string;
  beyName: string;
  nodeId: string;
  regionId: RegionId;
  specialty: string;
  description: string;
  bannerColor: string;
  relation: number;
  tradePact: boolean;
  allyCooldownDays: number;
  allyBonusPower: number;
  allyUnitName: string;
}

export type NodeType =
  | 'oba'
  | 'city'
  | 'tribe'
  | 'caravanserai'
  | 'forest'
  | 'mine'
  | 'bandit'
  | 'fortress'
  | 'mongol';

export type TerrainType = 'bozkir' | 'orman' | 'dag' | 'kale';

export interface RegionDef {
  id: RegionId;
  name: string;
  subtitle: string;
  description: string;
  x: number; // Position on Anatolia map (0..1)
  y: number;
  entryNodeId: string;
  tintColor: string;
  difficulty: string;
}

export interface MapNode {
  id: string;
  regionId: RegionId;
  name: string;
  subtitle: string;
  type: NodeType;
  terrain: TerrainType;
  x: number; // 0..1 on its Region Map
  y: number;
  connections: string[]; // intra-region connections
  discovered: boolean;
  controlledBy: 'player' | 'enemy' | 'neutral' | 'tribe';
  walkable?: boolean;
  tribeId?: TribeId;
  lordName?: string;
  lordTitle?: string;
  enemyPower?: number;
  enemyCount?: number;
  powerModifier?: number; // Dynamic event/sabotage multiplier (e.g. -12% from enemy caravan raid)
  enemyTitle?: string;
  enemyLeaderName?: string;
  isBoss?: boolean;
  marketPrices?: Partial<Record<TradeGoodId, number>>;
  dailyIncome?: {
    akce?: number;
    azik?: number;
    demir?: number;
    kereste?: number;
  };
  captureReward?: {
    akce: number;
    azik: number;
    demir: number;
    kereste: number;
    nam: number;
  };
  garrisonLevel?: number; // 0..3 player stronghold garrison fortification
  garrisonConstruction?: {
    targetLevel: number;
    title: string;
    daysRemaining: number;
    totalDays: number;
  } | null;
  garrisonSoldiers?: Soldier[]; // Player soldiers stationed to defend this conquered stronghold
  governorId?: CompanionId | null; // assigned companion governor
  description: string;
}

export type PortraitKey = 'hero' | 'bilge' | 'komutan' | 'elci' | 'hatun' | 'okcu';

export interface BuildingConstruction {
  buildingId: BuildingId;
  targetLevel: number;
  title: string;
  daysRemaining: number;
  totalDays: number;
}

export interface Quest {
  id: string;
  category: 'main' | 'npc'; // 1: Main Story Progression, 2: M&B NPC Talk-to-Accept Quests
  title: string;
  giverName: string;
  giverRole: string;
  giverNodeId: string;
  portrait: PortraitKey;
  description: string;
  shortObjective: string;
  kind:
    | 'visit_node'
    | 'talk_npc'
    | 'hunt_roaming'
    | 'capture_node'
    | 'trade_pact'
    | 'build_oba'
    | 'deliver_letter'
    | 'supply_azik'
    | 'win_tournament'
    | 'recruit_companion'
    | 'launch_caravan'
    | 'ally_tribe'
    | 'reach_squad_size'
    | 'reach_nam'
    | 'win_battles'
    | 'hoard_akce'
    | 'conquer_count'
    | 'reach_rank';
  targetNodeId?: string;
  targetBuildingId?: BuildingId;
  targetRankId?: RankId;
  targetCount: number;
  progress: number;
  rewardAkce: number;
  rewardNam: number;
  rewardTribeId?: TribeId;
  rewardRelation?: number;
  rewardItemId?: string;
  unlockAfterQuestId?: string;
  minNam?: number;
  minBattlesWon?: number;
  minRank?: RankId;
  startValue?: number; // Baseline value when quest was accepted/unlocked (prevents counting prior progress!)
  secondaryStartValue?: number; // Stage-2 baseline (e.g. battle won after recruiting companion!)
  durationDays?: number; // Time limit in days for NPC character quests
  deadlineDay?: number;  // Exact in-game day by which accepted NPC quest must be completed
  accepted: boolean; // Main quests auto-accepted once unlocked; NPC quests accepted by talking to NPC!
  completed: boolean;
  claimed: boolean;
  failed?: boolean; // Permanently failed after deadline expires (cannot be re-accepted!)
}

export interface DialogueChoice {
  id: string;
  label: string;
  hint?: string;
  tone?: 'neutral' | 'bold' | 'diplomatic' | 'danger' | 'quest';
  disabled?: boolean;
  action:
    | 'close'
    | 'start_battle'
    | 'start_skirmish'
    | 'pay_toll'
    | 'intimidate'
    | 'offer_surrender'
    | 'duel'
    | 'accept_quest'
    | 'claim_quest'
    | 'complete_talk_quest'
    | 'recruit_companion'
    | 'tribe_diplo'
    | 'event_effect';
  questId?: string;
  companionId?: CompanionId;
  tribeDiplo?: { tribeId: TribeId; action: 'gift' | 'feast' | 'pact' };
  surrenderChance?: number;
  surrenderReward?: { akce: number; nam: number; removeRoamingId?: string };
  dynamicQuestPatch?: Partial<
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
  >;
  skirmish?: SkirmishTarget;
  effect?: {
    akce?: number;
    azik?: number;
    demir?: number;
    kereste?: number;
    moral?: number;
    nam?: number;
    relationTribeId?: TribeId;
    relationDelta?: number;
    allTribesRelationDelta?: number;
    factionId?: WorldFactionId;
    factionRelationDelta?: number;
    healAll?: boolean;
    partialHeal?: number;
    trackBilgeHeal?: boolean;
    sacrificeRandomItem?: boolean;
    sacrificeRegularSoldier?: boolean;
    revealRegion?: RegionId;
    addRecruit?: boolean;
    giveItemId?: string;
    giveConsumableId?: ConsumableId;
    giveCargo?: { id: TradeGoodId; qty: number };
    sellAllCargoBonusPct?: number;
    disruptNodeId?: string;
    removeRoamingId?: string;
    unlockTacticId?: BattleFormation;
    damageSquad?: number;
    activateDecree?: DecreeId;
    grantTrait?: BeylikTraitId;
    weakenEnemyNodes?: { nodeIds: string[]; pct: number };
    spawnTreasureCaravan?: boolean;
    spawnEliteChallenger?: boolean;
    riskChance?: number; // 0..1 chance that a risky Otağ decision backfires into riskFailEffect!
    riskFailEffect?: {
      akce?: number;
      azik?: number;
      demir?: number;
      kereste?: number;
      moral?: number;
      nam?: number;
      allTribesRelationDelta?: number;
      factionId?: WorldFactionId;
      factionRelationDelta?: number;
      damageSquad?: number;
      logText: string;
    };
    logText: string;
  };
}

export interface DialogueEvent {
  id: string;
  title: string;
  speakerName: string;
  speakerRole: string;
  portrait: PortraitKey;
  text: string;
  choices: DialogueChoice[];
  battleNodeId?: string;
  sceneKind?: 'dialogue' | 'divan' | 'turning_point';
  eventVisual?: EventVisualKind;
  divanGuestTag?: string;
  parleyComparison?: {
    playerCount: number;
    playerPower: number;
    enemyCount: number;
    enemyPower: number;
    enemyLabel: string;
  };
  questRewards?: {
    icon: string;
    value: string;
    label: string;
    tone: 'gold' | 'nam' | 'moral' | 'item' | 'relation';
  }[];
  eventTemplateId?: string;
  isUniqueEvent?: boolean;
}

export type BattleFormation =
  | 'hucum'
  | 'kalkan'
  | 'hilal'
  | 'pusu'
  | 'ates_kiskac'
  | 'demir_kama'
  | 'saltanat_hilali';

export type BattleResultTier =
  | 'mutlak_zafer'
  | 'zafer'
  | 'pirus_zaferi'
  | 'taktik_ricat'
  | 'kilpayi_maglubiyet'
  | 'maglubiyet'
  | 'agir_yenilgi';

export interface BattleCombatStats {
  durationSec: number;
  enemiesDefeated: number;
  enemyTotal: number;
  playerSurvived: number;
  playerTotal: number;
  arrowsFired: number;
  decisiveTactic: string;
  xpGained: number;
  narrative: string;
  enemyHpRemainingRatio?: number;
  blockedHits?: number;
  damageMitigated?: number;
  stageReached?: number;
  totalStages?: number;
  fallenSoldierIds?: string[];
  soldierHpRatios?: Record<string, number>;
  mvpUnit?: {
    name: string;
    roleTitle: string;
    tier: 1 | 2 | 3;
    kills: number;
    damageDealt: number;
  };
}

export interface BattleResultSummary {
  outcome: 'victory' | 'defeat' | 'retreat';
  resultTier?: BattleResultTier;
  nodeId: string;
  nodeName: string;
  killedNames: string[];
  woundedNames: string[];
  akceDelta: number;
  azikDelta: number;
  demirDelta: number;
  keresteDelta: number;
  namDelta: number;
  lostCargoCount: number;
  lootedItem?: EquipmentItem;
  lootedConsumable?: ConsumableId;
  capturedNode: boolean;
  savedSettlementName?: string;
  lostSettlementName?: string;
  disruptedStrongholdName?: string;
  captivityDays?: number;
  lostItems?: string[];
  capturedSoldiers?: string[];
  allyHelped?: string;
  stats?: BattleCombatStats;
}

export interface LogEntry {
  id: string;
  day: number;
  text: string;
  kind: 'info' | 'good' | 'warn' | 'battle';
}

export interface GameState {
  started: boolean;
  difficulty?: DifficultyId;
  day: number;
  season: Season;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  playerName: string;
  rank: RankId;

  // Resources
  akce: number;
  azik: number;
  demir: number;
  kereste: number;
  moral: number;
  nam: number;

  // Economy & Gear
  cargo: Record<TradeGoodId, number>;
  equipped: {
    weapon: EquipmentItem | null;
    armor: EquipmentItem | null;
    helmet: EquipmentItem | null;
    mount: EquipmentItem | null;
  };
  inventory: EquipmentItem[];
  consumables: Record<ConsumableId, number>;
  battleBuffs: {
    atkBoost: boolean;
    startKpBonus: number;
    merhemProtected?: boolean;
  };

  // 2-Layer Map & Location
  activeRegionId: RegionId;
  currentNodeId: string;
  previousNodeId: string;
  playerMapPos?: { x: number; y: number; regionId: RegionId } | null;
  insideNodeId: string | null; // When walking inside a City, Your Oba, or Neighboring Oba!
  nodes: MapNode[];
  soldiers: Soldier[];
  buildings: Record<BuildingId, number>;
  activeConstructions?: BuildingConstruction[];
  lastCompletedBuild?: { id: BuildingId; name: string; title: string; level: number; ts: number } | null;
  activeBookReading?: ActiveBookReading | null;
  lastCompletedBook?: { title: string; statSummary: string; ts: number } | null;
  tribes: Record<TribeId, TribeState>;
  worldFactions?: Record<WorldFactionId, WorldFaction>;
  worldNews?: WorldNewsEntry[];
  lastWorldSimDay?: number;
  triggeredMilestones?: string[];
  recentRoadEventIds?: string[];
  seenUniqueRoadEventIds?: string[];
  lastRoadEventDay?: number;
  quests: Quest[];
  companions: CompanionId[];
  caravans: PlayerCaravan[];
  roamingEntities: RoamingEntity[];
  activeRaid: ActiveRaid | null;
  lastRaidDay?: number;
  tournamentsWon: number;
  lastTournamentDay: number;
  tournamentCooldowns?: Record<string, number>;
  dailyActionCounts?: {
    day: number;
    hunt: number;
    train: number;
    bilgeHeal: number;
  };
  settlementRecruitState?: Record<string, { taken: number; cooldownUntilDay: number }>;
  unlockedTactics?: BattleFormation[];
  pendingDivan?: DialogueEvent | null;
  pendingDivanDeadlineDay?: number | null;
  lastDivanDay?: number;
  activeDecree?: ActiveDecree | null;
  beylikTraits?: BeylikTraitId[];

  // Stats
  battlesWon: number;
  roamingBattlesWon?: number;
  battlesLost: number;
  totalFallen: number;
  campaignWon: boolean;
  ucBeyiCeremonySeen?: boolean;
  beylikCharter?: 'adalet' | 'akin' | 'ticaret' | null;
  kostantiniyePrep?: SiegePrepState;
  kostantiniyeConquered?: boolean;
  pendingFatihFinale?: boolean;
  unlockedAchievements?: Record<string, number>;
  campaignStats?: {
    peakPower?: number;
    booksRead?: number;
  };

  // Active overlays
  activeDialogue: DialogueEvent | null;
  lastDivanDecision?: DivanDecisionSummary | null;
  activeBattleNodeId: string | null;
  activeSkirmish: SkirmishTarget | null;
  lastBattleResult: BattleResultSummary | null;
  pendingRankUp?: { fromRank: RankId; toRank: RankId } | null;
  pendingUcBeyiFinale?: { reason: 'rank' | 'campaign' } | null;
  pendingTacticUnlock?: { id: BattleFormation; reason: string } | null;
  lastAutoClaimedQuest?: { title: string; akce: number; nam: number; itemName?: string; ts: number } | null;
  lastExpiredQuest?: { title: string; giverName: string; penaltySummary: string; ts: number } | null;
  logs: LogEntry[];

  // Settings & Trade Ledger
  knownMarketPrices?: Record<
    string,
    { nodeName: string; day: number; prices: Partial<Record<TradeGoodId, number>> }
  >;
  marketDemand?: Record<
    string,
    { day: number; azik?: number; kereste?: number; demir?: number }
  >;
  completedTradeContracts?: Record<string, number>;
  tutorialDismissed?: boolean;
  tutorialStep?: number;
  muted: boolean;
  musicMuted?: boolean;
  sfxMuted?: boolean;
  pipMode: boolean;
}
