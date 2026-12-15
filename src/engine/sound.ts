// Distinct Medieval Anatolian Audio Engine for UÇ BEYİ (v0.9.7)
// 4 unmistakably different environments (NO hiss, NO electronic hum):
//   - Map: Open Anatolian valley — melodic mountain birdsong, gentle Ney flute breaths (raindrops when raining)
//   - Oba: Cozy Turkmen campfire — warm slow Uşşak Kopuz strums + dry crackling wood ember snaps
//   - City: Lively Seljuk Bazaar — upbeat bright Hicaz Oud & Darbuka groove + distant anvil & Şadırvan fountain drops
//   - Battle: Epic Mehter — heavy Köş war drums, brass war horn swells & fierce rhythm
// Plus synced walking footsteps (stone vs dirt) and continuous galloping horse march loop!

import { WeatherType } from '../types/game';

export type AmbienceScene = 'menu' | 'map' | 'oba' | 'city' | 'battle';

const SR = 22050;

/* ================= PHYSICAL MODELING DSP PRIMITIVES ================= */

/** Karplus-Strong plucked wooden string (Bağlama / Kopuz / Oud) */
function addPluck(
  out: Float32Array,
  startSec: number,
  freq: number,
  durSec: number,
  gain: number,
  brightness = 0.5,
  damping = 0.996
) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const numSamples = Math.floor(durSec * SR);
  const period = Math.max(2, Math.round(SR / freq));

  const ring = new Float32Array(period);
  for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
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
  const bodyAlpha = Math.min(0.68, Math.max(0.18, freq / 1050));
  const fadeOutLen = Math.min(Math.floor(SR * 0.08), Math.floor(numSamples * 0.25));

  for (let n = 0; n < numSamples; n++) {
    const cur = ring[idx];
    const nxt = ring[(idx + 1) % period];
    ring[idx] = damping * (0.5 * cur + 0.5 * nxt);
    idx = (idx + 1) % period;
    lp += bodyAlpha * (cur - lp);

    let env = 1;
    if (n < 36) env = n / 36;
    else if (n > numSamples - fadeOutLen) env = (numSamples - n) / fadeOutLen;

    out[(startIdx + n) % total] += lp * gain * env;
  }
}

/** Realistic Bendir / Darbuka / Köş Frame Drum */
function addFrameDrum(
  out: Float32Array,
  startSec: number,
  kind: 'dum' | 'tek' | 'kos' | 'ka',
  gain: number
) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const dur = kind === 'kos' ? 0.44 : kind === 'dum' ? 0.28 : 0.1;
  const len = Math.floor(dur * SR);

  let p1 = 0;
  let p2 = 0;
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    let f1 = 72;
    let f2 = 135;
    let decay = 11;
    if (kind === 'kos') {
      f1 = 48 + 54 * Math.exp(-t * 25);
      f2 = 94 + 58 * Math.exp(-t * 32);
      decay = 7.2;
    } else if (kind === 'dum') {
      f1 = 68 + 54 * Math.exp(-t * 34);
      f2 = 134 + 48 * Math.exp(-t * 42);
      decay = 12;
    } else if (kind === 'tek') {
      f1 = 235 + 105 * Math.exp(-t * 58);
      f2 = 540 + 120 * Math.exp(-t * 72);
      decay = 28;
    } else {
      // Crisp high darbuka 'ka'
      f1 = 340 + 130 * Math.exp(-t * 70);
      f2 = 760 + 150 * Math.exp(-t * 90);
      decay = 38;
    }

    p1 += (2 * Math.PI * f1) / SR;
    p2 += (2 * Math.PI * f2) / SR;
    const attack = n < 22 ? n / 22 : 1;
    const env = Math.exp(-t * decay) * attack;
    out[(startIdx + n) % total] += (Math.sin(p1) * 0.76 + Math.sin(p2) * 0.24) * env * gain;
  }
}

