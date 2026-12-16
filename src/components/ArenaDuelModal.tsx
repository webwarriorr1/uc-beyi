import React, { useEffect, useRef, useState } from 'react';
import { GameState } from '../types/game';
import { getRankIndex } from '../data/worldData';
import { drawAnimatedWarrior } from '../engine/warriorRenderer';
import { sound } from '../engine/sound';
import { Shield, Swords, Flame, Trophy, X } from 'lucide-react';

type Move = 'fast' | 'guard' | 'heavy';

interface ArenaDuelModalProps {
  state: GameState;
  cityName: string;
  onFinish: (won: boolean, wager: number) => void;
  onClose: () => void;
}

const RANK_OPPONENTS: { name: string; hp: number; dmgBonus: number }[] = [
  { name: 'Söğütlü Demirci Kalfa', hp: 92, dmgBonus: 0 },
  { name: 'Bursa Subaşı Yaveri', hp: 108, dmgBonus: 3 },
  { name: 'Karahisar Kılıç Çavuşu', hp: 124, dmgBonus: 6 },
  { name: 'Tekfur Şövalyesi Niketas', hp: 142, dmgBonus: 9 },
  { name: 'Bozkır Başpehlivanı Sungur', hp: 162, dmgBonus: 12 },
  { name: 'İmparatorluk Hassa Şampiyonu', hp: 185, dmgBonus: 15 },
];

const MOVE_META: Record<Move, { label: string; beats: Move; hint: string }> = {
  fast: { label: 'Hızlı Darbe', beats: 'heavy', hint: 'Ağır vuruşu keser!' },
  guard: { label: 'Kalkan Savuştur', beats: 'fast', hint: 'Hızlı darbeyi karşılar!' },
  heavy: { label: 'Ağır Yatağan', beats: 'guard', hint: 'Kalkanı parçalar!' },
};

const TELEGRAPHS: Record<Move, string> = {
  fast: 'Rakip gözlerini kıstı, öne eğildi — HIZLI hamle hazırlığı!',
  guard: 'Rakip kalkanını göğsüne çekti — SAVUNMA duruşunda!',
  heavy: 'Rakip kılıcını başının üstüne kaldırdı — AĞIR darbe geliyor!',
};

function pickMove(): Move {
  const arr: Move[] = ['fast', 'guard', 'heavy'];
  return arr[Math.floor(Math.random() * arr.length)];
}

