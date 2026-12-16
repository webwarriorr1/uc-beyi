import React, { useEffect, useMemo, useState } from 'react';
import {
  buyEquipment,
  buySupply,
  buyTradeGood,
  claimQuestReward,
  computeQuickSquadPower,
  createInitialState,
  enterSettlement,
  equipItem,
  getActiveMainQuest,
  getDailyPassiveIncome,
  getDailyUpkeep,
  getRegionTravelDetails,
  getSquadCap,
  getTravelDetails,
  launchPlayerCaravan,
  leaveSettlement,
  performCampAction,
  promoteSoldier,
  recruitCompanion,
  recruitSoldier,
  removeRoamingEntity,
  resolveBattleOutcome,
  resolveDialogueChoice,
  resolveRaidByGarrison,
  resolveRaidDefenseDefeat,
  resolveRaidDefenseVictory,
  resolveTournamentResult,
  sellInventoryItem,
  sellTradeGood,
  tavernFeast,
  travelToNode,
  travelToRegion,
  tribeDiplomacyAction,
  unequipSlot,
  upgradeBuilding,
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
import { buildSettlementNpcDialogue } from './data/events';
import { BUILDINGS, DAYS_PER_SEASON, RANKS, REGIONS, SEASON_INFO, SOLDIER_ROLES, TIME_INFO, WEATHER_INFO } from './data/worldData';
import { sound } from './engine/sound';
import { checkForFreshBuild, forceFreshReload } from './version';
import { ActionVignetteModal, ActiveVignette } from './components/ActionVignetteModal';
import {
  BuildingId,
  DialogueChoice,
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
import {
  BattleResultModal,
  DialogueModal,
  DiplomacySheet,
  InventorySheet,
  MarketSheet,
  ObaSheet,
  QuestSheet,
  SquadSheet,
} from './components/GamePanels';
import {
  Backpack,
  Compass,
  DoorOpen,
  Flame,
  Globe2,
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

type ActiveSheet = null | 'oba' | 'squad' | 'inventory' | 'market' | 'diplomacy' | 'quests' | 'camp' | 'climate' | 'menu' | 'arena';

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

  const [state, setState] = useState<GameState>(() => createInitialState());
  const [mapView, setMapView] = useState<'region' | 'anatolia'>('region');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<ActiveSheet>(null);
  const [activeMarch, setActiveMarch] = useState<ActiveMarch | null>(null);
  const [transitionBanner, setTransitionBanner] = useState<{ title: string; sub: string } | null>(null);
  const [activeVignette, setActiveVignette] = useState<ActiveVignette | null>(null);
  const [questBanner, setQuestBanner] = useState<{
    id: number;
    kind: 'accepted' | 'completed';
    title: string;
    sub: string;
  } | null>(null);
  const [questDockPulse, setQuestDockPulse] = useState(false);
  const [resPulse, setResPulse] = useState<{ akce?: 'up' | 'down'; azik?: 'up' | 'down'; power?: 'up' | 'down'; moral?: 'up' | 'down' }>({});
  const prevResRef = React.useRef({ akce: 75, azik: 18, power: 0, moral: 80 });
  const prevQuestSnapRef = React.useRef<Record<string, { accepted: boolean; completed: boolean }> | null>(null);
  const questTimerRef = React.useRef<number | null>(null);

  const showQuestBanner = (kind: 'accepted' | 'completed', title: string, sub: string) => {
    const id = Date.now() + Math.random();
    setQuestBanner({ id, kind, title, sub });
    setQuestDockPulse(true);
    if (questTimerRef.current !== null) clearTimeout(questTimerRef.current);
    questTimerRef.current = window.setTimeout(() => {
      setQuestBanner((cur) => (cur?.id === id ? null : cur));
    }, kind === 'completed' ? 4000 : 3400);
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
  stateRef.current = state;
  inMenuRef.current = inMenu;
  slotRef.current = activeSlot;

  const flashSaveToast = (msg: string) => {
    setSaveToast(msg);
    setTimeout(() => {
      setSaveToast((cur) => (cur === msg ? null : cur));
    }, 1800);
  };

  const persistSlot = (slotId: SaveSlotId, targetState: GameState, autoSaved: boolean, showToast = false) => {
    saveToSlot(slotId, targetState, autoSaved);
    setSlots(listSaveSlots());
    if (showToast) {
      flashSaveToast(autoSaved ? `💾 Otomatik kaydedildi (Yuva ${slotId})` : `✓ Yuva ${slotId}’e kaydedildi`);
    }
  };

  // Keep sound muted & live scene/weather ambience synced
  useEffect(() => {
    sound.muted = state.muted;
    const activeInside = state.insideNodeId
      ? state.nodes.find((n) => n.id === state.insideNodeId) || null
      : null;
    const currentScene = state.activeBattleNodeId
      ? 'battle'
      : activeInside
        ? activeInside.type === 'city'
          ? 'city'
          : 'oba'
        : 'map';
    sound.syncAmbience(state.weather || 'acik', !inMenu && state.started, currentScene);
  }, [state.muted, state.weather, state.activeBattleNodeId, state.insideNodeId, state.nodes, inMenu, state.started]);

  // Continuous galloping horse hooves for the EXACT duration of marching across the map
  useEffect(() => {
    if (activeMarch && !state.muted) {
      sound.startMarchLoop();
      return () => sound.stopMarchLoop();
    }
    sound.stopMarchLoop();
  }, [activeMarch, state.muted]);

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

  const activeRegion = REGIONS.find((r) => r.id === state.activeRegionId) || REGIONS[0];
  const activeMainQuest = getActiveMainQuest(state);
  const rankDef = RANKS.find((r) => r.id === state.rank) || RANKS[0];
  const seasonDef = SEASON_INFO[state.season];
  const weatherDef = WEATHER_INFO[state.weather || 'acik'];
  const timeDef = TIME_INFO[state.timeOfDay || 'ogle'];
  const travelMeta = getTravelDetails(state);
  const dayInSeason = ((state.day - 1) % DAYS_PER_SEASON) + 1;
  const squadPower = computeQuickSquadPower(state);
  const readyQuestsCount = state.quests.filter((q) => q.accepted && q.completed && !q.claimed).length;
  const upkeep = getDailyUpkeep(state);
  const income = getDailyPassiveIncome(state);

  const activeBattleNode = state.activeBattleNodeId
    ? state.nodes.find((n) => n.id === state.activeBattleNodeId) || null
    : null;

  const handleSelectRegion = (regionId: RegionId) => {
    if (activeMarch) return;
    if (regionId === state.activeRegionId) {
      sound.playClick();
      setSelectedNodeId(null);
      setMapView('region');
      return;
    }
    const fromReg = REGIONS.find((r) => r.id === state.activeRegionId) || REGIONS[0];
    const toReg = REGIONS.find((r) => r.id === regionId);
    if (!toReg) return;

    setSelectedNodeId(null);
    const regTravel = getRegionTravelDetails(state, state.activeRegionId, regionId);
    const durationMs = regTravel.durationMs;
    setActiveMarch({
      fromX: fromReg.x,
      fromY: fromReg.y,
      toX: toReg.x,
      toY: toReg.y,
      targetName: toReg.name,
      startTime: performance.now(),
      durationMs,
      subLabel: regTravel.label,
    });

    setTimeout(() => {
      setActiveMarch(null);
      setState((s) => travelToRegion(s, regionId));
      setMapView('region');
    }, durationMs);
  };

  const handleSelectNode = (node: MapNode) => {
    if (activeMarch) return;
    sound.playClick();
    setSelectedNodeId(node.id);
  };

  const handleTravel = (targetId: string) => {
    if (activeMarch) return;
    const target = state.nodes.find((n) => n.id === targetId);
    if (!target) return;

    setSelectedNodeId(null);
    const durationMs = travelMeta.durationMs;
    setActiveMarch({
      fromX: currentNode.x,
      fromY: currentNode.y,
      toX: target.x,
      toY: target.y,
      targetName: target.name,
      startTime: performance.now(),
      durationMs,
    });

    setTimeout(() => {
      setActiveMarch(null);
      setState((s) => travelToNode(s, targetId));
    }, durationMs);
  };

  const handleEnterNode = (nodeId: string) => {
    sound.playGate();
    setSelectedNodeId(null);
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
    else if (action === 'open_market') setSheet('market');
    else if (action === 'open_camp') setSheet('camp');
    else if (action === 'open_diplomacy') setSheet('diplomacy');
    else if (action === 'open_squad') setSheet('squad');
    else if (action === 'talk_lord') {
      setState((s) => ({ ...s, activeDialogue: buildSettlementNpcDialogue(s, insideNode, 'lord') }));
    } else if (action === 'talk_bilge') {
      setState((s) => ({ ...s, activeDialogue: buildSettlementNpcDialogue(s, insideNode, 'bilge') }));
    } else if (action === 'talk_turgut') {
      setState((s) => ({ ...s, activeDialogue: buildSettlementNpcDialogue(s, insideNode, 'turgut') }));
    } else if (action === 'talk_crier') {
      setState((s) => ({ ...s, activeDialogue: buildSettlementNpcDialogue(s, insideNode, 'crier') }));
    }
  };

  const handleTapRoaming = (entity: RoamingEntity) => {
    sound.playClick();
    setState((s) => removeRoamingEntity(s, entity.id));
    if (entity.kind === 'caravan') {
      setState((s) => ({
        ...s,
        activeDialogue: {
          id: `roam_car_${entity.id}`,
          title: entity.name,
          speakerName: 'Kervanbaşı',
          speakerRole: 'Gezgin Anadolu Tüccarı',
          portrait: 'elci',
          text: `"Selam olsun Beyim! ${entity.name} ile yola çıktık. Yolda eşkıya kol geziyor; bize kısa bir eşlik eder misin, yoksa başka bir niyetin mi var?"`,
          choices: [
            {
              id: 'escort_roam',
              label: 'Kervana Eşlik Et (-2 Azık)',
              hint: '+48 Akçe, +12 Nam, +4 Dirlik',
              tone: 'diplomatic',
              disabled: s.azik < 2,
              action: 'event_effect',
              effect: {
                azik: -2,
                akce: 48,
                nam: 12,
                moral: 4,
                logText: `${entity.name} güvenceye alındı; tüccar +48 Akçe kese bıraktı!`,
              },
            },
            {
              id: 'raid_roam',
              label: 'Kervanı Yağmala!',
              hint: '+85 Akçe, +8 Azık ama -16 Nam, -8 Dirlik',
              tone: 'danger',
              action: 'event_effect',
              effect: {
                akce: 85,
                azik: 8,
                nam: -16,
                moral: -8,
                logText: `${entity.name} yağmalandı (+85 Akçe, -16 Nam).`,
              },
            },
            { id: 'leave_roam', label: 'Yolun açık olsun', action: 'close' },
          ],
        },
      }));
    } else {
      const patrolPow = entity.power || Math.max(30, Math.round(squadPower * 0.78));
      setState((s) => ({
        ...s,
        activeDialogue: {
          id: `roam_pat_${entity.id}`,
          title: entity.name,
          speakerName: 'Devriye Başı',
          speakerRole: 'Gezen Eşkıya Kolu',
          portrait: 'komutan',
          text: `"Vay vay, yolda av bulduk! ${patrolPow} gücündeki adamlarımla etrafını sardık. Çarpışacak mısın?"`,
          choices: [
            {
              id: 'ambush_patrol',
              label: 'Pusu Atıp Dağıt! (Hızlı Çarpışma)',
              hint: squadPower >= patrolPow ? 'Üstünlük sende! (+55 Akçe, +16 Nam)' : 'Riskli çarpışma!',
              tone: 'bold',
              action: 'event_effect',
              effect:
                squadPower >= patrolPow * 0.85
                  ? {
                      akce: 55,
                      azik: 5,
                      nam: 16,
                      moral: 6,
                      damageSquad: 8,
                      logText: `${entity.name} pusuya düşürülüp dağıtıldı (+55 Akçe, +16 Nam)!`,
                    }
                  : {
                      akce: -20,
                      moral: -10,
                      damageSquad: 18,
                      logText: `${entity.name} sert çıktı; yaralanıp geri çekildin (-20 Akçe).`,
                    },
            },
            { id: 'avoid_patrol', label: 'İzini Kaybettirip Uzaklaş', action: 'close' },
          ],
        },
      }));
    }
  };

  const handleCampAction = (action: 'rest' | 'hunt' | 'train') => {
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
        subtitle: 'KAMP ATEŞİ',
        resultHint: '🔥 Yaralılar iyileşiyor & +10 Dirlik',
        durationMs: 2300,
        onComplete: () => setState((s) => performCampAction(s, 'rest')),
      });
    }
  };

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
      showQuestBanner(
        'completed',
        newlyCompleted.title,
        `Ödül hazır (+${newlyCompleted.rewardAkce}🪙, +${newlyCompleted.rewardNam} Nam) — Almak için dokun!`
      );
      return;
    }

    const newlyAccepted = state.quests.find((q) => q.accepted && !prev[q.id]?.accepted);
    if (newlyAccepted) {
      sound.playQuestAccept();
      showQuestBanner('accepted', newlyAccepted.title, newlyAccepted.shortObjective);
    }
  }, [state.quests, inMenu, state.started]);

  const handleDialogueChoice = (choice: DialogueChoice) => {
    if (choice.action === 'claim_quest') {
      sound.playVictory();
    } else if (choice.action !== 'accept_quest') {
      sound.playClick();
    }
    setState((s) => resolveDialogueChoice(s, choice));
  };

  const handleBattleFinish = (
    outcome: 'victory' | 'defeat' | 'retreat',
    allyTribeId: TribeId | null,
    playerHpRemainingRatio: number
  ) => {
    setState((s) => resolveBattleOutcome(s, outcome, allyTribeId, playerHpRemainingRatio));
  };

  const handleContinueSlot = (slotId: SaveSlotId) => {
    const loaded = loadFromSlot(slotId);
    if (!loaded) return;
    runTransition(
      `${loaded.playerName} Seferi`,
      `Yuva ${slotId} • Gün ${loaded.day} yükleniyor...`,
      () => {
        setActiveSlot(slotId);
        setState(loaded);
        sound.muted = loaded.muted;
        setSheet(null);
        setSelectedNodeId(null);
        setMapView('region');
        setInMenu(false);
      },
      680
    );
  };

  const handleStartNewInSlot = (slotId: SaveSlotId, playerName: string) => {
    const fresh: GameState = {
      ...createInitialState(),
      started: true,
      playerName,
      soldiers: createInitialState().soldiers.map((s) =>
        s.isHero ? { ...s, name: `${playerName} (Sen)` } : s
      ),
    };
    runTransition(
      'SANCAK AÇILIYOR',
      `${playerName} için yeni Anadolu seferi başlıyor...`,
      () => {
        setActiveSlot(slotId);
        setState(fresh);
        persistSlot(slotId, fresh, false, false);
        setSheet(null);
        setSelectedNodeId(null);
        setMapView('region');
        setInMenu(false);
      },
      760
    );
  };

  const handleDeleteSlot = (slotId: SaveSlotId) => {
    deleteSlot(slotId);
    setSlots(listSaveSlots());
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
          onContinue={handleContinueSlot}
          onStartNew={handleStartNewInSlot}
          onDeleteSlot={handleDeleteSlot}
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
                activeMarch={activeMarch}
                onSelectNode={handleSelectNode}
                onSelectRegion={handleSelectRegion}
                onTapRoaming={handleTapRoaming}
              />

              {/* FORTRESS RAID ALERT BANNER */}
              {state.activeRaid && !activeMarch && (
                <div className="raid-alert-bar">
                  <div className="raid-text">
                    <strong>🚨 BASKIN: {state.activeRaid.nodeName}</strong>
                    <small>{state.activeRaid.daysLeft} gün içinde savunulmazsa yağmalanır!</small>
                  </div>
                  <div className="raid-btns">
                    <button
                      className="btn-sm primary"
                      onClick={() => {
                        if (squadPower >= (state.activeRaid?.enemyPower || 50) * 0.85) {
                          sound.playVictory();
                          setState((s) => resolveRaidDefenseVictory(s));
                        } else {
                          sound.playAlert();
                          setState((s) => resolveRaidDefenseDefeat(s));
                        }
                      }}
                    >
                      Savun!
                    </button>
                    <button
                      className="btn-sm secondary"
                      disabled={state.akce < 40}
                      onClick={() => {
                        sound.playCoin();
                        setState((s) => resolveRaidByGarrison(s));
                      }}
                    >
                      40🪙
                    </button>
                  </div>
                </div>
              )}

              {activeMarch && (
                <div className="march-banner">
                  🐎 <strong>{activeMarch.targetName}</strong> yönüne sefer ediliyor
                  {activeMarch.subLabel ? ` (${activeMarch.subLabel})` : '...'}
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
                    <strong>{mapView === 'anatolia' ? 'Anadolu Haritası' : activeRegion.name}</strong>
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

              {saveToast && <div className="save-toast">{saveToast}</div>}

              {/* CRYSTAL-CLEAR SINGLE ACTIVE OBJECTIVE BAR */}
              {activeMainQuest && !selectedNode && (
                <button
                  className={`objective-banner ${state.pipMode ? 'shifted-for-pip' : ''}`}
                  onClick={() => {
                    sound.playClick();
                    setSheet('quests');
                  }}
                >
                  <Target size={14} className="obj-icon" />
                  <span className="obj-text">
                    {activeMainQuest.completed
                      ? `✅ Ödül Hazır: ${activeMainQuest.title} (Dokun)`
                      : `Hedef: ${activeMainQuest.shortObjective}`}
                  </span>
                </button>
              )}

              {/* CONTEXTUAL NODE POPOVER WHEN USER TAPS A SETTLEMENT */}
              {selectedNode && mapView === 'region' && (
                <div className="node-popover">
                  <div className="pop-head">
                    <div>
                      <div className="eyebrow">
                        {selectedNode.subtitle}
                        {selectedNode.controlledBy === 'player' && selectedNode.type !== 'oba'
                          ? ' • SENİN SANCAĞIN'
                          : ''}
                      </div>
                      <h3>{selectedNode.name}</h3>
                    </div>
                    <button className="icon-btn-xs" onClick={() => setSelectedNodeId(null)}>✕</button>
                  </div>
                  <p className="pop-desc">{selectedNode.description}</p>

                  {selectedNode.controlledBy === 'enemy' && (
                    <div className="pop-threat">
                      ⚔ Düşman Gücü: <strong>{selectedNode.enemyPower}</strong> • Senin Gücün: <strong>{squadPower}</strong>
                    </div>
                  )}

                  <div className="pop-actions">
                    {selectedNode.id === currentNode.id ? (
                      <>
                        {selectedNode.walkable && (
                          <button
                            className="btn-primary full"
                            onClick={() => handleEnterNode(selectedNode.id)}
                          >
                            <DoorOpen size={15} /> {selectedNode.name} İçine Gir & Gez
                          </button>
                        )}
                        {!selectedNode.walkable && (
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
                        )}
                      </>
                    ) : (
                      <button
                        className={`btn-primary full ${selectedNode.controlledBy === 'enemy' ? 'danger-btn' : ''}`}
                        onClick={() => handleTravel(selectedNode.id)}
                      >
                        <Compass size={15} />{' '}
                        {selectedNode.controlledBy === 'enemy'
                          ? `Sefere Çık (${travelMeta.label} • Savaş!)`
                          : `Buraya Git (${travelMeta.label})`}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* CLEAN, UNCLUTTERED BOTTOM THUMB HUD */}
        <div className="bottom-hud">
          {/* 4 Clear Labeled Resources with subtle gain/loss pulse */}
          <div className="res-bar-4">
            <div className={`res-tile ${resPulse.akce ? `pulse-${resPulse.akce}` : ''}`}>
              <small>AKÇE</small>
              <strong>🪙 {state.akce}</strong>
            </div>
            <div className={`res-tile ${state.azik <= upkeep.azik * 2 ? 'low' : ''} ${resPulse.azik ? `pulse-${resPulse.azik}` : ''}`}>
              <small>AZIK</small>
              <strong>🍞 {state.azik}</strong>
            </div>
            <div className={`res-tile ${resPulse.power ? `pulse-${resPulse.power}` : ''}`}>
              <small>GÜÇ</small>
              <strong>⚔️ {squadPower}</strong>
            </div>
            <div className={`res-tile ${state.moral < 40 ? 'low' : ''} ${resPulse.moral ? `pulse-${resPulse.moral}` : ''}`}>
              <small>DİRLİK</small>
              <strong>🔥 {state.moral}</strong>
            </div>
          </div>

          {/* Primary Location Action Button (only on map) */}
          {!insideNode && mapView === 'region' && (
            <div className="primary-loc-bar">
              {currentNode.walkable ? (
                <button
                  className="btn-enter-place"
                  onClick={() => handleEnterNode(currentNode.id)}
                >
                  <DoorOpen size={16} />
                  <span>{currentNode.name} İçine Gir & Gez</span>
                </button>
              ) : (
                <button
                  className="btn-enter-place"
                  onClick={() => {
                    sound.playClick();
                    setSheet(currentNode.type === 'caravanserai' ? 'market' : 'camp');
                  }}
                >
                  <Flame size={16} />
                  <span>
                    {currentNode.name} — {currentNode.type === 'caravanserai' ? 'Pazar & Asker Al' : 'Kamp Kur & Avlan'}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Clean 4-Button Navigation Dock (Anadolu, Bölük, Envanter, Görevler) */}
          <div className="nav-dock-4">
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
                  setMapView((v) => (v === 'region' ? 'anatolia' : 'region'));
                }
              }}
            >
              {insideNode ? <MapIcon size={18} /> : mapView === 'region' ? <Globe2 size={18} /> : <MapIcon size={18} />}
              <span>{insideNode ? 'Haritaya Dön' : mapView === 'region' ? 'Anadolu' : 'Bölge'}</span>
            </button>

            <button
              className={`dock-btn ${sheet === 'squad' ? 'active' : ''}`}
              onClick={() => {
                sound.playClick();
                setSheet('squad');
              }}
            >
              <Shield size={18} />
              <span>Bölük ({state.soldiers.length}/{getSquadCap(state)})</span>
            </button>

            <button
              className={`dock-btn ${sheet === 'inventory' ? 'active' : ''}`}
              onClick={() => {
                sound.playClick();
                setSheet('inventory');
              }}
            >
              <Backpack size={18} />
              <span>Envanter</span>
            </button>

            <button
              className={`dock-btn ${sheet === 'quests' ? 'active' : ''} ${questDockPulse ? 'quest-pulse' : ''}`}
              onClick={() => {
                sound.playClick();
                setSheet('quests');
              }}
            >
              <div className="badge-wrap">
                <ScrollText size={18} />
                {readyQuestsCount > 0 && <span className="red-dot">{readyQuestsCount}</span>}
              </div>
              <span>Görevler</span>
            </button>
          </div>
        </div>

        {/* CAMP ACTION SHEET */}
        {sheet === 'camp' && (
          <div className="modal-backdrop" onClick={() => setSheet(null)}>
            <div className="sheet-card" onClick={(e) => e.stopPropagation()}>
              <div className="sheet-header">
                <div>
                  <div className="eyebrow">HAYATTA KALMA & DİNLENME</div>
                  <h2>Kamp — {currentNode.name}</h2>
                </div>
                <button className="icon-btn-sm" onClick={() => setSheet(null)}>✕</button>
              </div>
              <p className="item-desc">
                1 Vakit ilerler • Günlük gider: -{upkeep.akce}🪙 -{upkeep.azik}🍞{upkeep.kereste > 0 ? ` -${upkeep.kereste}🪵` : ''} • Gelir: +{income.akce}🪙 +{income.azik}🍞
              </p>
              <div className="camp-grid">
                {(insideNode?.type === 'city' || currentNode.type === 'city') && (
                  <>
                    <button
                      className="camp-card highlight-card"
                      disabled={state.lastTournamentDay === state.day}
                      onClick={() => {
                        sound.playHorn();
                        setSheet('arena');
                      }}
                    >
                      <Swords size={20} />
                      <strong>⚔️ Meydan Kılıç Turnuvasına Katıl</strong>
                      <small>
                        {state.lastTournamentDay === state.day
                          ? 'Bugünkü turnuva bitti — yarın tekrar düzenlenecek!'
                          : 'Günde 1 kez canlı 1v1 düello — Akçe & Nam kazan'}
                      </small>
                    </button>
                    <button
                      className="camp-card"
                      disabled={state.akce < 20}
                      onClick={() => {
                        setSheet(null);
                        setActiveVignette({
                          kind: 'feast',
                          title: 'Handa Aş & Şerbet İkramı',
                          subtitle: `${(insideNode || currentNode).name.toLocaleUpperCase('tr-TR')} HANI`,
                          resultHint: '🍲 +16 Dirlik & tüm askerlere +18 Can!',
                          durationMs: 2200,
                          onComplete: () => setState((s) => tavernFeast(s)),
                        });
                      }}
                    >
                      <Flame size={20} />
                      <strong>🍲 Handa Aş & Şerbet İkram Et (20 Akçe)</strong>
                      <small>Gün geçmeden +16 Dirlik ve tüm askerlere +18 Can!</small>
                    </button>
                  </>
                )}
                <button className="camp-card" onClick={() => handleCampAction('rest')}>
                  <Tent size={20} />
                  <strong>Dinlen & Yaraları Sar</strong>
                  <small>Asker canı yenilenir, yaralılar iyileşir, +10 Dirlik</small>
                </button>
                <button className="camp-card" onClick={() => handleCampAction('hunt')}>
                  <Trees size={20} />
                  <strong>Avlan & Odun Topla</strong>
                  <small>{currentNode.terrain === 'orman' ? 'Ormanda çok bereketli!' : 'Azık ve kereste topla'}</small>
                </button>
                <button className="camp-card" onClick={() => handleCampAction('train')}>
                  <Swords size={20} />
                  <strong>Kılıç & Yay Talimi</strong>
                  <small>Tüm askerlere +24 Tecrübe (Terfi için)</small>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* IN-GAME SAVE & MENU MODAL */}
        {sheet === 'menu' && (
          <InGameMenuModal
            activeSlot={activeSlot}
            slots={slots}
            muted={state.muted}
            pipMode={state.pipMode}
            onManualSave={(sid) => {
              setActiveSlot(sid);
              persistSlot(sid, state, false, true);
            }}
            onLoadSlot={(sid) => handleContinueSlot(sid)}
            onDeleteSlot={handleDeleteSlot}
            onToggleMute={() => setState((s) => ({ ...s, muted: !s.muted }))}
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
              const lvTitle = bDef.levels[nextLv]?.title || bDef.name;
              setSheet(null);
              setActiveVignette({
                kind: 'build',
                title: `${bDef.name} İnşası`,
                subtitle: lvTitle.toLocaleUpperCase('tr-TR'),
                resultHint: `🔨 ${lvTitle} yükseliyor (+12 Nam)`,
                durationMs: 2400,
                onComplete: () => setState((s) => upgradeBuilding(s, bid)),
              });
            }}
            onLaunchCaravan={() => {
              setSheet(null);
              setActiveVignette({
                kind: 'caravan',
                title: 'Ticaret Kervanı Yola Çıkıyor',
                subtitle: 'ANADOLU KERVAN HATTI',
                resultHint: '🐪 Kervan hazırlandı (+18 Akçe/gün pasif gelir!)',
                durationMs: 2400,
                onComplete: () => setState((s) => launchPlayerCaravan(s)),
              });
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'squad' && (
          <SquadSheet
            state={state}
            onPromote={(sid, role) => {
              const sol = state.soldiers.find((x) => x.id === sid);
              const rDef = SOLDIER_ROLES[role];
              setSheet(null);
              setActiveVignette({
                kind: 'promote',
                title: `${sol?.name || 'Asker'} — ${rDef.name}`,
                subtitle: 'SANCAK & TERFİ TÖRENİ',
                resultHint: `🎖️ ${rDef.name} rütbesine terfi (+6 Nam)!`,
                durationMs: 2100,
                onComplete: () => setState((s) => promoteSoldier(s, sid, role)),
              });
            }}
            onEquip={(itemId) => {
              sound.playEquip();
              setState((s) => equipItem(s, itemId));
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
            canSellHere={
              currentNode.type === 'city' ||
              currentNode.type === 'caravanserai' ||
              currentNode.type === 'tribe' ||
              currentNode.type === 'oba'
            }
            onEquip={(itemId) => {
              sound.playEquip();
              setState((s) => equipItem(s, itemId));
            }}
            onUnequip={(slot) => {
              sound.playClick();
              setState((s) => unequipSlot(s, slot));
            }}
            onSellItem={(idx) => {
              sound.playCoin();
              setState((s) => sellInventoryItem(s, idx));
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'arena' && (
          <ArenaDuelModal
            state={state}
            cityName={(insideNode || currentNode).name}
            onFinish={(won, wager) => {
              setState((s) => resolveTournamentResult(s, won, wager, (insideNode || currentNode).name));
              setSheet(null);
            }}
            onClose={() => setSheet(null)}
          />
        )}

        {sheet === 'market' && (
          <MarketSheet
            state={state}
            node={insideNode || currentNode}
            onBuySupply={(k, amt, cost) => {
              sound.playCoin();
              setState((s) => buySupply(s, k, amt, cost));
            }}
            onBuyGood={(id: TradeGoodId, price: number) => {
              sound.playCoin();
              setState((s) => buyTradeGood(s, id, price));
            }}
            onSellGood={(id: TradeGoodId, price: number) => {
              sound.playCoin();
              setState((s) => sellTradeGood(s, id, price));
            }}
            onRecruit={(role: SoldierRole) => {
              sound.playEquip();
              setState((s) => recruitSoldier(s, role));
            }}
            onBuyEquip={(item: EquipmentItem, discount: number) => {
              sound.playCoin();
              setState((s) => buyEquipment(s, item, discount));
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

        {sheet === 'quests' && (
          <QuestSheet
            state={state}
            onClaim={(qid) => {
              sound.playVictory();
              setState((s) => claimQuestReward(s, qid));
            }}
            onResetGame={handleResetGame}
            onClose={() => setSheet(null)}
          />
        )}

        {/* LIVE CINEMATIC BATTLE */}
        {activeBattleNode && (
          <BattleArena
            state={state}
            node={activeBattleNode}
            onFinish={handleBattleFinish}
          />
        )}

        {/* DIALOGUES (NPC Quest Givers, Bilge, Enemy Parley, Road Events) */}
        {state.activeDialogue && !activeBattleNode && (
          <DialogueModal state={state} onChoice={handleDialogueChoice} />
        )}

        {/* BATTLE REPORT */}
        {state.lastBattleResult && !activeBattleNode && !state.activeDialogue && (
          <BattleResultModal
            state={state}
            onClose={() => setState((s) => ({ ...s, lastBattleResult: null }))}
          />
        )}

        {/* LIVE ANIMATED ACTIVITY VIGNETTE (Hunt, Train, Rest, Feast, Build, Caravan, Promote, Diplomacy) */}
        {activeVignette && (
          <ActionVignetteModal
            vignette={activeVignette}
            onDone={() => setActiveVignette(null)}
          />
        )}

        {/* CINEMATIC QUEST ACCEPTED / COMPLETED BANNER */}
        {questBanner && (
          <button
            key={questBanner.id}
            className={`quest-toast ${questBanner.kind}`}
            onClick={() => {
              sound.playClick();
              const openSheet = questBanner.kind === 'completed' || questBanner.kind === 'accepted';
              setQuestBanner(null);
              if (openSheet) setSheet('quests');
            }}
          >
            <div className="qt-shine" />
            <div className="qt-seal">{questBanner.kind === 'completed' ? '🏆' : '📜'}</div>
            <div className="qt-body">
              <span className="qt-eyebrow">
                {questBanner.kind === 'completed' ? 'GÖREV TAMAMLANDI!' : 'YENİ GÖREV ALINDI'}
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
