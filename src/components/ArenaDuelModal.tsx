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
  hp: number;
  dmgBonus: number;
  feintChance: number;
  hideTelegraphChance: number;
  adaptChance: number;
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

// Immersive body-language reads (without spelling out the winning button!)
const TELEGRAPHS: Record<Move, string> = {
  hizli: 'Rakip bileğini gevşetti, gözleri açık arıyor — seri bir kesik hazırlığında!',
  kalkan: 'Rakip omuzunu öne çevirip kalkanını göğsüne kenetledi!',
  agir: 'Rakip ayaklarını toprağa bastı, yatağanını iki eliyle kaldırdı!',
  aldatma: 'Rakip yan adımla ağırlığını kaydırıyor, sahte bir hareket peşinde!',
  hamle: 'Rakip kılıç ucunu doğrudan göğsüne doğrulttu, ileri atılmaya hazırlanıyor!',
};

const HIDDEN_TELEGRAPHS: string[] = [
  'Rakip gardını saklıyor — omuzlarından hangi hamleyi yapacağı kestirilemiyor!',
  'Rakip kılıcını merkezde sabit tutuyor; ani bir karşı hamleye ya da aldatmaya hazır!',
  'Rakip soğukkanlı adımlarla etrafında dönüyor — niyetini gizliyor!',
];

function buildTournamentLadder(rankTierIdx: number): TournamentOpponent[] {
  const baseHp = 96 + rankTierIdx * 15;
  const baseDmg = 3 + rankTierIdx * 2;
  return [
    {
      stageLabel: '1. TUR • ELEME',
      name: rankTierIdx >= 3 ? 'Subaşı Talim Çavuşu' : 'Söğütlü Demirci Kalfa',
      hp: baseHp,
      dmgBonus: baseDmg,
      feintChance: 0.28,
      hideTelegraphChance: 0.2,
      adaptChance: 0.25,
      armorColor: '#1e3a8a',
      trimColor: '#cbd5e1',
    },
    {
      stageLabel: '2. TUR • YARI FİNAL',
      name: rankTierIdx >= 3 ? 'Tekfur Kılıç Ustası' : 'Karahisar Kılıç Çavuşu',
      hp: Math.round(baseHp * 1.28),
      dmgBonus: baseDmg + 5,
      feintChance: 0.4,
      hideTelegraphChance: 0.3,
      adaptChance: 0.35,
      armorColor: '#581c87',
      trimColor: '#e9d5ff',
    },
    {
      stageLabel: '3. TUR • BÜYÜK FİNAL',
      name: rankTierIdx >= 4 ? 'İmparatorluk Hassa Şampiyonu' : 'Bozkır Başpehlivanı Sungur',
      hp: Math.round(baseHp * 1.56),
      dmgBonus: baseDmg + 10,
      feintChance: 0.5,
      hideTelegraphChance: 0.38,
      adaptChance: 0.46,
      armorColor: '#7f1d1d',
      trimColor: '#fde047',
    },
  ];
}

function pickMove(): Move {
  return ALL_MOVES[Math.floor(Math.random() * ALL_MOVES.length)];
}

