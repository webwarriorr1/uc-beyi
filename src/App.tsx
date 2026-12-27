import React, { useEffect, useMemo, useState } from 'react';
import {
  advanceMarchToFieldPos,
  assignNodeGovernor,
  buildKostantiniyeSiegePrep,
  buyConsumable,
  buyEquipment,
  buySupply,
  buyTradeGood,
  claimQuestReward,
  completeFatihFinale,
  completeUcBeyiFinale,
  computeQuickSquadPower,
  conveneObaDivan,
  createInitialState,
  enterSettlement,
  equipItem,
  estimateEnemyCount,
  forgeUpgradeEquipped,
  fulfillTradeContract,
  getCargoWeightAndCap,
  getDailyActionUsage,
  getDailyPassiveIncome,
  getDailyUpkeep,
  getDirlikEffects,
  getDistanceTravelDetails,
  getEffectiveNodeStrength,
  getKostantiniyeSiegeStatus,
  getNodeGarrisonDefensePower,
  getPromotableSoldiersCount,
  getRegionTravelDetails,
  getRegionUnlockRank,
  getSquadCap,
  getTacticalGuidance,
  getTravelDetails,
  isFeatureUnlocked,
  isRegionUnlocked,
  launchPlayerCaravan,
  leaveSettlement,
  performCampAction,
  postponePendingDivan,
  promoteSoldier,
  recruitCompanion,
  recruitSoldier,
  resolveBattleOutcome,
  resolveDialogueChoice,
  resolveRaidByGarrison,
  resolveSkirmishOutcome,
  resolveTournamentResult,
  restInStronghold,
  sellInventoryItem,
  sellTradeGood,
  spawnRegionWarbands,
  stationSoldierInNode,
  tavernFeast,
  travelToNode,
  travelToRegion,
  tribeDiplomacyAction,
  unequipSlot,
  upgradeBuilding,
  upgradeNodeGarrison,
  useConsumable,
  withdrawSoldierFromNode,
} from './engine/gameLogic';
import {
  deleteSlot,
  getLastUsedSlotId,
  listSaveSlots,
  loadFromSlot,
  SaveSlotId,
  SaveSlotSummary,
  saveToSlot,
} from './engine/saveManager';
import {
  buildCompanionRecruitDialogue,
  buildRoamingWarbandParley,
  buildSettlementNpcDialogue,
  rollRoadEvent,
} from './data/events';
import {
  BUILDINGS,
  COMPANIONS,
  CONSUMABLES,
  DAYS_PER_SEASON,
  DIFFICULTY_DEFS,
  GARRISON_SPECS,
  getRankDef,
  RANKS,
  REGIONS,
  SEASON_INFO,
  TIME_INFO,
  TRADE_GOODS,
  WAR_TACTICS,
  WEATHER_INFO,
} from './data/worldData';
import { sound } from './engine/sound';
import { checkForFreshBuild, forceFreshReload } from './version';
import { ActionVignetteModal, ActiveVignette } from './components/ActionVignetteModal';
import {
  BuildingId,
  CompanionId,
  DialogueChoice,
  DifficultyId,
  EquipmentItem,
  GameState,
  MapNode,
  RegionId,
  RoamingEntity,
  SoldierRole,
  TradeGoodId,
  TribeId,
} from './types/game';
import { ActiveMarch, WorldCanvas } from './components/WorldCanvas';
import { BattleArena } from './components/BattleArena';
import { ArenaDuelModal } from './components/ArenaDuelModal';
import { InteriorAction, WalkableScene } from './components/WalkableScene';
import { InGameMenuModal, MainMenuScreen } from './components/SaveMenuScreens';
import { OnboardingGuide } from './components/OnboardingGuide';
import { AchievementDef, evaluateNewAchievements } from './data/achievements';
import { User } from '@supabase/supabase-js';
import {
  deleteCloudSlot,
  getCloudSession,
  onCloudAuthChange,
  syncAllSlotsWithCloud,
  uploadSlotToCloud,
} from './engine/cloudSave';
import {
  AkceIcon,
  AnvilIcon,
  AzikIcon,
  BannerIcon,
  DirlikIcon,
  FortressIcon,
  SwordIcon,
  YurtIcon,
} from './components/MedievalIcons';
import {
  BattleResultModal,
  CharacterSheet,
  DialogueModal,
  DiplomacySheet,
  DivanDecisionModal,
  DivanHallSheet,
  FatihFinaleModal,
  InventorySheet,
  KostantiniyeSiegePrepModal,
  MarketSheet,
  ObaSheet,
  QuestSheet,
  RankUpModal,
  RecruitSheet,
  SmithySheet,
  SquadSheet,
  StatInfoModal,
  StrongholdManageSheet,
  UcBeyiFinaleModal,
} from './components/GamePanels';
import {
  Backpack,
  Compass,
  Crown,
  DoorOpen,
  Flame,
  Globe2,
  Handshake,
  Map as MapIcon,
  Menu,
  PictureInPicture2,
  ScrollText,
  Shield,
  Swords,
  Target,
  Tent,
  Trees,
  Volume2,
  VolumeX,
} from 'lucide-react';

type ActiveSheet = null | 'oba' | 'divan_hall' | 'smithy' | 'squad' | 'character' | 'inventory' | 'market' | 'recruit' | 'diplomacy' | 'quests' | 'camp' | 'climate' | 'menu' | 'arena' | 'stronghold' | 'siege_prep';

const TIME_LABELS: Record<GameState['timeOfDay'], string> = {
  sabah: 'Sabah',
  ogle: 'Gündüz',
  aksam: 'Akşam',
  gece: 'Gece',
};

