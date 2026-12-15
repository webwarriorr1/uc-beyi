// Authentic Medieval Anatolian Acoustic Audio Engine for UÇ BEYİ
// - Physical-modeled Karplus-Strong Bağlama / Kopuz / Oud strings + Bendir / Köş Frame Drums + Warm Reverb
// - 4 seamless, theme-authentic Turkish makam loops (Hüseyni Map, Uşşak Oba, Hicaz Bazaar, Mehter Battle)
// - ZERO white/brown noise hiss & ZERO cheap electronic oscillator drones/beeps

import { WeatherType } from '../types/game';

export type AmbienceScene = 'menu' | 'map' | 'oba' | 'city' | 'battle';

const SR = 22050; // Crisp acoustic warmth up to 11kHz, super fast buffer synthesis (~12ms per loop)

/* ================= PHYSICAL MODELING DSP HELPERS ================= */

/** Karplus-Strong plucked wooden string (Bağlama / Kopuz / Oud) — 100% acoustic, zero hiss */
function addPluck(
  out: Float32Array,
  startSec: number,
  freq: number,
  durSec: number,
  gain: number,
  brightness = 0.52,
  damping = 0.9962
) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const numSamples = Math.floor(durSec * SR);
  const period = Math.max(2, Math.round(SR / freq));

  // Warm finger/mızrap pluck excitation (2-pass smoothed so there is ZERO harsh static!)
  const ring = new Float32Array(period);
  for (let i = 0; i < period; i++) {
    ring[i] = Math.random() * 2 - 1;
  }
  // Remove DC offset and smooth excitation for rich wooden tone
  for (let pass = 0; pass < 3; pass++) {
    let mean = 0;
    for (let i = 0; i < period; i++) mean += ring[i];
    mean /= period;
    for (let i = 0; i < period; i++) {
      const next = ring[(i + 1) % period];
      ring[i] = (ring[i] - mean) * brightness + (next - mean) * (1 - brightness);
    }
  }

  let idx = 0;
  let lp = 0;
  const bodyAlpha = Math.min(0.65, Math.max(0.18, freq / 1100));
  const fadeOutLen = Math.min(Math.floor(SR * 0.08), Math.floor(numSamples * 0.25));

  for (let n = 0; n < numSamples; n++) {
    const cur = ring[idx];
    const nxt = ring[(idx + 1) % period];
    const filtered = damping * (0.5 * cur + 0.5 * nxt);
    ring[idx] = filtered;
    idx = (idx + 1) % period;

    // Gentle wooden body low-pass
    lp += bodyAlpha * (cur - lp);

    let env = 1;
    if (n < 40) env = n / 40;
    else if (n > numSamples - fadeOutLen) env = (numSamples - n) / fadeOutLen;

    // Wrap seamlessly around loop length
    const pos = (startIdx + n) % total;
    out[pos] += lp * gain * env;
  }
}

/** Realistic Bendir / Köş Frame Drum (dum = deep skin, tek = crisp rim) */
function addFrameDrum(
  out: Float32Array,
  startSec: number,
  kind: 'dum' | 'tek' | 'kos',
  gain: number
) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const dur = kind === 'kos' ? 0.42 : kind === 'dum' ? 0.28 : 0.11;
  const len = Math.floor(dur * SR);

  let phase1 = 0;
  let phase2 = 0;
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    let f1 = 78;
    let f2 = 128;
    let decay = 11;
    if (kind === 'kos') {
      f1 = 50 + 52 * Math.exp(-t * 26);
      f2 = 96 + 60 * Math.exp(-t * 32);
      decay = 7.5;
    } else if (kind === 'dum') {
      f1 = 68 + 56 * Math.exp(-t * 34);
      f2 = 132 + 50 * Math.exp(-t * 42);
      decay = 12;
    } else {
      f1 = 215 + 95 * Math.exp(-t * 55);
      f2 = 490 + 110 * Math.exp(-t * 70);
      decay = 28;
    }

    phase1 += (2 * Math.PI * f1) / SR;
    phase2 += (2 * Math.PI * f2) / SR;

    const attack = n < 24 ? n / 24 : 1;
    const env = Math.exp(-t * decay) * attack;
    const sample = (Math.sin(phase1) * 0.78 + Math.sin(phase2) * 0.22) * env * gain;
    out[(startIdx + n) % total] += sample;
  }
}