function pickCountersTo(targetMove: Move): Move[] {
  return ALL_MOVES.filter((m) => MOVE_META[m].beats.includes(targetMove));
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

  const heroMaxHp = 110 + rankTierIdx * 13 + (state.equipped.armor?.defBonus || 0) * 2;
  const maxWager =
    state.akce <= 0
      ? 0
      : Math.min(state.akce, Math.max(Math.min(state.akce, 60), Math.floor((state.akce * 0.6) / 5) * 5));
  const defaultWager = Math.min(maxWager, Math.floor((state.akce * 0.2) / 5) * 5);

  const [phase, setPhase] = useState<'wager' | 'duel' | 'round_win' | 'done'>('wager');
  const [wager, setWager] = useState<number>(defaultWager);
  const [playerHp, setPlayerHp] = useState(heroMaxHp);
  const [enemyHp, setEnemyHp] = useState(currentOpp.hp);
  const [nextEnemyMove, setNextEnemyMove] = useState<Move>(() => pickMove());
  const [telegraphText, setTelegraphText] = useState<string>(() => TELEGRAPHS[pickMove()]);
  const [roundLog, setRoundLog] = useState<string>('Meydan suskun... İlk hamleni seç!');
  const [locked, setLocked] = useState(false);
  const [roundsCleared, setRoundsCleared] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recentPlayerMovesRef = useRef<Move[]>([]);
  const lastEnemyMoveRef = useRef<Move | null>(null);
  const pSwingRef = useRef(0);
  const eSwingRef = useRef(0);
  const pHitRef = useRef(0);
  const eHitRef = useRef(0);
  const pXRef = useRef(0.32);
  const eXRef = useRef(0.68);
  const oppRef = useRef(currentOpp);
  oppRef.current = currentOpp;

  const heroAtkBonus =
    (state.equipped.weapon?.atkBonus || 0) + (state.companions?.includes('turgut') ? 3 : 0);

  const rollNextRound = (opp: TournamentOpponent) => {
    const history = recentPlayerMovesRef.current;
    let actual: Move;
    // Unpredictable adaptive AI: reads repeated player habits & mixes sudden unexpected counters!
    if (history.length > 0 && Math.random() < opp.adaptChance) {
      const targetRead =
        history.length >= 2 && history[history.length - 1] === history[history.length - 2]
          ? history[history.length - 1]
          : history[Math.floor(Math.random() * history.length)];
      const counters = pickCountersTo(targetRead);
      actual = counters[Math.floor(Math.random() * counters.length)] || pickMove();
    } else {
      // Avoid monotonous repeats while keeping true unpredictability
      let candidate = pickMove();
      if (candidate === lastEnemyMoveRef.current && Math.random() < 0.65) {
        const others = ALL_MOVES.filter((m) => m !== lastEnemyMoveRef.current);
        candidate = others[Math.floor(Math.random() * others.length)];
      }
      actual = candidate;
    }
    lastEnemyMoveRef.current = actual;
    setNextEnemyMove(actual);

    if (Math.random() < opp.hideTelegraphChance) {
      setTelegraphText(HIDDEN_TELEGRAPHS[Math.floor(Math.random() * HIDDEN_TELEGRAPHS.length)]);
    } else if (Math.random() < opp.feintChance) {
      const fakeChoices = ALL_MOVES.filter((m) => m !== actual);
      const fake = fakeChoices[Math.floor(Math.random() * fakeChoices.length)];
      setTelegraphText(TELEGRAPHS[fake]);
    } else {
      setTelegraphText(TELEGRAPHS[actual]);
    }
  };

  const beginTournament = (chosenWager: number) => {
    const safeWager = Math.max(0, Math.min(maxWager, Math.round(chosenWager)));
    sound.playHorn();
    recentPlayerMovesRef.current = [];
    lastEnemyMoveRef.current = null;
    setWager(safeWager);
    setRoundIdx(0);
    setRoundsCleared(0);
    setPlayerHp(heroMaxHp);
    setEnemyHp(ladder[0].hp);
    rollNextRound(ladder[0]);
    setRoundLog(`1. Tur başladı! Rakibin ${ladder[0].name} — sert ve öngörülemez bir dövüş seni bekliyor!`);
    setPhase('duel');
  };

  const advanceNextRound = () => {
    const nextIdx = roundIdx + 1;
    const nextOpp = ladder[nextIdx];
    if (!nextOpp) return;
    sound.playHorn();
    const recoveredHp = Math.min(heroMaxHp, playerHp + Math.round(heroMaxHp * 0.3));
    setRoundIdx(nextIdx);
    setPlayerHp(recoveredHp);
    setEnemyHp(nextOpp.hp);
    rollNextRound(nextOpp);
    setRoundLog(`${nextOpp.stageLabel}: ${nextOpp.name} meydana çıktı!`);
    setPhase('duel');
  };

  const playMove = (playerMove: Move) => {
    if (locked || phase !== 'duel') return;
    setLocked(true);
    recentPlayerMovesRef.current = [...recentPlayerMovesRef.current.slice(-4), playerMove];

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
      const dmg = Math.round((22 + heroAtkBonus * 0.65) * MOVE_META[playerMove].dmgMult);
      newEHp = Math.max(0, enemyHp - dmg);
      eHitRef.current = 1;
      if (playerMove === 'kalkan') sound.playShieldBlock();
      else sound.playSword();
      setRoundLog(`🔥 MÜTHİŞ! ${MOVE_META[playerMove].label} ile rakibin ${MOVE_META[enemyMove].label} hamlesini kırdın (-${dmg} Can)!`);
    } else if (enemyWins) {
      const rawDmg = Math.round((23 + currentOpp.dmgBonus) * MOVE_META[enemyMove].dmgMult);
      const dmg = playerMove === 'kalkan' ? Math.round(rawDmg * 0.82) : rawDmg;
      newPHp = Math.max(0, playerHp - dmg);
      pHitRef.current = 1;
      sound.playSword();
      setRoundLog(`💥 Rakip ${MOVE_META[enemyMove].label} ile açık buldu (-${dmg} Can)!`);
    } else {
      const pDmg = 9 + Math.round(heroAtkBonus * 0.28);
      const eDmg = playerMove === 'kalkan' ? Math.max(5, Math.round((11 + currentOpp.dmgBonus * 0.4) * 0.65)) : 11 + Math.round(currentOpp.dmgBonus * 0.4);
      newEHp = Math.max(0, enemyHp - pDmg);
      newPHp = Math.max(0, playerHp - eDmg);
      pHitRef.current = 0.6;
      eHitRef.current = 0.6;
      sound.playShieldBlock();
      setRoundLog(`⚔️ Çelikler kenetlendi! İki taraf da sarsıldı (-${pDmg} / -${eDmg}).`);
    }

    setPlayerHp(newPHp);
    setEnemyHp(newEHp);

    setTimeout(() => {
      pXRef.current = 0.32;
      eXRef.current = 0.68;
      if (newEHp <= 0 || newPHp <= 0) {
        const wonRound = newEHp <= 0 && newPHp > 0;
        if (wonRound) {
          const nextCleared = roundIdx + 1;
          setRoundsCleared(nextCleared);
          sound.playCrowdCheer();
          if (nextCleared < ladder.length) {
            setPhase('round_win');
          } else {
            setPhase('done');
          }
        } else {
          sound.playDefeat();
          setPhase('done');
        }
        setLocked(false);
      } else {
        rollNextRound(currentOpp);
        setLocked(false);
      }
    }, 520);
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

      drawAnimatedWarrior(ctx, {
        x: pXRef.current * w,
        y: h * 0.74,
        scale: 1.65,
        facing: 1,
        isHero: true,
        primaryColor: '#b91c1c',
        trimColor: '#fbbf24',
        walkPhase: t * 3.5,
        attackSwing: pSwingRef.current,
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
        hitFlash: eHitRef.current,
      });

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
          {phase === 'wager' && (
            <button className="icon-btn-sm" onClick={onClose}>
              <X size={18} />
            </button>
          )}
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
                Şehir meydanında <strong>3 aşamalı çetin eleme turnuvası</strong>! Rakipler alışkanlıklarını okur, gardını gizler ve sert aldatmalar yapar.
              </p>
              <div className="siege-stages-preview">
                {ladder.map((opp, idx) => (
                  <span key={opp.name} className="siege-stage-pill">
                    {idx + 1}. {opp.name} ({opp.hp} Can)
                  </span>
                ))}
              </div>
              <div className="info-note" style={{ fontSize: 11 }}>
                <strong>5 Taktik Hamlesi:</strong> Hızlı Kesik, Kalkan Siperi, Ağır Yatağan, Aldatma ve Karşı Hamle. Rakipler her tur tahmin edilmesi güç hamleler seçer!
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

        {phase === 'round_win' && (
          <div className="chronicle-section" style={{ marginTop: 6 }}>
            <div className="chronicle-title pos">🏆 {currentOpp.stageLabel} GEÇİLDİ!</div>
            <p className="item-desc" style={{ margin: 0 }}>
              <strong>{currentOpp.name}</strong> diz çöktü! Meydan senin adını haykırıyor. Soluklanıp (<strong>+%30 Can</strong>) sıradaki daha zorlu rakibin karşısına çık!
            </p>
            <div className="res-highlight info">
              ⚔️ Sıradaki Rakip: <strong>{ladder[roundIdx + 1]?.name}</strong> ({ladder[roundIdx + 1]?.hp} Can)
            </div>
            <button className="btn-primary full" onClick={advanceNextRound}>
              <Swords size={16} /> {roundIdx + 2}. Tura Çık!
            </button>
          </div>
        )}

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

            <div className="arena-canvas-box">
              <canvas ref={canvasRef} className="arena-canvas" />
            </div>

            <div className="arena-log">{roundLog}</div>

            {phase === 'duel' ? (
              <>
                <div className="arena-telegraph">👁️ {telegraphText}</div>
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
            ) : (
              <button
                className="btn-primary full"
                onClick={() => onFinish(tournamentChampion, wager, roundsCleared)}
              >
                <Trophy size={16} />{' '}
                {tournamentChampion
                  ? '🏆 Büyük Turnuva Ödülünü Al!'
                  : `${roundIdx + 1}. Turda Elendin — Meydandan Ayrıl`}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
