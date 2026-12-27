import React, { useEffect, useRef, useState } from 'react';
import { GameState } from '../types/game';
import { getRankIndex } from '../data/worldData';
import { drawAnimatedWarrior } from '../engine/warriorRenderer';
import { sound } from '../engine/sound';
import { Shield, Swords, Flame, Trophy, X, Zap, Shuffle } from 'lucide-react';

type Move = 'hizli' | 'kalkan' | 'agir' | 'aldatma' | 'hamle';

interface ArenaDuelModalProps {
  state: GameState;
  cityName: string;
  onFinish: (won: boolean, wager: number, roundsCleared: number) => void;
  onClose: () => void;
}

interface TournamentOpponent {
  stageLabel: string;
  name: string;
  styleTag: string;
  preferredMoves: Move[];
  hp: number;
  dmgBonus: number;
  feintChance: number;
  armorColor: string;
  trimColor: string;
}

// 5-Move Balanced Cyclic Pentagon (each move beats exactly 2 moves and loses to 2 moves!)
const MOVE_META: Record<Move, { label: string; beats: [Move, Move]; dmgMult: number }> = {
  hizli: { label: 'Hızlı Kesik', beats: ['agir', 'aldatma'], dmgMult: 1.0 },
  kalkan: { label: 'Kalkan Siperi', beats: ['hizli', 'hamle'], dmgMult: 0.9 },
  agir: { label: 'Ağır Yatağan', beats: ['kalkan', 'hamle'], dmgMult: 1.2 },
  aldatma: { label: 'Aldatma', beats: ['kalkan', 'agir'], dmgMult: 1.04 },
  hamle: { label: 'Karşı Hamle', beats: ['hizli', 'aldatma'], dmgMult: 1.08 },
};

const ALL_MOVES: Move[] = ['hizli', 'kalkan', 'agir', 'aldatma', 'hamle'];

// Realistic dual-intent body-language reads (each stance can lead into 2 moves — never a 1-button giveaway!)
function buildDualIntentTelegraph(moveA: Move, moveB: Move): string {
  const pairKey = [moveA, moveB].sort().join('+');
  const pairTexts: Record<string, string> = {
    'agir+aldatma': 'Rakip omuzunu geriye aldı ama ayakları kayıyor — ağır yatağan mı indirecek, aldatmaya mı dönecek belli değil!',
    'agir+hizli': 'Rakip kılıcını yukarı kaldırdı — tek ağır darbe de indirebilir, seri bir kesik de savurabilir!',
    'agir+kalkan': 'Rakip toprağa sıkı bastı — ağır bir vuruş hazırlıyor ya da kalkanın ardında siper kuruyor!',
    'agir+hamle': 'Rakip tüm ağırlığını öne verdi — ya kılıcını tepeden indirecek ya da doğrudan göğsüne atılacak!',
    'aldatma+hizli': 'Rakip bileğini hızla çevirip yan adım attı — seri kesik ya da sahte hamle peşinde!',
    'aldatma+kalkan': 'Rakip kalkanını eğip omuz açısını değiştirdi — ya siper alacak ya da aldatmayla boşluk arayacak!',
    'aldatma+hamle': 'Rakip gözlerini kırpmadan yana kayıyor — aldatma kuruyor ya da ani bir karşı hamleye hazırlanıyor!',
    'hamle+hizli': 'Rakip öne eğilip kılıcını hizaladı — hızlı kesikle mi girecek yoksa ileri atılıp hamle mi yapacak?',
    'hamle+kalkan': 'Rakip kalkanını öne uzatıp kılıcını geride sakladı — siperde bekleyebilir ya da karşı hamleye çıkabilir!',
    'hizli+kalkan': 'Rakip dengeli duruşa geçti — aniden kalkan kaldırabilir ya da boşluk bulursa seri kesik atabilir!',
  };
  return (
    pairTexts[pairKey] ||
    'Rakip duruşunu değiştirdi — her an farklı bir hamleye dönebilir, dikkatli oku!'
  );
}

function buildTournamentLadder(rankTierIdx: number): TournamentOpponent[] {
  const baseHp = 86 + rankTierIdx * 12;
  const baseDmg = 2 + rankTierIdx * 2;
  return [
    {
      stageLabel: '1. TUR • ELEME',
      name: rankTierIdx >= 3 ? 'Subaşı Talim Çavuşu' : 'Söğütlü Demirci Kalfa',
      styleTag: '🛡️ Savunma & Ağır Vuruş',
      preferredMoves: ['kalkan', 'agir', 'hizli', 'hamle'],
      hp: baseHp,
      dmgBonus: baseDmg,
      feintChance: 0.18,
      armorColor: '#1e3a8a',
      trimColor: '#cbd5e1',
    },
    {
      stageLabel: '2. TUR • YARI FİNAL',
      name: rankTierIdx >= 3 ? 'Tekfur Kılıç Ustası' : 'Karahisar Kılıç Çavuşu',
      styleTag: '⚡ Çevik Kesik & Karşı Hamle',
      preferredMoves: ['hizli', 'hamle', 'aldatma', 'kalkan'],
      hp: Math.round(baseHp * 1.2),
      dmgBonus: baseDmg + 4,
      feintChance: 0.28,
      armorColor: '#581c87',
      trimColor: '#e9d5ff',
    },
    {
      stageLabel: '3. TUR • BÜYÜK FİNAL',
      name: rankTierIdx >= 4 ? 'İmparatorluk Hassa Şampiyonu' : 'Bozkır Başpehlivanı Sungur',
      styleTag: '🔥 Usta Yatağan & Aldatma',
      preferredMoves: ['agir', 'aldatma', 'hamle', 'hizli', 'kalkan'],
      hp: Math.round(baseHp * 1.42),
      dmgBonus: baseDmg + 7,
      feintChance: 0.38,
      armorColor: '#7f1d1d',
      trimColor: '#fde047',
    },
  ];
}