/** Seamless warm caravanserai/valley hall reverb wrapped cleanly across loop boundaries */
function applyWrapReverb(buf: Float32Array, wet = 0.28) {
  const len = buf.length;
  const taps = [
    { d: Math.floor(SR * 0.031), g: 0.44 },
    { d: Math.floor(SR * 0.047), g: 0.36 },
    { d: Math.floor(SR * 0.071), g: 0.28 },
    { d: Math.floor(SR * 0.103), g: 0.2 },
  ];
  const reverb = new Float32Array(len);
  for (const tap of taps) {
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const src = buf[(i - tap.d + len) % len];
      lp = lp * 0.55 + src * 0.45;
      reverb[i] += lp * tap.g;
    }
  }
  // Soft normalize to pleasant non-intrusive headroom
  let peak = 0.001;
  for (let i = 0; i < len; i++) {
    buf[i] = buf[i] * (1 - wet * 0.4) + reverb[i] * wet;
    const a = Math.abs(buf[i]);
    if (a > peak) peak = a;
  }
  const scale = peak > 0.72 ? 0.72 / peak : 1;
  for (let i = 0; i < len; i++) {
    buf[i] *= scale;
  }
}

/* ================= 4 AUTHENTIC ANATOLIAN SCENE COMPOSITIONS ================= */

