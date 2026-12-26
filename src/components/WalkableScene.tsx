import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CompanionId, GameState, MapNode } from '../types/game';
import { COMPANIONS, getRankDef, SCENE_ASSETS, SETTLEMENT_SCENE_ASSETS } from '../data/worldData';
import {
  buildHeroVisualProfile,
  drawAnimatedWarrior,
  drawCivilian,
  drawConstructionVignette,
  drawCookingVignette,
  drawSparringVignette,
  drawTownNPC,
} from '../engine/warriorRenderer';
import { drawClimateAtmosphere } from '../engine/weatherRenderer';
import { getTotalObaLevel, isQuestUnlocked } from '../engine/gameLogic';
import { sound } from '../engine/sound';
import { ArrowLeft, ChevronLeft, ChevronRight, MessageSquare } from 'lucide-react';

export type InteriorAction =
  | 'talk_lord'
  | 'talk_bilge'
  | 'talk_turgut'
  | 'talk_crier'
  | 'talk_companion'
  | 'open_divan_hall'
  | 'open_oba'
  | 'open_smithy'
  | 'open_market'
  | 'open_recruit'
  | 'open_arena'
  | 'open_camp'
  | 'open_diplomacy'
  | 'open_squad';

interface Hotspot {
  id: string;
  x: number;
  label: string;
  shortLabel?: string;
  actionLabel: string;
  hint?: string;
  action: InteriorAction;
  npc: {
    robeColor: string;
    trimColor: string;
    hasBeard?: boolean;
    hasTurban?: boolean;
    hasSword?: boolean;
    isFemale?: boolean;
    questIcon?: '!' | '?' | null;
  };
}

interface AmbientWalker {
  x: number;
  dir: 1 | -1;
  speed: number;
  robe: string;
  trim: string;
  bark: string;
  isFemale?: boolean;
  hasTurban?: boolean;
  hasBeard?: boolean;
  prop?: 'none' | 'basket' | 'jug' | 'staff';
}

interface BackgroundCivilian {
  x: number;
  yOffset: number;
  scale: number;
  facing: 1 | -1;
  robe: string;
  trim: string;
  isFemale?: boolean;
  hasTurban?: boolean;
  hasBeard?: boolean;
  prop?: 'none' | 'basket' | 'jug' | 'staff';
  pairId?: number;
  pairSlot?: 0 | 1;
}

interface WalkableSceneProps {
  state: GameState;
  node: MapNode;
  onAction: (action: InteriorAction) => void;
  onExit: () => void;
}