export function App() {
  const [inMenu, setInMenu] = useState(true);
  const [activeSlot, setActiveSlot] = useState<SaveSlotId>(() => getLastUsedSlotId() || 1);
  const [slots, setSlots] = useState<Record<SaveSlotId, SaveSlotSummary | null>>(() => listSaveSlots());
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const cloudUserRef = React.useRef<User | null>(null);
  const cloudUploadTimerRef = React.useRef<number | null>(null);
  const lastCloudSyncedUidRef = React.useRef<string | null>(null);
  cloudUserRef.current = cloudUser;

  const [state, setState] = useState<GameState>(() => createInitialState());
  const [mapView, setMapView] = useState<'region' | 'anatolia'>('region');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedRoaming, setSelectedRoaming] = useState<{
    entity: RoamingEntity;
    normX: number;
    normY: number;
  } | null>(null);
  const [sheet, setSheet] = useState<ActiveSheet>(null);
  const [raidBarCollapsed, setRaidBarCollapsed] = useState(false);
  const [divanBarCollapsed, setDivanBarCollapsed] = useState(false);
  const [objectiveCollapsed, setObjectiveCollapsed] = useState(false);
  const [strongholdNodeId, setStrongholdNodeId] = useState<string | null>(null);
  const [buildBanner, setBuildBanner] = useState<{ id: number; name: string; title: string; level: number } | null>(null);
  const [statInfoKey, setStatInfoKey] = useState<'akce' | 'azik' | 'guc' | 'dirlik' | null>(null);
  const [characterInitialTab, setCharacterInitialTab] = useState<'overview' | 'relations' | 'lands' | 'chronicle' | 'glossary'>('overview');
  const [achievementBanner, setAchievementBanner] = useState<{ id: number; ach: AchievementDef; extraCount: number } | null>(null);
  const [questInitialTab, setQuestInitialTab] = useState<'main' | 'npc' | 'done' | 'log'>('main');
  const [squadInitialTab, setSquadInitialTab] = useState<'troops' | 'companions' | 'ascension'>('troops');
  const [marketInitialTab, setMarketInitialTab] = useState<'trade' | 'gear' | 'sell'>('trade');
  const [activeMarch, setActiveMarch] = useState<ActiveMarch | null>(null);
  const marchTimerRef = React.useRef<number | null>(null);
  const clearMarchTimer = () => {
    if (marchTimerRef.current !== null) {
      clearTimeout(marchTimerRef.current);
      marchTimerRef.current = null;
    }
  };
  const [promoBanner, setPromoBanner] = useState<{ id: number; count: number } | null>(null);
  const prevPromoCountRef = React.useRef<number | null>(null);
  const pendingMarchRef = React.useRef<{
    march: ActiveMarch;
    remainingMs: number;
    finishFn: () => void;
  } | null>(null);
  const [transitionBanner, setTransitionBanner] = useState<{ title: string; sub: string } | null>(null);
  const [activeVignette, setActiveVignette] = useState<ActiveVignette | null>(null);
  const [questBanner, setQuestBanner] = useState<{
    id: number;
    kind: 'accepted' | 'completed' | 'failed';
    category: 'main' | 'npc';
    title: string;
    sub: string;
  } | null>(null);
  const [questDockPulse, setQuestDockPulse] = useState(false);
  const [resPulse, setResPulse] = useState<{ akce?: 'up' | 'down'; azik?: 'up' | 'down'; power?: 'up' | 'down'; moral?: 'up' | 'down' }>({});
  const prevResRef = React.useRef({ akce: 75, azik: 18, power: 0, moral: 80 });
  const prevQuestSnapRef = React.useRef<Record<string, { accepted: boolean; completed: boolean }> | null>(null);
  const questTimerRef = React.useRef<number | null>(null);

  const showQuestBanner = (
    kind: 'accepted' | 'completed' | 'failed',
    title: string,
    sub: string,
    category: 'main' | 'npc' = 'main'
  ) => {
    const id = Date.now() + Math.random();
    setQuestBanner({ id, kind, category, title, sub });
    setQuestDockPulse(true);
    if (questTimerRef.current !== null) clearTimeout(questTimerRef.current);
    questTimerRef.current = window.setTimeout(() => {
      setQuestBanner((cur) => (cur?.id === id ? null : cur));
    }, kind === 'failed' ? 5200 : kind === 'completed' ? 4200 : 3400);
    window.setTimeout(() => setQuestDockPulse(false), 2200);
  };

  const runTransition = (title: string, sub: string, action: () => void, durationMs = 620) => {
    setTransitionBanner({ title, sub });
    setTimeout(() => {
      action();
    }, Math.round(durationMs * 0.45));
    setTimeout(() => {
      setTransitionBanner(null);
    }, durationMs);
  };

  const stateRef = React.useRef(state);
  const inMenuRef = React.useRef(inMenu);
  const slotRef = React.useRef(activeSlot);
  const livePlayerPosRef = React.useRef<{ x: number; y: number }>({ x: 0.48, y: 0.78 });
  stateRef.current = state;
  inMenuRef.current = inMenu;
  slotRef.current = activeSlot;

  const flashSaveToast = (msg: string, durationMs = 2300) => {
    setSaveToast(msg);
    setTimeout(() => {
      setSaveToast((cur) => (cur === msg ? null : cur));
    }, durationMs);
  };

  const persistSlot = (slotId: SaveSlotId, targetState: GameState, autoSaved: boolean, showToast = false) => {
    const summary = saveToSlot(slotId, targetState, autoSaved);
    setSlots(listSaveSlots());
    if (showToast) {
      flashSaveToast(
        autoSaved
          ? `💾 Otomatik kaydedildi (Yuva ${slotId})`
          : cloudUserRef.current
            ? `☁️ Yuva ${slotId} yerel ve buluta kaydedildi`
            : `✓ Yuva ${slotId}’e kaydedildi`
      );
    }
    // Non-blocking background cloud upload when signed in (instant on manual save, debounced 4s on auto-save)
    if (cloudUserRef.current && summary) {
      if (cloudUploadTimerRef.current !== null) {
        window.clearTimeout(cloudUploadTimerRef.current);
        cloudUploadTimerRef.current = null;
      }
      if (!autoSaved) {
        void uploadSlotToCloud(slotId, targetState, summary);
      } else {
        const snapState = targetState;
        const snapSummary = summary;
        cloudUploadTimerRef.current = window.setTimeout(() => {
          cloudUploadTimerRef.current = null;
          if (cloudUserRef.current) {
            void uploadSlotToCloud(slotId, snapState, snapSummary);
          }
        }, 4000);
      }
    }
  };

  // Optional Supabase Cloud Session watcher + automatic sync on sign-in
  useEffect(() => {
    let active = true;
    const syncForUser = async (u: User | null) => {
      if (!active) return;
      setCloudUser(u);
      if (!u) {
        lastCloudSyncedUidRef.current = null;
        return;
      }
      if (lastCloudSyncedUidRef.current === u.id) return;
      lastCloudSyncedUidRef.current = u.id;
      setCloudSyncing(true);
      const res = await syncAllSlotsWithCloud();
      if (!active) return;
      setCloudSyncing(false);
      if (res.ok) {
        setSlots(res.slots);
        if (res.downloaded > 0 || res.uploaded > 0) {
          flashSaveToast(res.message, 3200);
        }
      }
    };

    getCloudSession().then((session) => {
      void syncForUser(session?.user || null);
    });
    const unsub = onCloudAuthChange((u) => {
      void syncForUser(u);
    });
    return () => {
      active = false;
      unsub();
      if (cloudUploadTimerRef.current !== null) {
        window.clearTimeout(cloudUploadTimerRef.current);
      }
    };
  }, []);

  // Keep sound muted (master / music / SFX) & live scene/environment soundtrack synced on EVERY transition!
  useEffect(() => {
    sound.muted = state.muted;
    sound.musicMuted = !!state.musicMuted;
    sound.sfxMuted = !!state.sfxMuted;

    // Hold scene music cleanly silent while BattleResultModal plays its Victory/Defeat fanfare!
    if (state.lastBattleResult && !state.activeBattleNodeId && !state.activeSkirmish) {
      sound.fadeOutMusic(0.35);
      return;
    }

    const activeInside = state.insideNodeId
      ? state.nodes.find((n) => n.id === state.insideNodeId) || null
      : null;

    let currentScene: 'menu' | 'map' | 'oba' | 'city' | 'battle' = 'map';
    let environmentKey = `region_${state.activeRegionId}`;

    if (inMenu || !state.started) {
      currentScene = 'menu';
      environmentKey = 'menu';
    } else if (state.activeBattleNodeId) {
      currentScene = 'battle';
      environmentKey = `battle_${state.activeBattleNodeId}`;
    } else if (state.activeSkirmish) {
      currentScene = 'battle';
      environmentKey = `skirmish_${state.activeSkirmish.id}`;
    } else if (sheet === 'arena') {
      currentScene = 'battle';
      environmentKey = `arena_${activeInside?.id || state.currentNodeId}`;
    } else if (sheet === 'divan_hall') {
      currentScene = 'oba';
      environmentKey = 'divan_otag';
    } else if (activeInside) {
      currentScene = activeInside.type === 'city' ? 'city' : 'oba';
      environmentKey = `inside_${activeInside.id}`;
    } else if (mapView === 'anatolia') {
      currentScene = 'map';
      environmentKey = 'anatolia';
    }

    sound.syncAmbience(state.weather || 'acik', !inMenu && state.started, currentScene, environmentKey);
  }, [
    state.muted,
    state.musicMuted,
    state.sfxMuted,
    state.weather,
    state.activeBattleNodeId,
    state.activeSkirmish,
    state.lastBattleResult,
    state.insideNodeId,
    state.activeRegionId,
    state.currentNodeId,
    state.nodes,
    sheet,
    mapView,
    inMenu,
    state.started,
  ]);

  // Continuous galloping horse hooves ONLY while moving (pauses cleanly when halted mid-road or SFX muted!)
  useEffect(() => {
    if (activeMarch && activeMarch.frozenProgress === undefined && !state.muted && !state.sfxMuted) {
      sound.startMarchLoop();
      return () => sound.stopMarchLoop();
    }
    sound.stopMarchLoop();
  }, [activeMarch, state.muted, state.sfxMuted]);

  // Resume a halted mid-journey march seamlessly once the 1300s Road Encounter (and any road ambush battle!) finishes!
  useEffect(() => {
    if (
      pendingMarchRef.current &&
      !state.activeDialogue &&
      !state.activeSkirmish &&
      !state.activeBattleNodeId &&
      !state.lastBattleResult
    ) {
      const pending = pendingMarchRef.current;
      pendingMarchRef.current = null;
      const resumedDuration = Math.max(900, pending.remainingMs);
      const halfStart = performance.now() - resumedDuration;
      setActiveMarch({
        ...pending.march,
        frozenProgress: undefined,
        startTime: halfStart,
        durationMs: resumedDuration * 2,
      });
      setTimeout(() => {
        setActiveMarch(null);
        pending.finishFn();
      }, resumedDuration);
    }
  }, [state.activeDialogue, state.activeSkirmish, state.activeBattleNodeId, state.lastBattleResult]);

  // Auto-save whenever day, battles, quests, buildings, or location meaningfully changes!
  useEffect(() => {
    if (inMenu || !state.started) return;
    persistSlot(activeSlot, state, true, false);
  }, [
    inMenu,
    activeSlot,
    state.started,
    state.day,
    state.currentNodeId,
    state.battlesWon,
    state.battlesLost,
    state.buildings,
    state.akce,
    state.soldiers.length,
  ]);

  // Periodic silent background auto-save every 30s + Silent auto-save on page hide / tab close!
  useEffect(() => {
    const interval = setInterval(() => {
      if (!inMenuRef.current && stateRef.current.started) {
        persistSlot(slotRef.current, stateRef.current, true, false);
      }
    }, 30000);

    const handleExitSave = () => {
      if (!inMenuRef.current && stateRef.current.started) {
        saveToSlot(slotRef.current, stateRef.current, true);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        handleExitSave();
      } else if (document.visibilityState === 'visible') {
        checkForFreshBuild().then((remoteVer) => {
          if (remoteVer && sessionStorage.getItem('ucbeyi_reloaded_ver') !== remoteVer) {
            handleExitSave();
            sessionStorage.setItem('ucbeyi_reloaded_ver', remoteVer);
            forceFreshReload(remoteVer);
          }
        });
      }
    };

    // Check once on startup to bypass iOS PWA 10-minute index.html cache automatically
    checkForFreshBuild().then((remoteVer) => {
      if (remoteVer && sessionStorage.getItem('ucbeyi_reloaded_ver') !== remoteVer) {
        sessionStorage.setItem('ucbeyi_reloaded_ver', remoteVer);
        forceFreshReload(remoteVer);
      }
    });

    window.addEventListener('beforeunload', handleExitSave);
    window.addEventListener('pagehide', handleExitSave);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', handleExitSave);
      window.removeEventListener('pagehide', handleExitSave);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const currentNode = useMemo(
    () => state.nodes.find((n) => n.id === state.currentNodeId) || state.nodes[0],
    [state.nodes, state.currentNodeId]
  );

  const insideNode = useMemo(
    () => (state.insideNodeId ? state.nodes.find((n) => n.id === state.insideNodeId) || null : null),
    [state.nodes, state.insideNodeId]
  );

  const selectedNode = useMemo(
    () => (selectedNodeId ? state.nodes.find((n) => n.id === selectedNodeId) || null : null),
    [state.nodes, selectedNodeId]
  );

  const activeSelectedRoaming = useMemo(() => {
    if (!selectedRoaming) return null;
    const live = (state.roamingEntities || []).find(
      (r) => r.id === selectedRoaming.entity.id && r.regionId === state.activeRegionId
    );
    return live ? { entity: live, normX: selectedRoaming.normX, normY: selectedRoaming.normY } : null;
  }, [selectedRoaming, state.roamingEntities, state.activeRegionId]);

  const activeRegion = REGIONS.find((r) => r.id === state.activeRegionId) || REGIONS[0];
  const inOpenField = !!(state.playerMapPos && state.playerMapPos.regionId === state.activeRegionId);
  const playerOrigin = inOpenField
    ? { x: state.playerMapPos!.x, y: state.playerMapPos!.y }
    : { x: currentNode.x, y: currentNode.y };
  const guidance = getTacticalGuidance(state);
  const rankDef = RANKS.find((r) => r.id === state.rank) || RANKS[0];
  const seasonDef = SEASON_INFO[state.season];
  const weatherDef = WEATHER_INFO[state.weather || 'acik'];
  const timeDef = TIME_INFO[state.timeOfDay || 'ogle'];
  const travelMeta = getTravelDetails(state);
  const selectedTravelMeta = selectedNode
    ? getDistanceTravelDetails(state, Math.hypot(selectedNode.x - playerOrigin.x, selectedNode.y - playerOrigin.y))
    : travelMeta;
  const dayInSeason = ((state.day - 1) % DAYS_PER_SEASON) + 1;
  const squadPower = computeQuickSquadPower(state);
  const promotableCount = getPromotableSoldiersCount(state);
  const readyQuestsCount = state.quests.filter((q) => q.accepted && q.completed && !q.claimed).length;
  const upkeep = getDailyUpkeep(state);
  const income = getDailyPassiveIncome(state);

  const playerMapSpeedMult = useMemo(() => {
    const mounted = rankDef.mapMounted || !!state.equipped.mount;
    const base = mounted ? 1.24 : 0.94;
    const ahir = state.buildings.ahir >= 2 ? 1.12 : 1.0;
    const kaya = state.companions?.includes('kaya') ? 1.18 : 1.0;
    const weather = weatherDef.marchSpeedMult;
    return Math.max(0.68, Math.min(1.75, base * ahir * kaya * weather));
  }, [rankDef.mapMounted, state.equipped.mount, state.buildings.ahir, state.companions, weatherDef.marchSpeedMult]);

  // Notify player cleanly whenever one or more soldiers become ready to promote!
  useEffect(() => {
    if (inMenu || !state.started) {
      prevPromoCountRef.current = null;
      return;
    }
    const prev = prevPromoCountRef.current;
    prevPromoCountRef.current = promotableCount;
    if (prev !== null && promotableCount > prev && !state.activeBattleNodeId && !state.activeSkirmish) {
      sound.playQuestAccept();
      const id = Date.now();
      setPromoBanner({ id, count: promotableCount });
      window.setTimeout(() => {
        setPromoBanner((cur) => (cur?.id === id ? null : cur));
      }, 4200);
    }
  }, [promotableCount, inMenu, state.started, state.activeBattleNodeId, state.activeSkirmish]);

  const activeBattleNode = state.activeBattleNodeId
    ? state.nodes.find((n) => n.id === state.activeBattleNodeId) || null
    : null;

  const applyRoadEventHistory = (
    s: GameState,
    roadEvt: NonNullable<ReturnType<typeof rollRoadEvent>>
  ): GameState => {
    const tplId = roadEvt.eventTemplateId;
    const prevRecent = s.recentRoadEventIds || [];
    const nextRecent = tplId
      ? [...prevRecent.filter((id) => id !== tplId), tplId].slice(-9)
      : prevRecent;
    const prevUnique = s.seenUniqueRoadEventIds || [];
    const nextUnique =
      tplId && roadEvt.isUniqueEvent && !prevUnique.includes(tplId)
        ? [...prevUnique, tplId]
        : prevUnique;
    return {
      ...s,
      activeDialogue: roadEvt,
      recentRoadEventIds: nextRecent,
      seenUniqueRoadEventIds: nextUnique,
      lastRoadEventDay: s.day,
    };
  };

  const handleSelectRegion = (regionId: RegionId) => {
    if (activeMarch) return;
    const toReg = REGIONS.find((r) => r.id === regionId);
    if (!toReg) return;
    if (!isRegionUnlocked(state, regionId)) {
      const reqRankDef = getRankDef(getRegionUnlockRank(regionId));
      sound.playAlert();
      flashSaveToast(
        `🔒 ${toReg.name} bölgesi ${reqRankDef.tier}. Rütbe (${reqRankDef.title}) olunca açılır!`,
        3200
      );
      return;
    }
    if (regionId === state.activeRegionId) {
      sound.playClick();
      setSelectedNodeId(null);
      setSelectedRoaming(null);
      setMapView('region');
      return;
    }
    const fromReg = REGIONS.find((r) => r.id === state.activeRegionId) || REGIONS[0];

    setSelectedNodeId(null);
    setSelectedRoaming(null);
    const regTravel = getRegionTravelDetails(state, state.activeRegionId, regionId);
    const durationMs = regTravel.durationMs;
    const marchObj: ActiveMarch = {
      fromX: fromReg.x,
      fromY: fromReg.y,
      toX: toReg.x,
      toY: toReg.y,
      targetName: toReg.name,
      startTime: performance.now(),
      durationMs,
      subLabel: regTravel.label,
    };
    setActiveMarch(marchObj);

    // Long cross-Anatolia expeditions ALWAYS trigger an authentic 1300s mid-road encounter at 50%!
    const halfMs = Math.round(durationMs * 0.5);
    setTimeout(() => {
      const roadEvt = rollRoadEvent(stateRef.current, true);
      if (roadEvt) {
        sound.playAlert();
        setActiveMarch({ ...marchObj, frozenProgress: 0.5 });
        pendingMarchRef.current = {
          march: marchObj,
          remainingMs: durationMs - halfMs,
          finishFn: () => {
            setState((s) => travelToRegion(s, regionId));
            setMapView('region');
          },
        };
        setState((s) => applyRoadEventHistory(s, roadEvt));
      } else {
        setTimeout(() => {
          setActiveMarch(null);
          setState((s) => travelToRegion(s, regionId));
          setMapView('region');
        }, durationMs - halfMs);
      }
    }, halfMs);
  };

  const handleSelectNode = (node: MapNode) => {
    if (activeMarch) return;
    sound.playClick();
    setSelectedRoaming(null);
    setSelectedNodeId(node.id);
  };

  const handleTravel = (targetId: string) => {
    if (activeMarch) return;
    const target = state.nodes.find((n) => n.id === targetId);
    if (!target) return;

    setSelectedNodeId(null);
    setSelectedRoaming(null);
    const distNorm = Math.hypot(target.x - playerOrigin.x, target.y - playerOrigin.y);
    const distTravel = getDistanceTravelDetails(state, distNorm);
    const durationMs = Math.max(1150, distTravel.durationMs);
    const marchObj: ActiveMarch = {
      fromX: playerOrigin.x,
      fromY: playerOrigin.y,
      toX: target.x,
      toY: target.y,
      targetName: target.name,
      startTime: performance.now(),
      durationMs,
      subLabel: distTravel.label,
      speedMult: playerMapSpeedMult,
    };
    setActiveMarch(marchObj);

    clearMarchTimer();
    const shouldCheckRoad = target.controlledBy !== 'enemy';
    const halfMs = Math.round(durationMs * 0.52);

    if (shouldCheckRoad) {
      marchTimerRef.current = window.setTimeout(() => {
        const roadEvt = rollRoadEvent(stateRef.current, false);
        if (roadEvt) {
          sound.playAlert();
          setActiveMarch({ ...marchObj, frozenProgress: 0.52 });
          pendingMarchRef.current = {
            march: marchObj,
            remainingMs: durationMs - halfMs,
            finishFn: () => setState((s) => travelToNode(s, targetId)),
          };
          setState((s) => applyRoadEventHistory(s, roadEvt));
        } else {
          marchTimerRef.current = window.setTimeout(() => {
            marchTimerRef.current = null;
            setActiveMarch(null);
            setState((s) => travelToNode(s, targetId));
          }, durationMs - halfMs);
        }
      }, halfMs);
    } else {
      marchTimerRef.current = window.setTimeout(() => {
        marchTimerRef.current = null;
        setActiveMarch(null);
        setState((s) => travelToNode(s, targetId));
      }, durationMs);
    }
  };

  const handleEnterNode = (nodeId: string) => {
    sound.playGate();
    setSelectedNodeId(null);
    setSelectedRoaming(null);
    const target = state.nodes.find((n) => n.id === nodeId);
    runTransition(
      target?.name || 'Yerleşim',
      target?.type === 'city' ? 'Şehir kapılarından içeri giriliyor...' : 'Obaya giriliyor...',
      () => setState((s) => enterSettlement(s, nodeId)),
      540
    );
  };

  const handleInteriorAction = (action: InteriorAction) => {
    if (!insideNode) return;
    if (action === 'open_oba') setSheet('oba');
    else if (action === 'open_divan_hall') setSheet('divan_hall');
    else if (action === 'open_smithy') setSheet('smithy');
    else if (action === 'open_market') {
      setMarketInitialTab('trade');
      setSheet('market');
    } else if (action === 'open_recruit') {
      setSheet('recruit');
    } else if (action === 'open_camp') setSheet('camp');
    else if (action === 'open_arena') {
      const readyDay = state.tournamentCooldowns?.[insideNode.id] || 0;
      if (readyDay > state.day) {
        const waitDays = readyDay - state.day;
        sound.playClick();
        flashSaveToast(
          `⏳ ${insideNode.name} meydanında yeni turnuva için ${waitDays} oyun günü bekle!`,
          2800
        );
      } else {
        sound.playHorn();
        setSheet('arena');
      }
    } else if (action === 'open_diplomacy') setSheet('diplomacy');
    else if (action === 'open_squad') setSheet('squad');
    else if (action === 'talk_lord') {
      setState((s) => ({ ...s, activeDialogue: buildSettlementNpcDialogue(s, insideNode, 'lord') }));
    } else if (action === 'talk_bilge') {
      setState((s) => ({ ...s, activeDialogue: buildSettlementNpcDialogue(s, insideNode, 'bilge') }));
    } else if (action === 'talk_turgut') {
      setState((s) => ({ ...s, activeDialogue: buildSettlementNpcDialogue(s, insideNode, 'turgut') }));
    } else if (action === 'talk_crier') {
      setState((s) => ({ ...s, activeDialogue: buildSettlementNpcDialogue(s, insideNode, 'crier') }));
    } else if (action === 'talk_companion') {
      const owned = state.companions || ['turgut'];
      const compId = (Object.keys(COMPANIONS) as CompanionId[]).find(
        (cid) => !owned.includes(cid) && COMPANIONS[cid].recruitNodeId === insideNode.id
      );
      if (compId) {
        setState((s) => ({ ...s, activeDialogue: buildCompanionRecruitDialogue(s, compId) }));
      }
    }
  };

  const openRoamingEncounter = (entity: RoamingEntity, intercepted = false) => {
    if (entity.kind === 'caravan' && entity.faction === 'enemy') {
      sound.playHorn();
      setState((s) => {
        const myPow = computeQuickSquadPower(s);
        const goodId: TradeGoodId = entity.cargoGoodId || 'demir_kulce';
        const goodDef = TRADE_GOODS[goodId];
        const supplyNode = entity.supplyTargetNodeId
          ? s.nodes.find((n) => n.id === entity.supplyTargetNodeId && n.controlledBy === 'enemy')
          : null;
        const rewardAkce = Math.round(52 + Math.pow(Math.max(15, entity.power), 0.7) * 2.5);
        const rewardNam = Math.round(10 + Math.pow(Math.max(15, entity.power), 0.58) * 0.85);
        const activePlayerCnt = Math.max(
          1,
          s.soldiers.filter((sol) => !sol.isNonCombatant && (sol.isHero || sol.woundedDays === 0)).length
        );
        const enemyCount = estimateEnemyCount(entity.power, myPow, activePlayerCnt, false);
        const caravanSkirmish = {
          id: `sk_ecar_${entity.id}`,
          name: entity.name,
          leaderName: 'Düşman Kervan Muhafızı',
          terrain: 'bozkir' as const,
          enemyPower: entity.power,
          enemyCount,
          rewardAkce,
          rewardNam,
          roamingId: entity.id,
          isEnemyCaravan: true,
          supplyDisruptNodeId: supplyNode?.id,
          cargoGoodId: goodId,
        };
        const powerRatio = myPow / Math.max(1, entity.power);
        const surrenderChance = Math.max(0.18, Math.min(0.84, (powerRatio - 0.85) * 0.52));

        const choices: DialogueChoice[] = [
          {
            id: 'ambush_enemy_caravan',
            label: `⚔️ Kervana Pusu Kur & Yağmala! (Güç ${entity.power})`,
            hint: `~${rewardAkce}🪙, +2-3 ${goodDef.name}, +8🍞${supplyNode ? `, ${supplyNode.name} -%12 güç!` : ''}`,
            tone: 'bold',
            action: 'start_skirmish',
            skirmish: caravanSkirmish,
          },
        ];

        if (powerRatio >= 1.15) {
          choices.push({
            id: 'surrender_enemy_caravan',
            label: `🏳️ Muhafızlara Teslim Olma Teklifi Et (%${Math.round(surrenderChance * 100)})`,
            hint: `Kabul ederlerse savaşmadan yükü ve +${Math.round(rewardAkce * 0.75)}🪙 alırsın`,
            tone: 'diplomatic',
            action: 'offer_surrender',
            surrenderChance,
            surrenderReward: {
              akce: Math.round(rewardAkce * 0.75),
              nam: Math.round(rewardNam * 0.75),
              removeRoamingId: entity.id,
            },
            skirmish: caravanSkirmish,
          });
        }

        choices.push({
          id: 'leave_enemy_caravan',
          label: 'Gözetle ve Geç',
          tone: 'neutral',
          action: 'close',
        });

        const activePlayerCount = s.soldiers.filter(
          (sol) => !sol.isNonCombatant && (sol.isHero || sol.woundedDays === 0)
        ).length;

        return {
          ...s,
          activeDialogue: {
            id: `roam_ecar_${entity.id}`,
            title: `🏴 ${entity.name}`,
            speakerName: 'Düşman Kervan Muhafızı',
            speakerRole: supplyNode ? `${supplyNode.name} İkmal Kolu` : 'Düşman İkmal Kervanı',
            portrait: 'komutan',
            eventVisual: 'caravan',
            parleyComparison: {
              playerCount: activePlayerCount,
              playerPower: myPow,
              enemyCount,
              enemyPower: entity.power,
              enemyLabel: 'KERVAN MUHAFIZLARI',
            },
            text: `"Yoldan çekilin Türkmenler! ${entity.name}${supplyNode ? ` ${supplyNode.name} garnizonuna` : ' sınır kalelerine'} cephane, erzak ve ${goodDef.name} taşıyor. Bu konvoya yaklaşanın başı gider!"\n\n💡 Düşman kervanını vurmak Nam kaybettirmez; ganimet kazandırır${supplyNode ? ` ve ${supplyNode.name} savunmasını -%12 zayıflatır` : ''}!`,
            choices,
          },
        };
      });
    } else if (entity.kind === 'caravan') {
      sound.playClick();
      setState((s) => {
        const goodId: TradeGoodId = entity.cargoGoodId || 'baharat';
        const goodDef = TRADE_GOODS[goodId];
        const bargainUnit = Math.max(12, Math.round(goodDef.basePrice * 0.7));
        const bargainTotal = bargainUnit * 2;
        const cap = getCargoWeightAndCap(s);
        const canBuyBargain = s.akce >= bargainTotal && cap.used + 4 <= cap.cap;

        let carriedQty = 0;
        let sellEstimate = 0;
        (Object.keys(s.cargo) as TradeGoodId[]).forEach((gid) => {
          const q = s.cargo[gid] || 0;
          if (q > 0) {
            carriedQty += q;
            sellEstimate += q * Math.round(TRADE_GOODS[gid].basePrice * 1.2);
          }
        });

        const choices: DialogueChoice[] = [
          {
            id: 'escort_roam',
            label: '🛡️ Kervana Eşlik Et (-2 Azık)',
            hint: '+55 Akçe, +12 Nam, +5 Dirlik, +1 Şifa Merhemi',
            tone: 'diplomatic',
            disabled: s.azik < 2,
            action: 'event_effect',
            effect: {
              azik: -2,
              akce: 55,
              nam: 12,
              moral: 5,
              giveConsumableId: 'merhem',
              removeRoamingId: entity.id,
              logText: `${entity.name} güvenceye alındı (+55 Akçe, +1 Şifa Merhemi)!`,
            },
          },
          {
            id: 'bargain_roam',
            label: `📦 Kelepir Al: 2x ${goodDef.name} (${bargainTotal}🪙)`,
            hint: `Pazar fiyatının %30 altı (${bargainUnit}🪙/adet) • Şehirlerde yüksek kârla sat!`,
            tone: 'quest',
            disabled: !canBuyBargain,
            action: 'event_effect',
            effect: {
              akce: -bargainTotal,
              giveCargo: { id: goodId, qty: 2 },
              removeRoamingId: entity.id,
              logText: `${entity.name} tüccarından ucuza 2 ${goodDef.name} aldın (-${bargainTotal} Akçe).`,
            },
          },
        ];

        if (carriedQty > 0) {
          choices.push({
            id: 'sell_cargo_roam',
            label: `💰 Yükünü Kervana Sat (+${sellEstimate}🪙)`,
            hint: `${carriedQty} parça ticaret malını yolda +%20 kârla nakde çevir!`,
            tone: 'diplomatic',
            action: 'event_effect',
            effect: {
              sellAllCargoBonusPct: 20,
              removeRoamingId: entity.id,
              logText: `${entity.name} kervanına ${carriedQty} yük satıldı (+${sellEstimate} Akçe, +4 Nam)!`,
            },
          });
        }

        choices.push(
          {
            id: 'raid_roam',
            label: '🔥 Kervanı Yağmala!',
            hint: `+95🪙, +6🍞, +2 ${goodDef.name}, +1 Sandık ama -18 Nam, -10 Dirlik`,
            tone: 'danger',
            action: 'event_effect',
            effect: {
              akce: 95,
              azik: 6,
              nam: -18,
              moral: -10,
              giveCargo: { id: goodId, qty: 2 },
              giveConsumableId: 'sandik',
              removeRoamingId: entity.id,
              logText: `${entity.name} yağmalandı (+95 Akçe, +2 ${goodDef.name}, +1 Sandık, -18 Nam).`,
            },
          },
          { id: 'leave_roam', label: 'Yolun açık olsun', action: 'close' }
        );

        return {
          ...s,
          activeDialogue: {
            id: `roam_car_${entity.id}`,
            title: `🐪 ${entity.name}`,
            speakerName: 'Kervanbaşı',
            speakerRole: 'Gezgin Anadolu Tüccarı',
            portrait: 'elci',
            eventVisual: 'caravan',
            text: `"Selam olsun Beyim! ${entity.name} ile şehirler arasında ${goodDef.name} taşıyoruz. Bize eşlik edersen kesemiz açık; dilersen yol üstünde ucuza mal alabilir ya da heybendeki yükleri kârlı fiyata satabilirsin."`,
            choices,
          },
        };
      });
    } else if (entity.faction === 'ally') {
      sound.playQuestAccept();
      setState((s) => ({
        ...s,
        activeDialogue: {
          id: `roam_ally_${entity.id}_${s.day}`,
          title: `🛡️ ${entity.name}`,
          speakerName: entity.tribeId ? `${s.tribes[entity.tribeId]?.name} Kolbaşısı` : 'Sancak Devriyesi Komutanı',
          speakerRole: 'Dost Sınır Devriyesi',
          portrait: 'komutan',
          eventVisual: 'envoy',
          text: `"Selam olsun ${s.playerName}! ${entity.name} olarak yolları eşkıyalardan temizliyoruz (Güç: ${entity.power}). Birliğin için biraz azık paylaşalım mı, yoksa ortak moral nidasıyla yola devam mı edelim?"`,
          choices: [
            {
              id: 'ally_patrol_morale',
              label: '🔥 Omuz Omuza Selamlaş & Dinçleş',
              hint: '+6 Dirlik • Tüm askerlere +12 Can',
              tone: 'diplomatic',
              action: 'event_effect',
              effect: {
                moral: 6,
                partialHeal: 12,
                logText: `${entity.name} ile selamlaştın — birlik moral buldu (+6 Dirlik, +12 Can)!`,
              },
            },
            {
              id: 'ally_patrol_food',
              label: '🍞 Yol Erzağı Paylaş',
              hint: '+4 Azık, +3 Dirlik',
              tone: 'quest',
              action: 'event_effect',
              effect: {
                azik: 4,
                moral: 3,
                logText: `${entity.name} yol erzağından pay verdi (+4 Azık, +3 Dirlik)!`,
              },
            },
            {
              id: 'ally_patrol_bye',
              label: 'Nöbetiniz mübarek olsun, yola devam!',
              action: 'close',
            },
          ],
        },
      }));
    } else {
      if (intercepted) sound.playAlert();
      else sound.playHorn();
      setState((s) => ({
        ...s,
        activeDialogue: buildRoamingWarbandParley(s, entity, intercepted),
      }));
    }
  };

  /** Clicking a roaming unit opens a confirmation popover ("Buraya Yönel") instead of marching immediately! */
  const handleTapRoaming = (entity: RoamingEntity, normX: number, normY: number) => {
    if (activeMarch) return;
    sound.playClick();
    setSelectedNodeId(null);
    setSelectedRoaming({ entity, normX, normY });
  };

  /** Confirmed march toward the selected roaming unit! */
  const handleConfirmRoamingMarch = () => {
    if (activeMarch || !activeSelectedRoaming) return;
    const { entity, normX, normY } = activeSelectedRoaming;
    sound.playHorn();
    setSelectedRoaming(null);
    const dist = Math.hypot(normX - playerOrigin.x, normY - playerOrigin.y);
    const estTravel = getDistanceTravelDetails(state, dist);
    const estMs = Math.max(1200, Math.round((dist / (0.18 * playerMapSpeedMult)) * 1000));
    const actionLabel =
      entity.faction === 'ally'
        ? 'Dost birliğe yaklaşılıyor'
        : entity.kind === 'caravan'
          ? entity.faction === 'enemy'
            ? 'İkmal kervanına baskın'
            : 'Kervana yaklaşılıyor'
          : 'Takip ediliyor';
    setActiveMarch({
      fromX: playerOrigin.x,
      fromY: playerOrigin.y,
      toX: normX,
      toY: normY,
      targetName: entity.name,
      startTime: performance.now(),
      durationMs: estMs,
      subLabel: `${estTravel.label} • ${actionLabel}`,
      targetEntityId: entity.id,
      speedMult: playerMapSpeedMult,
    });
  };

  const handleReachRoaming = (
    entity: RoamingEntity,
    endX: number,
    endY: number,
    startX: number,
    startY: number
  ) => {
    setActiveMarch(null);
    const distNorm = Math.hypot(endX - startX, endY - startY);
    let advancedLabel = '';
    let advancedPhases = 0;
    setState((s) => {
      const res = advanceMarchToFieldPos(s, endX, endY, distNorm, entity.name);
      advancedLabel = res.label;
      advancedPhases = res.phases;
      return res.state;
    });
    if (advancedPhases >= 2 && advancedLabel) {
      flashSaveToast(`⏳ Sefer ${advancedLabel} sürdü`, 2200);
    }
    openRoamingEncounter(entity, false);
  };

  const handleInterceptedByEnemy = (
    entity: RoamingEntity,
    endX: number,
    endY: number,
    startX: number,
    startY: number
  ) => {
    clearMarchTimer();
    pendingMarchRef.current = null;
    setActiveMarch(null);
    setSelectedRoaming(null);
    const distNorm = Math.hypot(endX - startX, endY - startY);
    setState((s) => advanceMarchToFieldPos(s, endX, endY, distNorm, entity.name).state);
    openRoamingEncounter(entity, true);
  };

  const handlePursuitLost = (
    entityName: string,
    stopX: number,
    stopY: number,
    startX: number,
    startY: number
  ) => {
    setActiveMarch(null);
    const distNorm = Math.hypot(stopX - startX, stopY - startY);
    setState((s) => advanceMarchToFieldPos(s, stopX, stopY, distNorm, entityName).state);
    flashSaveToast(`💨 ${entityName} izini kaybettirdi!`, 2400);
  };

  const handleCampAction = (action: 'rest' | 'hunt' | 'train') => {
    const usage = getDailyActionUsage(state);
    if (action === 'hunt' && usage.hunt >= usage.maxHunt) {
      sound.playClick();
      flashSaveToast('🏹 Bugünkü av & odun hakkını kullandın — yarın tekrar avlanabilirsin!', 2400);
      return;
    }
    if (action === 'train' && usage.train >= usage.maxTrain) {
      sound.playClick();
      flashSaveToast('⚔️ Bugünkü talim hakkını kullandın — yarın tekrar talim yapabilirsin!', 2400);
      return;
    }
    setSheet(null);
    if (action === 'hunt') {
      setActiveVignette({
        kind: 'hunt',
        title: 'Avlan & Odun Topla',
        subtitle: currentNode.terrain === 'orman' ? 'ORMAN AVLAKLARI' : 'BOZKIR SEFERİ',
        resultHint: currentNode.terrain === 'orman' ? '🏹 Bereketli av & kereste toplanıyor...' : '🏹 Azık ve odun toplanıyor...',
        durationMs: 2600,
        onComplete: () => setState((s) => performCampAction(s, 'hunt')),
      });
    } else if (action === 'train') {
      setActiveVignette({
        kind: 'train',
        title: 'Kılıç & Yay Talimi',
        subtitle: 'MEYDAN TALİMİ',
        resultHint: '⚔️ Tüm askerler +24 Tecrübe & +4 Dirlik kazanıyor',
        durationMs: 2500,
        onComplete: () => setState((s) => performCampAction(s, 'train')),
      });
    } else {
      setActiveVignette({
        kind: 'rest',
        title: 'Dinlen & Yaraları Sar',
        subtitle: 'KAMP ATEŞİ • ZAMAN İLERLİYOR',
        resultHint: '🔥 Yaralılar iyileşiyor, +10 Dirlik & yarım gün (2 vakit) geçiyor...',
        durationMs: 2500,
        onComplete: () => setState((s) => performCampAction(s, 'rest')),
      });
    }
  };

  // Play confirmation SFX & banner whenever a multi-day Oba building finishes construction!
  useEffect(() => {
    if (inMenu || !state.started) return;
    if (state.lastCompletedBuild && !activeBattleNode && !state.activeSkirmish) {
      const b = state.lastCompletedBuild;
      sound.playBuildComplete();
      const id = b.ts || Date.now();
      setBuildBanner({ id, name: b.name, title: b.title, level: b.level });
      window.setTimeout(() => {
        setBuildBanner((cur) => (cur?.id === id ? null : cur));
      }, 4200);
      setState((s) => ({ ...s, lastCompletedBuild: null }));
    }
  }, [state.lastCompletedBuild, inMenu, state.started, activeBattleNode, state.activeSkirmish]);

  // Play celebration SFX & toast whenever a multi-day Cengname book finishes reading!
  useEffect(() => {
    if (inMenu || !state.started) return;
    if (state.lastCompletedBook && !activeBattleNode && !state.activeSkirmish) {
      const bk = state.lastCompletedBook;
      sound.playQuestComplete();
      flashSaveToast(`📖 KİTAP TAMAMLANDI: ${bk.title} — ${bk.statSummary}`, 4600);
      setState((s) => ({ ...s, lastCompletedBook: null }));
    }
  }, [state.lastCompletedBook, inMenu, state.started, activeBattleNode, state.activeSkirmish]);

  // Evaluate Sefer Karnesi peak power & Beylik Nişanları (Achievements) without altering any gameplay systems!
  useEffect(() => {
    if (inMenu || !state.started) return;
    const curPower = computeQuickSquadPower(state);
    const prevPeak = state.campaignStats?.peakPower || 0;
    const isInitialBackfill = state.unlockedAchievements === undefined;
    const { newlyUnlocked, nextUnlockedMap } = evaluateNewAchievements(state);

    if (newlyUnlocked.length > 0 || isInitialBackfill || curPower > prevPeak) {
      setState((s) => ({
        ...s,
        unlockedAchievements: nextUnlockedMap,
        campaignStats: {
          ...(s.campaignStats || {}),
          peakPower: Math.max(s.campaignStats?.peakPower || 0, curPower),
        },
      }));
    }

    // Only announce achievements unlocked live during active play (never spam popups when migrating an older save)
    if (!isInitialBackfill && newlyUnlocked.length > 0) {
      sound.playQuestComplete();
      const first = newlyUnlocked[0];
      const bannerId = Date.now() + Math.random();
      setAchievementBanner({ id: bannerId, ach: first, extraCount: newlyUnlocked.length - 1 });
      const timer = window.setTimeout(() => {
        setAchievementBanner((cur) => (cur?.id === bannerId ? null : cur));
      }, 4200);
      return () => window.clearTimeout(timer);
    }
  }, [
    inMenu,
    state.started,
    state.day,
    state.battlesWon,
    state.tournamentsWon,
    state.akce,
    state.rank,
    state.campaignWon,
    state.companions.length,
    state.soldiers.length,
    state.campaignStats?.booksRead,
    state.nodes,
    state.buildings,
    state.tribes,
  ]);

  // Play failure SFX & prominent "Görev Tamamlanamadı!" banner whenever a timed quest expires!
  useEffect(() => {
    if (inMenu || !state.started) return;
    if (state.lastExpiredQuest && !activeBattleNode && !state.activeSkirmish) {
      const ex = state.lastExpiredQuest;
      sound.playDefeat();
      showQuestBanner(
        'failed',
        ex.title,
        `${ex.giverName} — Süresi doldu, tekrar alınamaz! (${ex.penaltySummary})`,
        'npc'
      );
      setState((s) => ({ ...s, lastExpiredQuest: null }));
    }
  }, [state.lastExpiredQuest, inMenu, state.started, activeBattleNode, state.activeSkirmish]);

  // Play epic coronation fanfare when Uç Beyi Finale ceremony triggers!
  useEffect(() => {
    if (state.pendingUcBeyiFinale && !state.lastBattleResult && !activeBattleNode && !state.activeSkirmish) {
      sound.playVictory();
    }
  }, [state.pendingUcBeyiFinale, state.lastBattleResult, activeBattleNode, state.activeSkirmish]);

  // Show immediate clear celebration when a city-lord tournament quest auto-pays its Akçe & Nam reward!
  useEffect(() => {
    if (inMenu || !state.started) return;
    if (state.lastAutoClaimedQuest && !activeBattleNode && !state.activeSkirmish) {
      const q = state.lastAutoClaimedQuest;
      sound.playVictory();
      flashSaveToast(
        `🏆 ${q.title}: +${q.akce}🪙 Akçe • +${q.nam}👑 Nam${q.itemName ? ` • 🎁 ${q.itemName}` : ''}`,
        4200
      );
      setState((s) => ({ ...s, lastAutoClaimedQuest: null }));
    }
  }, [state.lastAutoClaimedQuest, inMenu, state.started, activeBattleNode, state.activeSkirmish]);

  // Play majestic ascension fanfare when a Rank-Up Ceremony triggers!
  useEffect(() => {
    if (state.pendingRankUp && !state.lastBattleResult && !activeBattleNode && !state.activeSkirmish) {
      sound.playQuestComplete();
    }
  }, [state.pendingRankUp, state.lastBattleResult, activeBattleNode, state.activeSkirmish]);

  // Show an inspiring Seljuk-turquoise discovery banner whenever the player learns a hidden War Tactic!
  useEffect(() => {
    if (state.pendingTacticUnlock && !activeBattleNode && !state.activeSkirmish) {
      const td = WAR_TACTICS[state.pendingTacticUnlock.id];
      if (td) {
        sound.playQuestAccept();
        showQuestBanner(
          'accepted',
          `Yeni Savaş Taktiği: ${td.name}`,
          `${td.bonus} — ${state.pendingTacticUnlock.reason}`
        );
      }
      setState((s) => ({ ...s, pendingTacticUnlock: null }));
    }
  }, [state.pendingTacticUnlock, activeBattleNode, state.activeSkirmish]);

  // Detect newly accepted or newly completed quests (Main & NPC) -> cinematic banner + dedicated SFX!
  useEffect(() => {
    if (inMenu || !state.started) {
      prevQuestSnapRef.current = null;
      return;
    }
    const curSnap: Record<string, { accepted: boolean; completed: boolean }> = {};
    for (const q of state.quests) {
      curSnap[q.id] = { accepted: q.accepted, completed: q.completed };
    }
    const prev = prevQuestSnapRef.current;
    prevQuestSnapRef.current = curSnap;
    if (!prev) return;

    const newlyCompleted = state.quests.find(
      (q) => q.accepted && q.completed && !q.claimed && !prev[q.id]?.completed
    );
    if (newlyCompleted) {
      sound.playQuestComplete();
      const turnInNodeId =
        newlyCompleted.kind === 'deliver_letter' && newlyCompleted.targetNodeId
          ? newlyCompleted.targetNodeId
          : newlyCompleted.giverNodeId;
      const turnInNode = state.nodes.find((n) => n.id === turnInNodeId);
      const turnInWho =
        newlyCompleted.kind === 'deliver_letter' && turnInNode?.lordName
          ? turnInNode.lordName
          : newlyCompleted.giverName;
      const subText =
        newlyCompleted.category === 'npc'
          ? newlyCompleted.kind === 'deliver_letter'
            ? `Fermanı teslim etmek için ${turnInNode?.name || 'şehir'} içinde ${turnInWho} ile görüş!`
            : `Ödülü teslim almak için ${turnInNode?.name || 'yerleşke'} içinde ${turnInWho} yanına git!`
          : `Ödül hazır (+${newlyCompleted.rewardAkce}🪙, +${newlyCompleted.rewardNam} Nam) — Almak için dokun!`;
      showQuestBanner('completed', newlyCompleted.title, subText, newlyCompleted.category);
      return;
    }

    const newlyAccepted = state.quests.find((q) => q.accepted && !prev[q.id]?.accepted);
    if (newlyAccepted) {
      sound.playQuestAccept();
      showQuestBanner('accepted', newlyAccepted.title, newlyAccepted.shortObjective, newlyAccepted.category);
    }
  }, [state.quests, inMenu, state.started]);

  const handleDialogueChoice = (choice: DialogueChoice) => {
    if ((choice.action === 'claim_quest' || choice.action === 'complete_talk_quest') && choice.questId) {
      sound.playQuestComplete();
      const q = state.quests.find((x) => x.id === choice.questId);
      if (q) {
        flashSaveToast(`🏆 Görev Ödülü: +${q.rewardAkce}🪙 Akçe • +${q.rewardNam}👑 Nam`, 3200);
      }
    } else if (choice.action === 'recruit_companion' && choice.companionId) {
      sound.playVictory();
      const cd = COMPANIONS[choice.companionId];
      if (cd) {
        flashSaveToast(`🤝 ${cd.name} yoldaşın olarak bölüğe katıldı! (${cd.perkTitle})`, 3200);
      }
    } else if (choice.action === 'tribe_diplo' && choice.tribeDiplo) {
      sound.playVictory();
      const tr = state.tribes[choice.tribeDiplo.tribeId];
      if (tr) {
        const msg =
          choice.tribeDiplo.action === 'gift'
            ? `🎁 ${tr.beyName} hediyeni kabul etti (+18 İlişki)`
            : choice.tribeDiplo.action === 'feast'
              ? `🔥 ${tr.name} ile ortak toy kuruldu (+22 İlişki, +6 Dirlik)`
              : `📜 ${tr.name} ile Ticaret Anlaşması imzalandı!`;
        flashSaveToast(msg, 3000);
      }
    } else if (choice.action === 'offer_surrender' || choice.action === 'intimidate') {
      sound.playHorn();
    } else if (
      choice.action === 'pay_toll' ||
      (choice.action === 'event_effect' && choice.effect && (choice.effect.akce || 0) !== 0)
    ) {
      sound.playCoin();
    } else if (choice.action !== 'accept_quest') {
      sound.playClick();
    }
    if (choice.action === 'event_effect' && choice.effect) {
      const ef = choice.effect;
      const parts: string[] = [];
      if (ef.akce) parts.push(`${ef.akce > 0 ? '+' : ''}${ef.akce}🪙 Akçe`);
      if (ef.nam) parts.push(`${ef.nam > 0 ? '+' : ''}${ef.nam}👑 Nam`);
      if (ef.moral) parts.push(`${ef.moral > 0 ? '+' : ''}${ef.moral}🔥 Dirlik`);
      if (ef.azik) parts.push(`${ef.azik > 0 ? '+' : ''}${ef.azik}🍞 Azık`);
      if (parts.length > 0 && (choice.id === 'crier_tip' || ef.akce || ef.nam)) {
        flashSaveToast(parts.join(' • '), 2900);
      }
    }
    setState((s) => resolveDialogueChoice(s, choice));
  };

  const handleBattleFinish = (
    outcome: 'victory' | 'defeat' | 'retreat',
    allyTribeId: TribeId | null,
    playerHpRemainingRatio: number,
    stats?: import('./types/game').BattleCombatStats
  ) => {
    setState((s) => resolveBattleOutcome(s, outcome, allyTribeId, playerHpRemainingRatio, stats));
  };

  const handleSkirmishFinish = (
    outcome: 'victory' | 'defeat' | 'retreat',
    allyTribeId: TribeId | null,
    playerHpRemainingRatio: number,
    stats?: import('./types/game').BattleCombatStats
  ) => {
    setState((s) => resolveSkirmishOutcome(s, outcome, allyTribeId, playerHpRemainingRatio, stats));
  };

  const handleContinueSlot = (slotId: SaveSlotId) => {
    const loaded = loadFromSlot(slotId);
    if (!loaded) return;
    // Top up roaming enemy & friendly patrol density cleanly for existing saves!
    const pow = computeQuickSquadPower(loaded);
    let populatedRoamers = loaded.roamingEntities || [];
    (['bati_uc', 'ic_bozkir', 'kuzey_sinir', 'kostantiniye'] as RegionId[]).forEach((rid) => {
      populatedRoamers = spawnRegionWarbands(
        loaded.nodes,
        rid,
        populatedRoamers,
        loaded.rank,
        pow,
        loaded.tribes,
        loaded.buildings,
        loaded.worldFactions
      );
    });
    const hydrated: GameState = { ...loaded, roamingEntities: populatedRoamers };
    runTransition(
      `${hydrated.playerName} Seferi`,
      `Yuva ${slotId} • Gün ${hydrated.day} yükleniyor...`,
      () => {
        setActiveSlot(slotId);
        setState(hydrated);
        sound.muted = hydrated.muted;
        setSheet(null);
        setSelectedNodeId(null);
        setSelectedRoaming(null);
        setMapView('region');
        setInMenu(false);
      },
      680
    );
  };

  const handleStartNewInSlot = (
    slotId: SaveSlotId,
    playerName: string,
    difficulty: DifficultyId = 'normal',
    withTutorial = true
  ) => {
    const baseInit = createInitialState(difficulty);
    const fresh: GameState = {
      ...baseInit,
      started: true,
      playerName,
      tutorialDismissed: !withTutorial,
      tutorialStep: 0,
      soldiers: baseInit.soldiers.map((s) =>
        s.isHero ? { ...s, name: `${playerName} (Sen)` } : s
      ),
    };
    const dDef = DIFFICULTY_DEFS[difficulty] || DIFFICULTY_DEFS.normal;
    runTransition(
      'SANCAK AÇILIYOR',
      `${playerName} için yeni Anadolu seferi (${dDef.icon} ${dDef.label}) başlıyor...`,
      () => {
        setActiveSlot(slotId);
        setState(fresh);
        persistSlot(slotId, fresh, false, false);
        setSheet(null);
        setSelectedNodeId(null);
        setSelectedRoaming(null);
        setMapView('region');
        setInMenu(false);
      },
      760
    );
  };

  const handleDeleteSlot = (slotId: SaveSlotId) => {
    deleteSlot(slotId);
    setSlots(listSaveSlots());
    if (cloudUserRef.current) {
      void deleteCloudSlot(slotId);
    }
  };

  const handleCloudSynced = (
    nextSlots: Record<SaveSlotId, SaveSlotSummary | null>,
    message: string
  ) => {
    setSlots(nextSlots);
    flashSaveToast(message, 3000);
  };

  const handleImportComplete = (slotId: SaveSlotId, summary: SaveSlotSummary) => {
    setSlots(listSaveSlots());
    flashSaveToast(`📦 ${summary.playerName} (Yuva ${slotId}) yedekten yüklendi!`, 2800);
  };

  const handleSaveAndExit = () => {
    persistSlot(activeSlot, state, true, false);
    runTransition(
      'ANA MENÜ',
      `Yuva ${activeSlot} kaydedildi`,
      () => {
        setSheet(null);
        setSelectedNodeId(null);
        setInMenu(true);
      },
      520
    );
  };

  const handleResetGame = () => {
    handleStartNewInSlot(activeSlot, state.playerName);
  };

  // Subtle resource pop highlight whenever Akçe/Azık/Güç/Dirlik changes!
  useEffect(() => {
    if (inMenu) return;
    const prev = prevResRef.current;
    const nextPulse: { akce?: 'up' | 'down'; azik?: 'up' | 'down'; power?: 'up' | 'down'; moral?: 'up' | 'down' } = {};
    if (state.akce !== prev.akce) nextPulse.akce = state.akce > prev.akce ? 'up' : 'down';
    if (state.azik !== prev.azik) nextPulse.azik = state.azik > prev.azik ? 'up' : 'down';
    if (squadPower !== prev.power && prev.power > 0) nextPulse.power = squadPower > prev.power ? 'up' : 'down';
    if (state.moral !== prev.moral) nextPulse.moral = state.moral > prev.moral ? 'up' : 'down';
    prevResRef.current = { akce: state.akce, azik: state.azik, power: squadPower, moral: state.moral };

    if (Object.keys(nextPulse).length > 0) {
      setResPulse(nextPulse);
      const tm = setTimeout(() => setResPulse({}), 520);
      return () => clearTimeout(tm);
    }
  }, [state.akce, state.azik, squadPower, state.moral, inMenu]);

  /* ================= MAIN MENU WITH 3 SAVE SLOTS ================= */
  if (inMenu) {
    return (
      <>
        <MainMenuScreen
          slots={slots}
          lastSlotId={getLastUsedSlotId()}
          muted={state.muted}
          cloudUser={cloudUser}
          cloudSyncing={cloudSyncing}
          onToggleMute={() => setState((s) => ({ ...s, muted: !s.muted }))}
          onContinue={handleContinueSlot}
          onStartNew={handleStartNewInSlot}
          onDeleteSlot={handleDeleteSlot}
          onImportComplete={handleImportComplete}
          onCloudSynced={handleCloudSynced}
        />
        {transitionBanner && (
          <div className="scene-curtain">
            <div className="curtain-emblem">⚔️</div>
            <h2>{transitionBanner.title}</h2>
            <p>{transitionBanner.sub}</p>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="app-viewport">
      <div className={`phone-shell ${state.pipMode ? 'pip-on' : ''}`}>
        {/* MAIN VISUAL STAGE: WALKABLE INTERIOR OR LIVE 2-TIER MAP */}
        <div className="world-stage">
          {insideNode ? (
            <WalkableScene
              state={state}
              node={insideNode}
              onAction={handleInteriorAction}
              onExit={() => {
                sound.playClick();
                runTransition(
                  activeRegion.name,
                  'Bölge haritasına dönülüyor...',
                  () => setState((s) => leaveSettlement(s)),
                  480
                );
              }}
            />
          ) : (
            <>
              <WorldCanvas
                state={state}
                mapView={mapView}
                selectedNodeId={selectedNodeId}
                selectedRoamingId={activeSelectedRoaming?.entity.id || null}
                activeMarch={activeMarch}
                livePlayerPosRef={livePlayerPosRef}
                onSelectNode={handleSelectNode}
                onSelectRegion={handleSelectRegion}
                onTapRoaming={handleTapRoaming}
                onReachRoaming={handleReachRoaming}
                onInterceptedByEnemy={handleInterceptedByEnemy}
                onPursuitLost={handlePursuitLost}
              />

              {/* FORTRESS RAID ALERT BANNER — AUTO-HIDES WHEN POPOVER IS OPEN & COLLAPSIBLE TO MINI PILL! */}
              {state.activeRaid && !activeMarch && !selectedNode && !activeSelectedRoaming && (() => {
                const raid = state.activeRaid!;
                const raidNode = state.nodes.find((n) => n.id === raid.nodeId);
                const isAtRaidNode =
                  !inOpenField &&
                  state.currentNodeId === raid.nodeId &&
                  state.activeRegionId === raid.regionId;
                const garrisonPow = raidNode ? getNodeGarrisonDefensePower(raidNode, state) : 0;
                const stationedCnt = raidNode?.garrisonSoldiers?.length || 0;

                if (raidBarCollapsed) {
                  return (
                    <button
                      type="button"
                      className={`alert-mini-pill raid ${state.pipMode ? 'shifted-for-pip' : ''}`}
                      onClick={() => {
                        sound.playClick();
                        setRaidBarCollapsed(false);
                      }}
                      title="Saldırı uyarısını büyüt"
                    >
                      🚨 Saldırı: {raid.daysLeft}g ▾
                    </button>
                  );
                }

                return (
                  <div className="raid-alert-bar">
                    <div className="raid-text">
                      <strong>🚨 SALDIRI: {raid.nodeName}</strong>
                      <small>
                        {isAtRaidNode
                          ? `Yerleşkedesin! ${raid.daysLeft}g kaldı (Düşman ${raid.enemyPower}${stationedCnt > 0 ? ` • Garnizonun ${stationedCnt} er destek verir!` : ''})`
                          : `${raid.daysLeft}g içinde savunmak için bu yerleşkeye gitmelisin! (Düşman ${raid.enemyPower}${garrisonPow > 0 ? ` • Garnizon ${garrisonPow}` : ''})`}
                      </small>
                    </div>
                    <div className="raid-btns">
                      {isAtRaidNode ? (
                        <button
                          className="btn-sm primary"
                          onClick={() => {
                            sound.playHorn();
                            const effEnemyPow = Math.max(
                              28,
                              raid.enemyPower - Math.round(garrisonPow * 0.45)
                            );
                            const activePlayerCnt = Math.max(
                              1,
                              state.soldiers.filter(
                                (sol) => !sol.isNonCombatant && (sol.isHero || sol.woundedDays === 0)
                              ).length
                            );
                            const enemyCount = estimateEnemyCount(effEnemyPow, squadPower, activePlayerCnt, true);
                            if (stationedCnt > 0) {
                              flashSaveToast(
                                `🛡️ Yerleşkedeki ${stationedCnt} garnizon askerin düşmanı yıprattı!`,
                                2800
                              );
                            }
                            setState((s) => ({
                              ...s,
                              activeSkirmish: {
                                id: `raid_def_${raid.nodeId}_${Date.now()}`,
                                name: `${raid.nodeName} Savunması`,
                                leaderName: raid.enemyName,
                                terrain: raidNode?.terrain || 'kale',
                                enemyPower: effEnemyPow,
                                enemyCount,
                                rewardAkce: Math.round(48 + Math.pow(Math.max(15, raid.enemyPower), 0.7) * 2.4),
                                rewardNam: Math.round(14 + Math.pow(Math.max(15, raid.enemyPower), 0.58) * 0.9),
                                raidNodeId: raid.nodeId,
                              },
                            }));
                          }}
                        >
                          ⚔️ Savun!
                        </button>
                      ) : (
                        <button
                          className="btn-sm primary"
                          onClick={() => {
                            sound.playClick();
                            if (raid.regionId === state.activeRegionId) {
                              setMapView('region');
                              setSelectedNodeId(raid.nodeId);
                              flashSaveToast(`🐎 Savunmak için ${raid.nodeName} yerleşkesine yürü!`, 2600);
                            } else {
                              setSelectedNodeId(null);
                              setMapView('anatolia');
                              flashSaveToast(`🚨 ${raid.nodeName} başka bölgede — Anadolu haritasından oraya geç!`, 3000);
                            }
                          }}
                        >
                          🐎 Oraya Git
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn-xs alert-collapse-btn"
                        title="Küçült (haritayı aç)"
                        onClick={() => {
                          sound.playClick();
                          setRaidBarCollapsed(true);
                        }}
                      >
                        —
                      </button>
                    </div>
                  </div>
                );
              })()}

              {activeMarch && (
                <div className="march-banner">
                  <span>
                    🐎 <strong>{activeMarch.targetName}</strong>{' '}
                    {activeMarch.targetEntityId ? 'birliğine doğru ilerliyor' : 'yönüne sefer ediliyor'}
                    {activeMarch.subLabel ? ` (${activeMarch.subLabel})` : '...'}
                  </span>
                  {activeMarch.targetEntityId && (
                    <button
                      className="march-cancel-btn"
                      onClick={() => {
                        sound.playClick();
                        const curPos = livePlayerPosRef.current;
                        const distMoved = Math.hypot(curPos.x - activeMarch.fromX, curPos.y - activeMarch.fromY);
                        setActiveMarch(null);
                        if (distMoved >= 0.03) {
                          setState((s) => advanceMarchToFieldPos(s, curPos.x, curPos.y, distMoved).state);
                        }
                      }}
                    >
                      Dur
                    </button>
                  )}
                </div>
              )}

              {/* CLEAN TOP BAR (Tap pill to inspect Climate & Time cycle!) */}
              <div className={`top-overlay ${state.pipMode ? 'shifted-for-pip' : ''}`}>
                <button
                  className="top-pill"
                  onClick={() => {
                    sound.playClick();
                    setSheet('climate');
                  }}
                >
                  <span className="rank-dot" style={{ background: rankDef.badgeColor }} />
                  <div className="top-title-stack">
                    <strong>
                      {rankDef.icon} {rankDef.title} • {mapView === 'anatolia' ? 'Anadolu' : activeRegion.name}
                    </strong>
                    <small>
                      Gün {state.day} • {seasonDef.icon} {seasonDef.name} • {weatherDef.icon} {weatherDef.name} • {TIME_LABELS[state.timeOfDay]}
                    </small>
                  </div>
                </button>

                <div className="top-actions">
                  <button
                    className={`icon-pill ${state.pipMode ? 'active' : ''}`}
                    title="PiP Video Alanı"
                    onClick={() => {
                      sound.playClick();
                      setState((s) => ({ ...s, pipMode: !s.pipMode }));
                    }}
                  >
                    <PictureInPicture2 size={15} />
                  </button>
                  <button
                    className={`icon-pill ${state.muted ? 'muted' : ''}`}
                    title={state.muted ? 'Sesi Aç' : 'Sessiz Mod'}
                    onClick={() => setState((s) => ({ ...s, muted: !s.muted }))}
                  >
                    {state.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  </button>
                  <button
                    className="icon-pill"
                    title="Menü & Kayıt"
                    onClick={() => {
                      sound.playClick();
                      setSlots(listSaveSlots());
                      setSheet('menu');
                    }}
                  >
                    <Menu size={15} />
                  </button>
                </div>
              </div>

              {/* SMART 1-TAP MAIN QUEST WAYFINDER BAR (Hidden on Anatolia overview & collapsible for a cleaner map!) */}
              {mapView === 'region' && !selectedNode && !activeSelectedRoaming && !activeMarch && (
                objectiveCollapsed ? (
                  <button
                    type="button"
                    className={`obj-mini-pill ${guidance.actionType === 'claim' ? 'claim-ready' : ''} ${state.pipMode ? 'shifted-for-pip' : ''}`}
                    onClick={() => {
                      sound.playClick();
                      setObjectiveCollapsed(false);
                    }}
                    title="Görev rehberini aç"
                  >
                    <Target size={13} />
                    <span>{guidance.actionType === 'claim' ? '🏆 Ödül Hazır ▾' : 'Hedef ▾'}</span>
                  </button>
                ) : (
                  <div
                    className={`objective-banner ${guidance.actionType === 'claim' ? 'claim-ready' : ''} ${state.pipMode ? 'shifted-for-pip' : ''}`}
                  >
                    <button
                      type="button"
                      className="objective-banner-main"
                      onClick={() => {
                        if (guidance.actionType === 'claim' && guidance.claimQuestId) {
                          sound.playQuestComplete();
                          const cq = state.quests.find((x) => x.id === guidance.claimQuestId);
                          if (cq) {
                            flashSaveToast(`🏆 Görev Ödülü: +${cq.rewardAkce}🪙 Akçe • +${cq.rewardNam}👑 Nam`, 3000);
                          }
                          setState((s) => claimQuestReward(s, guidance.claimQuestId!));
                          return;
                        }
                        sound.playClick();
                        if (guidance.actionType === 'recruit') {
                          if (currentNode.walkable) handleEnterNode(currentNode.id);
                          else {
                            setMapView('region');
                            setSelectedNodeId('player_oba');
                          }
                        } else if (guidance.actionType === 'companions') {
                          setSquadInitialTab('companions');
                          setSheet('squad');
                        } else if (guidance.actionType === 'inventory') {
                          setSheet('inventory');
                        } else if (guidance.actionType === 'oba') {
                          setSheet('oba');
                        } else if (guidance.actionType === 'diplomacy') {
                          setSheet('diplomacy');
                        } else if (guidance.actionType === 'anatolia') {
                          setMapView('anatolia');
                        } else if (guidance.actionType === 'enter_current' && guidance.targetNodeId) {
                          handleEnterNode(guidance.targetNodeId);
                        } else if (guidance.actionType === 'focus_node' && guidance.targetNodeId) {
                          setMapView('region');
                          setSelectedNodeId(guidance.targetNodeId);
                        } else {
                          if (guidance.ctaLabel === 'Karakter') {
                            setCharacterInitialTab('overview');
                            setSheet('character');
                          } else {
                            setQuestInitialTab('main');
                            setSheet('quests');
                          }
                        }
                      }}
                    >
                      <Target size={14} className="obj-icon" />
                      <div className="obj-stack">
                        <span className="obj-text">{guidance.headline}</span>
                        <small className="obj-sub">{guidance.advice}</small>
                      </div>
                      <span className="obj-cta">{guidance.ctaLabel}</span>
                    </button>
                    <button
                      type="button"
                      className="obj-collapse-btn"
                      title="Rehberi küçült (ferah harita)"
                      onClick={(e) => {
                        e.stopPropagation();
                        sound.playClick();
                        setObjectiveCollapsed(true);
                      }}
                    >
                      —
                    </button>
                  </div>
                )
              )}

              {/* ROYAL DIVAN COUNCIL & TURNING POINT ALERT — CONVENED INSIDE YOUR OWN OBA'S BEY OTAĞI! */}
              {state.pendingDivan && !state.activeRaid && !activeMarch && !selectedNode && !activeSelectedRoaming && (() => {
                const daysLeft = state.pendingDivanDeadlineDay
                  ? Math.max(1, state.pendingDivanDeadlineDay - state.day)
                  : null;
                const atOwnOba =
                  state.activeRegionId === 'bati_uc' &&
                  state.currentNodeId === 'player_oba' &&
                  !inOpenField;
                const inHomeRegion = state.activeRegionId === 'bati_uc';

                if (divanBarCollapsed) {
                  return (
                    <button
                      type="button"
                      className={`alert-mini-pill divan ${state.pipMode ? 'shifted-for-pip' : ''}`}
                      onClick={() => {
                        sound.playClick();
                        setDivanBarCollapsed(false);
                      }}
                      title="Otağ divan uyarısını büyüt"
                    >
                      📜 Divan{daysLeft !== null ? ` (${daysLeft}g)` : ''} ▾
                    </button>
                  );
                }

                return (
                  <div className="divan-alert-bar">
                    <div className="raid-text">
                      <strong>
                        {state.pendingDivan.id.startsWith('tp_')
                          ? `✨ OBADA DÖNÜM NOKTASI!`
                          : '📜 OBADA DİVAN BEKLİYOR!'}
                        {daysLeft !== null ? ` (⏳ ${daysLeft}g)` : ''}
                      </strong>
                      <small>
                        {state.pendingDivan.speakerName} Bey Otağı’nda bekliyor — obana dönüp divanı topla (+10 Nam, +5 Dirlik)!
                      </small>
                    </div>
                    <div className="raid-btns">
                      <button
                        className="btn-sm primary"
                        onClick={() => {
                          if (atOwnOba) {
                            handleEnterNode('player_oba');
                          } else if (inHomeRegion) {
                            sound.playClick();
                            setMapView('region');
                            setSelectedNodeId('player_oba');
                          } else {
                            sound.playClick();
                            setSelectedNodeId(null);
                            setMapView('anatolia');
                            flashSaveToast('⛺ Obana dönmek için Batı Uç Boyu’na geç!', 2600);
                          }
                        }}
                      >
                        {atOwnOba ? 'Otağa Gir' : inHomeRegion ? 'Obaya Git' : 'Anadolu →'}
                      </button>
                      <button
                        className="btn-sm secondary"
                        title="Ulakla 5 gün ertele"
                        onClick={() => {
                          sound.playClick();
                          setState((s) => postponePendingDivan(s));
                          flashSaveToast('🐎 Ulak gönderildi: Obadaki Divan +5 gün ertelendi', 2400);
                        }}
                      >
                        +5g
                      </button>
                      <button
                        type="button"
                        className="icon-btn-xs alert-collapse-btn"
                        title="Küçült (haritayı aç)"
                        onClick={() => {
                          sound.playClick();
                          setDivanBarCollapsed(true);
                        }}
                      >
                        —
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* CONTEXTUAL NODE POPOVER WHEN USER TAPS A SETTLEMENT */}
              {selectedNode && mapView === 'region' && (
                <div className="node-popover">
                  <div className="pop-head">
                    <div>
                      <div
                        className={`eyebrow ${selectedNode.controlledBy === 'player' && selectedNode.id !== 'player_oba' ? 'conquered-eyebrow' : ''}`}
                      >
                        {selectedNode.controlledBy === 'player' && selectedNode.id !== 'player_oba'
                          ? `🚩 FETHEDİLDİ • SENİN YERLEŞKEN (${selectedNode.subtitle})`
                          : selectedNode.subtitle}
                      </div>
                      <h3>{selectedNode.name}</h3>
                    </div>
                    <button className="icon-btn-xs" onClick={() => setSelectedNodeId(null)}>✕</button>
                  </div>
                  <p className="pop-desc">{selectedNode.description}</p>

                  {selectedNode.controlledBy === 'enemy' && (() => {
                    const effStr = getEffectiveNodeStrength(state, selectedNode);
                    const kostStatus =
                      selectedNode.id === 'kostantiniye_sur' ? getKostantiniyeSiegeStatus(state) : null;
                    return (
                      <>
                        <div className="pop-threat">
                          <SwordIcon size={13} /> Düşman: <strong>{effStr.power} Güç</strong> ({effStr.count} er • {effStr.tierLabel}) • Senin Gücün: <strong>{squadPower}</strong>
                        </div>
                        {kostStatus && (
                          <div className="res-highlight warn" style={{ fontSize: 10.5, marginTop: 4 }}>
                            🔥 Sur Direnci: <strong>%{100 - kostStatus.totalReductionPct}</strong> (-%{kostStatus.totalReductionPct} zayıflatıldı) • Üsküdar Ordugâhı’ndan Şahi Topu & kuşatma hazırlığı yapabilirsin!
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {/* STRONGHOLD GARRISON & COMPANION GOVERNOR MANAGEMENT */}
                  {selectedNode.controlledBy === 'player' && selectedNode.id !== 'player_oba' && (() => {
                    const gLv = selectedNode.garrisonLevel || 0;
                    const gBuild = selectedNode.garrisonConstruction || null;
                    const nextG = !gBuild && gLv < GARRISON_SPECS.length ? GARRISON_SPECS[gLv] : null;
                    const disc = state.companions?.includes('balaban') ? 0.85 : 1.0;
                    const gAkce = nextG ? Math.round(nextG.akce * disc) : 0;
                    const gKer = nextG ? Math.max(1, Math.round(nextG.kereste * disc)) : 0;
                    const gDem = nextG ? Math.max(1, Math.round(nextG.demir * disc)) : 0;
                    const canUp = !!nextG && !gBuild && state.akce >= gAkce && state.kereste >= gKer && state.demir >= gDem;
                    const curGov = selectedNode.governorId ? COMPANIONS[selectedNode.governorId] : null;
                    const myComps = state.companions || [];
                    const defPow = getNodeGarrisonDefensePower(selectedNode, state);
                    const stCount = selectedNode.garrisonSoldiers?.length || 0;

                    return (
                      <div className="stronghold-mgmt">
                        <div className="sh-row">
                          <div>
                            <strong>🏰 Garnizon Sv.{gLv}/3 • 🛡️ Güç {defPow}</strong>
                            <small>
                              {gBuild
                                ? `🔨 İnşaat: ${gBuild.title} (⏳ ${gBuild.daysRemaining}/${gBuild.totalDays}g kaldı)`
                                : `${gLv > 0 ? `+${GARRISON_SPECS[gLv - 1].dailyTax}🪙/gün • ` : ''}${stCount} garnizon askeri`}
                            </small>
                          </div>
                          {gBuild ? (
                            <span className="lv-pill">⏳ {gBuild.daysRemaining}g</span>
                          ) : nextG ? (
                            <button
                              className="btn-sm primary"
                              disabled={!canUp}
                              onClick={() => {
                                sound.playBuild();
                                setState((s) => upgradeNodeGarrison(s, selectedNode.id));
                                flashSaveToast(`🔨 ${selectedNode.name} garnizon inşaatı başladı (⏳ ${nextG.buildDays} gün)`, 2600);
                              }}
                            >
                              Sv.{nextG.level} ({gAkce}🪙 {nextG.buildDays}g)
                            </button>
                          ) : (
                            <span className="lv-pill done-text">Azami ✓</span>
                          )}
                        </div>
                        <div className="sh-gov">
                          <small>
                            👑 Vali: <strong>{curGov ? `${curGov.name} (${curGov.id === 'yunus' ? '+%35 Vergi' : curGov.id === 'balaban' ? 'Kale Savunması' : 'Düzen'})` : 'Atanmadı'}</strong>
                          </small>
                          <div className="gov-pills">
                            {myComps.map((cid) => {
                              const activeGov = selectedNode.governorId === cid;
                              return (
                                <button
                                  key={cid}
                                  className={`gov-chip ${activeGov ? 'active' : ''}`}
                                  onClick={() => {
                                    sound.playClick();
                                    setState((s) => assignNodeGovernor(s, selectedNode.id, activeGov ? null : cid));
                                  }}
                                >
                                  {COMPANIONS[cid].name.split(' ')[0]}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="pop-actions">
                    {selectedNode.id === currentNode.id && !inOpenField ? (
                      <>
                        {selectedNode.walkable && (
                          <>
                            <button
                              className="btn-primary full"
                              onClick={() => handleEnterNode(selectedNode.id)}
                            >
                              <DoorOpen size={15} /> {selectedNode.name} İçine Gir & Gez
                            </button>
                            {(selectedNode.type === 'city' || selectedNode.type === 'tribe') && (
                              <button
                                className="btn-secondary"
                                onClick={() => {
                                  sound.playTabSwitch();
                                  setSelectedNodeId(null);
                                  setMarketInitialTab('trade');
                                  setSheet('market');
                                }}
                              >
                                🪙 Pazar
                              </button>
                            )}
                            {selectedNode.type === 'oba' && isFeatureUnlocked(state, 'smithy') && (
                              <button
                                className="btn-secondary"
                                onClick={() => {
                                  sound.playTabSwitch();
                                  setSelectedNodeId(null);
                                  setSheet('smithy');
                                }}
                              >
                                ⚒️ Demirci
                              </button>
                            )}
                          </>
                        )}
                        {!selectedNode.walkable && selectedNode.controlledBy === 'player' && selectedNode.id !== 'player_oba' && (
                          <>
                            <button
                              className="btn-primary full"
                              onClick={() => {
                                sound.playClick();
                                setStrongholdNodeId(selectedNode.id);
                                setSelectedNodeId(null);
                                setSheet('stronghold');
                              }}
                            >
                              <FortressIcon size={15} /> Yerleşkeyi Yönet
                            </button>
                            {selectedNode.id === 'kostantiniye_sur' && (
                              <button
                                className="btn-secondary"
                                onClick={() => {
                                  sound.playTabSwitch();
                                  setSelectedNodeId(null);
                                  setMarketInitialTab('gear');
                                  setSheet('market');
                                }}
                              >
                                👑 Başkent Çarşısı
                              </button>
                            )}
                            <button
                              className="btn-secondary"
                              onClick={() => {
                                sound.playClick();
                                setSelectedNodeId(null);
                                setSheet('camp');
                              }}
                            >
                              <Flame size={15} /> Kamp
                            </button>
                          </>
                        )}
                        {!selectedNode.walkable && !(selectedNode.controlledBy === 'player' && selectedNode.id !== 'player_oba') && (() => {
                          const ownedComps = state.companions || ['turgut'];
                          const hereCompId = (Object.keys(COMPANIONS) as CompanionId[]).find(
                            (cid) => !ownedComps.includes(cid) && COMPANIONS[cid].recruitNodeId === selectedNode.id
                          );
                          return (
                            <>
                              {hereCompId && (
                                <button
                                  className="btn-primary full"
                                  onClick={() => {
                                    sound.playClick();
                                    setSelectedNodeId(null);
                                    setState((s) => ({
                                      ...s,
                                      activeDialogue: buildCompanionRecruitDialogue(s, hereCompId),
                                    }));
                                  }}
                                >
                                  🤝 {COMPANIONS[hereCompId].name} (Yoldaş)
                                </button>
                              )}
                              {selectedNode.id === 'uskudar_ordugah' && (
                                <button
                                  className="btn-primary full"
                                  onClick={() => {
                                    sound.playTabSwitch();
                                    setSelectedNodeId(null);
                                    setSheet('siege_prep');
                                  }}
                                >
                                  🔥 Kostantiniye Kuşatma Hazırlığı (Şahi Topu)
                                </button>
                              )}
                              <button
                                className="btn-primary full"
                                onClick={() => {
                                  sound.playClick();
                                  setSelectedNodeId(null);
                                  setSheet(selectedNode.type === 'caravanserai' ? 'market' : 'camp');
                                }}
                              >
                                <Flame size={15} />{' '}
                                {selectedNode.type === 'caravanserai' ? 'Kervansaray Pazarı' : 'Kamp Kur / Avlan'}
                              </button>
                            </>
                          );
                        })()}
                      </>
                    ) : (
                      <>
                        {selectedNode.controlledBy === 'player' && selectedNode.id !== 'player_oba' && (
                          <button
                            className="btn-secondary"
                            onClick={() => {
                              sound.playClick();
                              setStrongholdNodeId(selectedNode.id);
                              setSelectedNodeId(null);
                              setSheet('stronghold');
                            }}
                          >
                            🏰 Yönet
                          </button>
                        )}
                        <button
                          className={`btn-primary full ${selectedNode.controlledBy === 'enemy' ? 'danger-btn' : ''}`}
                          onClick={() => handleTravel(selectedNode.id)}
                        >
                          <Compass size={15} />{' '}
                          {selectedNode.controlledBy === 'enemy'
                            ? `Sefere Çık (${selectedTravelMeta.label} • Savaş!)`
                            : `Buraya Git (${selectedTravelMeta.label})`}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* CONTEXTUAL CONFIRMATION POPOVER WHEN USER TAPS A ROAMING UNIT / CARAVAN */}
              {activeSelectedRoaming && mapView === 'region' && !activeMarch && (() => {
                const { entity, normX, normY } = activeSelectedRoaming;
                const isCaravan = entity.kind === 'caravan';
                const isAllyPatrol = entity.faction === 'ally';
                const isEnemyCaravan = isCaravan && entity.faction === 'enemy';
                const isEnemyUnit = !isAllyPatrol && (!isCaravan || isEnemyCaravan);
                const dist = Math.hypot(normX - playerOrigin.x, normY - playerOrigin.y);
                const estTravel = getDistanceTravelDetails(state, dist);
                const cargoLabel = entity.cargoGoodId ? TRADE_GOODS[entity.cargoGoodId]?.name : null;
                const strengthHint = isAllyPatrol
                  ? 'Sancağına dost devriye — sınır yollarında eşkıyaları kovalıyor; yaklaşıp selamlaşabilir ve yol erzağı/moral alabilirsin.'
                  : !isEnemyUnit
                    ? `Tüccar kafilesi${cargoLabel ? ` • Yük: ${cargoLabel}` : ''} — ticaret, refakat veya baskın yapılabilir.`
                    : squadPower >= entity.power * 1.22
                      ? 'Senden zayıf görünüyor — yaklaştığında kaçmaya çalışabilir!'
                      : entity.power >= squadPower * 1.15
                        ? 'Senden güçlü bir birlik — dikkatli ol, üzerine yürüyebilir!'
                        : 'Güçleriniz birbirine yakın — çetin bir çarpışma olabilir.';
                return (
                  <div className="node-popover">
                    <div className="pop-head">
                      <div>
                        <span className={`pop-badge ${isEnemyUnit ? 'enemy' : isAllyPatrol ? 'player' : 'neutral'}`}>
                          {isAllyPatrol
                            ? '🛡️ Dost / Müttefik Devriyesi'
                            : isEnemyCaravan
                              ? '🏴 Düşman İkmal Kervanı'
                              : isCaravan
                                ? '🐪 Tüccar Kervanı'
                                : entity.isElite
                                  ? '⚔️ Seçkin Düşman Birliği'
                                  : '⚔️ Gezgin Düşman Birliği'}
                        </span>
                        <h3>{entity.name}</h3>
                      </div>
                      <button
                        className="icon-btn-sm"
                        onClick={() => {
                          sound.playClick();
                          setSelectedRoaming(null);
                        }}
                      >
                        ✕
                      </button>
                    </div>
                    <p className="pop-desc">{strengthHint}</p>
                    <div className="pop-meta">
                      {(isEnemyUnit || isAllyPatrol) && (
                        <span>
                          {isAllyPatrol ? '🛡️' : '⚔️'} Birlik Gücü: <strong>{entity.power}</strong> • Senin Gücün: <strong>{squadPower}</strong>
                        </span>
                      )}
                      <span>⏳ Tahmini Yol: <strong>{estTravel.label}</strong></span>
                    </div>
                    <div className="pop-actions">
                      <button
                        className={`btn-primary full ${isEnemyUnit ? 'danger-btn' : ''}`}
                        onClick={handleConfirmRoamingMarch}
                      >
                        <Compass size={15} />{' '}
                        {isAllyPatrol
                          ? `Buraya Yönel — Selamlaş (${estTravel.label})`
                          : isEnemyCaravan
                            ? `Buraya Yönel — Baskın (${estTravel.label})`
                            : isCaravan
                              ? `Buraya Yönel — Kervana Ulaş (${estTravel.label})`
                              : `Buraya Yönel — Takip Et (${estTravel.label})`}
                      </button>
                    </div>
                  </div>
                );
              })()}
            </>
          )}
        </div>

        {/* CLEAN, UNCLUTTERED BOTTOM THUMB HUD */}
        <div className="bottom-hud">
          {/* 4 Clear Clickable Labeled Resources (tap any tile to see its live impact & meaning!) */}
          <div className="res-bar-4">
            <button
              type="button"
              className={`res-tile clickable-tile ${resPulse.akce ? `pulse-${resPulse.akce}` : ''}`}
              onClick={() => {
                sound.playClick();
                setStatInfoKey('akce');
              }}
            >
              <small>AKÇE</small>
              <strong><AkceIcon size={14} /> {state.akce}</strong>
            </button>
            <button
              type="button"
              className={`res-tile clickable-tile ${state.azik <= upkeep.azik * 2 ? 'low' : ''} ${resPulse.azik ? `pulse-${resPulse.azik}` : ''}`}
              onClick={() => {
                sound.playClick();
                setStatInfoKey('azik');
              }}
            >
              <small>AZIK</small>
              <strong><AzikIcon size={14} /> {state.azik}</strong>
            </button>
            <button
              type="button"
              className={`res-tile clickable-tile ${resPulse.power ? `pulse-${resPulse.power}` : ''}`}
              onClick={() => {
                sound.playClick();
                setStatInfoKey('guc');
              }}
            >
              <small>GÜÇ</small>
              <strong><SwordIcon size={14} /> {squadPower}</strong>
            </button>
            <button
              type="button"
              className={`res-tile clickable-tile ${state.moral < 40 ? 'low' : ''} ${resPulse.moral ? `pulse-${resPulse.moral}` : ''}`}
              onClick={() => {
                sound.playClick();
                setStatInfoKey('dirlik');
              }}
            >
              <small>DİRLİK</small>
              <strong style={{ color: getDirlikEffects(state.moral).color }}><DirlikIcon size={14} /> {state.moral}</strong>
            </button>
          </div>

          {/* Primary Location Action Button (only on map) */}
          {!insideNode && mapView === 'region' && (
            <div className="primary-loc-bar">
              {inOpenField ? (
                <button
                  className="btn-enter-place"
                  onClick={() => {
                    sound.playClick();
                    setSheet('camp');
                  }}
                >
                  <YurtIcon size={16} />
                  <span>Açık Arazi — Kamp Kur & Avlan</span>
                </button>
              ) : currentNode.walkable ? (
                <>
                  <button
                    className="btn-enter-place"
                    onClick={() => handleEnterNode(currentNode.id)}
                  >
                    <DoorOpen size={16} />
                    <span>{currentNode.name} İçine Gir & Gez</span>
                  </button>
                  {(currentNode.type === 'city' || currentNode.type === 'tribe') && (
                    <button
                      className="btn-quick-market"
                      onClick={() => {
                        sound.playTabSwitch();
                        setMarketInitialTab('trade');
                        setSheet('market');
                      }}
                    >
                      <AkceIcon size={14} /> Pazar
                    </button>
                  )}
                  {currentNode.type === 'oba' && isFeatureUnlocked(state, 'smithy') && (
                    <button
                      className="btn-quick-market"
                      onClick={() => {
                        sound.playTabSwitch();
                        setSheet('smithy');
                      }}
                    >
                      <AnvilIcon size={14} /> Demirci
                    </button>
                  )}
                </>
              ) : currentNode.controlledBy === 'player' && currentNode.id !== 'player_oba' ? (
                <>
                  <button
                    className="btn-enter-place conquered-btn"
                    onClick={() => {
                      sound.playClick();
                      setStrongholdNodeId(currentNode.id);
                      setSheet('stronghold');
                    }}
                  >
                    <BannerIcon size={15} />
                    <span>{currentNode.name} — Yerleşkeyi Yönet</span>
                  </button>
                  {currentNode.id === 'kostantiniye_sur' && (
                    <button
                      className="btn-quick-market"
                      onClick={() => {
                        sound.playTabSwitch();
                        setMarketInitialTab('gear');
                        setSheet('market');
                      }}
                    >
                      👑 Çarşı
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    className="btn-enter-place"
                    onClick={() => {
                      sound.playClick();
                      setSheet(currentNode.type === 'caravanserai' ? 'market' : 'camp');
                    }}
                  >
                    <Flame size={16} />
                    <span>
                      {currentNode.name} — {currentNode.type === 'caravanserai' ? 'Kervansaray Pazarı' : 'Kamp Kur & Avlan'}
                    </span>
                  </button>
                  {currentNode.id === 'uskudar_ordugah' && (
                    <button
                      className="btn-quick-market"
                      onClick={() => {
                        sound.playTabSwitch();
                        setSheet('siege_prep');
                      }}
                    >
                      🔥 Kuşatma
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Clean 6-Button Navigation Dock (Anadolu, Karakter, Bölük, Taraflar, Envanter, Görevler) */}
          <div className="nav-dock-6">
            <button
              className={`dock-btn ${mapView === 'anatolia' && !insideNode ? 'active' : ''}`}
              onClick={() => {
                sound.playClick();
                if (insideNode) {
                  runTransition(
                    activeRegion.name,
                    'Bölge haritasına dönülüyor...',
                    () => setState((s) => leaveSettlement(s)),
                    420
                  );
                } else {
                  setSelectedNodeId(null);
                  setSelectedRoaming(null);
                  setMapView((v) => (v === 'region' ? 'anatolia' : 'region'));
                }
              }}
            >
              {insideNode ? <MapIcon size={16} /> : mapView === 'region' ? <Globe2 size={16} /> : <MapIcon size={16} />}
              <span>{insideNode ? 'Harita' : mapView === 'region' ? 'Anadolu' : 'Bölge'}</span>
            </button>

            <button
              className={`dock-btn ${sheet === 'character' ? 'active' : ''}`}
              onClick={() => {
                sound.playTabSwitch();
                setCharacterInitialTab('overview');
                setSheet('character');
              }}
            >
              <Crown size={16} />
              <span>Karakter</span>
            </button>

            <button
              className={`dock-btn ${sheet === 'squad' ? 'active' : ''} ${promotableCount > 0 ? 'promo-dock-pulse' : ''}`}
              onClick={() => {
                sound.playTabSwitch();
                setSquadInitialTab('troops');
                setSheet('squad');
              }}
            >
              <div className="badge-wrap">
                <Shield size={16} />
                {promotableCount > 0 && <span className="promo-dot">↑{promotableCount}</span>}
              </div>
              <span>Bölük ({state.soldiers.length})</span>
            </button>

            <button
              className={`dock-btn ${sheet === 'diplomacy' ? 'active' : ''} ${!isFeatureUnlocked(state, 'diplomacy') ? 'locked' : ''}`}
              onClick={() => {
                if (!isFeatureUnlocked(state, 'diplomacy')) {
                  sound.playAlert();
                  flashSaveToast('🔒 Taraflar & Oba Diplomasisi 2. Rütbe (Bölük Komutanı) olunca açılır!', 3000);
                  return;
                }
                sound.playTabSwitch();
                setSheet('diplomacy');
              }}
            >
              <Handshake size={16} />
              <span>{isFeatureUnlocked(state, 'diplomacy') ? 'Taraflar' : '🔒 Taraflar'}</span>
            </button>

            <button
              className={`dock-btn ${sheet === 'inventory' ? 'active' : ''}`}
              onClick={() => {
                sound.playTabSwitch();
                setSheet('inventory');
              }}
            >
              <Backpack size={16} />
              <span>Envanter</span>
            </button>

            <button
              className={`dock-btn ${sheet === 'quests' ? 'active' : ''} ${questDockPulse ? 'quest-pulse' : ''}`}
              onClick={() => {
                sound.playTabSwitch();
                const hasReadyNpc = state.quests.some((q) => q.category === 'npc' && q.accepted && q.completed && !q.claimed);
                const hasReadyMain = state.quests.some((q) => q.category === 'main' && q.accepted && q.completed && !q.claimed);
                setQuestInitialTab(!hasReadyMain && hasReadyNpc ? 'npc' : 'main');
                setSheet('quests');
              }}
            >
              <div className="badge-wrap">
                <ScrollText size={17} />
                {readyQuestsCount > 0 && <span className="red-dot">{readyQuestsCount}</span>}
              </div>
              <span>Görevler</span>
            </button>
          </div>
        </div>

        {/* CAMP ACTION SHEET */}
        {sheet === 'camp' && (() => {
          const dailyUsage = getDailyActionUsage(state);
          const huntExhausted = dailyUsage.hunt >= dailyUsage.maxHunt;
          const trainExhausted = dailyUsage.train >= dailyUsage.maxTrain;
          return (
            <div className="modal-backdrop" onClick={() => setSheet(null)}>
              <div className="sheet-card" onClick={(e) => e.stopPropagation()}>
                <div className="sheet-header">
                  <div>
                    <div className="eyebrow">HAYATTA KALMA & DİNLENME</div>
                    <h2>Kamp — {inOpenField ? 'Açık Arazi' : currentNode.name}</h2>
                  </div>
                  <div className="sheet-header-right">
                    <span className="sheet-akce-pill">🪙 {state.akce}</span>
                    <button className="icon-btn-sm" onClick={() => setSheet(null)}>✕</button>
                  </div>
                </div>
                <p className="item-desc">
                  Dinlenme 2 Vakit (yarım gün) ilerler • Günlük gider: -{upkeep.akce}🪙 -{upkeep.azik}🍞{upkeep.kereste > 0 ? ` -${upkeep.kereste}🪵` : ''} • Gelir: +{income.akce}🪙 +{income.azik}🍞
                </p>
                <div className="camp-grid">
                  {(insideNode?.type === 'city' || (!inOpenField && currentNode.type === 'city')) && (
                    <button
                      className="camp-card"
                      disabled={state.akce < 20}
                      onClick={() => {
                        setSheet(null);
                        setActiveVignette({
                          kind: 'feast',
                          title: 'Handa Aş & Şerbet İkramı',
                          subtitle: `${(insideNode || currentNode).name.toLocaleUpperCase('tr-TR')} HANI`,
                          resultHint: '🍲 +16 Dirlik, +18 Can & 1 vakit ilerler!',
                          durationMs: 2200,
                          onComplete: () => setState((s) => tavernFeast(s)),
                        });
                      }}
                    >
                      <Flame size={20} />
                      <strong>🍲 Handa Aş & Şerbet İkram Et (20 Akçe)</strong>
                      <small>1 Vakit ilerler • +16 Dirlik ve tüm askerlere +18 Can!</small>
                    </button>
                  )}
                  <button className="camp-card" onClick={() => handleCampAction('rest')}>
                    <Tent size={20} />
                    <strong>Dinlen & Yaraları Sar (2 Vakit)</strong>
                    <small>Asker canı yenilenir, yaralılar iyileşir, +10 Dirlik ve zaman ilerler</small>
                  </button>
                  <button
                    className="camp-card"
                    disabled={huntExhausted}
                    onClick={() => handleCampAction('hunt')}
                  >
                    <Trees size={20} />
                    <strong>
                      Avlan & Odun Topla ({dailyUsage.hunt}/{dailyUsage.maxHunt} bugün)
                    </strong>
                    <small>
                      {huntExhausted
                        ? 'Bugünkü av & odun hakkı doldu — yarın tekrar!'
                        : currentNode.terrain === 'orman'
                          ? 'Ormanda çok bereketli!'
                          : 'Azık ve kereste topla'}
                    </small>
                  </button>
                  <button
                    className="camp-card"
                    disabled={trainExhausted}
                    onClick={() => handleCampAction('train')}
                  >
                    <Swords size={20} />
                    <strong>
                      Kılıç & Yay Talimi ({dailyUsage.train}/{dailyUsage.maxTrain} bugün)
                    </strong>
                    <small>
                      {trainExhausted
                        ? 'Bugünkü talim tamamlandı — yarın tekrar!'
                        : 'Tüm askerlere +24 Tecrübe (Terfi için)'}
                    </small>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* IN-GAME SAVE & MENU MODAL */}
        {sheet === 'menu' && (
          <InGameMenuModal
            activeSlot={activeSlot}
            slots={slots}
            currentState={state}
            muted={state.muted}
            musicMuted={!!state.musicMuted}
            sfxMuted={!!state.sfxMuted}
            pipMode={state.pipMode}
            tutorialActive={!state.tutorialDismissed}
            cloudUser={cloudUser}
            cloudSyncing={cloudSyncing}
            onManualSave={(sid) => {
              setActiveSlot(sid);
              persistSlot(sid, state, false, true);
            }}
            onLoadSlot={(sid) => handleContinueSlot(sid)}
            onDeleteSlot={handleDeleteSlot}
            onImportComplete={(sid, summary) => {
              handleImportComplete(sid, summary);
              if (sid === activeSlot) {
                handleContinueSlot(sid);
              }
            }}
            onCloudSynced={handleCloudSynced}
            onToggleTutorial={() => {
              const turningOn = !!state.tutorialDismissed;
              setState((s) => ({
                ...s,
                tutorialDismissed: !turningOn,
                tutorialStep: turningOn ? 0 : s.tutorialStep || 0,
              }));
              if (turningOn) {
                setSheet(null);
              }
            }}
            onToggleMute={() => setState((s) => ({ ...s, muted: !s.muted }))}
            onToggleMusicMute={() =>
              setState((s) => ({ ...s, muted: false, musicMuted: !s.musicMuted }))
            }
            onToggleSfxMute={() =>
              setState((s) => ({ ...s, muted: false, sfxMuted: !s.sfxMuted }))
            }
            onTogglePip={() => setState((s) => ({ ...s, pipMode: !s.pipMode }))}
            onSaveAndExit={handleSaveAndExit}
            onClose={() => setSheet(null)}
          />
        )}

        {/* CLIMATE & TIME CYCLE MODAL */}
        {sheet === 'climate' && (
          <div className="modal-backdrop" onClick={() => setSheet(null)}>
            <div className="sheet-card" onClick={(e) => e.stopPropagation()}>
              <div className="sheet-header">
                <div>
                  <div className="eyebrow">ZAMAN DÖNGÜSÜ & İKLİM ŞARTLARI</div>
                  <h2>
                    {seasonDef.icon} {seasonDef.name} — {dayInSeason}/{DAYS_PER_SEASON}. Gün
                  </h2>
                </div>
                <button className="icon-btn-sm" onClick={() => setSheet(null)}>✕</button>
              </div>

              <div className="rank-bar-box">
                <div className="rank-row">
                  <span>Mevsim İlerlemesi</span>
                  <span>
                    {state.season === 'kis'
                      ? `Bahara ${DAYS_PER_SEASON - dayInSeason + 1} gün`
                      : `Sonraki mevsime ${DAYS_PER_SEASON - dayInSeason + 1} gün`}
                  </span>
                </div>
                <div className="xp-track">
                  <div className="xp-fill" style={{ width: `${(dayInSeason / DAYS_PER_SEASON) * 100}%` }} />
                </div>
              </div>

              <div className="climate-grid">
                <div className="climate-box">
                  <small>ANLIK HAVA DURUMU</small>
                  <strong>{weatherDef.icon} {weatherDef.name}</strong>
                  <p>{weatherDef.travelTip}</p>
                </div>
                <div className="climate-box">
                  <small>GÜNÜN VAKTİ</small>
                  <strong>{timeDef.icon} {timeDef.name}</strong>
                  <p>{timeDef.effect}</p>
                </div>
              </div>

              <div className="climate-battle-note">
                <strong>⚔️ Savaş Etkisi:</strong> {weatherDef.battleTip}
              </div>

              <div className="economy-strip">
                <div>
                  <span>Günlük Erzak & Isınma</span>
                  <strong className="neg">
                    -{upkeep.azik} Azık{upkeep.kereste > 0 ? ` • -${upkeep.kereste} Kereste (Isınma)` : ''}
                  </strong>
                </div>
                <div>
                  <span>Sefer Süresi</span>
                  <strong>{travelMeta.label}</strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SHEETS */}
        {sheet === 'oba' && (
          <ObaSheet
            state={state}
            onUpgrade={(bid: BuildingId) => {
              const bDef = BUILDINGS[bid];
              const nextLv = state.buildings[bid];
              const nextSpec = bDef.levels[nextLv];
              const existingQueue = state.activeConstructions || [];
              const prevQueueDays = existingQueue.reduce((sum, item) => sum + item.daysRemaining, 0);
              sound.playBuild();
              setState((s) => upgradeBuilding(s, bid));
              if (nextSpec) {
                const cumDays = prevQueueDays + nextSpec.buildDays;
                flashSaveToast(
                  existingQueue.length > 0
                    ? `🔨 ${bDef.name} kuyruğa eklendi (#${existingQueue.length + 1} sıra • Toplam ⏳ ${cumDays} gün)`
                    : `🔨 ${bDef.name} (${nextSpec.title}) inşaatı başladı — ⏳ ${nextSpec.buildDays} gün`,
                  3000
                );
              }
            }}
            onLaunchCaravan={() => {
              setSheet(null);
              setActiveVignette({
                kind: 'caravan',
                title: 'Ticaret Kervanı Yola Çıkıyor',
                subtitle: 'ANADOLU KERVAN HATTI',
                resultHint: '🐪 Kervan hazırlandı (+13 Akçe/gün pasif gelir!)',
                durationMs: 2400,
                onComplete: () => setState((s) => launchPlayerCaravan(s)),
              });
            }}
            onOpenSmithy={() => {
              sound.playTabSwitch();
              setSheet('smithy');
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'smithy' && (
          <SmithySheet
            state={state}
            onForgeUpgrade={(slot) => {
              sound.playAnvilForge();
              setState((s) => forgeUpgradeEquipped(s, slot));
            }}
            onOpenOba={() => setSheet('oba')}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'divan_hall' && (
          <DivanHallSheet
            state={state}
            onConveneDivan={() => {
              sound.playGate();
              setSheet(null);
              setState((s) => conveneObaDivan(s));
              flashSaveToast('🏛️ Otağ Divanı kendi obanda toplandı (+10 Nam, +5 Dirlik)!', 2800);
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'stronghold' && (() => {
          const managedNode =
            state.nodes.find((n) => n.id === strongholdNodeId) ||
            (currentNode.controlledBy === 'player' && currentNode.id !== 'player_oba' ? currentNode : null);
          if (!managedNode) return null;
          return (
            <StrongholdManageSheet
              state={state}
              node={managedNode}
              onUpgradeGarrison={(nid) => {
                sound.playBuild();
                const curLv = managedNode.garrisonLevel || 0;
                const sp = GARRISON_SPECS[curLv];
                setState((s) => upgradeNodeGarrison(s, nid));
                flashSaveToast(
                  `🔨 ${managedNode.name} garnizon inşaatı başladı — ⏳ ${sp?.buildDays || 3} oyun günü!`,
                  2800
                );
              }}
              onAssignGovernor={(nid, cid) => {
                sound.playClick();
                setState((s) => assignNodeGovernor(s, nid, cid));
                flashSaveToast(
                  cid ? `👑 ${COMPANIONS[cid].name}, ${managedNode.name} valisi atandı!` : 'Vali görevden alındı.',
                  2400
                );
              }}
              onStationSoldier={(nid, sid) => {
                sound.playEquip();
                setState((s) => stationSoldierInNode(s, nid, sid));
                flashSaveToast(`🛡️ Asker ${managedNode.name} garnizonuna bırakıldı!`, 2200);
              }}
              onWithdrawSoldier={(nid, sid) => {
                sound.playClick();
                setState((s) => withdrawSoldierFromNode(s, nid, sid));
                flashSaveToast(`⚔️ Garnizon askeri bölüğüne geri alındı!`, 2200);
              }}
              onRestHere={(nid) => {
                setSheet(null);
                setActiveVignette({
                  kind: 'rest',
                  title: `${managedNode.name} Garnizonunda Dinlen`,
                  subtitle: 'YERLEŞKE İSTİRAHATI • ZAMAN İLERLİYOR',
                  resultHint: '🔥 Yaralılar iyileşiyor, +10 Dirlik & yarım gün (2 vakit) geçiyor...',
                  durationMs: 2500,
                  onComplete: () => {
                    setState((s) => restInStronghold(s, nid));
                    flashSaveToast(`⛺ ${managedNode.name} garnizonunda dinlenildi (+Dirlik & Can)`, 2400);
                  },
                });
              }}
              onRecruitHere={(role) => {
                sound.playRecruit(false);
                setState((s) => recruitSoldier(s, role, managedNode.id));
              }}
              onClose={() => setSheet(null)}
            />
          );
        })()}

        {sheet === 'squad' && (
          <SquadSheet
            state={state}
            initialTab={squadInitialTab}
            onPromote={(sid, role) => {
              // Fast, instant in-tab promotion without leaving the Bölük tab!
              sound.playPromote();
              setState((s) => promoteSoldier(s, sid, role));
            }}
            onRecruitCompanion={(cid) => {
              sound.playVictory();
              setState((s) => recruitCompanion(s, cid));
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'inventory' && (
          <InventorySheet
            state={state}
            onEquip={(itemId) => {
              sound.playEquip();
              setState((s) => equipItem(s, itemId));
            }}
            onUnequip={(slot) => {
              sound.playClick();
              setState((s) => unequipSlot(s, slot));
            }}
            onUseConsumable={(cid) => {
              if (cid === 'sandik') sound.playVictory();
              else if (cid === 'boru') sound.playHorn();
              else sound.playCamp();
              let feedbackMsg = '';
              setState((s) => {
                const res = useConsumable(s, cid);
                feedbackMsg = res.message;
                return res.state;
              });
              return feedbackMsg || 'Kullanıldı!';
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'arena' && (
          <ArenaDuelModal
            state={state}
            cityName={(insideNode || currentNode).name}
            onFinish={(won, wager, roundsCleared) => {
              const arenaNode = insideNode || currentNode;
              setState((s) =>
                resolveTournamentResult(s, won, wager, arenaNode.name, roundsCleared, arenaNode.id)
              );
              setSheet(null);
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'market' && (
          <MarketSheet
            state={state}
            node={insideNode || currentNode}
            initialTab={marketInitialTab}
            onBuySupply={(k, amt, cost) => {
              sound.playCoin();
              const label = k === 'azik' ? '🍞 Azık' : k === 'kereste' ? '🪵 Kereste' : '⛓️ Demir';
              const marketNodeId = (insideNode || currentNode).id;
              setState((s) => buySupply(s, k, amt, cost, marketNodeId));
              flashSaveToast(`🪙 +${amt} ${label} satın alındı (-${cost} Akçe)`, 2400);
            }}
            onBuyGood={(id: TradeGoodId, price: number) => {
              sound.playCoin();
              setState((s) => buyTradeGood(s, id, price));
              flashSaveToast(`🪙 1x ${TRADE_GOODS[id].name} satın alındı (-${price} Akçe)`, 2400);
            }}
            onSellGood={(id: TradeGoodId, price: number) => {
              sound.playCoin();
              setState((s) => sellTradeGood(s, id, price));
              flashSaveToast(`💰 1x ${TRADE_GOODS[id].name} satıldı (+${price} Akçe)`, 2400);
            }}
            onBuyConsumable={(cid, disc) => {
              sound.playCoin();
              const cdef = CONSUMABLES[cid];
              const price = Math.round(cdef.price * disc);
              setState((s) => buyConsumable(s, cid, disc));
              flashSaveToast(`🪙 ${cdef.icon} ${cdef.name} satın alındı (-${price} Akçe)`, 2600);
            }}
            onBuyEquip={(item: EquipmentItem, discount: number) => {
              sound.playCoin();
              const price = Math.round(item.value * discount);
              setState((s) => buyEquipment(s, item, discount));
              flashSaveToast(`🪙 ⚔️ ${item.name} satın alındı (-${price} Akçe)`, 2600);
            }}
            onSellItem={(idx) => {
              sound.playCoin();
              setState((s) => sellInventoryItem(s, idx));
            }}
            onFulfillContract={(nid) => {
              sound.playCoin();
              setState((s) => fulfillTradeContract(s, nid));
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'recruit' && (
          <RecruitSheet
            state={state}
            node={insideNode || currentNode}
            onRecruit={(role: SoldierRole, fromOwnOba: boolean) => {
              sound.playRecruit(fromOwnOba);
              setState((s) => recruitSoldier(s, role, (insideNode || currentNode).id));
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'diplomacy' && (
          <DiplomacySheet
            state={state}
            onAction={(tid, act) => {
              const tr = state.tribes[tid];
              setSheet(null);
              const title =
                act === 'gift'
                  ? `${tr.name}’na Hediye Heyeti`
                  : act === 'feast'
                    ? `${tr.name} ile Ortak Toy`
                    : `${tr.name} Ticaret Anlaşması`;
              const hint =
                act === 'gift'
                  ? '🎁 +18 İlişki kazanılıyor'
                  : act === 'feast'
                    ? '🔥 +22 İlişki & +6 Dirlik!'
                    : '📜 Kalıcı günlük ticaret geliri & +18 Nam!';
              setActiveVignette({
                kind: act === 'feast' ? 'feast' : 'diplomacy',
                title,
                subtitle: 'OBALAR ARASI DİPLOMASİ',
                resultHint: hint,
                durationMs: 2200,
                onComplete: () => setState((s) => tribeDiplomacyAction(s, tid, act)),
              });
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'character' && (
          <CharacterSheet
            state={state}
            initialTab={characterInitialTab}
            onOpenOba={() => setSheet('oba')}
            onOpenDiplomacy={() => setSheet('diplomacy')}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'quests' && (
          <QuestSheet
            state={state}
            initialTab={questInitialTab}
            onClaim={(qid) => {
              sound.playVictory();
              const cq = state.quests.find((x) => x.id === qid);
              if (cq) {
                flashSaveToast(`🏆 Görev Ödülü: +${cq.rewardAkce}🪙 Akçe • +${cq.rewardNam}👑 Nam`, 3000);
              }
              setSheet(null);
              setState((s) => claimQuestReward(s, qid));
            }}
            onFocusQuestNode={(nodeId) => {
              sound.playClick();
              setSheet(null);
              const target = state.nodes.find((n) => n.id === nodeId);
              if (!target) return;
              if (target.regionId !== state.activeRegionId) {
                setSelectedNodeId(null);
                setMapView('anatolia');
                flashSaveToast(`📍 ${target.name} diğer bölgede — Anadolu haritasından geç!`, 2800);
              } else if (state.currentNodeId === target.id && !inOpenField && target.walkable) {
                handleEnterNode(target.id);
              } else {
                setMapView('region');
                setSelectedNodeId(target.id);
              }
            }}
            onResetGame={handleResetGame}
            onClose={() => setSheet(null)}
          />
        )}

        {statInfoKey && (
          <StatInfoModal
            state={state}
            statKey={statInfoKey}
            onOpenCharacter={() => {
              setCharacterInitialTab('glossary');
              setSheet('character');
            }}
            onClose={() => setStatInfoKey(null)}
          />
        )}

        {/* LIVE 40-60s UNIT-CLASS TACTICAL BATTLE (Fortress/Bandit Node OR Roaming Warband / Road Ambush!) */}
        {activeBattleNode && (
          <BattleArena
            state={state}
            node={activeBattleNode}
            onUseConsumable={(cid) => {
              if (cid === 'boru') sound.playHorn();
              else if (cid === 'bileme') sound.playEquip();
              else sound.playCamp();
              const res = useConsumable(state, cid);
              setState(res.state);
              return res.message;
            }}
            onFinish={handleBattleFinish}
          />
        )}
        {!activeBattleNode && state.activeSkirmish && (
          <BattleArena
            state={state}
            skirmish={state.activeSkirmish}
            onUseConsumable={(cid) => {
              if (cid === 'boru') sound.playHorn();
              else if (cid === 'bileme') sound.playEquip();
              else sound.playCamp();
              const res = useConsumable(state, cid);
              setState(res.state);
              return res.message;
            }}
            onFinish={handleSkirmishFinish}
          />
        )}

        {/* DIALOGUES (NPC Quest Givers, Bilge, Enemy Parley, Mid-Journey Road Events) */}
        {state.activeDialogue && !activeBattleNode && !state.activeSkirmish && (
          <DialogueModal state={state} onChoice={handleDialogueChoice} />
        )}

        {/* ANIMATED OTAĞ DIVAN DECISION SUMMARY MODAL */}
        {state.lastDivanDecision && !state.activeDialogue && !activeBattleNode && !state.activeSkirmish && (
          <DivanDecisionModal
            decision={state.lastDivanDecision}
            onClose={() => setState((s) => ({ ...s, lastDivanDecision: null }))}
          />
        )}

        {/* BATTLE REPORT */}
        {state.lastBattleResult && !activeBattleNode && !state.activeSkirmish && !state.activeDialogue && (
          <BattleResultModal
            state={state}
            onClose={() => setState((s) => ({ ...s, lastBattleResult: null }))}
          />
        )}

        {/* GRAND UÇ BEYİ CORONATION & CHARTER FINALE MODAL */}
        {sheet === 'siege_prep' && (
          <KostantiniyeSiegePrepModal
            state={state}
            onBuildPrep={(prepId) => {
              sound.playBuild();
              setState((s) => buildKostantiniyeSiegePrep(s, prepId));
              flashSaveToast('🔥 Kuşatma hazırlığı tamamlandı — Kostantiniye surları zayıfladı!', 3200);
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {state.pendingFatihFinale &&
          !state.lastBattleResult &&
          !activeBattleNode &&
          !state.activeSkirmish &&
          !state.activeDialogue && (
            <FatihFinaleModal
              state={state}
              onContinueEmpire={() => {
                sound.playVictory();
                setState((s) => completeFatihFinale(s));
                flashSaveToast('👑 Kostantiniye Başkenti emrinde — Sonsuz Sefer açık!', 3600);
              }}
            />
          )}

        {state.pendingUcBeyiFinale &&
          !activeBattleNode &&
          !state.activeSkirmish &&
          !state.lastBattleResult &&
          !state.activeDialogue && (
            <UcBeyiFinaleModal
              state={state}
              onContinueWithCharter={(charter) => {
                sound.playVictory();
                setState((s) => completeUcBeyiFinale(s, charter));
                flashSaveToast('👑 Uç Beyliği Fermanın Mühürlendi! Anadolu Sultanlığına doğru sefere devam!', 3800);
              }}
              onFinishToMenu={(charter) => {
                sound.playSave();
                const sealed = completeUcBeyiFinale(state, charter);
                setState(sealed);
                persistSlot(activeSlot, sealed, false, false);
                runTransition(
                  `UÇ BEYİ ${state.playerName.toLocaleUpperCase('tr-TR')}`,
                  'Destanın mühürlendi ve kaydedildi — Ana Menüye dönülüyor...',
                  () => {
                    setSheet(null);
                    setSelectedNodeId(null);
                    setInMenu(true);
                  },
                  920
                );
              }}
            />
          )}

        {/* EPIC RANK ASCENSION CEREMONY (Adsız Savaşçı -> Bölük Komutanı -> Oba Beyi -> Sancak Beyi -> Uç Beyi -> Anadolu Sultanı!) */}
        {state.pendingRankUp &&
          !state.pendingUcBeyiFinale &&
          !activeBattleNode &&
          !state.activeSkirmish &&
          !state.lastBattleResult &&
          !state.activeDialogue && (
            <RankUpModal
              state={state}
              onClose={() => {
                sound.playClick();
                setState((s) => ({ ...s, pendingRankUp: null }));
              }}
            />
          )}

        {/* LIVE ANIMATED ACTIVITY VIGNETTE (Hunt, Train, Rest, Feast, Build, Caravan, Promote, Diplomacy) */}
        {activeVignette && (
          <ActionVignetteModal
            vignette={activeVignette}
            onDone={() => setActiveVignette(null)}
          />
        )}

        {/* OPTIONAL NON-BLOCKING ONBOARDING GUIDE (Dismissible anytime, re-openable from Menu) */}
        {!state.tutorialDismissed &&
          !state.activeDialogue &&
          !activeBattleNode &&
          !state.activeSkirmish &&
          !sheet &&
          !activeVignette &&
          !state.lastBattleResult &&
          !state.pendingRankUp &&
          !state.pendingUcBeyiFinale &&
          !state.pendingTacticUnlock &&
          !state.lastDivanDecision &&
          !selectedNode &&
          !selectedRoaming && (
            <OnboardingGuide
              step={state.tutorialStep || 0}
              onChangeStep={(nextStep) => setState((s) => ({ ...s, tutorialStep: nextStep }))}
              onDismiss={() => setState((s) => ({ ...s, tutorialDismissed: true }))}
            />
          )}

        {/* GLOBAL SHORT NOTIFICATION TOAST (visible on map & inside settlements!) */}
        {saveToast && <div className="save-toast feedback-pop">{saveToast}</div>}

        {/* BEYLİK NİŞANI / ACHIEVEMENT UNLOCKED BANNER */}
        {achievementBanner && !questBanner && !activeBattleNode && !state.activeSkirmish && (
          <button
            key={achievementBanner.id}
            className="quest-toast completed achievement-toast"
            onClick={() => {
              sound.playClick();
              setAchievementBanner(null);
              setCharacterInitialTab('chronicle');
              setSheet('character');
            }}
          >
            <div className="qt-shine" />
            <div className="qt-seal">{achievementBanner.ach.icon}</div>
            <div className="qt-body">
              <span className="qt-eyebrow">🏅 YENİ BEYLİK NİŞANI KAZANILDI!</span>
              <strong>
                {achievementBanner.ach.title}
                {achievementBanner.extraCount > 0 ? ` (+${achievementBanner.extraCount} nişan)` : ''}
              </strong>
              <small>{achievementBanner.ach.desc} • Sefer Karnesini açmak için dokun</small>
            </div>
            <div className="qt-progress" />
          </button>
        )}

        {/* CONSTRUCTION COMPLETED BANNER */}
        {buildBanner && !questBanner && !activeBattleNode && !state.activeSkirmish && (
          <button
            key={buildBanner.id}
            className="quest-toast completed"
            onClick={() => {
              sound.playClick();
              setBuildBanner(null);
              setSheet('oba');
            }}
          >
            <div className="qt-shine" />
            <div className="qt-seal">🏗️</div>
            <div className="qt-body">
              <span className="qt-eyebrow">İNŞAAT TAMAMLANDI!</span>
              <strong>{buildBanner.name} → {buildBanner.title} (Sv.{buildBanner.level})</strong>
              <small>Ustalar inşaatı bitirdi • Otağ & İnşa panelini açmak için dokun</small>
            </div>
            <div className="qt-progress" />
          </button>
        )}

        {/* PROMOTION READY NOTIFICATION BANNER */}
        {promoBanner && !questBanner && !buildBanner && !activeBattleNode && !state.activeSkirmish && (
          <button
            key={promoBanner.id}
            className="quest-toast completed promo-toast"
            onClick={() => {
              sound.playClick();
              setPromoBanner(null);
              setSquadInitialTab('troops');
              setSheet('squad');
            }}
          >
            <div className="qt-shine" />
            <div className="qt-seal">🎖️</div>
            <div className="qt-body">
              <span className="qt-eyebrow">TERFİ HAZIR!</span>
              <strong>{promoBanner.count} Asker Rütbe Atlayabilir</strong>
              <small>Bölük sekmesini açıp tek dokunuşla terfi ettir!</small>
            </div>
            <div className="qt-progress" />
          </button>
        )}

        {/* CINEMATIC QUEST ACCEPTED / COMPLETED BANNER */}
        {questBanner && (
          <button
            key={questBanner.id}
            className={`quest-toast ${questBanner.kind}`}
            onClick={() => {
              sound.playClick();
              const openSheet = questBanner.kind === 'completed' || questBanner.kind === 'accepted';
              const targetTab = questBanner.category;
              setQuestBanner(null);
              if (openSheet) {
                setQuestInitialTab(targetTab);
                setSheet('quests');
              }
            }}
          >
            <div className="qt-shine" />
            <div className="qt-seal">
              {questBanner.kind === 'failed' ? '⌛' : questBanner.kind === 'completed' ? '🏆' : '📜'}
            </div>
            <div className="qt-body">
              <span className="qt-eyebrow">
                {questBanner.kind === 'failed'
                  ? 'GÖREV TAMAMLANAMADI!'
                  : questBanner.kind === 'completed'
                    ? 'GÖREV TAMAMLANDI!'
                    : 'YENİ GÖREV ALINDI'}
              </span>
              <strong>{questBanner.title}</strong>
              <small>{questBanner.sub}</small>
            </div>
            <div className="qt-progress" />
          </button>
        )}

        {/* CINEMATIC SCENE TRANSITION CURTAIN */}
        {transitionBanner && (
          <div className="scene-curtain">
            <div className="curtain-emblem">⚔️</div>
            <h2>{transitionBanner.title}</h2>
            <p>{transitionBanner.sub}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