export const ArenaDuelModal: React.FC<ArenaDuelModalProps> = ({
  state,
  cityName,
  onFinish,
  onClose,
}) => {
  const rankTierIdx = Math.min(RANK_OPPONENTS.length - 1, getRankIndex(state.rank));
  const oppDef = RANK_OPPONENTS[rankTierIdx];
  const heroMaxHp = 100 + rankTierIdx * 14 + (state.equipped.armor?.defBonus || 0) * 2;
  const [phase, setPhase] = useState<'wager' | 'duel' | 'done'>('wager');
  const [wager, setWager] = useState<number>(0);
  const [opponentName] = useState(() => oppDef.name);
  const [playerHp, setPlayerHp] = useState(heroMaxHp);
  const [enemyHp, setEnemyHp] = useState(oppDef.hp);
  const [nextEnemyMove, setNextEnemyMove] = useState<Move>(() => pickMove());
  const [telegraphAccurate, setTelegraphAccurate] = useState<boolean>(true);
  const [shownHintMove, setShownHintMove] = useState<Move>(() => pickMove());
  const [roundLog, setRoundLog] = useState<string>('Meydan suskun... İlk hamleni seç!');
  const [locked, setLocked] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pSwingRef = useRef(0);
  const eSwingRef = useRef(0);
  const pHitRef = useRef(0);
  const eHitRef = useRef(0);
  const pXRef = useRef(0.32);
  const eXRef = useRef(0.68);

  const heroAtkBonus =
    (state.equipped.weapon?.atkBonus || 0) + (state.companions?.includes('turgut') ? 3 : 0);

  const rollNextRound = () => {
    const actual = pickMove();
    const truthful = Math.random() < 0.78; // 78% honest telegraph -> smart reading wins!
    setNextEnemyMove(actual);
    setTelegraphAccurate(truthful);
    setShownHintMove(truthful ? actual : pickMove());
  };

  const beginDuel = (chosenWager: number) => {
    sound.playHorn();
    setWager(chosenWager);
    setPlayerHp(heroMaxHp);
    setEnemyHp(oppDef.hp);
    rollNextRound();
    setRoundLog(`Halk tezahürat ediyor! Rakibin ${oppDef.name} — duruşunu okuyup hamleni yap!`);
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

    if (MOVE_META[playerMove].beats === enemyMove) {
      // Player wins exchange!
      const dmg = 26 + Math.round(heroAtkBonus * 0.7);
      newEHp = Math.max(0, enemyHp - dmg);
      eHitRef.current = 1;
      if (playerMove === 'guard') sound.playShieldBlock();
      else sound.playSword();
      setRoundLog(`🔥 MÜTHİŞ! ${MOVE_META[playerMove].label} ile rakibin hamlesini bozdun (-${dmg} Can)!`);
    } else if (MOVE_META[enemyMove].beats === playerMove) {
      // Enemy wins exchange
      const dmg = 22 + oppDef.dmgBonus;
      newPHp = Math.max(0, playerHp - dmg);
      pHitRef.current = 1;
      sound.playSword();
      setRoundLog(`💥 Rakip ${MOVE_META[enemyMove].label} ile seni yakaladı (-${dmg} Can)!`);
    } else {
      // Clash / draw
      const pDmg = 10 + Math.round(heroAtkBonus * 0.3);
      const eDmg = 9 + Math.round(oppDef.dmgBonus * 0.4);
      newEHp = Math.max(0, enemyHp - pDmg);
      newPHp = Math.max(0, playerHp - eDmg);
      pHitRef.current = 0.6;
      eHitRef.current = 0.6;
      sound.playShieldBlock();
      setRoundLog(`⚔️ Çelikler çarpıştı! İki taraf da hafif darbe aldı (-${pDmg} / -${eDmg}).`);
    }

    setPlayerHp(newPHp);
    setEnemyHp(newEHp);

    setTimeout(() => {
      pXRef.current = 0.32;
      eXRef.current = 0.68;
      if (newEHp <= 0 || newPHp <= 0) {
        const won = newEHp <= 0 && newPHp > 0;
        if (won) sound.playCrowdCheer();
        else sound.playDefeat();
        setPhase('done');
        setLocked(false);
      } else {
        rollNextRound();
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

      // Sunlit Arena Ring Backdrop
      const bgG = ctx.createLinearGradient(0, 0, 0, h);
      bgG.addColorStop(0, '#5a3d28');
      bgG.addColorStop(0.45, '#b89462');
      bgG.addColorStop(1, '#7a5c3a');
      ctx.fillStyle = bgG;
      ctx.fillRect(0, 0, w, h);

      // Arena timber fence & banners
      ctx.fillStyle = '#3b2416';
      ctx.fillRect(0, h * 0.36, w, 6);
      for (let x = 20; x < w; x += 48) {
        ctx.fillRect(x, h * 0.32, 6, h * 0.16);
      }
      // Sandy duel circle
      ctx.fillStyle = 'rgba(245, 222, 179, 0.25)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.72, w * 0.4, h * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Player Duelist (Left)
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

      // Opponent Duelist (Right)
      drawAnimatedWarrior(ctx, {
        x: eXRef.current * w,
        y: h * 0.74,
        scale: 1.65,
        facing: -1,
        isEnemy: true,
        primaryColor: '#1e3a8a',
        trimColor: '#cbd5e1',
        walkPhase: t * 3.5 + 1.5,
        attackSwing: eSwingRef.current,
        hitFlash: eHitRef.current,
      });

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const won = enemyHp <= 0 && playerHp > 0;

  return (
    <div className="modal-backdrop">
      <div className="sheet-card">
        <div className="sheet-header">
          <div>
            <div className="eyebrow">{cityName.toLocaleUpperCase('tr-TR')} MEYDANI</div>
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
              Şehir meydanında talim kılıçlarıyla <strong>teke tek turnuva</strong>! Ölüm riski yoktur; rakibin duruşunu doğru okuyup kazanırsan hem Akçe hem Nam toplarsın.
            </p>
            <div className="info-note">
              <strong>Kurallar:</strong> ⚔️ Hızlı Darbe → 💥 Ağır Yatağanı keser • 🛡 Kalkan → ⚔️ Hızlıyı savuşturur • 💥 Ağır Yatağan → 🛡 Kalkanı parçalar!
            </div>
            <div className="camp-grid">
              <button className="camp-card" onClick={() => beginDuel(0)}>
                <strong>Ücretsiz Meydan Okuma</strong>
                <small>Kazanırsan: +25 Akçe & +8 Nam (Kayıp riski yok)</small>
              </button>
              <button
                className="camp-card"
                disabled={state.akce < 40}
                onClick={() => beginDuel(40)}
              >
                <strong>Orta Bahis (40 Akçe)</strong>
                <small>Kazanırsan: +45 net Akçe & +14 Nam</small>
              </button>
              <button
                className="camp-card"
                disabled={state.akce < 80}
                onClick={() => beginDuel(80)}
              >
                <strong>Büyük Bey Bahsi (80 Akçe)</strong>
                <small>Kazanırsan: +95 net Akçe & +22 Nam!</small>
              </button>
            </div>
          </>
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
              <div className="vs-mid">VS</div>
              <div className="hp-col right">
                <div className="hp-label">{opponentName.toUpperCase()} ({enemyHp}/{oppDef.hp})</div>
                <div className="hp-track">
                  <div className="hp-fill enemy" style={{ width: `${Math.max(0, (enemyHp / oppDef.hp) * 100)}%` }} />
                </div>
              </div>
            </div>

            <div className="arena-canvas-box">
              <canvas ref={canvasRef} className="arena-canvas" />
            </div>

            <div className="arena-log">{roundLog}</div>

            {phase === 'duel' ? (
              <>
                <div className="arena-telegraph">
                  👁️ {TELEGRAPHS[shownHintMove]}
                  {!telegraphAccurate && <span style={{ opacity: 0 }}></span>}
                </div>
                <div className="arena-moves">
                  <button className="order-btn" disabled={locked} onClick={() => playMove('fast')}>
                    <Swords size={16} />
                    <span>Hızlı Darbe</span>
                    <small>Ağırı keser</small>
                  </button>
                  <button className="order-btn" disabled={locked} onClick={() => playMove('guard')}>
                    <Shield size={16} />
                    <span>Savuştur</span>
                    <small>Hızlıyı kırar</small>
                  </button>
                  <button className="order-btn" disabled={locked} onClick={() => playMove('heavy')}>
                    <Flame size={16} />
                    <span>Ağır Yatağan</span>
                    <small>Kalkanı yarar</small>
                  </button>
                </div>
              </>
            ) : (
              <button
                className="btn-primary full"
                onClick={() => onFinish(won, wager)}
              >
                <Trophy size={16} />{' '}
                {won ? 'Şampiyon Ödülünü Al!' : 'Meydandan Ayrıl'}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