/** Soft breathy wooden Ney flute note (smooth slow attack + subtle vibrato, zero harshness) */
function addNeyNote(
  out: Float32Array,
  startSec: number,
  freq: number,
  durSec: number,
  gain: number
) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  let phase = 0;
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    const vib = 1 + Math.sin(2 * Math.PI * 4.8 * t) * 0.008 * Math.min(1, t / 0.35);
    phase += (2 * Math.PI * freq * vib) / SR;
    const atk = Math.min(1, t / 0.28);
    const rel = Math.min(1, (durSec - t) / 0.38);
    const env = atk * rel;
    const tone =
      Math.sin(phase) * 0.78 +
      Math.sin(phase * 2) * 0.17 +
      Math.sin(phase * 3) * 0.05;
    out[(startIdx + n) % total] += tone * gain * env;
  }
}

/** Delicate valley birdsong trill (clean melodic chirp, zero hiss) */
function addBirdChirp(
  out: Float32Array,
  startSec: number,
  baseFreq: number,
  notes: number,
  gain: number
) {
  const total = out.length;
  for (let k = 0; k < notes; k++) {
    const noteStart = Math.floor((startSec + k * 0.13) * SR);
    const dur = 0.085;
    const len = Math.floor(dur * SR);
    let phase = 0;
    const fStart = baseFreq * (k % 2 === 0 ? 1.0 : 1.18);
    const fEnd = fStart * (k % 2 === 0 ? 1.28 : 0.9);
    for (let n = 0; n < len; n++) {
      const u = n / len;
      const f = fStart + (fEnd - fStart) * Math.sin(u * Math.PI * 0.85);
      phase += (2 * Math.PI * f) / SR;
      const env = Math.sin(u * Math.PI);
      out[(noteStart + n) % total] += Math.sin(phase) * env * gain;
    }
  }
}

/** Soft natural water droplet / raindrop plink (upward resonant bubble chirp) */
function addWaterDrop(out: Float32Array, startSec: number, baseFreq: number, gain: number) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const dur = 0.055;
  const len = Math.floor(dur * SR);
  let phase = 0;
  for (let n = 0; n < len; n++) {
    const u = n / len;
    const f = baseFreq * (1 + u * 0.55);
    phase += (2 * Math.PI * f) / SR;
    const env = Math.sin(u * Math.PI) * Math.exp(-u * 4.5);
    out[(startIdx + n) % total] += Math.sin(phase) * env * gain;
  }
}

/** Dry crisp wood campfire snap (ultra-short woody pop, ZERO continuous static) */
function addWoodCrackle(out: Float32Array, startSec: number, gain: number) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const len = Math.floor(0.014 * SR);
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    const env = Math.exp(-t * 320);
    const snap =
      Math.sin(2 * Math.PI * 880 * t) * 0.55 +
      Math.sin(2 * Math.PI * 1940 * t) * 0.45;
    out[(startIdx + n) % total] += snap * env * gain;
  }
}

/** Distant warm blacksmith hammer tap on iron anvil (for City Bazaar) */
function addDistantAnvil(out: Float32Array, startSec: number, gain: number) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const len = Math.floor(0.24 * SR);
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    const atk = n < 14 ? n / 14 : 1;
    const s =
      Math.sin(2 * Math.PI * 1340 * t) * 0.5 * Math.exp(-t * 16) +
      Math.sin(2 * Math.PI * 3120 * t) * 0.3 * Math.exp(-t * 24) +
      Math.sin(2 * Math.PI * 520 * t) * 0.3 * Math.exp(-t * 35);
    out[(startIdx + n) % total] += s * atk * gain;
  }
}

/** Warm brass war horn swell (for Battle) */
function addWarHorn(out: Float32Array, startSec: number, freq: number, durSec: number, gain: number) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    const env = Math.min(1, t / 0.16) * Math.min(1, (durSec - t) / 0.24);
    const s =
      Math.sin(2 * Math.PI * freq * t) * 0.54 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.28 +
      Math.sin(2 * Math.PI * freq * 3 * t) * 0.12 +
      Math.sin(2 * Math.PI * freq * 4 * t) * 0.05;
    out[(startIdx + n) % total] += s * env * gain;
  }
}

