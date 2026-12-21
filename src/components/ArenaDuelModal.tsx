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

function buildTournamentLadder(rankTierIdx: number): TournamentOpponent[] {
  const baseHp = 84 + rankTierIdx * 12;
  const baseDmg = rankTierIdx * 2;
  return [
    {
      stageLabel: '1. TUR • ELEME',
      name: rankTierIdx >= 3 ? 'Subaşı Talim Çavuşu' : 'Söğütlü Demirci Kalfa',
      hp: baseHp,
      dmgBonus: baseDmg,
      feintChance: 0.16,
      armorColor: '#1e3a8a',
      trimColor: '#cbd5e1',
    },
    {
      stageLabel: '2. TUR • YARI FİNAL',
      name: rankTierIdx >= 3 ? 'Tekfur Kılıç Ustası' : 'Karahisar Kılıç Çavuşu',
      hp: Math.round(baseHp * 1.22),
      dmgBonus: baseDmg + 4,
      feintChance: 0.25,
      armorColor: '#581c87',
      trimColor: '#e9d5ff',
    },
    {
      stageLabel: '3. TUR • BÜYÜK FİNAL',
      name: rankTierIdx >= 4 ? 'İmparatorluk Hassa Şampiyonu' : 'Bozkır Başpehlivanı Sungur',
      hp: Math.round(baseHp * 1.46),
      dmgBonus: baseDmg + 8,
      feintChance: 0.34,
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

  const heroMaxHp = 112 + rankTierIdx * 14 + (state.equipped.armor?.defBonus || 0) * 2;
  const [phase, setPhase] = useState<'wager' | 'duel' | 'round_win' | 'done'>('wager');
  const [wager, setWager] = useState<number>(0);
  const [playerHp, setPlayerHp] = useState(heroMaxHp);
  const [enemyHp, setEnemyHp] = useState(currentOpp.hp);
  const [nextEnemyMove, setNextEnemyMove] = useState<Move>(() => pickMove());
  const [shownHintMove, setShownHintMove] = useState<Move>(() => pickMove());
  const [roundLog, setRoundLog] = useState<string>('Meydan suskun... İlk hamleni seç!');
  const [locked, setLocked] = useState(false);
  const [roundsCleared, setRoundsCleared] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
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

  const rollNextRound = (feintChance: number) => {
    const actual = pickMove();
    const truthful = Math.random() >= feintChance;
    setNextEnemyMove(actual);
    setShownHintMove(truthful ? actual : pickMove());
  };

  const beginTournament = (chosenWager: number) => {
    sound.playHorn();
    setWager(chosenWager);
    setRoundIdx(0);
    setRoundsCleared(0);
    setPlayerHp(heroMaxHp);
    setEnemyHp(ladder[0].hp);
    rollNextRound(ladder[0].feintChance);
    setRoundLog(`1. Tur başladı! Rakibin ${ladder[0].name} — duruşunu okuyup hamleni seç!`);
    setPhase('duel');
  };

  const advanceNextRound = () => {
    const nextIdx = roundIdx + 1;
    const nextOpp = ladder[nextIdx];
    if (!nextOpp) return;
    sound.playHorn();
    const recoveredHp = Math.min(heroMaxHp, playerHp + Math.round(heroMaxHp * 0.38));
    setRoundIdx(nextIdx);
    setPlayerHp(recoveredHp);
    setEnemyHp(nextOpp.hp);
    rollNextRound(nextOpp.feintChance);
    setRoundLog(`${nextOpp.stageLabel}: ${nextOpp.name} meydana çıktı!`);
    setPhase('duel');
  };

  const playMove = (playerMove: Move) => {
    if (locked || phase !== 'duel') return;
    setLocked(true);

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
      const dmg = Math.round((24 + heroAtkBonus * 0.72) * MOVE_META[playerMove].dmgMult);
      newEHp = Math.max(0, enemyHp - dmg);
      eHitRef.current = 1;
      if (playerMove === 'kalkan') sound.playShieldBlock();
      else sound.playSword();
      setRoundLog(`🔥 MÜTHİŞ! ${MOVE_META[playerMove].label} ile rakibin ${MOVE_META[enemyMove].label} hamlesini kırdın (-${dmg} Can)!`);
    } else if (enemyWins) {
      const rawDmg = Math.round((20 + currentOpp.dmgBonus) * MOVE_META[enemyMove].dmgMult);
      const dmg = playerMove === 'kalkan' ? Math.round(rawDmg * 0.8) : rawDmg;
      newPHp = Math.max(0, playerHp - dmg);
      pHitRef.current = 1;
      sound.playSword();
      setRoundLog(`💥 Rakip ${MOVE_META[enemyMove].label} ile açık buldu (-${dmg} Can)!`);
    } else {
      const pDmg = 10 + Math.round(heroAtkBonus * 0.3);
      const eDmg = playerMove === 'kalkan' ? Math.max(4, Math.round((9 + currentOpp.dmgBonus * 0.35) * 0.6)) : 9 + Math.round(currentOpp.dmgBonus * 0.35);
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
        rollNextRound(currentOpp.feintChance);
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

        {phase === 'wager' && (
          <>
            <p className="item-desc">
              Şehir meydanında <strong>3 aşamalı eleme turnuvası</strong>! Eleme, Yarı Final ve Büyük Final rakiplerini arka arkaya devirip şampiyon ol.
            </p>
            <div className="siege-stages-preview">
              {ladder.map((opp, idx) => (
                <span key={opp.name} className="siege-stage-pill">
                  {idx + 1}. {opp.name} ({opp.hp} Can)
                </span>
              ))}
            </div>
            <div className="info-note" style={{ fontSize: 11 }}>
              <strong>5 Taktik Hamlesi:</strong> Hızlı Kesik, Kalkan Siperi, Ağır Yatağan, Aldatma ve Karşı Hamle. Dövüşte rakibin duruşunu okuyup sezginle karşılık ver!
            </div>
            <div className="camp-grid">
              <button className="camp-card" onClick={() => beginTournament(0)}>
                <strong>Ücretsiz Meydan Okuma</strong>
                <small>Şampiyon Ödülü: +40 Akçe & +12 Nam (Kayıp riski yok)</small>
              </button>
              <button
                className="camp-card"
                disabled={state.akce < 40}
                onClick={() => beginTournament(40)}
              >
                <strong>Orta Bahis (40 Akçe)</strong>
                <small>Şampiyon Ödülü: +75 net Akçe & +20 Nam</small>
              </button>
              <button
                className="camp-card"
                disabled={state.akce < 80}
                onClick={() => beginTournament(80)}
              >
                <strong>Büyük Bey Bahsi (80 Akçe)</strong>
                <small>Şampiyon Ödülü: +150 net Akçe & +32 Nam!</small>
              </button>
            </div>
          </>
        )}

        {phase === 'round_win' && (
          <div className="chronicle-section" style={{ marginTop: 6 }}>
            <div className="chronicle-title pos">🏆 {currentOpp.stageLabel} GEÇİLDİ!</div>
            <p className="item-desc" style={{ margin: 0 }}>
              <strong>{currentOpp.name}</strong> diz çöktü! Meydan senin adını haykırıyor. Soluklanıp (<strong>+%38 Can</strong>) sıradaki daha zorlu rakibin karşısına çık!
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
                <div className="arena-telegraph">👁️ {TELEGRAPHS[shownHintMove]}</div>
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