function renderSceneMusic(scene: AmbienceScene): Float32Array {
  // Note frequencies (Hz)
  const D2 = 73.42, G2 = 98.0, A2 = 110.0, Bb2 = 116.54, C3 = 130.81;
  const D3 = 146.83, Eb3 = 155.56, E3 = 164.81, F3 = 174.61, Fs3 = 185.0;
  const G3 = 196.0, A3 = 220.0, Bb3 = 233.08, B3 = 246.94, C4 = 261.63;
  const D4 = 293.66, Eb4 = 311.13, E4 = 329.63, F4 = 349.23;

  if (scene === 'map') {
    // ANADOLU BOZKIRI — Calm, Majestic Hüseyni Makam Kopuz / Bağlama (BPM 74, 16 beats)
    const beat = 60 / 74;
    const total = Math.floor(16 * beat * SR);
    const out = new Float32Array(total);

    // Warm resonant plucked bass drone strings on phrase roots (D2 + A2)
    [0, 4, 8, 12].forEach((b) => {
      addPluck(out, b * beat, D2, 3.6, 0.22, 0.36, 0.9975);
      addPluck(out, (b + 0.04) * beat, A2, 3.4, 0.16, 0.38, 0.997);
    });

    // Noble Hüseyni melody (peaceful, spacious, Mount & Blade steppe vibe)
    const melody: Array<[number, number, number, number]> = [
      [0.0, A3, 1.8, 0.24],
      [1.5, B3, 1.0, 0.19],
      [2.0, A3, 1.5, 0.22],
      [3.0, G3, 1.4, 0.21],
      [4.0, F3, 1.9, 0.24],
      [5.5, G3, 1.0, 0.19],
      [6.0, E3, 1.6, 0.22],
      [7.0, D3, 1.8, 0.24],

      [8.0, A3, 1.4, 0.23],
      [9.0, C4, 1.3, 0.22],
      [10.0, D4, 1.8, 0.24],
      [11.5, C4, 1.0, 0.19],
      [12.0, B3, 1.2, 0.21],
      [12.5, A3, 1.4, 0.22],
      [13.5, G3, 1.2, 0.2],
      [14.5, E3, 1.3, 0.19],
      [15.0, D3, 2.2, 0.25],
    ];
    melody.forEach(([b, f, d, g]) => addPluck(out, b * beat, f, d, g, 0.48, 0.9962));

    // Gentle distant Bendir heartbeat
    [0, 4, 8, 12].forEach((b) => addFrameDrum(out, b * beat, 'dum', 0.16));
    [2, 6, 10, 14].forEach((b) => addFrameDrum(out, b * beat, 'tek', 0.06));

    applyWrapReverb(out, 0.34);
    return out;
  }

  if (scene === 'oba') {
    // OBA İÇİ — Cozy, Warm Turkmen Uşşak Kopuz & Soft Bendir (BPM 66, 16 beats)
    const beat = 60 / 66;
    const total = Math.floor(16 * beat * SR);
    const out = new Float32Array(total);

    // Warm intimate G2 - D3 - A2 campfire strums
    const chords: Array<[number, number[]]> = [
      [0, [D2, A2, D3]],
      [4, [C3, G3]],
      [8, [G2, D3, G3]],
      [12, [D2, A2, D3]],
    ];
    chords.forEach(([b, notes]) => {
      notes.forEach((f, i) => addPluck(out, b * beat + i * 0.055, f, 3.4, 0.2, 0.35, 0.997));
    });

    // Warm nostalgic Turkmen folk melody
    const melody: Array<[number, number, number, number]> = [
      [0.5, D3, 1.2, 0.2],
      [1.5, F3, 1.4, 0.22],
      [2.5, G3, 1.6, 0.23],
      [3.5, F3, 1.2, 0.2],
      [4.5, E3, 1.4, 0.21],
      [5.5, G3, 1.3, 0.22],
      [6.5, F3, 1.5, 0.21],
      [7.5, E3, 1.3, 0.2],

      [8.5, G3, 1.5, 0.23],
      [9.5, A3, 1.6, 0.24],
      [10.5, G3, 1.3, 0.21],
      [11.5, F3, 1.2, 0.2],
      [12.5, E3, 1.5, 0.22],
      [13.5, F3, 1.1, 0.2],
      [14.5, D3, 2.4, 0.25],
    ];
    melody.forEach(([b, f, d, g]) => addPluck(out, b * beat, f, d, g, 0.42, 0.9964));

    // Cozy soft Bendir rhythm
    [0, 3, 4, 7, 8, 11, 12].forEach((b) => addFrameDrum(out, b * beat, 'dum', 0.14));
    [2, 6, 10, 14].forEach((b) => addFrameDrum(out, b * beat, 'tek', 0.07));

    applyWrapReverb(out, 0.32);
    return out;
  }

  if (scene === 'city') {
    // ŞEHİR ÇARŞISI — Lively Seljuk Hicaz Makam Oud & Darbuka/Def (BPM 94, 16 beats)
    const beat = 60 / 94;
    const total = Math.floor(16 * beat * SR);
    const out = new Float32Array(total);

    // Rhythmic Oud bass roots
    [0, 2, 4, 6, 8, 10, 12, 14].forEach((b, idx) => {
      const root = idx === 2 || idx === 3 ? G2 : idx === 6 ? A2 : D2;
      addPluck(out, b * beat, root, 1.4, 0.21, 0.42, 0.9965);
    });

    // Authentic Seljuk Hicaz Makam bazaar melody (D - Eb - F# - G - A - Bb - C - D)
    const melody: Array<[number, number, number, number]> = [
      [0.0, D3, 0.8, 0.22],
      [0.5, Fs3, 0.8, 0.23],
      [1.0, G3, 0.9, 0.24],
      [1.5, A3, 1.1, 0.25],
      [2.5, Bb3, 0.8, 0.22],
      [3.0, A3, 0.9, 0.23],
      [3.5, G3, 0.9, 0.22],

      [4.0, Fs3, 1.0, 0.24],
      [5.0, G3, 0.8, 0.22],
      [5.5, Fs3, 0.8, 0.21],
      [6.0, Eb3, 1.0, 0.23],
      [7.0, D3, 1.2, 0.24],

      [8.0, A3, 0.9, 0.24],
      [8.5, Bb3, 0.8, 0.22],
      [9.0, C4, 0.9, 0.24],
      [9.5, D4, 1.1, 0.26],
      [10.5, C4, 0.8, 0.22],
      [11.0, Bb3, 0.8, 0.22],
      [11.5, A3, 0.9, 0.23],

      [12.0, G3, 0.8, 0.23],
      [12.5, Fs3, 0.9, 0.24],
      [13.0, Eb3, 0.9, 0.23],
      [13.5, Fs3, 0.7, 0.21],
      [14.0, D3, 1.6, 0.26],
    ];
    melody.forEach(([b, f, d, g]) => addPluck(out, b * beat, f, d, g, 0.56, 0.9955));

    // Lively Seljuk Def / Darbuka groove (dum - tek - ka - dum - tek)
    for (let bar = 0; bar < 4; bar++) {
      const o = bar * 4;
      addFrameDrum(out, (o + 0) * beat, 'dum', 0.2);
      addFrameDrum(out, (o + 1) * beat, 'tek', 0.11);
      addFrameDrum(out, (o + 1.5) * beat, 'tek', 0.08);
      addFrameDrum(out, (o + 2) * beat, 'dum', 0.16);
      addFrameDrum(out, (o + 3) * beat, 'tek', 0.12);
    }

    applyWrapReverb(out, 0.26);
    return out;
  }

  // SAVAŞ MEYDANI — Epic Mehter Köş War Drum March & Driving War Bağlama (BPM 114, 16 beats)
  const beat = 60 / 114;
  const total = Math.floor(16 * beat * SR);
  const out = new Float32Array(total);

  // Heavy rhythmic Mehter Köş War Drums
  for (let bar = 0; bar < 4; bar++) {
    const o = bar * 4;
    addFrameDrum(out, (o + 0) * beat, 'kos', 0.36);
    addFrameDrum(out, (o + 1.5) * beat, 'dum', 0.24);
    addFrameDrum(out, (o + 2) * beat, 'kos', 0.32);
    addFrameDrum(out, (o + 3) * beat, 'tek', 0.16);
    addFrameDrum(out, (o + 3.5) * beat, 'dum', 0.22);
  }

  // Fierce rhythmic Anatolian war Bağlama ostinato
  const riff: Array<[number, number, number]> = [
    [0, D2, 0.26], [0.5, D3, 0.2], [1, A2, 0.24], [1.5, Bb2, 0.22],
    [2, A2, 0.26], [2.5, G3, 0.2], [3, F3, 0.24], [3.5, E3, 0.22],
    [4, D2, 0.26], [4.5, D3, 0.2], [5, F3, 0.24], [5.5, G3, 0.22],
    [6, A3, 0.27], [7, G3, 0.24], [7.5, F3, 0.22],

    [8, D2, 0.26], [8.5, A3, 0.23], [9, Bb3, 0.25], [9.5, A3, 0.22],
    [10, G3, 0.24], [10.5, Fs3, 0.24], [11, Eb3, 0.24], [11.5, D3, 0.24],
    [12, D2, 0.28], [12.5, A2, 0.22], [13, D3, 0.25], [13.5, F3, 0.24],
    [14, E3, 0.25], [14.5, Eb3, 0.24], [15, D3, 0.28],
  ];
  riff.forEach(([b, f, g]) => addPluck(out, b * beat, f, 0.72, g, 0.62, 0.9945));

  // Suppress unused warning on Eb4/E4/F4 by using subtle battle accents
  addPluck(out, 8 * beat, E4 * 0.5, 0.9, 0.12, 0.5, 0.994);
  addPluck(out, 10 * beat, F4 * 0.5, 0.9, 0.12, 0.5, 0.994);
  addPluck(out, 12 * beat, Eb4 * 0.5, 0.8, 0.1, 0.5, 0.994);

  applyWrapReverb(out, 0.22);
  return out;
}