function pickMove(): Move {
  return ALL_MOVES[Math.floor(Math.random() * ALL_MOVES.length)];
}

export const ArenaDuelModal: React.FC<ArenaDuelModalProps> = ({
  state,
  cityName,
  onFinish,
  onClose,
}) => {
  const rankTierIdx = Math.min(5, getRankIndex(state.rank));
  const [ladder] = useState<TournamentOpponent[]>(() => buildTournamentLadder(rankTierIdx));
  const [roundIdx, setRoundIdx] = useState(0);
  const currentOpp = ladder[Math.min(roundIdx, ladder.length - 1)];

  const heroMaxHp = 114 + rankTierIdx * 14 + (state.equipped.armor?.defBonus || 0) * 2;
  // Rank-scaled tournament wager cap prevents late-game infinite Akçe exploits while keeping stakes exciting!
  const rankWagerCaps = [120, 220, 380, 600, 900, 1300];
  const rankCap = rankWagerCaps[Math.min(rankWagerCaps.length - 1, rankTierIdx)] || 1300;
  const maxWager =
    state.akce <= 0
      ? 0
      : Math.min(
          state.akce,
          rankCap,
          Math.max(Math.min(state.akce, 60), Math.floor((state.akce * 0.5) / 5) * 5)
        );
  const defaultWager = Math.min(maxWager, Math.floor((state.akce * 0.2) / 5) * 5);

  const [phase, setPhase] = useState<'wager' | 'duel' | 'round_win' | 'done'>('wager');
  const [wager, setWager] = useState<number>(defaultWager);
  const [playerHp, setPlayerHp] = useState(heroMaxHp);
  const [enemyHp, setEnemyHp] = useState(currentOpp.hp);
  const [momentum, setMomentum] = useState(0); // 0..3 tactical advantage earned by good reads!
  const [nextEnemyMove, setNextEnemyMove] = useState<Move>(() => pickMove());
  const [telegraphText, setTelegraphText] = useState<string>(() =>
    buildDualIntentTelegraph('hizli', 'kalkan')
  );
  const [roundLog, setRoundLog] = useState<string>('Meydan suskun... Rakibin duruşunu okuyup hamleni seç!');
  const [locked, setLocked] = useState(false);
  const [roundsCleared, setRoundsCleared] = useState(0);
  const [masterStrikeFlash, setMasterStrikeFlash] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastEnemyMoveRef = useRef<Move | null>(null);
  const playerHistoryRef = useRef<Move[]>([]);
  const victoryConfettiRef = useRef<
    { x: number; y: number; vx: number; vy: number; size: number; color: string; rot: number; vr: number }[]
  >([]);
  const isChampCelebrationRef = useRef(false);
  const pSwingRef = useRef(0);
  const eSwingRef = useRef(0);
  const pHitRef = useRef(0);
  const eHitRef = useRef(0);
  const pXRef = useRef(0.32);
  const eXRef = useRef(0.68);
  const masterStrikeFxRef = useRef<{
    timer: number;
    duration: number;
    dmg: number;
    sparks: { x: number; y: number; vx: number; vy: number; size: number; color: string }[];
  }>({ timer: 0, duration: 0.85, dmg: 0, sparks: [] });
  const oppRef = useRef(currentOpp);
  oppRef.current = currentOpp;

  const heroAtkBonus =
    (state.equipped.weapon?.atkBonus || 0) + (state.companions?.includes('turgut') ? 3 : 0);

  const rollNextRound = (opp: TournamentOpponent, stageIndex = roundIdx) => {
    const history = playerHistoryRef.current;
    const adaptRate = stageIndex === 0 ? 0.36 : stageIndex === 1 ? 0.5 : 0.64;

    let actual: Move;
    // 1. Adaptive counter-play: read player's repeated or favorite recent move and punish predictability!
    if (history.length >= 2 && Math.random() < adaptRate) {
      const last = history[history.length - 1];
      const prev = history[history.length - 2];
      // Find the player's most likely next habit (especially if they repeated or spammed a move!)
      let predictedPlayerMove: Move = last;
      if (last !== prev && history.length >= 3) {
        const counts = new Map<Move, number>();
        for (const m of history.slice(-5)) counts.set(m, (counts.get(m) || 0) + 1);
        let best = last;
        let bestCnt = 0;
        counts.forEach((cnt, mv) => {
          if (cnt > bestCnt) {
            bestCnt = cnt;
            best = mv;
          }
        });
        predictedPlayerMove = best;
      }
      const counters = ALL_MOVES.filter((m) => MOVE_META[m].beats.includes(predictedPlayerMove));
      actual = counters[Math.floor(Math.random() * counters.length)] || pickMove();
    } else if (Math.random() < 0.52 && opp.preferredMoves.length > 0) {
      actual = opp.preferredMoves[Math.floor(Math.random() * opp.preferredMoves.length)];
    } else {
      actual = pickMove();
    }

    // Avoid overly repetitive enemy patterns
    if (actual === lastEnemyMoveRef.current && Math.random() < 0.68) {
      const alt = ALL_MOVES.filter((m) => m !== lastEnemyMoveRef.current);
      actual = alt[Math.floor(Math.random() * alt.length)];
    }
    lastEnemyMoveRef.current = actual;
    setNextEnemyMove(actual);

    // 2. Dual-intent ambiguous stance read OR silent stance-switch feint (never prints a giveaway warning!)
    if (Math.random() < opp.feintChance) {
      // Silent feint: body language implies two OTHER plausible moves while the opponent shifts at the last instant!
      const fakes = ALL_MOVES.filter((m) => m !== actual);
      const f1 = fakes[Math.floor(Math.random() * fakes.length)];
      const f2Pool = fakes.filter((m) => m !== f1);
      const f2 = f2Pool[Math.floor(Math.random() * f2Pool.length)] || f1;
      setTelegraphText(buildDualIntentTelegraph(f1, f2));
    } else {
      // Honest dual-intent stance: actual move paired with 1 plausible decoy move!
      const decoyPool = ALL_MOVES.filter((m) => m !== actual);
      const decoy = decoyPool[Math.floor(Math.random() * decoyPool.length)];
      setTelegraphText(buildDualIntentTelegraph(actual, decoy));
    }
  };

  const beginTournament = (chosenWager: number) => {
    const safeWager = Math.max(0, Math.min(maxWager, Math.round(chosenWager)));
    sound.playHorn();
    lastEnemyMoveRef.current = null;
    playerHistoryRef.current = [];
    isChampCelebrationRef.current = false;
    victoryConfettiRef.current = [];
    setWager(safeWager);
    setRoundIdx(0);
    setRoundsCleared(0);
    setMomentum(0);
    setPlayerHp(heroMaxHp);
    setEnemyHp(ladder[0].hp);
    rollNextRound(ladder[0], 0);
    setRoundLog(`1. Tur başladı! ${ladder[0].name} (${ladder[0].styleTag}) — duruşunu okuyup üstünlük kur!`);
    setPhase('duel');
  };

  const computeNextRoundRecovery = () => {
    const missingHp = Math.max(0, heroMaxHp - playerHp);
    const fatigueCarry = Math.round(missingHp * 0.12);
    const nextHp = Math.min(heroMaxHp, Math.max(playerHp, heroMaxHp - fatigueCarry));
    return { nextHp, fatigueCarry };
  };

  const advanceNextRound = () => {
    const nextIdx = roundIdx + 1;
    const nextOpp = ladder[nextIdx];
    if (!nextOpp) return;
    sound.playHorn();
    const { nextHp } = computeNextRoundRecovery();
    setRoundIdx(nextIdx);
    setPlayerHp(nextHp);
    setEnemyHp(nextOpp.hp);
    // Carry ONLY +1 Momentum into next round if player finished at MAX momentum (3); otherwise reset to 0!
    setMomentum((m) => (m >= 3 ? 1 : 0));
    rollNextRound(nextOpp, nextIdx);
    setRoundLog(`${nextOpp.stageLabel}: ${nextOpp.name} (${nextOpp.styleTag}) meydana çıktı!`);
    setPhase('duel');
  };

  const finishTurn = (newPHp: number, newEHp: number, delayMs = 520) => {
    setPlayerHp(newPHp);
    setEnemyHp(newEHp);
    setTimeout(() => {
      pXRef.current = 0.32;
      eXRef.current = 0.68;
      setMasterStrikeFlash(false);
      if (newEHp <= 0 || newPHp <= 0) {
        const wonRound = newEHp <= 0 && newPHp > 0;
        if (wonRound) {
          const nextCleared = roundIdx + 1;
          setRoundsCleared(nextCleared);
          sound.playCrowdCheer();
          if (nextCleared < ladder.length) {
            setPhase('round_win');
          } else {
            // Grand Tournament Champion celebration: fanfare SFX + golden confetti burst!
            isChampCelebrationRef.current = true;
            victoryConfettiRef.current = Array.from({ length: 42 }, (_, i) => ({
              x: Math.random(),
              y: -0.15 - Math.random() * 0.6,
              vx: (Math.random() - 0.5) * 0.16,
              vy: 0.24 + Math.random() * 0.28,
              size: 3.5 + Math.random() * 4.5,
              color: i % 4 === 0 ? '#fde047' : i % 4 === 1 ? '#f59e0b' : i % 4 === 2 ? '#ef4444' : '#4ade80',
              rot: Math.random() * Math.PI * 2,
              vr: (Math.random() - 0.5) * 7,
            }));
            window.setTimeout(() => sound.playVictory(), 180);
            setPhase('done');
          }
        } else {
          sound.playDefeat();
          setPhase('done');
        }
        setLocked(false);
      } else {
        rollNextRound(currentOpp, roundIdx);
        setLocked(false);
      }
    }, delayMs);
  };

  /** Guaranteed signature finisher unlocked at FULL 3 Momentum — dramatic animation, shockwave, slash trail & layered SFX! */
  const playMasterStrike = () => {
    if (locked || phase !== 'duel' || momentum < 3) return;
    setLocked(true);
    setMasterStrikeFlash(true);
    pSwingRef.current = 1.4;
    eSwingRef.current = 0.25;
    pXRef.current = 0.52;
    eXRef.current = 0.78; // Dramatic knockback stagger!
    const dmg = Math.round(44 + heroAtkBonus * 0.95);
    const newEHp = Math.max(0, enemyHp - dmg);
    eHitRef.current = 1.35;
    setMomentum(0);

    // Spawn 24 high-energy golden/crimson impact sparks for canvas VFX!
    const sparks = Array.from({ length: 24 }, (_, idx) => {
      const ang = -Math.PI * 0.85 + Math.random() * Math.PI * 1.45;
      const spd = 95 + Math.random() * 210;
      return {
        x: 0.66,
        y: 0.62,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: 2.2 + Math.random() * 3.2,
        color: idx % 3 === 0 ? '#fef08a' : idx % 3 === 1 ? '#f59e0b' : '#ef4444',
      };
    });
    masterStrikeFxRef.current = { timer: 0.88, duration: 0.88, dmg, sparks };

    sound.playSiegeImpact();
    sound.playSword();
    window.setTimeout(() => sound.playBattleCry(), 90);
    setRoundLog(`⚡ KESİN YARMA VURUŞU! Tam üstünlükle gök gürültüsü gibi indin, rakibin gardı tuzla buz oldu (-${dmg} Can)!`);
    finishTurn(playerHp, newEHp, 840);
  };

  const playMove = (playerMove: Move) => {
    if (locked || phase !== 'duel') return;
    setLocked(true);
    playerHistoryRef.current = [...playerHistoryRef.current.slice(-6), playerMove];

    const enemyMove = nextEnemyMove;
    pSwingRef.current = 1;
    eSwingRef.current = 1;
    pXRef.current = 0.43;
    eXRef.current = 0.57;

    let newPHp = playerHp;
    let newEHp = enemyHp;

    const playerWins = MOVE_META[playerMove].beats.includes(enemyMove);
    const enemyWins = MOVE_META[enemyMove].beats.includes(playerMove);

    if (playerWins) {
      const dmg = Math.round((25 + heroAtkBonus * 0.72) * MOVE_META[playerMove].dmgMult);
      newEHp = Math.max(0, enemyHp - dmg);
      eHitRef.current = 1;
      setMomentum((m) => Math.min(3, m + 1));
      if (playerMove === 'kalkan') {
        newPHp = Math.min(heroMaxHp, newPHp + 6);
        sound.playShieldBlock();
        setRoundLog(`🛡️ HARİKA SİPER! Rakibin ${MOVE_META[enemyMove].label} hamlesini kırdın (-${dmg} Can, +6 Can, +1 Üstünlük)!`);
      } else {
        sound.playSword();
        setRoundLog(`🔥 MÜTHİŞ OKUMA! ${MOVE_META[playerMove].label} ile ${MOVE_META[enemyMove].label} kırıldı (-${dmg} Can, +1 Üstünlük)!`);
      }
    } else if (enemyWins) {
      const rawDmg = Math.round((19 + currentOpp.dmgBonus) * MOVE_META[enemyMove].dmgMult);
      // Kalkan Siperi ALWAYS cushions heavy blows cleanly and catches breath (+5 Can)!
      if (playerMove === 'kalkan') {
        const dmg = Math.max(5, Math.round(rawDmg * 0.52));
        newPHp = Math.max(0, Math.min(heroMaxHp, playerHp - dmg + 5));
        pHitRef.current = 0.6;
        sound.playShieldBlock();
        setRoundLog(`🛡️ Kalkanın darbeyi yumuşattı! Rakip ${MOVE_META[enemyMove].label} yaptı (-${dmg} Can, +5 nefes).`);
      } else {
        newPHp = Math.max(0, playerHp - rawDmg);
        pHitRef.current = 1;
        setMomentum((m) => Math.max(0, m - 1));
        sound.playSword();
        setRoundLog(`💥 Rakip ${MOVE_META[enemyMove].label} ile açık buldu (-${rawDmg} Can)!`);
      }
    } else {
      const pDmg = 11 + Math.round(heroAtkBonus * 0.32);
      const eDmg =
        playerMove === 'kalkan'
          ? Math.max(4, Math.round((8 + currentOpp.dmgBonus * 0.35) * 0.55))
          : 9 + Math.round(currentOpp.dmgBonus * 0.35);
      newEHp = Math.max(0, enemyHp - pDmg);
      newPHp = Math.max(0, playerHp - eDmg);
      if (playerMove === 'kalkan') {
        newPHp = Math.min(heroMaxHp, newPHp + 5);
      }
      pHitRef.current = 0.55;
      eHitRef.current = 0.55;
      setMomentum((m) => Math.min(3, m + 1));
      sound.playShieldBlock();
      setRoundLog(`⚔️ Çelikler kenetlendi! İki taraf da sarsıldı (-${pDmg} / -${eDmg}, +1 Üstünlük).`);
    }

    finishTurn(newPHp, newEHp);
  };

  useEffect(() => {
    if (phase === 'wager') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now * 0.001;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.max(1, Math.floor(w * dpr));
        canvas.height = Math.max(1, Math.floor(h * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      pSwingRef.current = Math.max(0, pSwingRef.current - dt * 2.8);
      eSwingRef.current = Math.max(0, eSwingRef.current - dt * 2.8);
      pHitRef.current = Math.max(0, pHitRef.current - dt * 2.5);
      eHitRef.current = Math.max(0, eHitRef.current - dt * 2.5);

      const ms = masterStrikeFxRef.current;
      const msActive = ms.timer > 0;
      if (msActive) {
        ms.timer = Math.max(0, ms.timer - dt);
      }
      const msProgress = msActive ? 1 - ms.timer / ms.duration : 0;

      ctx.save();
      if (msActive && msProgress < 0.6) {
        const shakeAmp = (1 - msProgress / 0.6) * 8.5;
        ctx.translate(
          (Math.random() - 0.5) * shakeAmp * 2,
          (Math.random() - 0.5) * shakeAmp * 1.4
        );
      }

      const bgG = ctx.createLinearGradient(0, 0, 0, h);
      bgG.addColorStop(0, '#5a3d28');
      bgG.addColorStop(0.45, '#b89462');
      bgG.addColorStop(1, '#7a5c3a');
      ctx.fillStyle = bgG;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#3b2416';
      ctx.fillRect(0, h * 0.36, w, 6);
      for (let x = 20; x < w; x += 48) {
        ctx.fillRect(x, h * 0.32, 6, h * 0.16);
      }
      ctx.fillStyle = 'rgba(245, 222, 179, 0.25)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.72, w * 0.4, h * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dramatic dark crimson vignette spotlight during Kesin Yarma Vuruşu!
      if (msActive) {
        const dimAlpha = Math.sin(Math.min(1, msProgress) * Math.PI) * 0.42;
        const spot = ctx.createRadialGradient(w * 0.62, h * 0.6, 12, w * 0.62, h * 0.6, w * 0.55);
        spot.addColorStop(0, `rgba(251, 191, 36, ${dimAlpha * 0.55})`);
        spot.addColorStop(0.55, `rgba(127, 29, 29, ${dimAlpha * 0.5})`);
        spot.addColorStop(1, `rgba(12, 8, 6, ${dimAlpha})`);
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, w, h);

        // Golden speed-dash streak behind the hero!
        const trailAlpha = Math.max(0, 1 - msProgress * 1.6) * 0.65;
        if (trailAlpha > 0.02) {
          const trailG = ctx.createLinearGradient(w * 0.22, 0, pXRef.current * w, 0);
          trailG.addColorStop(0, 'rgba(251, 191, 36, 0)');
          trailG.addColorStop(1, `rgba(253, 224, 71, ${trailAlpha})`);
          ctx.fillStyle = trailG;
          ctx.fillRect(w * 0.2, h * 0.5, (pXRef.current - 0.2) * w, h * 0.26);
        }
      }

      drawAnimatedWarrior(ctx, {
        x: pXRef.current * w,
        y: h * 0.74,
        scale: msActive && msProgress < 0.5 ? 1.8 : 1.65,
        facing: 1,
        isHero: true,
        primaryColor: '#b91c1c',
        trimColor: '#fbbf24',
        walkPhase: t * 3.5,
        attackSwing: Math.min(1, pSwingRef.current),
        hitFlash: pHitRef.current,
      });

      const cur = oppRef.current;
      drawAnimatedWarrior(ctx, {
        x: eXRef.current * w,
        y: h * 0.74,
        scale: 1.65,
        facing: -1,
        isEnemy: true,
        primaryColor: cur.armorColor,
        trimColor: cur.trimColor,
        walkPhase: t * 3.5 + 1.5,
        attackSwing: eSwingRef.current,
        hitFlash: Math.min(1, eHitRef.current),
      });

      // Signature KESİN YARMA VURUŞU Canvas VFX: crescent blade arc, shockwave ring, sparks & bold callout!
      if (msActive) {
        const hitX = w * 0.67;
        const hitY = h * 0.58;

        // 1. Expanding golden-crimson shockwave ring
        const ringAlpha = Math.max(0, 1 - msProgress * 1.25);
        if (ringAlpha > 0.01) {
          const ringR = 14 + msProgress * 92;
          ctx.strokeStyle = `rgba(253, 224, 71, ${ringAlpha * 0.92})`;
          ctx.lineWidth = Math.max(1.5, 6 * (1 - msProgress));
          ctx.beginPath();
          ctx.arc(hitX, hitY, ringR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = `rgba(239, 68, 68, ${ringAlpha * 0.75})`;
          ctx.lineWidth = Math.max(1, 3.2 * (1 - msProgress));
          ctx.beginPath();
          ctx.arc(hitX, hitY, ringR * 0.72, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 2. Bold diagonal glowing sword-slash crescent cutting across the opponent!
        const slashAlpha = Math.max(0, 1 - msProgress * 1.45);
        if (slashAlpha > 0.02) {
          ctx.save();
          ctx.translate(hitX, hitY);
          ctx.rotate(-0.58);
          // Outer crimson-amber glow
          ctx.strokeStyle = `rgba(249, 115, 22, ${slashAlpha * 0.85})`;
          ctx.lineWidth = 14 * (1 - msProgress * 0.5);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-64, -22);
          ctx.quadraticCurveTo(4, -34, 68, 24);
          ctx.stroke();
          // Razor-bright white-gold core
          ctx.strokeStyle = `rgba(254, 249, 195, ${slashAlpha})`;
          ctx.lineWidth = 5 * (1 - msProgress * 0.4);
          ctx.beginPath();
          ctx.moveTo(-58, -20);
          ctx.quadraticCurveTo(4, -30, 62, 22);
          ctx.stroke();
          ctx.restore();
        }

        // 3. Initial bright impact flash
        if (msProgress < 0.22) {
          ctx.fillStyle = `rgba(254, 240, 138, ${(1 - msProgress / 0.22) * 0.48})`;
          ctx.fillRect(-12, -12, w + 24, h + 24);
        }

        // 4. Shower of glowing sparks
        for (const sp of ms.sparks) {
          sp.x += (sp.vx * dt) / Math.max(1, w);
          sp.y += (sp.vy * dt) / Math.max(1, h);
          sp.vy += 320 * dt;
          const spAlpha = Math.max(0, 1 - msProgress * 1.1);
          ctx.fillStyle = sp.color;
          ctx.globalAlpha = spAlpha;
          ctx.beginPath();
          ctx.arc(sp.x * w, sp.y * h, sp.size * (1 - msProgress * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // 5. Bold floating callout text rising above impact
        const textAlpha = msProgress < 0.72 ? 1 : Math.max(0, (1 - msProgress) / 0.28);
        const floatY = hitY - 26 - msProgress * 32;
        ctx.save();
        ctx.globalAlpha = textAlpha;
        ctx.font = '900 15px Cinzel, serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(20, 10, 6, 0.92)';
        const label = `⚡ KESİN YARMA! -${ms.dmg}`;
        ctx.strokeText(label, w * 0.56, floatY);
        ctx.fillStyle = '#fde047';
        ctx.fillText(label, w * 0.56, floatY);
        ctx.restore();
      }

      // Celebratory golden laurel spotlight & confetti shower when crowned Tournament Champion!
      if (isChampCelebrationRef.current) {
        const aura = ctx.createRadialGradient(w * 0.36, h * 0.6, 10, w * 0.36, h * 0.6, w * 0.45);
        aura.addColorStop(0, `rgba(253, 224, 71, ${0.28 + Math.sin(t * 4) * 0.08})`);
        aura.addColorStop(0.6, 'rgba(245, 158, 11, 0.1)');
        aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(0, 0, w, h);

        for (const cf of victoryConfettiRef.current) {
          cf.x += cf.vx * dt;
          cf.y += cf.vy * dt;
          cf.rot += cf.vr * dt;
          if (cf.y > 1.08) {
            cf.y = -0.06;
            cf.x = Math.random();
          }
          ctx.save();
          ctx.translate(cf.x * w, cf.y * h);
          ctx.rotate(cf.rot);
          ctx.fillStyle = cf.color;
          ctx.fillRect(-cf.size * 0.5, -cf.size * 0.3, cf.size, cf.size * 0.6);
          ctx.restore();
        }
      }

      ctx.restore();

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const tournamentChampion = roundsCleared >= ladder.length;

  return (
    <div className="modal-backdrop">
      <div className="sheet-card">
        <div className="sheet-header">
          <div>
            <div className="eyebrow">
              {cityName.toLocaleUpperCase('tr-TR')} TALİM MEYDANI
              {phase !== 'wager' ? ` • ${currentOpp.stageLabel}` : ' • 3 TURLUK TURNUVA'}
            </div>
            <h2>⚔️ Kılıç Turnuvası</h2>
          </div>
          <div className="sheet-header-right">
            <span className="sheet-akce-pill">🪙 {state.akce}</span>
            {phase === 'wager' && (
              <button className="icon-btn-sm" onClick={onClose}>
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        {phase === 'wager' && (() => {
          const p10 = Math.min(maxWager, Math.max(5, Math.floor((state.akce * 0.1) / 5) * 5));
          const p25 = Math.min(maxWager, Math.max(10, Math.floor((state.akce * 0.25) / 5) * 5));
          const p50 = Math.min(maxWager, Math.max(15, Math.floor((state.akce * 0.5) / 5) * 5));
          const previewNet = wager <= 0 ? 40 : Math.round(40 + wager * 1.85);
          const previewNam = wager <= 0 ? 6 : Math.min(22, 8 + Math.round(wager / 30));
          const stepSize = maxWager >= 100 ? 10 : 5;
          return (
            <>
              <p className="item-desc">
                Şehir meydanında <strong>3 aşamalı taktiksel kılıç turnuvası</strong>! Rakibin stilini ve duruşunu oku, <strong>Üstünlük</strong> biriktirip kesin Yarma Vuruşu yap!
              </p>
              <div className="siege-stages-preview">
                {ladder.map((opp, idx) => (
                  <span key={opp.name} className="siege-stage-pill">
                    {idx + 1}. {opp.name} ({opp.hp} Can)
                  </span>
                ))}
              </div>
              <div className="info-note" style={{ fontSize: 11 }}>
                <strong>Taktik Düello:</strong> Doğru karşılıklar <strong>+1 Üstünlük</strong> kazandırır; <strong>3 Üstünlükle</strong> yıkıcı <strong>Kesin Yarma Vuruşu</strong> açılır! Turu tam 3 Üstünlükle bitirirsen sonraki tura +1 Üstünlük taşınır. <strong>Kalkan Siperi</strong> ağır darbeleri yarıya indirip nefes aldırır.
              </div>

              {/* Adjustable & Wealth-Proportional Wager Picker */}
              <div className="wager-box">
                <div className="wager-head">
                  <span>🪙 Turnuva Bahsi (Hazine: {state.akce}🪙)</span>
                  <strong className="pos">{wager === 0 ? 'Ücretsiz (0🪙)' : `${wager} Akçe`}</strong>
                </div>

                <div className="wager-presets">
                  <button
                    type="button"
                    className={`wager-chip ${wager === 0 ? 'active' : ''}`}
                    onClick={() => setWager(0)}
                  >
                    Ücretsiz
                  </button>
                  {state.akce >= 10 && (
                    <>
                      <button
                        type="button"
                        className={`wager-chip ${wager === p10 ? 'active' : ''}`}
                        onClick={() => setWager(p10)}
                      >
                        %10 ({p10}🪙)
                      </button>
                      <button
                        type="button"
                        className={`wager-chip ${wager === p25 ? 'active' : ''}`}
                        onClick={() => setWager(p25)}
                      >
                        %25 ({p25}🪙)
                      </button>
                      <button
                        type="button"
                        className={`wager-chip ${wager === p50 ? 'active' : ''}`}
                        onClick={() => setWager(p50)}
                      >
                        %50 ({p50}🪙)
                      </button>
                    </>
                  )}
                </div>

                {maxWager >= 5 && (
                  <div className="wager-slider-row">
                    <button
                      type="button"
                      className="btn-sm secondary"
                      disabled={wager <= 0}
                      onClick={() => setWager((w) => Math.max(0, w - stepSize))}
                    >
                      -{stepSize}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={maxWager}
                      step={5}
                      value={wager}
                      onChange={(e) => setWager(Number(e.target.value))}
                      className="wager-range"
                    />
                    <button
                      type="button"
                      className="btn-sm secondary"
                      disabled={wager >= maxWager}
                      onClick={() => setWager((w) => Math.min(maxWager, w + stepSize))}
                    >
                      +{stepSize}
                    </button>
                  </div>
                )}

                <div className="wager-reward-preview">
                  <span>🏆 Şampiyon Ödülü:</span>
                  <strong>+{previewNet} net Akçe • +{previewNam} Nam</strong>
                </div>
              </div>

              <button className="btn-primary full" onClick={() => beginTournament(wager)}>
                <Swords size={16} />{' '}
                {wager === 0 ? 'Ücretsiz Meydan Okumaya Çık!' : `${wager}🪙 Bahisle Turnuvaya Gir!`}
              </button>
            </>
          );
        })()}

        {phase === 'round_win' && (() => {
          const { nextHp, fatigueCarry } = computeNextRoundRecovery();
          const carriesMomentum = momentum >= 3;
          return (
            <div className="chronicle-section" style={{ marginTop: 6 }}>
              <div className="chronicle-title pos">🏆 {currentOpp.stageLabel} GEÇİLDİ!</div>
              <p className="item-desc" style={{ margin: 0 }}>
                <strong>{currentOpp.name}</strong> diz çöktü! Meydan senin adını haykırıyor. Soluklanıp sıradaki tura{' '}
                <strong>{nextHp}/{heroMaxHp} Can</strong>
                {fatigueCarry > 0 ? ` (önceki turdan yalnızca -${fatigueCarry} yorgunluk)` : ' (tam güç!)'} ile çıkıyorsun.{' '}
                {carriesMomentum ? (
                  <strong className="pos">Turu tam üstünlükle (3/3) bitirdiğin için +1 Üstünlük sonraki tura taşınıyor!</strong>
                ) : (
                  <span>Sonraki turda Üstünlük sıfırlanır (tam 3/3 ile bitirirsen +1 taşınır).</span>
                )}
              </p>
              <div className="res-highlight info">
                ⚔️ Sıradaki Rakip: <strong>{ladder[roundIdx + 1]?.name}</strong> ({ladder[roundIdx + 1]?.hp} Can)
              </div>
              <button className="btn-primary full" onClick={advanceNextRound}>
                <Swords size={16} /> {roundIdx + 2}. Tura Çık!
              </button>
            </div>
          );
        })()}

        {(phase === 'duel' || phase === 'done') && (
          <>
            <div className="battle-hud-top arena-bars">
              <div className="hp-col">
                <div className="hp-label">{state.playerName.toLocaleUpperCase('tr-TR')} ({playerHp}/{heroMaxHp})</div>
                <div className="hp-track">
                  <div className="hp-fill player" style={{ width: `${Math.max(0, (playerHp / heroMaxHp) * 100)}%` }} />
                </div>
              </div>
              <div className="vs-mid">TUR {roundIdx + 1}/3</div>
              <div className="hp-col right">
                <div className="hp-label">{currentOpp.name.toUpperCase()} ({enemyHp}/{currentOpp.hp})</div>
                <div className="hp-track">
                  <div className="hp-fill enemy" style={{ width: `${Math.max(0, (enemyHp / currentOpp.hp) * 100)}%` }} />
                </div>
              </div>
            </div>

            <div className={`arena-canvas-box ${masterStrikeFlash ? 'master-strike-flash' : ''}`}>
              <canvas ref={canvasRef} className="arena-canvas" />
            </div>

            <div className="arena-log">{roundLog}</div>

            {phase === 'duel' ? (
              <>
                <div className="arena-momentum-bar">
                  <span className="arena-style-pill">{currentOpp.styleTag}</span>
                  <span className="arena-mom-pips">
                    ⚡ Üstünlük ({momentum}/3):{' '}
                    {[0, 1, 2].map((i) => (
                      <i key={i} className={`mom-pip ${i < momentum ? 'filled' : ''}`} />
                    ))}
                  </span>
                </div>
                <div className="arena-telegraph">
                  👁️ {telegraphText}
                </div>
                {momentum >= 3 && (
                  <button
                    className="btn-primary full arena-master-btn"
                    disabled={locked}
                    onClick={playMasterStrike}
                  >
                    <Zap size={15} /> ⚡ KESİN YARMA VURUŞU! (3 Üstünlük • Yıkıcı Darbe)
                  </button>
                )}
                {/* 5 pure tactical moves — NO counter-hints printed underneath during combat! */}
                <div className="arena-moves arena-moves-5">
                  <button className="order-btn" disabled={locked} onClick={() => playMove('hizli')}>
                    <Swords size={15} />
                    <span>Hızlı Kesik</span>
                  </button>
                  <button className="order-btn defense-order" disabled={locked} onClick={() => playMove('kalkan')}>
                    <Shield size={15} />
                    <span>Kalkan Siperi</span>
                  </button>
                  <button className="order-btn" disabled={locked} onClick={() => playMove('agir')}>
                    <Flame size={15} />
                    <span>Ağır Yatağan</span>
                  </button>
                  <button className="order-btn" disabled={locked} onClick={() => playMove('aldatma')}>
                    <Shuffle size={15} />
                    <span>Aldatma</span>
                  </button>
                  <button className="order-btn" disabled={locked} onClick={() => playMove('hamle')}>
                    <Zap size={15} />
                    <span>Karşı Hamle</span>
                  </button>
                </div>
              </>
            ) : tournamentChampion ? (() => {
              const netGain = wager <= 0 ? 40 : Math.round(40 + wager * 1.85);
              const namGain = wager <= 0 ? 6 : Math.min(22, 8 + Math.round(wager / 30));
              const hasActiveTourneyQuest = state.quests.some(
                (q) => q.kind === 'win_tournament' && q.accepted && !q.claimed
              );
              return (
                <div className="tourney-victory-card">
                  <div className="tourney-trophy-badge">🏆</div>
                  <div className="eyebrow" style={{ color: '#fde047' }}>
                    {cityName.toLocaleUpperCase('tr-TR')} TURNUVA ŞAMPİYONU!
                  </div>
                  <h3>MEYDANIN GALİBİ SENSİN!</h3>
                  <div className="tourney-rewards-grid">
                    <span className="decision-fx-pill tone-good" style={{ animationDelay: '100ms' }}>
                      🪙 +{netGain} Net Akçe
                    </span>
                    <span className="decision-fx-pill tone-info" style={{ animationDelay: '180ms' }}>
                      👑 +{namGain} Nam
                    </span>
                    <span className="decision-fx-pill tone-good" style={{ animationDelay: '260ms' }}>
                      🔥 +8 Dirlik
                    </span>
                    <span className="decision-fx-pill tone-info" style={{ animationDelay: '340ms' }}>
                      ⚔️ 3/3 Tur Zaferi
                    </span>
                  </div>
                  {hasActiveTourneyQuest && (
                    <small style={{ color: '#86efac', fontSize: 11 }}>
                      🗣️ Turnuva görevin tamamlandı — ödülünü görev veren beyden teslim alabilirsin!
                    </small>
                  )}
                  <small style={{ color: '#c4b59d', fontSize: 10.5 }}>
                    ⏳ {cityName} meydanında yeni turnuva 4 oyun günü sonra düzenlenecek.
                  </small>
                  <button
                    className="btn-primary full"
                    onClick={() => onFinish(true, wager, roundsCleared)}
                  >
                    <Trophy size={16} /> 🏆 Şampiyonluk Ödülünü Al!
                  </button>
                </div>
              );
            })() : (
              <button
                className="btn-primary full"
                onClick={() => onFinish(false, wager, roundsCleared)}
              >
                <Trophy size={16} /> {roundIdx + 1}. Turda Elendin — Meydandan Ayrıl
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