/** Seamless warm hall/valley reverb wrapped across loop boundaries */
function applyWrapReverb(buf: Float32Array, wet = 0.28) {
  const len = buf.length;
  const taps = [
    { d: Math.floor(SR * 0.031), g: 0.44 },
    { d: Math.floor(SR * 0.049), g: 0.35 },
    { d: Math.floor(SR * 0.073), g: 0.26 },
    { d: Math.floor(SR * 0.107), g: 0.18 },
  ];
  const reverb = new Float32Array(len);
  for (const tap of taps) {
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const src = buf[(i - tap.d + len) % len];
      lp = lp * 0.56 + src * 0.44;
      reverb[i] += lp * tap.g;
    }
  }
  let peak = 0.001;
  for (let i = 0; i < len; i++) {
    buf[i] = buf[i] * (1 - wet * 0.35) + reverb[i] * wet;
    const a = Math.abs(buf[i]);
    if (a > peak) peak = a;
  }
  const scale = peak > 0.72 ? 0.72 / peak : 1;
  for (let i = 0; i < len; i++) buf[i] *= scale;
}

/* ================= 4 COMPLETELY DISTINCT ENVIRONMENT SOUNDSCAPES ================= */

function renderSceneSoundscape(scene: AmbienceScene, weather: WeatherType): Float32Array {
  const D2 = 73.42, G2 = 98.0, A2 = 110.0, C3 = 130.81;
  const D3 = 146.83, Eb3 = 155.56, E3 = 164.81, F3 = 174.61, Fs3 = 185.0;
  const G3 = 196.0, A3 = 220.0, Bb3 = 233.08, C4 = 261.63;
  const D4 = 293.66, Eb4 = 311.13, E4 = 329.63, F4 = 349.23, Fs4 = 369.99, G4 = 392.0, A4 = 440.0;

  if (scene === 'map') {
    // 1. HARİTA — Open Anatolian Valley: Serene Ney Flute & Valley Birdsong (NO heavy Oud/Drums!)
    const total = Math.floor(14.0 * SR);
    const out = new Float32Array(total);

    // Spacious, contemplative distant Ney flute phrases (totally distinct from Oba/City!)
    addNeyNote(out, 0.5, D4, 2.4, 0.14);
    addNeyNote(out, 2.7, E4, 1.5, 0.12);
    addNeyNote(out, 4.1, F4, 2.2, 0.13);
    addNeyNote(out, 6.2, E4, 1.4, 0.11);
    addNeyNote(out, 7.5, D4, 2.5, 0.14);
    addNeyNote(out, 10.6, A3, 2.4, 0.12);

    // Weather-aware living nature details
    if (weather === 'yagmur') {
      // Gentle natural raindrops on steppe grass & stone
      const drops = [0.3, 0.75, 1.2, 1.65, 2.1, 2.6, 3.15, 3.6, 4.2, 4.7, 5.1, 5.7, 6.3, 6.8, 7.4, 7.9, 8.5, 9.1, 9.6, 10.2, 10.8, 11.4, 12.1, 12.7, 13.3];
      drops.forEach((t, i) => addWaterDrop(out, t, 560 + (i * 97) % 480, 0.085));
    } else if (weather !== 'tipi' && weather !== 'kar') {
      // Peaceful Anatolian valley birdsong (spaced naturally)
      addBirdChirp(out, 1.6, 1980, 2, 0.065);
      addBirdChirp(out, 5.3, 2320, 3, 0.058);
      addBirdChirp(out, 9.4, 1840, 2, 0.06);
      addBirdChirp(out, 12.3, 2150, 2, 0.055);
    }

    applyWrapReverb(out, 0.42);
    return out;
  }

  if (scene === 'oba') {
    // 2. OBA İÇİ — Cozy Campfire Hearth & Warm Low Turkmen Kopuz (Intimate, slow, cracking fire!)
    const beat = 60 / 62;
    const total = Math.floor(16 * beat * SR);
    const out = new Float32Array(total);

    // Deep cozy Kopuz campfire chords (slower, lower, warmer than City)
    const chords: Array<[number, number[]]> = [
      [0, [G2, D3, G3]],
      [4, [C3, G3]],
      [8, [D2, A2, D3]],
      [12, [G2, D3, G3]],
    ];
    chords.forEach(([b, notes]) => {
      notes.forEach((f, i) => addPluck(out, b * beat + i * 0.075, f, 3.6, 0.22, 0.32, 0.9972));
    });

    // Sparse nostalgic Turkmen campfire fingerpicking
    const notes: Array<[number, number, number]> = [
      [1.5, Bb3 * 0.5, 1.6],
      [2.5, C3, 1.8],
      [5.5, D3, 1.8],
      [6.5, C3, 1.6],
      [9.5, F3, 1.6],
      [10.5, E3, 1.8],
      [13.5, D3, 2.2],
    ];
    notes.forEach(([b, f, d]) => addPluck(out, b * beat, f, d, 0.18, 0.36, 0.9968));

    // Realistic crisp campfire wood crackle snaps scattered around the loop
    const crackles = [0.4, 0.52, 1.9, 3.1, 3.24, 4.8, 6.2, 7.6, 7.72, 9.3, 10.9, 12.4, 12.54, 14.1];
    crackles.forEach((sec, i) => {
      if (sec < total / SR) addWoodCrackle(out, sec, 0.16 + (i % 3) * 0.04);
    });

    applyWrapReverb(out, 0.3);
    return out;
  }

  if (scene === 'city') {
    // 3. ŞEHİR İÇİ — Lively Seljuk Bazaar: Bright High Hicaz Oud + Darbuka + Distant Anvil + Şadırvan Fountain!
    const beat = 60 / 98;
    const total = Math.floor(16 * beat * SR);
    const out = new Float32Array(total);

    // Bright upbeat Seljuk Hicaz Bazaar Oud melody (higher lively register — unmistakably bazaar!)
    const melody: Array<[number, number, number]> = [
      [0.0, D4, 0.75], [0.5, Fs4, 0.75], [1.0, G4, 0.85], [1.5, A4, 1.0],
      [2.5, G4, 0.75], [3.0, Fs4, 0.85], [3.5, Eb4, 0.85],
      [4.0, D4, 1.0], [5.0, Eb4, 0.75], [5.5, Fs4, 0.8], [6.0, G4, 0.9], [7.0, Fs4, 1.0],

      [8.0, A4, 0.85], [8.5, G4, 0.75], [9.0, Fs4, 0.8], [9.5, G4, 0.9],
      [10.5, Fs4, 0.75], [11.0, Eb4, 0.85], [11.5, D4, 0.9],
      [12.0, C4, 0.8], [12.5, D4, 0.8], [13.0, Eb4, 0.85], [13.5, Fs4, 0.75], [14.0, D4, 1.5],
    ];
    melody.forEach(([b, f, d]) => addPluck(out, b * beat, f, d, 0.22, 0.62, 0.9948));

    // Lively Seljuk Darbuka / Def bazaar rhythm (dum - tek - ka - dum - tek)
    for (let bar = 0; bar < 4; bar++) {
      const o = bar * 4;
      addFrameDrum(out, (o + 0) * beat, 'dum', 0.24);
      addFrameDrum(out, (o + 1) * beat, 'tek', 0.14);
      addFrameDrum(out, (o + 1.5) * beat, 'ka', 0.11);
      addFrameDrum(out, (o + 2) * beat, 'dum', 0.18);
      addFrameDrum(out, (o + 3) * beat, 'tek', 0.15);
      addFrameDrum(out, (o + 3.5) * beat, 'ka', 0.1);
    }

    // Living city craft touches: distant blacksmith anvil strikes + gentle Şadırvan fountain drops
    addDistantAnvil(out, 2.0 * beat, 0.085);
    addDistantAnvil(out, 2.5 * beat, 0.065);
    addDistantAnvil(out, 10.0 * beat, 0.08);
    [0.8, 2.1, 3.4, 4.9, 6.2, 7.8, 9.1].forEach((sec, i) => {
      if (sec < total / SR) addWaterDrop(out, sec, 820 + (i * 110) % 360, 0.055);
    });

    applyWrapReverb(out, 0.24);
    return out;
  }

  // 4. SAVAŞ MEYDANI — Epic Mehter Köş War Drums + War Horns (Pure Battle Intensity!)
  const beat = 60 / 118;
  const total = Math.floor(16 * beat * SR);
  const out = new Float32Array(total);

  for (let bar = 0; bar < 4; bar++) {
    const o = bar * 4;
    addFrameDrum(out, (o + 0) * beat, 'kos', 0.42);
    addFrameDrum(out, (o + 1.5) * beat, 'dum', 0.26);
    addFrameDrum(out, (o + 2) * beat, 'kos', 0.38);
    addFrameDrum(out, (o + 3) * beat, 'tek', 0.18);
    addFrameDrum(out, (o + 3.5) * beat, 'dum', 0.24);
  }

  // Dramatic low brass war horn swells
  addWarHorn(out, 0.0 * beat, 146.83, 2.4 * beat, 0.15);
  addWarHorn(out, 4.0 * beat, 164.81, 2.0 * beat, 0.14);
  addWarHorn(out, 8.0 * beat, 174.61, 2.6 * beat, 0.15);
  addWarHorn(out, 12.0 * beat, 146.83, 2.8 * beat, 0.16);

  // Driving war bass plucks
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].forEach((b) => {
    const f = b % 4 === 2 ? A2 : b % 8 === 6 ? C3 : D2;
    addPluck(out, b * beat, f, 0.65, 0.22, 0.62, 0.994);
  });

  applyWrapReverb(out, 0.22);
  return out;
}