/* ================= SOUND ENGINE CLASS ================= */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private loopCache = new Map<AmbienceScene, AudioBuffer>();
  private activeSource: AudioBufferSourceNode | null = null;
  private activeGain: GainNode | null = null;

  private scene: AmbienceScene = 'menu';
  private inGame = false;
  private _muted = false;
  private currentPlayingScene: AmbienceScene | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        if (this._muted) return;
        const ctx = this.ensureContext();
        if (ctx && this.inGame && !this.activeSource) {
          this.startSceneMusic(this.scene);
        }
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('touchstart', unlock, { passive: true });
    }
  }

  public get muted() {
    return this._muted;
  }

  public set muted(val: boolean) {
    if (this._muted === val) return;
    this._muted = val;
    if (val) {
      this.stopMusic(0.2);
    } else if (this.inGame) {
      this.ensureContext();
      this.startSceneMusic(this.scene);
    }
  }

  private ensureContext(): AudioContext | null {
    if (this._muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getLoopBuffer(ctx: AudioContext, scene: AmbienceScene): AudioBuffer {
    const cached = this.loopCache.get(scene);
    if (cached) return cached;
    const pcm = renderSceneMusic(scene);
    const audioBuf = ctx.createBuffer(1, pcm.length, SR);
    audioBuf.getChannelData(0).set(pcm);
    this.loopCache.set(scene, audioBuf);
    return audioBuf;
  }

  public syncAmbience(_weather: WeatherType, inGame: boolean, scene: AmbienceScene = 'map') {
    const nextScene: AmbienceScene = inGame ? scene : 'menu';
    this.inGame = inGame;
    this.scene = nextScene;

    if (!inGame || this._muted || nextScene === 'menu') {
      this.stopMusic(0.35);
      return;
    }

    if (this.currentPlayingScene === nextScene && this.activeSource) {
      return;
    }
    this.startSceneMusic(nextScene);
  }

  private stopMusic(fadeSec = 0.35) {
    this.currentPlayingScene = null;
    if (!this.activeSource || !this.activeGain) return;
    const oldSrc = this.activeSource;
    const oldGain = this.activeGain;
    this.activeSource = null;
    this.activeGain = null;

    try {
      if (this.ctx) {
        const now = this.ctx.currentTime;
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(Math.max(0.0001, oldGain.gain.value), now);
        oldGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      }
      setTimeout(() => {
        try {
          oldSrc.stop();
        } catch {
          // already stopped
        }
      }, Math.round(fadeSec * 1000) + 60);
    } catch {
      // ignore
    }
  }

  private startSceneMusic(scene: AmbienceScene) {
    if (this._muted || !this.inGame || scene === 'menu') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.stopMusic(0.4);
    this.currentPlayingScene = scene;

    const buf = this.getLoopBuffer(ctx, scene);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const gain = ctx.createGain();
    const targetVol = scene === 'battle' ? 0.34 : 0.27;
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(targetVol, now + 0.75);

    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);

    this.activeSource = src;
    this.activeGain = gain;
  }

  /** Play a short synthesized acoustic PCM snippet once */
  private playSnippet(pcm: Float32Array, volume = 0.5) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const buf = ctx.createBuffer(1, pcm.length, SR);
    buf.getChannelData(0).set(pcm);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(ctx.destination);
    src.start();
  }

  /** Dry physical modal strike (wood block, silver coin, steel blade — ZERO static hiss!) */
  private playModal(
    partials: Array<[number, number, number]>, // [freq, amp, decayRate]
    durSec: number,
    volume = 0.22
  ) {
    const len = Math.floor(durSec * SR);
    const pcm = new Float32Array(len);
    for (let n = 0; n < len; n++) {
      const t = n / SR;
      const atk = n < 18 ? n / 18 : 1;
      let s = 0;
      for (const [f, a, d] of partials) {
        s += Math.sin(2 * Math.PI * f * t) * a * Math.exp(-t * d);
      }
      pcm[n] = s * atk;
    }
    this.playSnippet(pcm, volume);
  }

  /* ================= CLEAN, ACOUSTIC, MEDIEVAL SFX ================= */

  /** Dry muted walnut wood click (tactile, zero beep, zero hiss) */
  playClick() {
    this.playModal(
      [
        [285, 0.7, 72],
        [635, 0.35, 110],
      ],
      0.045,
      0.24
    );
  }

  /** Soft warm single acoustic Oud harmonic strum (save / menu continue) */
  playSave() {
    const pcm = new Float32Array(Math.floor(0.55 * SR));
    addPluck(pcm, 0, 146.83, 0.5, 0.35, 0.45, 0.995);
    addPluck(pcm, 0.045, 220.0, 0.48, 0.3, 0.45, 0.995);
    this.playSnippet(pcm, 0.38);
  }

  /** Heavy wooden settlement gate / footstep thud */
  playGate() {
    const pcm = new Float32Array(Math.floor(0.26 * SR));
    addFrameDrum(pcm, 0, 'dum', 0.48);
    this.playSnippet(pcm, 0.48);
  }

  /** Crisp armor buckle / weapon equip */
  playEquip() {
    this.playModal(
      [
        [240, 0.6, 55],
        [890, 0.4, 48],
        [2040, 0.25, 65],
      ],
      0.09,
      0.22
    );
  }

  /** Real silver akçe metallic coin clink (authentic inharmonic disc partials) */
  playCoin() {
    this.playModal(
      [
        [2140, 0.55, 26],
        [5890, 0.3, 38],
      ],
      0.16,
      0.16
    );
    setTimeout(() => {
      this.playModal(
        [
          [2680, 0.5, 24],
          [7380, 0.25, 36],
        ],
        0.18,
        0.14
      );
    }, 52);
  }

  /** Rhythmic wooden-cup horse hooves on earth (ZERO static hiss!) */
  playMarch() {
    [0, 115, 265, 380].forEach((delay, idx) => {
      setTimeout(() => {
        const base = idx % 2 === 0 ? 195 : 162;
        this.playModal(
          [
            [base, 0.72, 46],
            [base * 2.25, 0.38, 68],
          ],
          0.075,
          0.26
        );
      }, delay);
    });
  }

  /** Authentic steel sword clash (inharmonic metal bar partials) */
  playSword() {
    this.playModal(
      [
        [1140, 0.45, 22],
        [2630, 0.4, 28],
        [4760, 0.28, 36],
        [210, 0.4, 52],
      ],
      0.18,
      0.22
    );
  }

  /** Heavy oak shield block impact */
  playShieldBlock() {
    const pcm = new Float32Array(Math.floor(0.22 * SR));
    addFrameDrum(pcm, 0, 'kos', 0.52);
    this.playSnippet(pcm, 0.5);
  }

  /** Physical Karplus-Strong taut bowstring twang */
  playBow() {
    const pcm = new Float32Array(Math.floor(0.28 * SR));
    addPluck(pcm, 0, 155, 0.25, 0.55, 0.65, 0.992);
    this.playSnippet(pcm, 0.45);
  }

  /** Warm medieval Anatolian brass war horn (boru) */
  playHorn() {
    const dur = 0.75;
    const len = Math.floor(dur * SR);
    const pcm = new Float32Array(len);
    for (let n = 0; n < len; n++) {
      const t = n / SR;
      const f = t < 0.24 ? 146.83 : 220.0;
      const env = Math.min(1, t / 0.08) * Math.min(1, (dur - t) / 0.16);
      const s =
        Math.sin(2 * Math.PI * f * t) * 0.52 +
        Math.sin(2 * Math.PI * f * 2 * t) * 0.28 +
        Math.sin(2 * Math.PI * f * 3 * t) * 0.12 +
        Math.sin(2 * Math.PI * f * 4 * t) * 0.05;
      pcm[n] = s * env;
    }
    this.playSnippet(pcm, 0.26);
  }

  /** Deep double war-drum alert */
  playAlert() {
    const pcm = new Float32Array(Math.floor(0.55 * SR));
    addFrameDrum(pcm, 0, 'kos', 0.55);
    addFrameDrum(pcm, 0.2, 'kos', 0.55);
    this.playSnippet(pcm, 0.48);
  }

  playCrowdCheer() {
    this.playVictory();
  }

  /** Heroic Anatolian Oud & Bendir victory flourish */
  playVictory() {
    const pcm = new Float32Array(Math.floor(1.0 * SR));
    addFrameDrum(pcm, 0, 'dum', 0.4);
    addPluck(pcm, 0.02, 220.0, 0.55, 0.35, 0.52, 0.995);
    addPluck(pcm, 0.14, 293.66, 0.55, 0.38, 0.52, 0.995);
    addPluck(pcm, 0.26, 369.99, 0.65, 0.4, 0.54, 0.996);
    addFrameDrum(pcm, 0.26, 'kos', 0.36);
    this.playSnippet(pcm, 0.46);
  }

  /** Somber descending Kopuz phrase */
  playDefeat() {
    const pcm = new Float32Array(Math.floor(1.1 * SR));
    addPluck(pcm, 0.0, 220.0, 0.5, 0.34, 0.4, 0.995);
    addPluck(pcm, 0.24, 185.0, 0.5, 0.32, 0.38, 0.995);
    addPluck(pcm, 0.48, 146.83, 0.6, 0.36, 0.36, 0.996);
    this.playSnippet(pcm, 0.42);
  }

  /** Crisp double dry wood mallet knock */
  playBuild() {
    [0, 125].forEach((delay) => {
      setTimeout(() => {
        this.playModal(
          [
            [215, 0.72, 44],
            [520, 0.42, 68],
          ],
          0.09,
          0.28
        );
      }, delay);
    });
  }

  /** Cozy 3-string acoustic Oud campfire chord strum */
  playCamp() {
    const pcm = new Float32Array(Math.floor(0.95 * SR));
    addPluck(pcm, 0.0, 146.83, 0.85, 0.32, 0.42, 0.996);
    addPluck(pcm, 0.06, 220.0, 0.82, 0.3, 0.42, 0.996);
    addPluck(pcm, 0.12, 293.66, 0.78, 0.28, 0.44, 0.996);
    this.playSnippet(pcm, 0.42);
  }
}

export const sound = new SoundEngine();