export const WalkableScene: React.FC<WalkableSceneProps> = ({
  state,
  node,
  onAction,
  onExit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneImgRef = useRef<HTMLImageElement | null>(null);

  const playerXRef = useRef(node.type === 'oba' ? 0.16 : 0.14);
  const targetXRef = useRef(node.type === 'oba' ? 0.16 : 0.14);
  const facingRef = useRef<1 | -1>(1);
  const walkPhaseRef = useRef(0);
  const moveDirRef = useRef<-1 | 0 | 1>(0);
  const pendingActionRef = useRef<InteriorAction | null>(null);
  const walkersRef = useRef<AmbientWalker[]>([]);
  const bgCiviliansRef = useRef<BackgroundCivilian[]>([]);
  const camXRef = useRef<number | null>(null);
  const tapMarkerRef = useRef<{ x: number; life: number } | null>(null);
  const footDustRef = useRef<{ x: number; y: number; life: number; size: number }[]>([]);
  const rankRef = useRef(state.rank);
  rankRef.current = state.rank;
  const equippedRef = useRef(state.equipped);
  equippedRef.current = state.equipped;

  const [nearHotspot, setNearHotspot] = useState<Hotspot | null>(null);

  const lordQuestIcon = useMemo<'!' | '?' | null>(() => {
    const mainTalk = state.quests.find(
      (q) =>
        q.category === 'main' &&
        q.kind === 'talk_npc' &&
        q.accepted &&
        !q.completed &&
        !q.claimed &&
        q.targetNodeId === node.id
    );
    if (mainTalk) return '!';
    const turnIn = state.quests.find(
      (q) =>
        q.category === 'npc' &&
        q.accepted &&
        !q.claimed &&
        q.completed &&
        ((q.kind === 'deliver_letter' && q.targetNodeId === node.id) ||
          (q.kind !== 'deliver_letter' && q.giverNodeId === node.id))
    );
    if (turnIn) return '?';
    const avail = state.quests.find(
      (q) =>
        q.category === 'npc' &&
        q.giverNodeId === node.id &&
        !q.accepted &&
        !q.claimed &&
        !q.failed &&
        isQuestUnlocked(state, q)
    );
    if (avail) return '!';
    return null;
  }, [state, node.id]);

  const bilgeQuestIcon = useMemo<'!' | '?' | null>(() => {
    if (node.id !== 'player_oba') return null;
    const turnIn = state.quests.find(
      (q) => q.category === 'npc' && q.giverNodeId === 'player_oba' && q.accepted && q.completed && !q.claimed && !q.failed
    );
    if (turnIn) return '?';
    const avail = state.quests.find(
      (q) => q.category === 'npc' && q.giverNodeId === 'player_oba' && !q.accepted && !q.claimed && !q.failed && isQuestUnlocked(state, q)
    );
    if (avail) return '!';
    return null;
  }, [state, node.id]);

  const unrecruitedCompanion = useMemo(() => {
    const owned = state.companions || ['turgut'];
    const compId = (Object.keys(COMPANIONS) as CompanionId[]).find(
      (cid) => !owned.includes(cid) && COMPANIONS[cid].recruitNodeId === node.id
    );
    return compId ? COMPANIONS[compId] : null;
  }, [state.companions, node.id]);

  const hotspots = useMemo<Hotspot[]>(() => {
    const otagInQueue = (state.activeConstructions || []).some((c) => c.buildingId === 'otag');
    if (node.type === 'oba') {
      const hasDivan = !!state.pendingDivan;
      const needFirstOtag = state.buildings.otag === 0 && !otagInQueue;
      return [
        {
          id: 'campfire',
          x: 0.09,
          label: 'Demirkan (Kamp)',
          shortLabel: 'Kamp',
          actionLabel: 'Dinlen & Kamp',
          action: 'open_camp',
          npc: { robeColor: '#7c2d12', trimColor: '#fbbf24' },
        },
        {
          id: 'divan_otag',
          x: 0.25,
          label: hasDivan ? 'Bey Otağı (📜 Divan!)' : 'Bey Otağı (Divan)',
          shortLabel: 'Otağ',
          actionLabel: hasDivan ? '📜 Divanı Topla (!)' : '🏛️ Otağ & Fermanlar',
          hint: hasDivan
            ? `📜 ${state.pendingDivan!.speakerName} Bey Otağı’nda seni bekliyor — içeri girip Divanı topla (+10 Nam, +5 Dirlik)!`
            : undefined,
          action: 'open_divan_hall',
          npc: {
            robeColor: '#991b1b',
            trimColor: '#f59e0b',
            hasTurban: true,
            questIcon: hasDivan ? '!' : null,
          },
        },
        {
          id: 'oba_architect',
          x: 0.41,
          label: needFirstOtag ? 'Mimar (! İlk Yapı)' : 'Mimar (İnşa)',
          shortLabel: 'Mimar',
          actionLabel: needFirstOtag ? '🏗️ İlk Yapıyı Kur (!)' : '🔨 İnşa & Kervan',
          hint: needFirstOtag
            ? '❗ Ünlem: İlk Bey Otağı yapısını Mimar’dan inşa et!'
            : undefined,
          action: 'open_oba',
          npc: {
            robeColor: '#1e3a5f',
            trimColor: '#eab308',
            hasBeard: true,
            questIcon: needFirstOtag ? '!' : null,
          },
        },
        {
          id: 'oba_smithy',
          x: 0.57,
          label: (state.buildings.demirci || 0) > 0 ? `Demirci (Sv.${state.buildings.demirci})` : 'Demirci Ocağı',
          shortLabel: 'Demirci',
          actionLabel: '⚒️ Demirci & Artı (+) Bas',
          action: 'open_smithy',
          npc: { robeColor: '#7c2d12', trimColor: '#f97316', hasBeard: true },
        },
        {
          id: 'forge',
          x: 0.74,
          label: (state.buildings.kisla || 0) > 0 ? `Kışla (Sv.${state.buildings.kisla})` : 'Kışla (Asker)',
          shortLabel: 'Kışla',
          actionLabel: '⚔️ Asker Topla (Sadık Er)',
          action: 'open_recruit',
          npc: { robeColor: '#44403c', trimColor: '#d97706', hasSword: true },
        },
        {
          id: 'bilge',
          x: 0.90,
          label: 'Aksakallı Dede',
          shortLabel: 'Bilge',
          actionLabel: 'Bilge ile Konuş',
          action: 'talk_bilge',
          npc: { robeColor: '#3f6212', trimColor: '#e7e5e4', hasBeard: true, hasTurban: true, questIcon: bilgeQuestIcon },
        },
      ];
    }

    if (node.type === 'tribe') {
      const tColor = node.tribeId ? state.tribes[node.tribeId].bannerColor : '#d97706';
      const isHatun = node.tribeId === 'yaylaci' || !!node.lordName?.includes('Hatun');
      const list: Hotspot[] = [
        {
          id: 'tribe_market',
          x: unrecruitedCompanion ? 0.12 : 0.14,
          label: 'Pazar & Takas',
          actionLabel: '🪙 Oba Pazarı',
          action: 'open_market',
          npc: { robeColor: '#78350f', trimColor: '#fbbf24', hasTurban: true },
        },
        {
          id: 'tribe_recruit',
          x: unrecruitedCompanion ? 0.28 : 0.34,
          label: 'Asker Ocağı',
          actionLabel: '⚔️ Asker Al',
          action: 'open_recruit',
          npc: { robeColor: '#44403c', trimColor: '#f59e0b', hasSword: true },
        },
      ];
      if (unrecruitedCompanion) {
        list.push({
          id: `comp_${unrecruitedCompanion.id}`,
          x: 0.45,
          label: `${unrecruitedCompanion.name} (Yoldaş)`,
          actionLabel: `🤝 ${unrecruitedCompanion.name}’ı Kat`,
          action: 'talk_companion',
          npc: { robeColor: '#115e59', trimColor: '#5eead4', hasBeard: true, questIcon: '!' },
        });
      }
      list.push(
        {
          id: 'tribe_lord',
          x: unrecruitedCompanion ? 0.64 : 0.58,
          label: node.lordName || 'Oba Beyi',
          actionLabel: `${node.lordName || 'Bey'} ile Konuş`,
          action: 'talk_lord',
          npc: { robeColor: tColor, trimColor: '#fde047', isFemale: isHatun, questIcon: lordQuestIcon },
        },
        {
          id: 'tribe_diplo',
          x: 0.85,
          label: 'Toy Meydanı',
          actionLabel: 'Diplomasi & İttifak',
          action: 'open_diplomacy',
          npc: { robeColor: '#1e3a5f', trimColor: '#34d399', hasBeard: true },
        }
      );
      return list;
    }

    // City hotspots — Market (Çarşı Tüccarı) and Military Recruiting (Asker Ocağı) are completely separate!
    const hasComp = !!unrecruitedCompanion;
    const citySpots: Hotspot[] = [
      {
        id: 'bazaar',
        x: hasComp ? 0.11 : 0.13,
        label: 'Pazar & Çarşı',
        actionLabel: '🪙 Pazar & Ekipman',
        action: 'open_market',
        npc: { robeColor: '#9a3412', trimColor: '#fbbf24', hasTurban: true },
      },
      {
        id: 'crier',
        x: hasComp ? 0.22 : 0.27,
        label: 'Meydan Tellalı',
        actionLabel: 'Haber & Piyasa Sor',
        action: 'talk_crier',
        npc: { robeColor: '#0f766e', trimColor: '#fde68a', hasTurban: true },
      },
      {
        id: 'arena',
        x: hasComp ? 0.36 : 0.44,
        label: 'Turnuva Ağası',
        actionLabel: '⚔️ Talim & Turnuva',
        action: 'open_arena',
        npc: { robeColor: '#991b1b', trimColor: '#fde047', hasSword: true },
      },
    ];
    if (unrecruitedCompanion) {
      citySpots.push({
        id: `comp_${unrecruitedCompanion.id}`,
        x: 0.5,
        label: `${unrecruitedCompanion.name} (Yoldaş)`,
        actionLabel: `🤝 ${unrecruitedCompanion.name} ile Konuş`,
        action: 'talk_companion',
        npc: { robeColor: '#115e59', trimColor: '#5eead4', hasBeard: true, hasTurban: true, questIcon: '!' },
      });
    }
    citySpots.push(
      {
        id: 'inn',
        x: hasComp ? 0.64 : 0.6,
        label: 'Kervan Hancısı',
        actionLabel: 'Han (Dinlen & Aş)',
        action: 'open_camp',
        npc: { robeColor: '#365314', trimColor: '#d6d3d1', hasBeard: true },
      },
      {
        id: 'smith',
        x: hasComp ? 0.78 : 0.76,
        label: 'Asker Ocağı',
        actionLabel: '⚔️ Asker Al',
        action: 'open_recruit',
        npc: { robeColor: '#44403c', trimColor: '#f59e0b', hasSword: true },
      },
      {
        id: 'lord',
        x: hasComp ? 0.91 : 0.9,
        label: node.lordName || 'Şehir Beyi',
        actionLabel: `${node.lordName || 'Bey'} ile Konuş`,
        action: 'talk_lord',
        npc: {
          robeColor: '#1e3a8a',
          trimColor: '#fbbf24',
          hasBeard: true,
          hasTurban: true,
          questIcon: lordQuestIcon,
        },
      }
    );
    return citySpots;
  }, [node, state.tribes, state.buildings.otag, state.buildings.kisla, state.buildings.demirci, state.activeConstructions, state.pendingDivan, lordQuestIcon, bilgeQuestIcon, unrecruitedCompanion]);

  const hotspotsRef = useRef(hotspots);
  hotspotsRef.current = hotspots;

  useEffect(() => {
    const honor = getRankDef(state.rank).honorific;
    const activeBuild = (state.activeConstructions || [])[0];
    const hasComp = !!unrecruitedCompanion;
    if (node.type === 'city') {
      walkersRef.current = [
        { x: 0.19, dir: 1, speed: 0.019, robe: '#7c5032', trim: '#e5c185', isFemale: true, prop: 'basket', bark: `Hoş geldin ${honor}! Çarşıya taze baharat ve kumaş geldi.` },
        { x: 0.41, dir: -1, speed: 0.017, robe: '#3b4d6b', trim: '#d6c39c', hasTurban: true, bark: 'Turnuva meydanında bugün yaman pehlivanlar var!' },
        { x: 0.62, dir: 1, speed: 0.016, robe: '#3f5f58', trim: '#e6d3a7', isFemale: true, prop: 'jug', bark: state.rank === 'sultan' ? 'Yaşasın Anadolu Sultanı! Çarşı bayram ediyor!' : `Çarşı bugün pek bereketli ${honor}.` },
        { x: 0.82, dir: -1, speed: 0.015, robe: '#6b4c35', trim: '#cbd5e1', hasBeard: true, prop: 'staff', bark: state.rank === 'adsiz_alp' ? 'Surlar güvende genç yolcu, işin rast gelsin.' : `Şehir huzur içinde, bereketiniz daim olsun ${honor}!` },
      ];
      // Placed cleanly in open gaps between city hotspots (both with & without unrecruited companion)
      const pair1Center = hasComp ? 0.43 : 0.52;
      const pair2Center = hasComp ? 0.71 : 0.83;
      const list: BackgroundCivilian[] = [
        // Quiet elder waiting near the left bazaar entrance
        { x: hasComp ? 0.045 : 0.052, yOffset: -22, scale: 0.92, facing: 1, robe: '#695543', trim: '#e5dbc7', hasBeard: true, hasTurban: true, prop: 'staff' },
        // Pair 1: Bazaar townswomen chatting calmly
        { x: pair1Center - 0.015, yOffset: -22, scale: 0.94, facing: 1, robe: '#9c5236', trim: '#f0dec0', isFemale: true, prop: 'basket', pairId: 1, pairSlot: 0 },
        { x: pair1Center + 0.015, yOffset: -21, scale: 0.93, facing: -1, robe: '#556940', trim: '#ece0cb', isFemale: true, pairId: 1, pairSlot: 1 },
        // Pair 2: Merchants / townsmen conversing softly
        { x: pair2Center - 0.015, yOffset: -22, scale: 0.94, facing: 1, robe: '#43587a', trim: '#e6d4b0', hasTurban: true, pairId: 2, pairSlot: 0 },
        { x: pair2Center + 0.015, yOffset: -21, scale: 0.94, facing: -1, robe: '#8a6642', trim: '#ece0cb', hasBeard: true, pairId: 2, pairSlot: 1 },
        // Calm townswoman waiting near the right city gate
        { x: 0.955, yOffset: -21, scale: 0.92, facing: -1, robe: '#7a4451', trim: '#ece0cb', isFemale: true, prop: 'jug' },
      ];
      if (hasComp) {
        // Extra open gap (0.78–0.91 -> 0.845) when 7 hotspots are present
        list.push(
          { x: 0.83, yOffset: -22, scale: 0.93, facing: 1, robe: '#546175', trim: '#e5dbc7', hasTurban: true, pairId: 3, pairSlot: 0 },
          { x: 0.86, yOffset: -21, scale: 0.93, facing: -1, robe: '#8f6038', trim: '#ece0cb', isFemale: true, prop: 'jug', pairId: 3, pairSlot: 1 }
        );
      }
      bgCiviliansRef.current = list;
    } else if (node.type === 'tribe') {
      walkersRef.current = [
        { x: 0.24, dir: 1, speed: 0.017, robe: '#854d27', trim: '#e6cfa3', isFemale: true, prop: 'jug', bark: `Hoş geldin ${honor}, boyumuzun ocağı tütüyor.` },
        { x: 0.54, dir: -1, speed: 0.015, robe: '#6b4c35', trim: '#e2d5be', prop: 'basket', bark: 'Toy meydanında aş ve sohbet hazır.' },
        { x: 0.78, dir: -1, speed: 0.016, robe: '#4d5d3b', trim: '#e7cba0', hasBeard: true, prop: 'staff', bark: state.rank === 'sultan' ? 'Saltanatınız daim olsun Sultanım!' : `Boylar bir oldukça sırtımız yere gelmez ${honor}!` },
      ];
      // Tribe hotspots: without comp (0.14, 0.34, 0.58, 0.85), with comp (0.12, 0.28, 0.45, 0.64, 0.85)
      const pair1Center = hasComp ? 0.545 : 0.66;
      bgCiviliansRef.current = [
        { x: 0.06, yOffset: -22, scale: 0.92, facing: 1, robe: '#68584a', trim: '#e6dbc7', hasBeard: true, hasTurban: true, prop: 'staff' },
        { x: pair1Center - 0.015, yOffset: -22, scale: 0.95, facing: 1, robe: '#556940', trim: '#ece0cb', pairId: 1, pairSlot: 0 },
        { x: pair1Center + 0.015, yOffset: -21, scale: 0.95, facing: -1, robe: '#8c5238', trim: '#f0dec0', isFemale: true, prop: 'basket', pairId: 1, pairSlot: 1 },
        { x: 0.915, yOffset: -22, scale: 0.93, facing: 1, robe: '#7a4451', trim: '#ece0cb', isFemale: true, prop: 'jug', pairId: 2, pairSlot: 0 },
        { x: 0.945, yOffset: -21, scale: 0.92, facing: -1, robe: '#94693d', trim: '#f0dec0', isFemale: true, pairId: 2, pairSlot: 1 },
      ];
    } else {
      walkersRef.current = [
        {
          x: 0.24,
          dir: 1,
          speed: 0.017,
          robe: '#854d27',
          trim: '#e6cfa3',
          isFemale: true,
          prop: 'jug',
          bark: activeBuild
            ? `Ustalar ${activeBuild.title} inşaatında harıl harıl çalışıyor (${activeBuild.daysRemaining}g)!`
            : state.rank === 'adsiz_alp'
              ? 'Oba ocağı tütüyor, yolun açık olsun yiğit.'
              : `Oba huzur içinde, bereketiniz daim olsun ${honor}!`,
        },
        { x: 0.54, dir: -1, speed: 0.015, robe: '#6b4c35', trim: '#e2d5be', prop: 'basket', bark: 'Ocak tütüyor, sıcak aş kazanları kaynıyor.' },
        { x: 0.78, dir: -1, speed: 0.016, robe: '#4d5d3b', trim: '#e7cba0', hasBeard: true, prop: 'staff', bark: state.rank === 'sultan' ? 'Saltanatınız daim olsun Sultanım!' : `Oba halkı duacınızdır ${honor}!` },
      ];
      bgCiviliansRef.current = [
        // Quiet elder waiting peacefully on the far left
        { x: 0.045, yOffset: -22, scale: 0.92, facing: 1, robe: '#68584a', trim: '#e6dbc7', hasBeard: true, hasTurban: true, prop: 'staff' },
        // Pair 1: Two oba villagers talking gently in open gap (between Demirci 0.57 and Kışla 0.74)
        { x: 0.642, yOffset: -22, scale: 0.95, facing: 1, robe: '#556940', trim: '#ece0cb', pairId: 1, pairSlot: 0 },
        { x: 0.672, yOffset: -21, scale: 0.95, facing: -1, robe: '#8c5238', trim: '#f0dec0', isFemale: true, prop: 'basket', pairId: 1, pairSlot: 1 },
        // Pair 2: Two Turkmen women chatting near the right yurts
        { x: 0.94, yOffset: -22, scale: 0.93, facing: 1, robe: '#7a4451', trim: '#ece0cb', isFemale: true, prop: 'jug', pairId: 2, pairSlot: 0 },
        { x: 0.966, yOffset: -21, scale: 0.92, facing: -1, robe: '#94693d', trim: '#f0dec0', isFemale: true, pairId: 2, pairSlot: 1 },
      ];
    }
  }, [node.type, node.id, state.rank, state.activeConstructions, unrecruitedCompanion]);

  useEffect(() => {
    const src =
      SETTLEMENT_SCENE_ASSETS[node.id] ||
      (node.type === 'city' ? SCENE_ASSETS.cityScene : SCENE_ASSETS.obaScene);
    const img = new Image();
    img.src = src;
    img.onload = () => {
      sceneImgRef.current = img;
    };
    return () => {
      img.onload = null;
    };
  }, [node.id, node.type]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const p = canvas.parentElement;
      if (!p) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(p.clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(p.clientHeight * dpr));
      canvas.style.width = `${p.clientWidth}px`;
      canvas.style.height = `${p.clientHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const drawSkyAndAmbientLife = (worldW: number, h: number, t: number) => {
      // Gliding Anatolian birds across the sky (daytime / clear weather)
      if (state.timeOfDay !== 'gece' && state.weather !== 'tipi') {
        ctx.strokeStyle = 'rgba(30, 24, 18, 0.58)';
        ctx.lineWidth = 1.4;
        for (let b = 0; b < 4; b++) {
          const bx = ((t * (22 + b * 6) + b * 290) % (worldW + 120)) - 60;
          const by = h * (0.14 + (b % 3) * 0.065) + Math.sin(t * 2.4 + b * 1.7) * 7;
          const flap = Math.sin(t * 7.5 + b * 2.1) * 4.2;
          ctx.beginPath();
          ctx.moveTo(bx - 7, by + flap);
          ctx.quadraticCurveTo(bx - 3, by - 3, bx, by);
          ctx.quadraticCurveTo(bx + 3, by - 3, bx + 7, by + flap);
          ctx.stroke();
        }
      }

      // Warm sunlit dust motes / evening fireflies floating gently across the promenade
      const isWarmNight = state.timeOfDay === 'gece' || state.timeOfDay === 'aksam';
      for (let m = 0; m < 18; m++) {
        const mx = ((m * 137 + t * (9 + (m % 4) * 3)) % worldW);
        const my = h * 0.38 + Math.sin(t * 1.4 + m * 1.3) * (h * 0.22);
        const alpha = 0.25 + 0.35 * Math.abs(Math.sin(t * 2.5 + m));
        ctx.fillStyle = isWarmNight ? `rgba(253, 224, 71, ${alpha})` : `rgba(255, 245, 214, ${alpha * 0.7})`;
        ctx.beginPath();
        ctx.arc(mx, my, isWarmNight ? 2.0 : 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawCityLiveOverlays = (worldW: number, h: number, t: number) => {
      const groundY = h * 0.78;
      // Animated Seljuk Şadırvan fountain water arcs
      const fx = worldW * 0.33;
      const splash = Math.sin(t * 8) * 2.5;
      ctx.strokeStyle = 'rgba(224, 244, 255, 0.58)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(fx - 4, groundY - 62);
      ctx.quadraticCurveTo(fx - 12, groundY - 64 + splash, fx - 16, groundY - 46);
      ctx.moveTo(fx + 4, groundY - 62);
      ctx.quadraticCurveTo(fx + 12, groundY - 64 - splash, fx + 16, groundY - 46);
      ctx.stroke();

      // Festive fluttering bazaar & tournament pennants overhead!
      const pennantColors = ['#dc2626', '#f59e0b', '#0d9488', '#eab308'];
      for (let p = 0; p < 10; p++) {
        const px = worldW * (0.08 + p * 0.09);
        const py = groundY - 128 + Math.sin(t * 2.6 + p) * 2.5;
        ctx.fillStyle = pennantColors[p % pennantColors.length];
        ctx.beginPath();
        ctx.moveTo(px - 6, py);
        ctx.lineTo(px + 6, py);
        ctx.lineTo(px + Math.sin(t * 4.5 + p) * 3, py + 14);
        ctx.closePath();
        ctx.fill();
      }

      // Warm flickering lantern & smithy glow
      const glowPulse = 0.85 + Math.sin(t * 7) * 0.14;
      [
        { rx: 0.11, yOff: 72, rad: 36 },
        { rx: 0.44, yOff: 66, rad: 34 },
        { rx: 0.76, yOff: 56, rad: 44 },
      ].forEach(({ rx, yOff, rad }) => {
        const gx = worldW * rx;
        const gy = groundY - yOff;
        const lg = ctx.createRadialGradient(gx, gy, 2, gx, gy, rad * glowPulse);
        lg.addColorStop(0, 'rgba(255, 210, 110, 0.36)');
        lg.addColorStop(0.6, 'rgba(245, 130, 25, 0.14)');
        lg.addColorStop(1, 'rgba(245, 130, 20, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(gx, gy, rad * glowPulse, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    const drawObaLiveOverlays = (worldW: number, h: number, t: number) => {
      const groundY = h * 0.78;
      // Rising cozy yurt campfire smoke & flickering embers
      const fireX = worldW * 0.17;
      for (let s = 0; s < 5; s++) {
        const phase = (t * 0.5 + s * 0.2) % 1;
        ctx.fillStyle = `rgba(220, 214, 205, ${(1 - phase) * 0.24})`;
        ctx.beginPath();
        ctx.arc(fireX + Math.sin(t * 2 + s) * 8, groundY - 22 - phase * 65, 5 + phase * 12, 0, Math.PI * 2);
        ctx.fill();
      }
      const emberPulse = 0.85 + Math.sin(t * 11) * 0.18;
      const fg = ctx.createRadialGradient(fireX, groundY - 12, 2, fireX, groundY - 12, 34 * emberPulse);
      fg.addColorStop(0, 'rgba(255, 195, 70, 0.55)');
      fg.addColorStop(0.5, 'rgba(234, 88, 12, 0.2)');
      fg.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fireX, groundY - 12, 34 * emberPulse, 0, Math.PI * 2);
      ctx.fill();

      // Active construction scaffolding & hammer sparks if a building is being constructed in player_oba!
      if (node.type === 'oba' && (state.activeConstructions?.length || 0) > 0) {
        const cx = worldW * 0.48;
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - 26, groundY - 6);
        ctx.lineTo(cx - 26, groundY - 68);
        ctx.moveTo(cx + 26, groundY - 6);
        ctx.lineTo(cx + 26, groundY - 68);
        ctx.moveTo(cx - 30, groundY - 40);
        ctx.lineTo(cx + 30, groundY - 40);
        ctx.moveTo(cx - 26, groundY - 62);
        ctx.lineTo(cx + 26, groundY - 18);
        ctx.stroke();
        // Spark pulse
        const sp = Math.abs(Math.sin(t * 6));
        ctx.fillStyle = `rgba(253, 224, 71, ${sp * 0.85})`;
        ctx.beginPath();
        ctx.arc(cx, groundY - 44 - sp * 10, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    let last = performance.now();
    let checkTimer = 0;
    let stepCooldown = 0.05;
    let stepLeft = true;
    let raf = 0;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now * 0.001;

      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) {
        raf = requestAnimationFrame(render);
        return;
      }

      // Panoramic 16:9 width keeps every hand-painted city & oba crisp without vertical stretching
      const worldW = Math.max(w * 2.25, Math.round(h * (16 / 9)));
      const groundY = h * 0.78;

      let isMoving = false;
      if (moveDirRef.current !== 0) {
        playerXRef.current = Math.max(0.06, Math.min(0.94, playerXRef.current + moveDirRef.current * dt * 0.24));
        targetXRef.current = playerXRef.current;
        facingRef.current = moveDirRef.current;
        walkPhaseRef.current += dt * 12;
        pendingActionRef.current = null;
        isMoving = true;
      } else {
        const diff = targetXRef.current - playerXRef.current;
        if (Math.abs(diff) > 0.005) {
          const dir = diff > 0 ? 1 : -1;
          facingRef.current = dir;
          playerXRef.current += dir * Math.min(Math.abs(diff), dt * 0.26);
          walkPhaseRef.current += dt * 12;
          isMoving = true;
        } else {
          walkPhaseRef.current = 0;
          if (pendingActionRef.current) {
            const act = pendingActionRef.current;
            pendingActionRef.current = null;
            onAction(act);
          }
        }
      }

      if (isMoving) {
        stepCooldown -= dt;
        if (stepCooldown <= 0) {
          sound.playFootstep(node.type === 'city' ? 'stone' : 'dirt', stepLeft);
          stepLeft = !stepLeft;
          stepCooldown = node.type === 'city' ? 0.28 : 0.31;
          footDustRef.current.push({
            x: playerXRef.current * worldW - facingRef.current * 6,
            y: groundY + 15,
            life: 0.45,
            size: 2.5 + Math.random() * 2,
          });
        }
      } else {
        stepCooldown = 0.05;
      }

      for (const wk of walkersRef.current) {
        wk.x += wk.dir * wk.speed * dt;
        if (wk.x > 0.91) wk.dir = -1;
        if (wk.x < 0.09) wk.dir = 1;
      }

      // Silky-smooth damped camera follow for pleasant walking feel!
      const desiredCam = Math.max(0, Math.min(worldW - w, playerXRef.current * worldW - w * 0.5));
      if (camXRef.current === null) camXRef.current = desiredCam;
      else camXRef.current += (desiredCam - camXRef.current) * Math.min(1, dt * 7.5);
      const camX = camXRef.current;

      ctx.save();
      ctx.translate(-camX, 0);

      const bg = sceneImgRef.current;
      if (bg && bg.complete && bg.naturalWidth > 0) {
        ctx.drawImage(bg, 0, 0, worldW, h);
      } else {
        ctx.fillStyle = '#2d241c';
        ctx.fillRect(0, 0, worldW, h);
      }

      drawSkyAndAmbientLife(worldW, h, t);

      if (node.type === 'city') {
        drawCityLiveOverlays(worldW, h, t);
      } else {
        drawObaLiveOverlays(worldW, h, t);
        const obaLv = getTotalObaLevel(state);
        if (node.type === 'oba') {
          for (let b = 0; b < Math.min(4, obaLv); b++) {
            const bx = worldW * (0.28 + b * 0.14);
            ctx.strokeStyle = '#451a03';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(bx, groundY - 12);
            ctx.lineTo(bx, groundY - 82);
            ctx.stroke();
            const wave = Math.sin(t * 4 + b) * 3;
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.moveTo(bx, groundY - 82);
            ctx.lineTo(bx + 24, groundY - 76 + wave);
            ctx.lineTo(bx, groundY - 64);
            ctx.closePath();
            ctx.fill();
          }

          const extraSoldiers = state.soldiers.filter((s) => !s.isHero).slice(0, 2);
          extraSoldiers.forEach((sol, idx) => {
            const sx = worldW * (0.655 + idx * 0.045);
            drawAnimatedWarrior(ctx, {
              x: sx,
              y: groundY - 8,
              scale: 0.94,
              facing: idx % 2 === 0 ? 1 : -1,
              mounted: false,
              ranged: sol.role === 'kemankes' || sol.role === 'akinci',
              isHero: false,
              primaryColor: '#991b1b',
              trimColor: '#fbbf24',
              walkPhase: t * 1.4 + idx,
              attackSwing: 0,
              hitFlash: 0,
            });
          });
        }
      }

      // Calm background working stations placed cleanly in wide-open gaps between foreground hotspots!
      if (node.type === 'city') {
        const hasCompCity = hotspotsRef.current.length >= 7;
        // City hotspots: without comp (0.11, 0.27, 0.44, 0.60, 0.76, 0.90), with comp (0.09, 0.22, 0.36, 0.50, 0.64, 0.78, 0.91)
        drawConstructionVignette(ctx, worldW * (hasCompCity ? 0.155 : 0.19), groundY - 22, t, 1.02, false);
        drawSparringVignette(ctx, worldW * (hasCompCity ? 0.29 : 0.355), groundY - 22, t, 1.04, '#1e3a8a');
        drawCookingVignette(ctx, worldW * (hasCompCity ? 0.57 : 0.68), groundY - 22, t, 1.02);
      } else if (node.type === 'oba') {
        // Oba hotspots are at 0.09, 0.25, 0.41, 0.57, 0.74, 0.90 -> open gaps at 0.17, 0.33, 0.49, 0.82!
        const hasActiveBuild = (state.activeConstructions?.length || 0) > 0;
        drawCookingVignette(ctx, worldW * 0.17, groundY - 22, t, 1.04);
        drawConstructionVignette(ctx, worldW * 0.33, groundY - 22, t, 1.04, hasActiveBuild);
        drawSparringVignette(ctx, worldW * 0.82, groundY - 22, t, 1.04, '#991b1b');
      } else {
        // Tribe hotspots: without comp (0.14, 0.34, 0.58, 0.85), with comp (0.12, 0.28, 0.45, 0.64, 0.85)
        const hasCompTribe = hotspotsRef.current.length >= 5;
        const tribeBanner = node.tribeId ? state.tribes[node.tribeId].bannerColor : '#991b1b';
        drawCookingVignette(ctx, worldW * (hasCompTribe ? 0.20 : 0.24), groundY - 22, t, 1.04);
        drawSparringVignette(ctx, worldW * (hasCompTribe ? 0.365 : 0.46), groundY - 22, t, 1.04, tribeBanner);
        drawConstructionVignette(ctx, worldW * (hasCompTribe ? 0.745 : 0.765), groundY - 22, t, 1.04, false);
      }

      // Calm background civilians: standing/waiting villagers & chatting pairs (soft depth, never eye-straining)
      for (const civ of bgCiviliansRef.current) {
        let talking = false;
        let listening = false;
        let showChatDot = false;
        if (civ.pairId !== undefined && civ.pairSlot !== undefined) {
          const cycle = Math.sin(t * 0.55 + civ.pairId * 2.1);
          const speakerSlot: 0 | 1 = cycle >= 0 ? 0 : 1;
          talking = civ.pairSlot === speakerSlot && Math.abs(cycle) > 0.22;
          listening = civ.pairSlot !== speakerSlot;
          // Show subtle "···" only during the middle of a turn, and keep it gentle
          showChatDot = talking && Math.abs(cycle) > 0.62;
        }
        drawCivilian(ctx, {
          x: civ.x * worldW,
          y: groundY + civ.yOffset,
          t,
          scale: civ.scale,
          alpha: 0.92,
          facing: civ.facing,
          robeColor: civ.robe,
          trimColor: civ.trim,
          isFemale: civ.isFemale,
          hasTurban: civ.hasTurban,
          hasBeard: civ.hasBeard,
          prop: civ.prop,
          talking,
          listening,
          showChatDot,
        });
      }

      // Strolling unarmed civilian walkers + single closest speech bubble (prevents overlapping bubbles!)
      let talkingWalker: (typeof walkersRef.current)[number] | null = null;
      let talkingDist = 0.085;
      for (const wk of walkersRef.current) {
        const wx = wk.x * worldW;
        drawCivilian(ctx, {
          x: wx,
          y: groundY + 4,
          t,
          scale: 0.96,
          alpha: 0.95,
          facing: wk.dir,
          robeColor: wk.robe,
          trimColor: wk.trim,
          isFemale: wk.isFemale,
          hasTurban: wk.hasTurban,
          hasBeard: wk.hasBeard,
          prop: wk.prop,
          walkPhase: t * 6.0,
        });

        const dist = Math.abs(wk.x - playerXRef.current);
        if (dist < talkingDist) {
          talkingDist = dist;
          talkingWalker = wk;
        }
      }
      if (talkingWalker) {
        const wx = talkingWalker.x * worldW;
        ctx.font = '600 10.5px Inter, sans-serif';
        const tw = ctx.measureText(talkingWalker.bark).width;
        const bw = tw + 16;
        const by = groundY - 54;
        ctx.fillStyle = 'rgba(255, 250, 238, 0.95)';
        ctx.beginPath();
        ctx.roundRect(wx - bw / 2, by, bw, 20, 8);
        ctx.fill();
        ctx.fillStyle = '#1c1917';
        ctx.textAlign = 'center';
        ctx.fillText(talkingWalker.bark, wx, by + 13.5);
      }

      // Tap-to-walk destination ground ripple + soft boot dust
      if (tapMarkerRef.current) {
        tapMarkerRef.current.life -= dt * 1.4;
        if (tapMarkerRef.current.life <= 0) {
          tapMarkerRef.current = null;
        } else {
          const tx = tapMarkerRef.current.x * worldW;
          const rad = 10 + (1 - tapMarkerRef.current.life) * 18;
          ctx.strokeStyle = `rgba(253, 224, 71, ${tapMarkerRef.current.life * 0.85})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(tx, groundY + 14, rad, rad * 0.36, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      footDustRef.current = footDustRef.current.filter((d) => {
        d.life -= dt * 1.3;
        d.y -= dt * 6;
        d.size += dt * 3;
        if (d.life <= 0) return false;
        ctx.fillStyle = `rgba(225, 206, 172, ${d.life * 0.55})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
        ctx.fill();
        return true;
      });

      // Standing Interactive NPCs
      let closest: Hotspot | null = null;
      let closestDist = 0.075;
      for (const hs of hotspotsRef.current) {
        const d = Math.abs(playerXRef.current - hs.x);
        if (d < closestDist) {
          closestDist = d;
          closest = hs;
        }
        if (d < 0.075) {
          const glow = 0.45 + Math.sin(t * 5) * 0.18;
          ctx.strokeStyle = `rgba(253, 224, 71, ${glow})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(hs.x * worldW, groundY + 1, 20, 6.5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        drawTownNPC(ctx, hs.x * worldW, groundY - 2, t, {
          ...hs.npc,
          label: hs.label,
          isNear: d < 0.075,
        });
      }

      // Player Character + Rank-Evolved Armor, Banner & Bodyguard Retinue!
      const pRank = getRankDef(rankRef.current);
      const heroVisual = buildHeroVisualProfile(
        equippedRef.current,
        pRank.tier,
        pRank.primaryColor,
        pRank.trimColor
      );
      const pxWorld = playerXRef.current * worldW;
      if (pRank.tier >= 3) {
        drawAnimatedWarrior(ctx, {
          x: pxWorld - facingRef.current * 36,
          y: groundY + 12,
          scale: 1.12,
          facing: facingRef.current,
          mounted: false,
          ranged: false,
          isHero: false,
          isEnemy: false,
          unitTier: 3,
          variantSeed: 2,
          primaryColor: pRank.tier >= 6 ? '#0d9488' : '#7c2d12',
          trimColor: pRank.trimColor,
          walkPhase: walkPhaseRef.current + 1.2,
          attackSwing: 0,
          hitFlash: 0,
        });
      }
      if (pRank.tier >= 5) {
        ctx.fillStyle = pRank.tier >= 6 ? 'rgba(45, 212, 191, 0.22)' : 'rgba(251, 191, 36, 0.2)';
        ctx.beginPath();
        ctx.ellipse(pxWorld, groundY + 15, 24, 9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      drawAnimatedWarrior(ctx, {
        x: pxWorld,
        y: groundY + 15,
        scale: pRank.tier >= 5 ? 1.46 : 1.38,
        facing: facingRef.current,
        mounted: false,
        ranged: false,
        isHero: true,
        isEnemy: false,
        visualProfile: heroVisual,
        primaryColor: pRank.primaryColor,
        trimColor: pRank.trimColor,
        walkPhase: walkPhaseRef.current,
        bannerPhase: t * 2.4,
        hasBanner: pRank.tier >= 5,
        attackSwing: 0,
        hitFlash: 0,
      });

      ctx.restore();

      // Live screen-space weather & time-of-day effects (rain, snowstorm, fog, night!)
      drawClimateAtmosphere(ctx, w, h, t, state.season, state.timeOfDay, state.weather);

      checkTimer += dt;
      if (checkTimer > 0.1) {
        checkTimer = 0;
        setNearHotspot(closest);
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [node.type, state, onAction]);

  const handleCanvasTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const worldW = Math.max(w * 2.25, Math.round(h * (16 / 9)));
    const camX = Math.max(0, Math.min(worldW - w, playerXRef.current * worldW - w * 0.5));
    const tapWorldX = (e.clientX - rect.left + camX) / worldW;

    const hit = hotspots.find((hs) => Math.abs(hs.x - tapWorldX) < 0.06);
    if (hit) {
      sound.playClick();
      targetXRef.current = hit.x;
      pendingActionRef.current = hit.action;
      tapMarkerRef.current = { x: hit.x, life: 1 };
    } else {
      const clampedX = Math.max(0.06, Math.min(0.94, tapWorldX));
      targetXRef.current = clampedX;
      pendingActionRef.current = null;
      tapMarkerRef.current = { x: clampedX, life: 1 };
    }
  };

  return (
    <div className="walkable-overlay">
      <canvas ref={canvasRef} className="walkable-canvas" onClick={handleCanvasTap} />

      <div className={`walk-top-bar ${state.pipMode ? 'shifted-for-pip' : ''}`}>
        <button className="walk-back-btn" onClick={onExit}>
          <ArrowLeft size={16} /> Haritaya Dön
        </button>
        <div className="walk-title-pill">
          <strong>{node.name}</strong>
          <small>{node.type === 'city' ? 'Şehir Meydanı & Çarşı' : 'Oba İçi — Yürümek için dokun'}</small>
        </div>
      </div>

      <div className="walk-shortcuts">
        {hotspots.map((hs) => (
          <button
            key={hs.id}
            className={`shortcut-pill ${nearHotspot?.id === hs.id ? 'active' : ''}`}
            onClick={() => {
              sound.playClick();
              targetXRef.current = hs.x;
              pendingActionRef.current = null;
            }}
          >
            {hs.npc.questIcon && <span className="q-mark">{hs.npc.questIcon}</span>}
            {hs.shortLabel || hs.label.split(' ')[0]}
          </button>
        ))}
      </div>

      {nearHotspot?.hint && (
        <div className="walk-hint-pill">{nearHotspot.hint}</div>
      )}

      <div className="walk-controls">
        <button
          className="walk-dir-btn"
          onPointerDown={() => (moveDirRef.current = -1)}
          onPointerUp={() => (moveDirRef.current = 0)}
          onPointerLeave={() => (moveDirRef.current = 0)}
        >
          <ChevronLeft size={22} />
        </button>

        {nearHotspot ? (
          <button
            className="btn-primary walk-interact-btn"
            onClick={() => {
              sound.playClick();
              onAction(nearHotspot.action);
            }}
          >
            <MessageSquare size={16} /> {nearHotspot.actionLabel}
          </button>
        ) : (
          <div className="walk-idle-hint">Yürüyüp dükkanlara veya beylerin yanına yaklaş</div>
        )}

        <button
          className="walk-dir-btn"
          onPointerDown={() => (moveDirRef.current = 1)}
          onPointerUp={() => (moveDirRef.current = 0)}
          onPointerLeave={() => (moveDirRef.current = 0)}
        >
          <ChevronRight size={22} />
        </button>
      </div>
    </div>
  );
};