/* ================= SOUND ENGINE CLASS ================= */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private loopCache = new Map<string, AudioBuffer>();
  private activeSource: AudioBufferSourceNode | null = null;
  private activeGain: GainNode | null = null;

  private scene: AmbienceScene = 'menu';
  private weather: WeatherType = 'acik';
  private inGame = false;
  private _muted = false;
  private currentPlayingKey: string | null = null;

  // Continuous map horse-riding loop timer
  private marchTimer: number | null = null;
  private marchStep = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        if (this._muted) return;
        const ctx = this.ensureContext();
        if (ctx && this.inGame && !this.activeSource) {
          this.startSceneMusic(this.scene, this.weather);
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
      this.stopMarchLoop();
    } else if (this.inGame) {
      this.ensureContext();
      this.startSceneMusic(this.scene, this.weather);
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

  private getLoopBuffer(ctx: AudioContext, scene: AmbienceScene, weather: WeatherType): AudioBuffer {
    const key = scene === 'map' ? `${scene}|${weather === 'yagmur' ? 'rain' : weather === 'kar' || weather === 'tipi' ? 'snow' : 'clear'}` : scene;
    const cached = this.loopCache.get(key);
    if (cached) return cached;
    const pcm = renderSceneSoundscape(scene, weather);
    const audioBuf = ctx.createBuffer(1, pcm.length, SR);
    audioBuf.getChannelData(0).set(pcm);
    this.loopCache.set(key, audioBuf);
    return audioBuf;
  }

  public syncAmbience(weather: WeatherType, inGame: boolean, scene: AmbienceScene = 'map') {
    const nextScene: AmbienceScene = inGame ? scene : 'menu';
    this.inGame = inGame;
    this.scene = nextScene;
    this.weather = weather;

    if (!inGame || this._muted || nextScene === 'menu') {
      this.stopMusic(0.35);
      return;
    }

    const key = nextScene === 'map' ? `${nextScene}|${weather === 'yagmur' ? 'rain' : weather === 'kar' || weather === 'tipi' ? 'snow' : 'clear'}` : nextScene;
    if (this.currentPlayingKey === key && this.activeSource) {
      return;
    }
    this.startSceneMusic(nextScene, weather);
  }

  private stopMusic(fadeSec = 0.35) {
    this.currentPlayingKey = null;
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
          // ignore
        }
      }, Math.round(fadeSec * 1000) + 60);
    } catch {
      // ignore
    }
  }

  private startSceneMusic(scene: AmbienceScene, weather: WeatherType) {
    if (this._muted || !this.inGame || scene === 'menu') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const key = scene === 'map' ? `${scene}|${weather === 'yagmur' ? 'rain' : weather === 'kar' || weather === 'tipi' ? 'snow' : 'clear'}` : scene;
    this.stopMusic(0.35);
    this.currentPlayingKey = key;

    const buf = this.getLoopBuffer(ctx, scene, weather);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const gain = ctx.createGain();
    const targetVol = scene === 'battle' ? 0.34 : scene === 'city' ? 0.25 : 0.28;
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(targetVol, now + 0.65);

    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);

    this.activeSource = src;
    this.activeGain = gain;
  }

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

  private playModal(partials: Array<[number, number, number]>, durSec: number, volume = 0.22) {
    const len = Math.floor(durSec * SR);
    const pcm = new Float32Array(len);
    for (let n = 0; n < len; n++) {
      const t = n / SR;
      const atk = n < 16 ? n / 16 : 1;
      let s = 0;
      for (const [f, a, d] of partials) {
        s += Math.sin(2 * Math.PI * f * t) * a * Math.exp(-t * d);
      }
      pcm[n] = s * atk;
    }
    this.playSnippet(pcm, volume);
  }

  /* ================= REALISTIC ORGANIC FOOTSTEPS & HORSE HOOVES ================= */

  /** Short unpitched filtered noise impulse (builds realistic boots on dirt/stone & hooves — ZERO musical beep!) */
  private foleyImpulse(
    delaySec: number,
    durSec: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    volume: number,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const len = Math.max(64, Math.floor((durSec + 0.02) * SR));
    const buf = ctx.createBuffer(1, len, SR);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);
    if (endFreq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(50, endFreq), now + durSec);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.004, durSec * 0.15));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(now);
    src.stop(now + durSec + 0.02);
  }

  /** Realistic multi-layer boot footsteps: heel-to-toe on stone cobbles (City) or gravel/soil crunch (Oba) */
  playFootstep(surface: 'stone' | 'dirt', leftFoot: boolean) {
    if (this._muted) return;
    const jitter = 0.9 + Math.random() * 0.2;
    const sideShift = leftFoot ? 1.0 : 0.92;

    if (surface === 'stone') {
      // Leather boot heel hitting dry stone cobble (unpitched crisp tap + subtle toe roll 32ms later)
      this.foleyImpulse(0, 0.026, 'bandpass', 580 * jitter * sideShift, 1.4, 0.16, 260);
      this.foleyImpulse(0, 0.016, 'bandpass', 1850 * jitter, 1.8, 0.075, 900);
      this.foleyImpulse(0, 0.032, 'lowpass', 190 * sideShift, 0.8, 0.12);
      // Soft secondary toe roll
      this.foleyImpulse(0.032, 0.024, 'bandpass', 390 * jitter, 1.2, 0.075, 200);
    } else {
      // Boot pressing firm Anatolian steppe dirt & dry gravel (muffled heel thud + organic soil grain crunch)
      this.foleyImpulse(0, 0.042, 'lowpass', 155 * sideShift, 0.9, 0.18, 85);
      this.foleyImpulse(0.008, 0.052, 'bandpass', 1150 * jitter, 1.1, 0.068, 620);
      this.foleyImpulse(0.024, 0.04, 'bandpass', 2100 * jitter, 1.5, 0.042, 1100);
    }
  }

  /** Realistic galloping horse hooves on Anatolian earth road while marching on map */
  startMarchLoop() {
    if (this._muted || this.marchTimer !== null) return;
    this.marchStep = 0;

    const triggerHoof = () => {
      if (this._muted) {
        this.stopMarchLoop();
        return;
      }
      const beat = this.marchStep % 4;
      this.marchStep++;
      if (beat === 3) return; // natural stride breath

      const jitter = 0.88 + Math.random() * 0.24;
      const weight = beat === 0 ? 1.0 : beat === 1 ? 0.82 : 0.9;
      // Heavy muffled earth impact + dry hoof/gravel strike (ZERO xylophone/sine tone!)
      this.foleyImpulse(0, 0.048, 'lowpass', 165 * jitter, 1.1, 0.24 * weight, 75);
      this.foleyImpulse(0.004, 0.036, 'bandpass', 640 * jitter, 1.3, 0.13 * weight, 280);
      this.foleyImpulse(0.012, 0.034, 'bandpass', 1550 * jitter, 1.4, 0.055 * weight, 720);
    };

    triggerHoof();
    this.marchTimer = window.setInterval(triggerHoof, 130);
  }

  stopMarchLoop() {
    if (this.marchTimer !== null) {
      clearInterval(this.marchTimer);
      this.marchTimer = null;
    }
  }

  /* ================= CLEAN, ACOUSTIC, MEDIEVAL SFX ================= */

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

  playSave() {
    const pcm = new Float32Array(Math.floor(0.55 * SR));
    addPluck(pcm, 0, 146.83, 0.5, 0.35, 0.45, 0.995);
    addPluck(pcm, 0.045, 220.0, 0.48, 0.3, 0.45, 0.995);
    this.playSnippet(pcm, 0.38);
  }

  playGate() {
    const pcm = new Float32Array(Math.floor(0.26 * SR));
    addFrameDrum(pcm, 0, 'dum', 0.48);
    this.playSnippet(pcm, 0.48);
  }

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

  playMarch() {
    this.startMarchLoop();
    setTimeout(() => this.stopMarchLoop(), 650);
  }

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

  playShieldBlock() {
    const pcm = new Float32Array(Math.floor(0.22 * SR));
    addFrameDrum(pcm, 0, 'kos', 0.52);
    this.playSnippet(pcm, 0.5);
  }

  playBow() {
    const pcm = new Float32Array(Math.floor(0.28 * SR));
    addPluck(pcm, 0, 155, 0.25, 0.55, 0.65, 0.992);
    this.playSnippet(pcm, 0.45);
  }

  playHorn() {
    const pcm = new Float32Array(Math.floor(0.8 * SR));
    addWarHorn(pcm, 0, 146.83, 0.36, 0.45);
    addWarHorn(pcm, 0.26, 220.0, 0.5, 0.45);
    this.playSnippet(pcm, 0.45);
  }

  playAlert() {
    const pcm = new Float32Array(Math.floor(0.55 * SR));
    addFrameDrum(pcm, 0, 'kos', 0.55);
    addFrameDrum(pcm, 0.2, 'kos', 0.55);
    this.playSnippet(pcm, 0.48);
  }

  playCrowdCheer() {
    this.playVictory();
  }

  playVictory() {
    const pcm = new Float32Array(Math.floor(1.0 * SR));
    addFrameDrum(pcm, 0, 'dum', 0.4);
    addPluck(pcm, 0.02, 220.0, 0.55, 0.35, 0.52, 0.995);
    addPluck(pcm, 0.14, 293.66, 0.55, 0.38, 0.52, 0.995);
    addPluck(pcm, 0.26, 369.99, 0.65, 0.4, 0.54, 0.996);
    addFrameDrum(pcm, 0.26, 'kos', 0.36);
    this.playSnippet(pcm, 0.46);
  }

  playDefeat() {
    const pcm = new Float32Array(Math.floor(1.1 * SR));
    addPluck(pcm, 0.0, 220.0, 0.5, 0.34, 0.4, 0.995);
    addPluck(pcm, 0.24, 185.0, 0.5, 0.32, 0.38, 0.995);
    addPluck(pcm, 0.48, 146.83, 0.6, 0.36, 0.36, 0.996);
    this.playSnippet(pcm, 0.42);
  }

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

  playCamp() {
    const pcm = new Float32Array(Math.floor(0.95 * SR));
    addPluck(pcm, 0.0, 146.83, 0.85, 0.32, 0.42, 0.996);
    addPluck(pcm, 0.06, 220.0, 0.82, 0.3, 0.42, 0.996);
    addPluck(pcm, 0.12, 293.66, 0.78, 0.28, 0.44, 0.996);
    this.playSnippet(pcm, 0.42);
  }
}

export const sound = new SoundEngine();
