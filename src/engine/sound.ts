// Rich Multi-Track Medieval Anatolian Audio Engine for UÇ BEYİ (v0.9.9)
// 3 unique, authentic soundscapes for EACH of the 4 environments (12 total tracks!):
//   - Map (3):   [0] Bozkır Ney & Vadi Kuşları, [1] Kervan Yolu Çanları & Yayla Ney, [2] Çoban Kavalı & Irmak Şırıltısı
//   - Oba (3):   [0] Ocak Başı Uşşak Kopuz & Ateş, [1] Gece Nöbeti Bozlak Bağlama, [2] Oba Sabahı Dombra & Kuşlar
//   - City (3):  [0] Selçuklu Çarşısı Hicaz Ud & Darbuka, [1] Kervansaray Kanun & Şadırvan, [2] Demirci Çarşısı Aksak 9/8
//   - Battle (3):[0] Mehter Köş & Savaş Borusu, [1] Akıncı Hücumu Hızlı Davul & Bağlama, [2] Kale Kuşatması Ağır Köş & Borazan
// Tracks rotate smoothly every ~24s and vary whenever you re-enter an environment!

import { BattleResultTier, WeatherType } from '../types/game';

export type AmbienceScene = 'menu' | 'map' | 'oba' | 'city' | 'battle';

const SR = 22050;

/* ================= PHYSICAL MODELING DSP PRIMITIVES ================= */

/** Karplus-Strong plucked wooden string (Bağlama / Kopuz / Oud / Kanun) */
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
  const bodyAlpha = Math.min(0.72, Math.max(0.18, freq / 1000));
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

/** Soft breathy wooden Ney / Kaval flute note */
function addFluteNote(
  out: Float32Array,
  startSec: number,
  freq: number,
  durSec: number,
  gain: number,
  warmth: 'ney' | 'kaval' = 'ney'
) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  let phase = 0;
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    const vibHz = warmth === 'ney' ? 4.6 : 5.4;
    const vib = 1 + Math.sin(2 * Math.PI * vibHz * t) * 0.008 * Math.min(1, t / 0.3);
    phase += (2 * Math.PI * freq * vib) / SR;
    const atk = Math.min(1, t / (warmth === 'ney' ? 0.28 : 0.16));
    const rel = Math.min(1, (durSec - t) / 0.34);
    const env = atk * rel;
    const tone =
      warmth === 'ney'
        ? Math.sin(phase) * 0.78 + Math.sin(phase * 2) * 0.17 + Math.sin(phase * 3) * 0.05
        : Math.sin(phase) * 0.68 + Math.sin(phase * 2) * 0.24 + Math.sin(phase * 3) * 0.08;
    out[(startIdx + n) % total] += tone * gain * env;
  }
}

/** Delicate valley birdsong trill */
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
    const len = Math.floor(0.085 * SR);
    let phase = 0;
    const fStart = baseFreq * (k % 2 === 0 ? 1.0 : 1.18);
    const fEnd = fStart * (k % 2 === 0 ? 1.28 : 0.9);
    for (let n = 0; n < len; n++) {
      const u = n / len;
      const f = fStart + (fEnd - fStart) * Math.sin(u * Math.PI * 0.85);
      phase += (2 * Math.PI * f) / SR;
      out[(noteStart + n) % total] += Math.sin(phase) * Math.sin(u * Math.PI) * gain;
    }
  }
}

/** Distant warm bronze caravan camel bell (Anatolian Silk Road atmosphere) */
function addCaravanBell(out: Float32Array, startSec: number, baseFreq: number, gain: number) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const len = Math.floor(0.95 * SR);
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    const atk = n < 24 ? n / 24 : 1;
    const s =
      Math.sin(2 * Math.PI * baseFreq * t) * 0.55 * Math.exp(-t * 3.8) +
      Math.sin(2 * Math.PI * baseFreq * 2.02 * t) * 0.28 * Math.exp(-t * 6.5) +
      Math.sin(2 * Math.PI * baseFreq * 3.11 * t) * 0.15 * Math.exp(-t * 10.5);
    out[(startIdx + n) % total] += s * atk * gain;
  }
}

/** Soft water droplet / brook ripple */
function addWaterDrop(out: Float32Array, startSec: number, baseFreq: number, gain: number) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const len = Math.floor(0.055 * SR);
  let phase = 0;
  for (let n = 0; n < len; n++) {
    const u = n / len;
    const f = baseFreq * (1 + u * 0.55);
    phase += (2 * Math.PI * f) / SR;
    out[(startIdx + n) % total] += Math.sin(phase) * Math.sin(u * Math.PI) * Math.exp(-u * 4.5) * gain;
  }
}

/** Dry crisp wood campfire snap */
function addWoodCrackle(out: Float32Array, startSec: number, gain: number) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const len = Math.floor(0.014 * SR);
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    const env = Math.exp(-t * 320);
    const snap = Math.sin(2 * Math.PI * 880 * t) * 0.55 + Math.sin(2 * Math.PI * 1940 * t) * 0.45;
    out[(startIdx + n) % total] += snap * env * gain;
  }
}

/** Distant warm blacksmith hammer on iron anvil */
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

/** Warm brass war horn swell */
function addWarHorn(out: Float32Array, startSec: number, freq: number, durSec: number, gain: number) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    const env = Math.min(1, t / 0.14) * Math.min(1, (durSec - t) / 0.22);
    const s =
      Math.sin(2 * Math.PI * freq * t) * 0.48 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.28 +
      Math.sin(2 * Math.PI * freq * 3 * t) * 0.15 +
      Math.sin(2 * Math.PI * freq * 4 * t) * 0.08 +
      Math.sin(2 * Math.PI * freq * 5 * t) * 0.04;
    out[(startIdx + n) % total] += s * env * gain;
  }
}

/** Heroic Anatolian Mehter Zurna / Battle Reed Lead (piercing, energetic war melody) */
function addZurnaLead(out: Float32Array, startSec: number, freq: number, durSec: number, gain: number) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  let phase = 0;
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    const vib = 1 + Math.sin(2 * Math.PI * 6.2 * t) * 0.014 * Math.min(1, t / 0.12);
    phase += (2 * Math.PI * freq * vib) / SR;
    const atk = Math.min(1, t / 0.04);
    const rel = Math.min(1, (durSec - t) / 0.09);
    const env = atk * rel;
    // Nasal reedy harmonic profile reminiscent of Seljuk/Mehter Zurna
    const s =
      Math.sin(phase) * 0.34 +
      Math.sin(phase * 2) * 0.3 +
      Math.sin(phase * 3) * 0.22 +
      Math.sin(phase * 4) * 0.12 +
      Math.sin(phase * 5) * 0.06;
    out[(startIdx + n) % total] += s * env * gain;
  }
}

/** Bronze Mehter Zil (Battle Cymbal Clash / Shimmer) */
function addMehterZil(out: Float32Array, startSec: number, durSec: number, gain: number) {
  const total = out.length;
  const startIdx = Math.floor(startSec * SR);
  const len = Math.floor(durSec * SR);
  const modes = [1640, 2380, 3190, 4420, 5780, 7120];
  let hpPrev = 0;
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    const atk = n < 18 ? n / 18 : 1;
    const env = Math.exp(-t * (4.8 / Math.max(0.25, durSec))) * atk;
    const white = Math.random() * 2 - 1;
    const hp = white - hpPrev * 0.72;
    hpPrev = white;
    let ring = 0;
    for (let m = 0; m < modes.length; m++) {
      ring += Math.sin(2 * Math.PI * modes[m] * t) * (0.24 / (m + 1));
    }
    out[(startIdx + n) % total] += (hp * 0.36 + ring * 0.64) * env * gain;
  }
}

/** Subtle continuous warm Anatolian fifth drone pad (keeps ambient loops rich & seamless) */
function addWarmDrone(out: Float32Array, rootFreq: number, gain: number) {
  const len = out.length;
  const fifth = rootFreq * 1.498;
  for (let n = 0; n < len; n++) {
    const t = n / SR;
    // Gentle breathing swell that wraps cleanly at loop boundaries
    const swell = 0.72 + 0.28 * Math.sin((2 * Math.PI * n) / len);
    const s =
      Math.sin(2 * Math.PI * rootFreq * t) * 0.52 +
      Math.sin(2 * Math.PI * fifth * t) * 0.28 +
      Math.sin(2 * Math.PI * rootFreq * 2 * t) * 0.14;
    out[n] += s * swell * gain;
  }
}

/** Seamless warm hall/valley reverb */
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

/* ================= 12 DISTINCT ENVIRONMENT TRACKS (3 PER SCENE) ================= */

function renderSceneVariant(scene: AmbienceScene, variant: 0 | 1 | 2, weather: WeatherType): Float32Array {
  const D2 = 73.42, E2 = 82.41, G2 = 98.0, A2 = 110.0, Bb2 = 116.54, C3 = 130.81;
  const D3 = 146.83, Eb3 = 155.56, E3 = 164.81, F3 = 174.61, Fs3 = 185.0;
  const G3 = 196.0, A3 = 220.0, Bb3 = 233.08, B3 = 246.94, C4 = 261.63;
  const D4 = 293.66, Eb4 = 311.13, E4 = 329.63, F4 = 349.23, Fs4 = 369.99, G4 = 392.0, A4 = 440.0;

  // ==================== 0. ANA MENÜ — DESTANSI ANADOLU AÇILIŞ TEMASI ====================
  if (scene === 'menu') {
    const beat = 60 / 64;
    const total = Math.floor(16 * beat * SR);
    const out = new Float32Array(total);
    // Deep majestic D2 + A2 Kopuz drone chords
    [0, 4, 8, 12].forEach((b, idx) => {
      const root = idx === 2 ? G2 : D2;
      addPluck(out, b * beat, root, 4.0, 0.22, 0.36, 0.9976);
      addPluck(out, (b + 0.08) * beat, root * 1.5, 3.8, 0.16, 0.38, 0.9972);
    });
    // Noble soaring Anatolian Ney melody over warm Kopuz
    addFluteNote(out, 0.4 * beat, A3, 3.2 * beat, 0.14, 'ney');
    addFluteNote(out, 4.0 * beat, C4, 2.2 * beat, 0.13, 'ney');
    addFluteNote(out, 6.4 * beat, B3, 1.8 * beat, 0.12, 'ney');
    addFluteNote(out, 8.4 * beat, G3, 3.0 * beat, 0.14, 'ney');
    addFluteNote(out, 11.8 * beat, F3, 1.8 * beat, 0.12, 'ney');
    addFluteNote(out, 13.6 * beat, D3, 2.6 * beat, 0.14, 'ney');
    // Subtle deep Bendir heartbeat + warm seamless Kopuz drone pad
    [0, 8].forEach((b) => addFrameDrum(out, b * beat, 'dum', 0.15));
    [4, 12].forEach((b) => addFrameDrum(out, b * beat, 'kos', 0.11));
    addWarmDrone(out, D2, 0.055);
    applyWrapReverb(out, 0.44);
    return out;
  }

  // ==================== 1. HARİTA (3 FARKLI DOĞA & BOZKIR AMBİYANSI) ====================
  if (scene === 'map') {
    const total = Math.floor(14.0 * SR);
    const out = new Float32Array(total);
    addWarmDrone(out, variant === 2 ? G2 : variant === 1 ? A2 : D2, 0.045);

    if (variant === 0) {
      // Track 1: Bozkır Ney & Vadi Kuşları
      addFluteNote(out, 0.5, D4, 2.4, 0.14, 'ney');
      addFluteNote(out, 2.7, E4, 1.5, 0.12, 'ney');
      addFluteNote(out, 4.1, F4, 2.2, 0.13, 'ney');
      addFluteNote(out, 6.2, E4, 1.4, 0.11, 'ney');
      addFluteNote(out, 7.5, D4, 2.5, 0.14, 'ney');
      addFluteNote(out, 10.6, A3, 2.4, 0.12, 'ney');
      if (weather === 'yagmur') {
        for (let i = 0; i < 24; i++) addWaterDrop(out, 0.3 + i * 0.56, 540 + (i * 113) % 480, 0.085);
      } else if (weather !== 'tipi' && weather !== 'kar') {
        addBirdChirp(out, 1.6, 1980, 2, 0.065);
        addBirdChirp(out, 5.4, 2320, 3, 0.058);
        addBirdChirp(out, 9.6, 1840, 2, 0.06);
        addBirdChirp(out, 12.2, 2150, 2, 0.055);
      }
    } else if (variant === 1) {
      // Track 2: Anadolu Kervan Yolu (Uzak Kervan Çanları & Derin Yayla Ney)
      addFluteNote(out, 0.6, A3, 3.0, 0.13, 'ney');
      addFluteNote(out, 4.2, C4, 2.2, 0.12, 'ney');
      addFluteNote(out, 6.8, B3, 2.0, 0.11, 'ney');
      addFluteNote(out, 9.2, A3, 3.2, 0.14, 'ney');
      // Warm distant bronze caravan bells swaying softly
      [1.2, 2.9, 5.1, 7.6, 9.8, 12.1].forEach((sec, i) => {
        addCaravanBell(out, sec, i % 2 === 0 ? 520 : 615, 0.075);
      });
      if (weather === 'yagmur') {
        for (let i = 0; i < 20; i++) addWaterDrop(out, 0.4 + i * 0.65, 580 + (i * 89) % 440, 0.08);
      }
    } else {
      // Track 3: Çoban Kavalı & Vadi Irmağı Şırıltısı
      addFluteNote(out, 0.4, G3, 1.6, 0.12, 'kaval');
      addFluteNote(out, 2.1, A3, 1.5, 0.13, 'kaval');
      addFluteNote(out, 3.7, Bb3, 1.8, 0.13, 'kaval');
      addFluteNote(out, 5.7, A3, 1.4, 0.12, 'kaval');
      addFluteNote(out, 7.3, G3, 2.2, 0.13, 'kaval');
      addFluteNote(out, 10.2, F3, 1.5, 0.11, 'kaval');
      addFluteNote(out, 11.8, G3, 1.9, 0.13, 'kaval');
      // Gentle mountain brook water ripples + occasional bird
      for (let i = 0; i < 18; i++) {
        addWaterDrop(out, 0.35 + i * 0.74, 720 + (i * 137) % 420, 0.058);
      }
      if (weather !== 'tipi' && weather !== 'kar') {
        addBirdChirp(out, 3.1, 2240, 2, 0.055);
        addBirdChirp(out, 9.9, 1920, 3, 0.052);
      }
    }

    applyWrapReverb(out, 0.42);
    return out;
  }

  // ==================== 2. OBA İÇİ (3 FARKLI TÜRKMEN OBASI AMBİYANSI) ====================
  if (scene === 'oba') {
    if (variant === 0) {
      // Track 1: Ocak Başı Uşşak Kopuz & Kamp Ateşi Çıtırtısı
      const beat = 60 / 62;
      const total = Math.floor(16 * beat * SR);
      const out = new Float32Array(total);
      const chords: Array<[number, number[]]> = [
        [0, [G2, D3, G3]], [4, [C3, G3]], [8, [D2, A2, D3]], [12, [G2, D3, G3]],
      ];
      chords.forEach(([b, ns]) => ns.forEach((f, i) => addPluck(out, b * beat + i * 0.075, f, 3.5, 0.22, 0.32, 0.9972)));
      [
        [1.5, Bb2, 1.6], [2.5, C3, 1.8], [5.5, D3, 1.8], [6.5, C3, 1.6],
        [9.5, F3, 1.6], [10.5, E3, 1.8], [13.5, D3, 2.2],
      ].forEach(([b, f, d]) => addPluck(out, b * beat, f, d, 0.18, 0.36, 0.9968));
      [0.4, 0.52, 1.9, 3.1, 3.24, 4.8, 6.2, 7.6, 7.72, 9.3, 10.9, 12.4, 14.1].forEach((sec, i) => {
        if (sec < total / SR) addWoodCrackle(out, sec, 0.16 + (i % 3) * 0.04);
      });
      addWarmDrone(out, G2, 0.04);
      applyWrapReverb(out, 0.3);
      return out;
    }

    if (variant === 1) {
      // Track 2: Gece Nöbeti Bozlak Bağlama & Sakin Bendir
      const beat = 60 / 56;
      const total = Math.floor(16 * beat * SR);
      const out = new Float32Array(total);
      [0, 8].forEach((b) => {
        addPluck(out, b * beat, D2, 4.6, 0.23, 0.3, 0.9976);
        addPluck(out, (b + 0.08) * beat, A2, 4.4, 0.17, 0.32, 0.9974);
      });
      const bozlak: Array<[number, number, number]> = [
        [0.5, A3, 2.2], [2.5, G3, 1.6], [3.5, F3, 2.0], [5.5, E3, 1.8], [7.0, D3, 2.4],
        [9.0, F3, 1.8], [10.5, G3, 1.7], [11.8, E3, 1.8], [13.5, D3, 2.8],
      ];
      bozlak.forEach(([b, f, d]) => addPluck(out, b * beat, f, d, 0.21, 0.4, 0.9968));
      [0, 4, 8, 12].forEach((b) => addFrameDrum(out, b * beat, 'dum', 0.15));
      [1.1, 4.4, 7.8, 11.2, 14.6].forEach((sec) => {
        if (sec < total / SR) addWoodCrackle(out, sec, 0.15);
      });
      applyWrapReverb(out, 0.36);
      return out;
    }

    // Track 3: Oba Sabahı — Ritmik Türkmen Dombrası, Ocak & Sabah Kuşları
    const beat = 60 / 78;
    const total = Math.floor(16 * beat * SR);
    const out = new Float32Array(total);
    for (let bar = 0; bar < 4; bar++) {
      const o = bar * 4;
      const root = bar === 1 ? G2 : bar === 2 ? A2 : D2;
      addPluck(out, (o + 0) * beat, root, 1.5, 0.21, 0.42, 0.996);
      addPluck(out, (o + 1.5) * beat, root * 1.5, 1.2, 0.17, 0.44, 0.9955);
      addPluck(out, (o + 2.5) * beat, root * 2, 1.2, 0.18, 0.46, 0.9955);
      addFrameDrum(out, (o + 0) * beat, 'dum', 0.14);
      addFrameDrum(out, (o + 2) * beat, 'tek', 0.08);
    }
    [
      [0.5, D3, 1.0], [2.0, F3, 1.1], [3.0, E3, 1.0],
      [4.5, G3, 1.2], [6.0, A3, 1.1], [7.0, G3, 1.0],
      [8.5, A3, 1.2], [10.0, G3, 1.0], [11.0, F3, 1.1],
      [12.5, E3, 1.1], [13.5, F3, 0.9], [14.5, D3, 1.6],
    ].forEach(([b, f, d]) => addPluck(out, b * beat, f, d, 0.19, 0.48, 0.9958));
    addBirdChirp(out, 1.8, 2100, 2, 0.052);
    addBirdChirp(out, 7.9, 1950, 2, 0.048);
    [0.9, 4.3, 8.7, 11.3].forEach((sec) => {
      if (sec < total / SR) addWoodCrackle(out, sec, 0.14);
    });
    applyWrapReverb(out, 0.28);
    return out;
  }

  // ==================== 3. ŞEHİR İÇİ (3 FARKLI SELÇUKLU ÇARŞISI AMBİYANSI) ====================
  if (scene === 'city') {
    if (variant === 0) {
      // Track 1: Selçuklu Çarşısı Hicaz Ud & Darbuka + Örs + Şadırvan
      const beat = 60 / 98;
      const total = Math.floor(16 * beat * SR);
      const out = new Float32Array(total);
      const melody: Array<[number, number, number]> = [
        [0.0, D4, 0.75], [0.5, Fs4, 0.75], [1.0, G4, 0.85], [1.5, A4, 1.0],
        [2.5, G4, 0.75], [3.0, Fs4, 0.85], [3.5, Eb4, 0.85],
        [4.0, D4, 1.0], [5.0, Eb4, 0.75], [5.5, Fs4, 0.8], [6.0, G4, 0.9], [7.0, Fs4, 1.0],
        [8.0, A4, 0.85], [8.5, G4, 0.75], [9.0, Fs4, 0.8], [9.5, G4, 0.9],
        [10.5, Fs4, 0.75], [11.0, Eb4, 0.85], [11.5, D4, 0.9],
        [12.0, C4, 0.8], [12.5, D4, 0.8], [13.0, Eb4, 0.85], [13.5, Fs4, 0.75], [14.0, D4, 1.5],
      ];
      melody.forEach(([b, f, d]) => addPluck(out, b * beat, f, d, 0.22, 0.62, 0.9948));
      for (let bar = 0; bar < 4; bar++) {
        const o = bar * 4;
        addFrameDrum(out, (o + 0) * beat, 'dum', 0.24);
        addFrameDrum(out, (o + 1) * beat, 'tek', 0.14);
        addFrameDrum(out, (o + 1.5) * beat, 'ka', 0.11);
        addFrameDrum(out, (o + 2) * beat, 'dum', 0.18);
        addFrameDrum(out, (o + 3) * beat, 'tek', 0.15);
        addFrameDrum(out, (o + 3.5) * beat, 'ka', 0.1);
      }
      addDistantAnvil(out, 2.0 * beat, 0.08);
      addDistantAnvil(out, 10.0 * beat, 0.075);
      [0.8, 2.4, 4.7, 6.9, 8.8].forEach((sec, i) => {
        if (sec < total / SR) addWaterDrop(out, sec, 820 + (i * 110) % 360, 0.055);
      });
      applyWrapReverb(out, 0.24);
      return out;
    }

    if (variant === 1) {
      // Track 2: Kervansaray Avlusu — Parlak Kanun Arpejleri & Şadırvan Fıskiyesi
      const beat = 60 / 84;
      const total = Math.floor(16 * beat * SR);
      const out = new Float32Array(total);
      // Shimmering double-plucked Kanun arpeggios
      const arps: Array<[number, number[]]> = [
        [0, [D3, A3, D4, F4]], [2, [A3, D4, E4, A4]],
        [4, [C3, G3, C4, E4]], [6, [G3, C4, D4, G4]],
        [8, [Bb2, F3, Bb3, D4]], [10, [A2, E3, A3, C4]],
        [12, [G2, D3, G3, Bb3]], [14, [A2, E3, A3, D4]],
      ];
      arps.forEach(([b, chord]) => {
        chord.forEach((f, idx) => {
          addPluck(out, (b + idx * 0.42) * beat, f, 1.8, 0.18, 0.72, 0.9958);
          addPluck(out, (b + idx * 0.42) * beat + 0.012, f * 1.002, 1.7, 0.11, 0.74, 0.9955);
        });
      });
      [0, 4, 8, 12].forEach((b) => addFrameDrum(out, b * beat, 'dum', 0.14));
      [2, 6, 10, 14].forEach((b) => addFrameDrum(out, b * beat, 'tek', 0.08));
      for (let i = 0; i < 16; i++) {
        addWaterDrop(out, 0.3 + i * 0.68, 780 + (i * 131) % 440, 0.068);
      }
      applyWrapReverb(out, 0.34);
      return out;
    }

    // Track 3: Demirci Çarşısı — Hareketli Anadolu Aksak (9/8) Ritmi & Demirci Örsü
    const eighth = 60 / 210; // lively 9/8 Aksak (2+2+2+3)
    const bars = 4;
    const total = Math.floor(bars * 9 * eighth * SR);
    const out = new Float32Array(total);
    for (let bar = 0; bar < bars; bar++) {
      const o = bar * 9;
      // Classic Anatolian 9/8 (dum - tek - dum - tek - ka)
      addFrameDrum(out, (o + 0) * eighth, 'dum', 0.24);
      addFrameDrum(out, (o + 2) * eighth, 'tek', 0.14);
      addFrameDrum(out, (o + 4) * eighth, 'dum', 0.2);
      addFrameDrum(out, (o + 6) * eighth, 'tek', 0.15);
      addFrameDrum(out, (o + 7) * eighth, 'ka', 0.11);
      addFrameDrum(out, (o + 8) * eighth, 'ka', 0.09);

      const scale = bar % 2 === 0 ? [D3, Fs3, G3, A3, G3, Fs3] : [A3, Bb3, A3, G3, Fs3, Eb3];
      [0, 2, 4, 6, 7, 8].forEach((step, idx) => {
        addPluck(out, (o + step) * eighth, scale[idx], 0.65, 0.2, 0.58, 0.9945);
      });
      if (bar === 1 || bar === 3) {
        addDistantAnvil(out, (o + 4) * eighth, 0.095);
        addDistantAnvil(out, (o + 6) * eighth, 0.08);
      }
    }
    applyWrapReverb(out, 0.24);
    return out;
  }

  // ==================== 4. SAVAŞ MEYDANI (3 COŞKULU HARP & MEHTER MARŞI) ====================
  if (variant === 0) {
    // Track 1: Mehter Hücum Marşı — 126 BPM Köş Davulu, Tunç Zil, Hicaz Zurna & Harp Bağlaması
    const beat = 60 / 126;
    const total = Math.floor(16 * beat * SR);
    const out = new Float32Array(total);
    for (let bar = 0; bar < 4; bar++) {
      const o = bar * 4;
      addFrameDrum(out, (o + 0) * beat, 'kos', 0.52);
      addMehterZil(out, (o + 0) * beat, 0.55, 0.15);
      addFrameDrum(out, (o + 0.5) * beat, 'tek', 0.18);
      addFrameDrum(out, (o + 1.0) * beat, 'dum', 0.34);
      addFrameDrum(out, (o + 1.5) * beat, 'ka', 0.18);
      addFrameDrum(out, (o + 2.0) * beat, 'kos', 0.48);
      addMehterZil(out, (o + 2.0) * beat, 0.4, 0.11);
      addFrameDrum(out, (o + 2.5) * beat, 'tek', 0.2);
      addFrameDrum(out, (o + 3.0) * beat, 'dum', 0.36);
      addFrameDrum(out, (o + 3.25) * beat, 'tek', 0.16);
      addFrameDrum(out, (o + 3.5) * beat, 'kos', 0.42);
    }
    // Roaring low brass foundation
    addWarHorn(out, 0 * beat, D3, 3.6 * beat, 0.18);
    addWarHorn(out, 4 * beat, Fs3, 3.6 * beat, 0.16);
    addWarHorn(out, 8 * beat, G3, 3.6 * beat, 0.18);
    addWarHorn(out, 12 * beat, D3, 3.8 * beat, 0.2);

    // Fierce Hicaz Zurna war melody cutting above the drums
    const zurna: Array<[number, number, number]> = [
      [0.0, D4, 0.85], [1.0, Fs4, 0.45], [1.5, G4, 0.45], [2.0, A4, 1.3], [3.5, G4, 0.45],
      [4.0, Fs4, 0.9], [5.0, G4, 0.45], [5.5, Fs4, 0.45], [6.0, Eb4, 0.9], [7.0, D4, 0.9],
      [8.0, G4, 0.9], [9.0, A4, 0.9], [10.0, G4, 0.45], [10.5, Fs4, 0.45], [11.0, G4, 0.9],
      [12.0, A4, 0.9], [13.0, G4, 0.45], [13.5, Fs4, 0.45], [14.0, Eb4, 0.7], [14.75, D4, 1.2],
    ];
    zurna.forEach(([b, f, d]) => addZurnaLead(out, b * beat, f, d * beat, 0.15));

    // Driving 8th-note Kopuz war ostinato
    for (let s = 0; s < 32; s++) {
      const f = s % 8 === 6 ? C3 : s % 4 === 2 ? A2 : D2;
      addPluck(out, s * 0.5 * beat, f, 0.38, s % 2 === 0 ? 0.25 : 0.16, 0.68, 0.9935);
    }
    applyWrapReverb(out, 0.22);
    return out;
  }

  if (variant === 1) {
    // Track 2: Akıncı Süvari Akını — 140 BPM Dörtnala Savaş Davulu, Hicaz Bağlama & Borazan
    const beat = 60 / 140;
    const total = Math.floor(16 * beat * SR);
    const out = new Float32Array(total);
    for (let bar = 0; bar < 4; bar++) {
      const o = bar * 4;
      addFrameDrum(out, (o + 0) * beat, 'kos', 0.48);
      addMehterZil(out, (o + 0) * beat, 0.38, 0.12);
      addFrameDrum(out, (o + 0.5) * beat, 'dum', 0.26);
      addFrameDrum(out, (o + 1.0) * beat, 'tek', 0.2);
      addFrameDrum(out, (o + 1.5) * beat, 'kos', 0.42);
      addFrameDrum(out, (o + 2.0) * beat, 'dum', 0.34);
      addFrameDrum(out, (o + 2.5) * beat, 'ka', 0.19);
      addFrameDrum(out, (o + 3.0) * beat, 'kos', 0.45);
      addFrameDrum(out, (o + 3.5) * beat, 'dum', 0.32);
      addFrameDrum(out, (o + 3.75) * beat, 'tek', 0.2);
    }
    const chargeRiff: Array<[number, number]> = [
      [0, D3], [0.5, D3], [1, Eb3], [1.5, Fs3], [2, G3], [2.5, Fs3], [3, Eb3], [3.5, D3],
      [4, A2], [4.5, D3], [5, Fs3], [5.5, G3], [6, A3], [6.5, G3], [7, Fs3], [7.5, Eb3],
      [8, D3], [8.5, Fs3], [9, A3], [9.5, Bb3], [10, A3], [10.5, G3], [11, Fs3], [11.5, Eb3],
      [12, D3], [12.5, A2], [13, D3], [13.5, Fs3], [14, D3], [14.5, A2], [15, D3], [15.5, A2],
    ];
    chargeRiff.forEach(([b, f]) => addPluck(out, b * beat, f, 0.38, 0.28, 0.72, 0.993));
    addZurnaLead(out, 0 * beat, A4, 1.8 * beat, 0.14);
    addZurnaLead(out, 2 * beat, G4, 0.85 * beat, 0.13);
    addZurnaLead(out, 3 * beat, Fs4, 0.9 * beat, 0.13);
    addZurnaLead(out, 8 * beat, A4, 1.4 * beat, 0.15);
    addZurnaLead(out, 9.5 * beat, Bb3 * 2, 0.9 * beat, 0.14);
    addZurnaLead(out, 10.5 * beat, A4, 1.4 * beat, 0.14);
    addWarHorn(out, 4 * beat, D3, 3.2 * beat, 0.18);
    addWarHorn(out, 12 * beat, A2 * 2, 3.4 * beat, 0.19);
    applyWrapReverb(out, 0.2);
    return out;
  }

  // Track 3: Kale Kuşatması — 108 BPM Ağır Görkemli Köş, Çift Borazan, Tunç Zil & Zurna
  const beat = 60 / 108;
  const total = Math.floor(16 * beat * SR);
  const out = new Float32Array(total);
  for (let bar = 0; bar < 4; bar++) {
    const o = bar * 4;
    addFrameDrum(out, (o + 0) * beat, 'kos', 0.54);
    addMehterZil(out, (o + 0) * beat, 0.65, 0.16);
    addFrameDrum(out, (o + 1.5) * beat, 'dum', 0.32);
    addFrameDrum(out, (o + 2) * beat, 'kos', 0.5);
    addFrameDrum(out, (o + 2.75) * beat, 'tek', 0.2);
    addFrameDrum(out, (o + 3.25) * beat, 'dum', 0.34);
    addFrameDrum(out, (o + 3.6) * beat, 'kos', 0.42);
  }
  addWarHorn(out, 0 * beat, E2 * 2, 3.6 * beat, 0.2);
  addWarHorn(out, 0.1 * beat, B3 * 0.5, 3.4 * beat, 0.14);
  addWarHorn(out, 4 * beat, G2 * 2, 3.5 * beat, 0.19);
  addWarHorn(out, 8 * beat, A2 * 2, 3.6 * beat, 0.2);
  addWarHorn(out, 12 * beat, E2 * 2, 3.8 * beat, 0.21);
  addZurnaLead(out, 2 * beat, E4, 1.6 * beat, 0.14);
  addZurnaLead(out, 6 * beat, G4, 1.6 * beat, 0.14);
  addZurnaLead(out, 10 * beat, A4, 1.6 * beat, 0.15);
  addZurnaLead(out, 14 * beat, E4, 1.8 * beat, 0.15);
  for (let b = 0; b < 16; b++) {
    addPluck(out, b * beat, b % 4 === 2 ? G2 : E2, 0.85, 0.27, 0.56, 0.9948);
  }
  applyWrapReverb(out, 0.26);
  return out;
}

/* ================= SOUND ENGINE CLASS ================= */

type BattleSfxCategory =
  | 'sword'
  | 'steelReel'
  | 'shield'
  | 'bow'
  | 'arrowHit'
  | 'horseGallop'
  | 'horseWalk'
  | 'horseWhinny'
  | 'warriorShout'
  | 'crowdRoar'
  | 'battleStruggle'
  | 'warHorn'
  | 'coin'
  | 'equip'
  | 'gate'
  | 'victory'
  | 'defeat';

const SCENE_MUSIC_URLS: Record<AmbienceScene, string> = {
  menu: './audio/music_menu.mp3',
  map: './audio/music_map.mp3',
  oba: './audio/music_oba.mp3',
  city: './audio/music_city.mp3',
  battle: './audio/music_battle.mp3',
};

// Perceived equal-loudness reference gains (at musicVolume = 1.0):
// Orchestral brass/drum tracks (menu & battle) are mastered much louder than acoustic lute/oud
// tracks (map, oba, city), so they are attenuated to sit smoothly at the same perceived loudness.
const SCENE_MUSIC_VOL: Record<AmbienceScene, number> = {
  menu: 0.16,
  map: 0.25,
  oba: 0.24,
  city: 0.27,
  battle: 0.18,
};

const AUDIO_VOL_STORAGE_KEY = 'uc_beyi_audio_vol_v1';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private loopCache = new Map<string, AudioBuffer>();
  private activeSource: AudioBufferSourceNode | null = null;
  private activeGain: GainNode | null = null;

  // Real studio CC0 streaming music players (zero RAM bloat, seamless crossfade, instant WebAudio fallback if offline)
  private musicPlayers = new Map<AmbienceScene, HTMLAudioElement>();
  private failedMusicScenes = new Set<AmbienceScene>();
  private activeHtmlAudio: HTMLAudioElement | null = null;
  private activeHtmlScene: AmbienceScene | null = null;
  private fadeTimers = new Map<HTMLAudioElement, number>();
  private duckRestoreTimer: number | null = null;
  private musicToken = 0;

  // Dedicated compressed, warm stereo SFX bus + master volume gain nodes
  private sfxBusInput: GainNode | null = null;
  private sfxMasterGain: GainNode | null = null;
  private musicMasterGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private activeSfxVoices = 0;
  private readonly maxConcurrentSfx = 10;
  private lastCategoryTime = new Map<string, number>();
  private activeResultSrc: AudioBufferSourceNode | null = null;
  private activeResultGain: GainNode | null = null;

  // Optional real audio sample bank (loaded cleanly from public/sfx/manifest.json if provided)
  private sampleBank = new Map<BattleSfxCategory, AudioBuffer[]>();
  private sampleManifestRequested = false;

  private scene: AmbienceScene = 'menu';
  private envKey = '';
  private weather: WeatherType = 'acik';
  private inGame = false;
  private _muted = false;
  private _musicMuted = false;
  private _sfxMuted = false;
  private _musicVolume = 0.75; // 0..1 persisted user music volume
  private _sfxVolume = 0.85;   // 0..1 persisted user SFX volume
  private volumeListeners = new Set<() => void>();
  private currentPlayingKey: string | null = null;
  // Blended playlist per scene: 0 = Real CC0 MP3, 1..3 = Classic Anatolian Kopuz/Ney/Oud/Mehter tracks!
  // Menu alternates 0 (CC0 Epic) <-> 1 (Classic Anatolian Opening).
  private lastTrackSlotByScene: Record<AmbienceScene, number> = {
    menu: 0, // Always starts on 0 (Real CC0 MP3) on Main Menu so first tap unlocks instantly!
    map: 3,  // first play picks 0 (CC0 MP3), then rotates 1 -> 2 -> 3 -> 0
    oba: 3,
    city: 3,
    battle: 3,
  };

  public autoplayBlocked = false;
  private autoplayListeners = new Set<() => void>();

  private marchTimer: number | null = null;
  private marchStep = 0;
  private rotateTimer: number | null = null;
  private musicBus: BiquadFilterNode | null = null;

  public onAutoplayChange(cb: () => void): () => void {
    this.autoplayListeners.add(cb);
    return () => {
      this.autoplayListeners.delete(cb);
    };
  }

  private setAutoplayBlocked(blocked: boolean) {
    if (this.autoplayBlocked === blocked) return;
    this.autoplayBlocked = blocked;
    this.autoplayListeners.forEach((fn) => fn());
  }

  /** Explicitly unlocks & starts current scene music (called on any user gesture or menu audio button) */
  public unlockAndPlay() {
    if (this._muted) return;
    this.ensureContext();
    if (this.isMusicSilent) return;
    const htmlPlaying = !!(this.activeHtmlAudio && !this.activeHtmlAudio.paused);
    const procPlaying = !!this.activeSource;
    if (!htmlPlaying && !procPlaying) {
      this.startSceneTrack(this.scene, this.weather, false);
    }
  }

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(AUDIO_VOL_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { music?: number; sfx?: number };
          if (typeof parsed.music === 'number' && Number.isFinite(parsed.music)) {
            this._musicVolume = Math.max(0, Math.min(1, parsed.music));
          }
          if (typeof parsed.sfx === 'number' && Number.isFinite(parsed.sfx)) {
            this._sfxVolume = Math.max(0, Math.min(1, parsed.sfx));
          }
        }
      } catch {
        // ignore storage errors
      }
      const unlock = () => this.unlockAndPlay();
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('click', unlock, { passive: true });
      window.addEventListener('touchstart', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }
  }

  public onVolumeChange(cb: () => void): () => void {
    this.volumeListeners.add(cb);
    return () => {
      this.volumeListeners.delete(cb);
    };
  }

  private persistVolumes() {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        AUDIO_VOL_STORAGE_KEY,
        JSON.stringify({ music: this._musicVolume, sfx: this._sfxVolume })
      );
    } catch {
      // ignore storage errors
    }
  }

  public get musicVolume() {
    return this._musicVolume;
  }

  public setMusicVolume(val: number) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(val) ? val : 0.75));
    if (Math.abs(clamped - this._musicVolume) < 0.001) return;
    this._musicVolume = clamped;
    this.persistVolumes();

    // Update WebAudio music master bus immediately (procedural tracks + looping result themes)
    if (this.ctx && this.musicMasterGain) {
      const now = this.ctx.currentTime;
      this.musicMasterGain.gain.cancelScheduledValues(now);
      this.musicMasterGain.gain.setTargetAtTime(clamped, now, 0.025);
    }

    // Clear any pending duck restore timer so user volume drags never snap back!
    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }

    // Update active HTMLAudioElement immediately
    if (this.activeHtmlAudio && this.activeHtmlScene && !this.isMusicSilent) {
      const existingFade = this.fadeTimers.get(this.activeHtmlAudio);
      if (existingFade !== undefined) {
        window.clearInterval(existingFade);
        this.fadeTimers.delete(this.activeHtmlAudio);
      }
      const baseVol = SCENE_MUSIC_VOL[this.activeHtmlScene] ?? 0.22;
      this.activeHtmlAudio.volume = Math.max(0, Math.min(1, baseVol * clamped));
    }

    if (clamped <= 0.001) {
      this.stopMusic(0.15);
    } else if (!this.isMusicSilent) {
      const htmlPlaying = !!(this.activeHtmlAudio && !this.activeHtmlAudio.paused);
      const procPlaying = !!this.activeSource;
      if (!htmlPlaying && !procPlaying) {
        this.startSceneTrack(this.scene, this.weather, false);
      }
    }

    this.volumeListeners.forEach((fn) => fn());
  }

  public get sfxVolume() {
    return this._sfxVolume;
  }

  public setSfxVolume(val: number) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(val) ? val : 0.85));
    if (Math.abs(clamped - this._sfxVolume) < 0.001) return;
    this._sfxVolume = clamped;
    this.persistVolumes();

    if (this.ctx && this.sfxMasterGain) {
      const now = this.ctx.currentTime;
      this.sfxMasterGain.gain.cancelScheduledValues(now);
      this.sfxMasterGain.gain.setTargetAtTime(clamped, now, 0.02);
    }
    this.volumeListeners.forEach((fn) => fn());
  }

  public get muted() {
    return this._muted;
  }

  public set muted(val: boolean) {
    if (this._muted === val) return;
    this._muted = val;
    if (val) {
      this.stopMusic(0.2);
      this.stopResultFanfare(0.2);
      this.stopMarchLoop();
    } else {
      this.ensureContext();
      if (!this._musicMuted && this._musicVolume > 0.001) {
        this.startSceneTrack(this.scene, this.weather, false);
      }
    }
  }

  public get musicMuted() {
    return this._musicMuted;
  }

  public set musicMuted(val: boolean) {
    if (this._musicMuted === val) return;
    this._musicMuted = val;
    if (val || this._muted) {
      this.stopMusic(0.25);
      this.stopResultFanfare(0.2);
    } else if (this._musicVolume > 0.001) {
      this.ensureContext();
      this.startSceneTrack(this.scene, this.weather, false);
    }
  }

  public get sfxMuted() {
    return this._sfxMuted;
  }

  public set sfxMuted(val: boolean) {
    if (this._sfxMuted === val) return;
    this._sfxMuted = val;
    if (val) {
      this.stopMarchLoop();
    }
  }

  private get isMusicSilent(): boolean {
    return this._muted || this._musicMuted || this._musicVolume <= 0.001;
  }

  private get isSfxSilent(): boolean {
    return this._muted || this._sfxMuted || this._sfxVolume <= 0.001;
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
    if (!this.sampleManifestRequested) {
      this.sampleManifestRequested = true;
      this.loadBattleSampleManifest(this.ctx);
    }
    return this.ctx;
  }

  /** Optional real-sample loader: drops any mp3/ogg/wav files listed in public/sfx/manifest.json into memory */
  private async loadBattleSampleManifest(ctx: AudioContext) {
    try {
      const res = await fetch('./sfx/manifest.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const data = (await res.json()) as { samples?: Partial<Record<BattleSfxCategory, string[]>> };
      if (!data?.samples) return;
      const entries = Object.entries(data.samples) as Array<[BattleSfxCategory, string[]]>;
      for (const [cat, urls] of entries) {
        if (!Array.isArray(urls) || urls.length === 0) continue;
        const decoded: AudioBuffer[] = [];
        for (const url of urls) {
          try {
            const sRes = await fetch(url);
            if (!sRes.ok) continue;
            const arr = await sRes.arrayBuffer();
            const buf = await ctx.decodeAudioData(arr);
            decoded.push(buf);
          } catch {
            // Skip invalid/unavailable sample and fall back seamlessly
          }
        }
        if (decoded.length > 0) {
          this.sampleBank.set(cat, decoded);
        }
      }
    } catch {
      // No external manifest or offline: acoustic DSP fallback handles all SFX
    }
  }

  private getSfxMaster(ctx: AudioContext): GainNode {
    if (this.sfxMasterGain) return this.sfxMasterGain;
    const master = ctx.createGain();
    master.gain.value = this._sfxVolume;
    master.connect(ctx.destination);
    this.sfxMasterGain = master;
    return master;
  }

  private getSfxBus(ctx: AudioContext): AudioNode {
    if (this.sfxBusInput) return this.sfxBusInput;
    const input = ctx.createGain();
    input.gain.value = 0.92;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;

    const airLp = ctx.createBiquadFilter();
    airLp.type = 'lowpass';
    airLp.frequency.value = 11200;
    airLp.Q.value = 0.6;

    input.connect(comp);
    comp.connect(airLp);
    airLp.connect(this.getSfxMaster(ctx));
    this.sfxBusInput = input;
    return input;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ctx.sampleRate) {
      return this.noiseBuf;
    }
    const len = Math.floor(ctx.sampleRate * 1.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  private createPannedOutput(ctx: AudioContext, pan: number, gainValue = 1.0): GainNode {
    const g = ctx.createGain();
    g.gain.value = gainValue;
    const clampedPan = Math.max(-0.72, Math.min(0.72, pan));
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clampedPan;
      g.connect(panner);
      panner.connect(this.getSfxBus(ctx));
    } else {
      g.connect(this.getSfxBus(ctx));
    }
    return g;
  }

  /** Polyphony + per-category cooldown gate so combat audio stays spacious & never fatigues ears */
  private claimSfxVoice(category: string, minGapMs: number, holdMs: number, priority = false): boolean {
    if (this.isSfxSilent) return false;
    const now = performance.now();
    const prev = this.lastCategoryTime.get(category) || 0;
    if (now - prev < minGapMs) return false;
    const cap = priority ? this.maxConcurrentSfx + 2 : this.maxConcurrentSfx;
    if (this.activeSfxVoices >= cap) return false;
    this.lastCategoryTime.set(category, now);
    this.activeSfxVoices += 1;
    window.setTimeout(() => {
      this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
    }, holdMs);
    return true;
  }

  /** Plays a real decoded audio sample if available in public/sfx/manifest.json */
  private tryPlaySample(
    category: BattleSfxCategory,
    volume: number,
    pan = 0,
    rateMin = 0.92,
    rateMax = 1.08
  ): boolean {
    if (this.isSfxSilent) return false;
    const list = this.sampleBank.get(category);
    if (!list || list.length === 0) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;
    const buf = list[Math.floor(Math.random() * list.length)];
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rateMin + Math.random() * (rateMax - rateMin);
    const out = this.createPannedOutput(ctx, pan, volume);
    src.connect(out);
    src.start();
    return true;
  }

  /** Plays a smooth fade-in/fade-out slice from a multi-hit or longer studio CC0 sample */
  private tryPlaySampleSlice(
    category: BattleSfxCategory,
    offsetSec: number,
    durSec: number,
    volume: number,
    pan = 0,
    rateMin = 0.94,
    rateMax = 1.06,
    fadeSec = 0.06,
    trackAsResult = false
  ): boolean {
    if (this.isSfxSilent) return false;
    const list = this.sampleBank.get(category);
    if (!list || list.length === 0) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const buf = list[Math.floor(Math.random() * list.length)];
    const safeOffset = Math.max(0, Math.min(Math.max(0, buf.duration - 0.15), offsetSec));
    const safeDur = Math.max(0.12, Math.min(buf.duration - safeOffset, durSec));

    if (trackAsResult) {
      this.stopResultFanfare(0.12);
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const rate = rateMin + Math.random() * (rateMax - rateMin);
    src.playbackRate.value = rate;

    const env = ctx.createGain();
    const now = ctx.currentTime;
    const realDur = safeDur / Math.max(0.5, rate);
    const fadeIn = Math.min(fadeSec, realDur * 0.25);
    const fadeOut = Math.min(Math.max(fadeSec, 0.08), realDur * 0.35);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + fadeIn);
    env.gain.setValueAtTime(volume, Math.max(now + fadeIn, now + realDur - fadeOut));
    env.gain.linearRampToValueAtTime(0.0001, now + realDur);

    const out = this.createPannedOutput(ctx, pan, 1.0);
    src.connect(env);
    env.connect(out);
    src.start(now, safeOffset, safeDur);

    if (trackAsResult) {
      this.activeResultSrc = src;
      this.activeResultGain = env;
      src.onended = () => {
        if (this.activeResultSrc === src) {
          this.activeResultSrc = null;
          this.activeResultGain = null;
        }
      };
    }
    return true;
  }

  /** Plays a looping full Victory or Defeat theme until BattleResultModal closes (stopResultFanfare) */
  private tryPlayLoopingResultTheme(
    category: 'victory' | 'defeat',
    volume: number,
    rate = 1.0
  ): boolean {
    if (this.isMusicSilent) return false;
    const list = this.sampleBank.get(category);
    if (!list || list.length === 0) return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    this.stopResultFanfare(0.12);

    const buf = list[0];
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = rate;

    const env = ctx.createGain();
    const now = ctx.currentTime;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.14);

    // Route through Music Master Bus so Victory/Defeat themes stay loudness-balanced & obey Music Volume slider
    src.connect(env);
    env.connect(this.getMusicBus(ctx));
    src.start(now);

    this.activeResultSrc = src;
    this.activeResultGain = env;
    return true;
  }

  /** Cleanly fades out any playing Victory/Defeat fanfare when the Battle Result modal closes */
  public stopResultFanfare(fadeSec = 0.3) {
    if (!this.activeResultSrc || !this.activeResultGain) return;
    const src = this.activeResultSrc;
    const gain = this.activeResultGain;
    this.activeResultSrc = null;
    this.activeResultGain = null;
    try {
      if (this.ctx) {
        const now = this.ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
        gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      }
      window.setTimeout(() => {
        try {
          src.stop();
        } catch {
          // ignore
        }
      }, Math.round(fadeSec * 1000) + 40);
    } catch {
      // ignore
    }
  }

  /** Full-sample-rate filtered noise foley burst with stereo panning through SFX compressor bus */
  private battleNoiseBurst(
    ctx: AudioContext,
    out: AudioNode,
    delaySec: number,
    durSec: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    volume: number,
    endFreq?: number,
    attackSec = 0.003
  ) {
    const now = ctx.currentTime + delaySec;
    const noise = this.getNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const maxOffset = Math.max(0.01, noise.duration - durSec - 0.05);
    const offset = Math.random() * maxOffset;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freq), now);
    filter.Q.setValueAtTime(q, now);
    if (endFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durSec);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(attackSec, durSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    src.start(now, offset, durSec + 0.02);
  }

  /** Full-sample-rate short damped metallic/wooden bar partials routed through stereo SFX bus */
  private battleBarPartials(
    ctx: AudioContext,
    out: AudioNode,
    delaySec: number,
    partials: Array<[number, number, number]>, // [freqHz, amp, decaySec]
    volume: number
  ) {
    const now = ctx.currentTime + delaySec;
    for (const [freq, amp, decaySec] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      const g = ctx.createGain();
      const peak = Math.max(0.0002, amp * volume);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, now + decaySec);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + decaySec + 0.015);
    }
  }

  private makeKey(scene: AmbienceScene, variant: 0 | 1 | 2, weather: WeatherType): string {
    const wTag =
      scene === 'map'
        ? weather === 'yagmur'
          ? 'rain'
          : weather === 'kar' || weather === 'tipi'
            ? 'snow'
            : 'clear'
        : 'any';
    return `${scene}|${variant}|${wTag}`;
  }

  private getLoopBuffer(
    ctx: AudioContext,
    scene: AmbienceScene,
    variant: 0 | 1 | 2,
    weather: WeatherType
  ): AudioBuffer {
    const key = this.makeKey(scene, variant, weather);
    const cached = this.loopCache.get(key);
    if (cached) return cached;
    const pcm = renderSceneVariant(scene, variant, weather);
    // True RMS loudness normalization across all 12 Anatolian loops so quiet Ney and busy Mehter tracks
    // sit at the exact same comfortable perceived loudness as the studio CC0 MP3 tracks!
    let sumSq = 0;
    for (let i = 0; i < pcm.length; i++) sumSq += pcm[i] * pcm[i];
    const rms = Math.sqrt(sumSq / Math.max(1, pcm.length));
    if (rms > 0.004) {
      const targetRms = 0.135;
      const gain = Math.max(0.55, Math.min(2.15, targetRms / rms));
      let peak = 0;
      for (let i = 0; i < pcm.length; i++) {
        pcm[i] *= gain;
        const a = Math.abs(pcm[i]);
        if (a > peak) peak = a;
      }
      if (peak > 0.8) {
        const cap = 0.8 / peak;
        for (let i = 0; i < pcm.length; i++) pcm[i] *= cap;
      }
    }
    const audioBuf = ctx.createBuffer(1, pcm.length, SR);
    audioBuf.getChannelData(0).set(pcm);
    this.loopCache.set(key, audioBuf);
    return audioBuf;
  }

  public syncAmbience(
    weather: WeatherType,
    inGame: boolean,
    scene: AmbienceScene = 'map',
    environmentKey?: string
  ) {
    const nextScene: AmbienceScene = inGame ? scene : 'menu';
    const nextEnvKey = environmentKey || nextScene;
    const envChanged = nextEnvKey !== this.envKey || nextScene !== this.scene || inGame !== this.inGame;
    const weatherChangedOnMap =
      nextScene === 'map' &&
      ((weather === 'yagmur') !== (this.weather === 'yagmur') ||
        (weather === 'kar' || weather === 'tipi') !== (this.weather === 'kar' || this.weather === 'tipi'));

    this.inGame = inGame;
    this.scene = nextScene;
    this.envKey = nextEnvKey;
    this.weather = weather;

    if (this.isMusicSilent) {
      this.stopMusic(0.3);
      return;
    }

    const htmlPlaying = !!(this.activeHtmlAudio && !this.activeHtmlAudio.paused);
    const procPlaying = !!this.activeSource;
    if (!envChanged && !weatherChangedOnMap && (htmlPlaying || procPlaying)) {
      return;
    }
    this.startSceneTrack(nextScene, weather, envChanged);
  }

  private getMusicBus(ctx: AudioContext): AudioNode {
    if (this.musicBus) return this.musicBus;
    // Gentle analog warmth low-pass + live user-controlled music master gain
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 6400;
    lp.Q.value = 0.55;

    const master = ctx.createGain();
    master.gain.value = this._musicVolume;

    lp.connect(master);
    master.connect(ctx.destination);
    this.musicBus = lp;
    this.musicMasterGain = master;
    return lp;
  }

  private getProceduralTargetVol(scene: AmbienceScene): number {
    return scene === 'battle' ? 0.23 : 0.22;
  }

  private clearRotateTimer() {
    if (this.rotateTimer !== null) {
      window.clearTimeout(this.rotateTimer);
      this.rotateTimer = null;
    }
  }

  private fadeHtmlAudio(el: HTMLAudioElement, targetVol: number, durationMs: number, pauseOnEnd = false) {
    const existing = this.fadeTimers.get(el);
    if (existing !== undefined) {
      window.clearInterval(existing);
      this.fadeTimers.delete(el);
    }
    const startVol = el.volume;
    const steps = Math.max(4, Math.round(durationMs / 35));
    let cur = 0;
    const timer = window.setInterval(() => {
      cur += 1;
      const ratio = Math.min(1, cur / steps);
      el.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * ratio));
      if (ratio >= 1) {
        window.clearInterval(timer);
        this.fadeTimers.delete(el);
        if (pauseOnEnd && targetVol <= 0.002) {
          try {
            el.pause();
          } catch {
            // ignore
          }
        }
      }
    }, 35);
    this.fadeTimers.set(el, timer);
  }

  /** Smoothly fades out active scene music (e.g. before Battle Result fanfare so audio never clashes!) */
  public fadeOutMusic(fadeSec = 0.5) {
    this.stopMusic(fadeSec);
  }

  private stopMusic(fadeSec = 0.3, exceptHtmlEl?: HTMLAudioElement) {
    this.musicToken += 1;
    this.clearRotateTimer();
    this.currentPlayingKey = null;

    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }

    // Stop/fade EVERY HTMLAudioElement in the pool so two tracks can NEVER overlap!
    this.musicPlayers.forEach((el) => {
      if (el === exceptHtmlEl) return;
      const existingFade = this.fadeTimers.get(el);
      if (existingFade !== undefined) {
        window.clearInterval(existingFade);
        this.fadeTimers.delete(el);
      }
      if (!el.paused) {
        if (fadeSec <= 0.12) {
          el.volume = 0;
          try {
            el.pause();
          } catch {
            // ignore
          }
        } else {
          this.fadeHtmlAudio(el, 0, Math.round(fadeSec * 1000), true);
        }
      }
    });

    if (!exceptHtmlEl) {
      this.activeHtmlAudio = null;
      this.activeHtmlScene = null;
    }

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
      }, Math.round(fadeSec * 1000) + 50);
    } catch {
      // ignore
    }
  }

  private startProceduralTrack(scene: AmbienceScene, weather: WeatherType, variant: 0 | 1 | 2) {
    if (this.isMusicSilent) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const key = this.makeKey(scene, variant, weather);
    if (this.currentPlayingKey === key && this.activeSource) return;

    this.stopMusic(0.35);
    const token = this.musicToken;
    this.currentPlayingKey = key;

    const buf = this.getLoopBuffer(ctx, scene, variant, weather);
    if (token !== this.musicToken || this.isMusicSilent) return;

    const launchSource = () => {
      if (token !== this.musicToken || this.isMusicSilent) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const gain = ctx.createGain();
      const targetVol = this.getProceduralTargetVol(scene);
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(targetVol, now + 0.85);

      src.connect(gain);
      gain.connect(this.getMusicBus(ctx));
      src.start(now);

      this.activeSource = src;
      this.activeGain = gain;
      this.setAutoplayBlocked(false);

      // Smoothly rotate to the next blended track (CC0 MP3 + classic Anatolian) after ~36s
      this.clearRotateTimer();
      this.rotateTimer = window.setTimeout(() => {
        if (token === this.musicToken && !this.isMusicSilent && this.scene === scene) {
          this.startSceneTrack(scene, this.weather, true);
        }
      }, 36000);
    };

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            launchSource();
          } else {
            this.setAutoplayBlocked(true);
          }
        })
        .catch(() => {
          this.setAutoplayBlocked(true);
        });
    } else {
      launchSource();
    }
  }

  private startSceneTrack(scene: AmbienceScene, weather: WeatherType, advanceTrack: boolean) {
    if (this.isMusicSilent || typeof window === 'undefined') return;
    this.ensureContext();

    // Blended playlist per scene:
    //   menu:   0 = Real CC0 MP3 ("A Legend Will Rise"), 1 = Classic Anatolian Kopuz & Ney Opening
    //   others: 0 = Real CC0 MP3, 1..3 = Classic Anatolian Kopuz/Ney/Oud/Mehter variants!
    const poolSize = scene === 'menu' ? 2 : 4;
    const prevSlot = this.lastTrackSlotByScene[scene] ?? 0;
    let nextSlot = advanceTrack ? (prevSlot + 1) % poolSize : prevSlot;
    // First-ever menu play always picks Slot 0 (real CC0 MP3) for instant gesture playback!
    if (scene === 'menu' && !advanceTrack && !this.failedMusicScenes.has('menu')) {
      nextSlot = 0;
    }
    if (nextSlot === 0 && this.failedMusicScenes.has(scene)) {
      nextSlot = 1;
    }
    this.lastTrackSlotByScene[scene] = nextSlot;

    // Slot 0 => Real studio CC0 MP3 track
    if (nextSlot === 0 && typeof Audio !== 'undefined' && !this.failedMusicScenes.has(scene)) {
      let el = this.musicPlayers.get(scene);
      if (!el) {
        el = new Audio(SCENE_MUSIC_URLS[scene]);
        el.loop = true;
        el.preload = 'auto';
        this.musicPlayers.set(scene, el);
      }

      this.stopMusic(0.35, el);
      const token = this.musicToken;

      el.onerror = () => {
        this.failedMusicScenes.add(scene);
        if (token !== this.musicToken) return;
        if (this.activeHtmlAudio === el) {
          this.activeHtmlAudio = null;
          this.activeHtmlScene = null;
        }
        if (!this.isMusicSilent && this.scene === scene) {
          this.startProceduralTrack(scene, this.weather, 0);
        }
      };

      try {
        el.currentTime = 0;
      } catch {
        // ignore if metadata not loaded yet
      }
      el.volume = 0.001;
      const targetVol = (SCENE_MUSIC_VOL[scene] ?? 0.22) * this._musicVolume;
      this.activeHtmlAudio = el;
      this.activeHtmlScene = scene;

      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (token !== this.musicToken || this.isMusicSilent) {
              try {
                el!.pause();
              } catch {
                // ignore
              }
              return;
            }
            this.setAutoplayBlocked(false);
            this.fadeHtmlAudio(el!, targetVol, 750, false);
          })
          .catch(() => {
            // Browser blocked autoplay prior to first user interaction — flag clearly so first tap unlocks Slot 0!
            if (token === this.musicToken && this.activeHtmlAudio === el) {
              this.activeHtmlAudio = null;
              this.activeHtmlScene = null;
              this.lastTrackSlotByScene[scene] = scene === 'menu' ? 0 : prevSlot;
              this.setAutoplayBlocked(true);
            }
          });
      } else {
        this.setAutoplayBlocked(false);
        this.fadeHtmlAudio(el, targetVol, 750, false);
      }
      return;
    }

    // Slots 1..3 => Classic Anatolian Kopuz / Ney / Oud / Kanun / Mehter WebAudio soundtrack!
    const classicVariant = (scene === 'menu' ? 0 : (nextSlot - 1) % 3) as 0 | 1 | 2;
    this.startProceduralTrack(scene, weather, classicVariant);
  }

  private playSnippet(pcm: Float32Array, volume = 0.5) {
    if (this.isSfxSilent) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Soft peak limiter so rich layered SFX never clip
    let peak = 0;
    for (let i = 0; i < pcm.length; i++) {
      const a = Math.abs(pcm[i]);
      if (a > peak) peak = a;
    }
    if (peak > 0.92) {
      const s = 0.92 / peak;
      for (let i = 0; i < pcm.length; i++) pcm[i] *= s;
    }
    const buf = ctx.createBuffer(1, pcm.length, SR);
    buf.getChannelData(0).set(pcm);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(this.getSfxMaster(ctx));
    src.start();
  }

  private duckMusic(holdSec = 2.0, duckRatio = 0.28) {
    if (this.isMusicSilent) return;

    if (this.activeHtmlAudio && this.activeHtmlScene) {
      const el = this.activeHtmlAudio;
      const sceneKey = this.activeHtmlScene;
      const baseVol = (SCENE_MUSIC_VOL[sceneKey] ?? 0.22) * this._musicVolume;
      this.fadeHtmlAudio(el, baseVol * duckRatio, 160, false);
      if (this.duckRestoreTimer !== null) {
        window.clearTimeout(this.duckRestoreTimer);
      }
      this.duckRestoreTimer = window.setTimeout(() => {
        this.duckRestoreTimer = null;
        if (this.activeHtmlAudio === el && !this.isMusicSilent) {
          const curVol = (SCENE_MUSIC_VOL[sceneKey] ?? 0.22) * this._musicVolume;
          this.fadeHtmlAudio(el, curVol, 850, false);
        }
      }, Math.round(holdSec * 1000));
    }

    if (!this.ctx || !this.activeGain) return;
    try {
      const now = this.ctx.currentTime;
      const baseVol = this.getProceduralTargetVol(this.scene);
      this.activeGain.gain.cancelScheduledValues(now);
      this.activeGain.gain.setValueAtTime(Math.max(0.01, this.activeGain.gain.value), now);
      this.activeGain.gain.linearRampToValueAtTime(baseVol * duckRatio, now + 0.14);
      this.activeGain.gain.setValueAtTime(baseVol * duckRatio, now + holdSec);
      this.activeGain.gain.linearRampToValueAtTime(baseVol, now + holdSec + 0.9);
    } catch {
      // ignore
    }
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

  private foleyImpulse(
    delaySec: number,
    durSec: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    volume: number,
    endFreq?: number
  ) {
    if (this.isSfxSilent) return;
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
    gain.connect(this.getSfxMaster(ctx));

    src.start(now);
    src.stop(now + durSec + 0.02);
  }

  playFootstep(surface: 'stone' | 'dirt', leftFoot: boolean) {
    if (this.isSfxSilent) return;
    const jitter = 0.9 + Math.random() * 0.2;
    const sideShift = leftFoot ? 1.0 : 0.92;

    if (surface === 'stone') {
      this.foleyImpulse(0, 0.026, 'bandpass', 580 * jitter * sideShift, 1.4, 0.16, 260);
      this.foleyImpulse(0, 0.016, 'bandpass', 1850 * jitter, 1.8, 0.075, 900);
      this.foleyImpulse(0, 0.032, 'lowpass', 190 * sideShift, 0.8, 0.12);
      this.foleyImpulse(0.032, 0.024, 'bandpass', 390 * jitter, 1.2, 0.075, 200);
    } else {
      this.foleyImpulse(0, 0.042, 'lowpass', 155 * sideShift, 0.9, 0.18, 85);
      this.foleyImpulse(0.008, 0.052, 'bandpass', 1150 * jitter, 1.1, 0.068, 620);
      this.foleyImpulse(0.024, 0.04, 'bandpass', 2100 * jitter, 1.5, 0.042, 1100);
    }
  }

  startMarchLoop() {
    if (this.isSfxSilent || this.marchTimer !== null) return;
    this.marchStep = 0;

    const triggerHoof = () => {
      if (this.isSfxSilent) {
        this.stopMarchLoop();
        return;
      }
      const beat = this.marchStep % 4;
      this.marchStep++;
      if (beat === 3) return;

      const jitter = 0.88 + Math.random() * 0.24;
      const weight = beat === 0 ? 1.0 : beat === 1 ? 0.82 : 0.9;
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

  /** Soft, refined parchment-glide & warm wooden tap for tab transitions (never harsh) */
  playTabSwitch() {
    if (this._muted) return;
    const dur = 0.115;
    const len = Math.floor(dur * SR);
    const pcm = new Float32Array(len);
    let lp1 = 0;
    let lp2 = 0;
    let ph1 = 0;
    let ph2 = 0;
    for (let n = 0; n < len; n++) {
      const t = n / SR;
      // Soft band-shaped parchment rustle
      const white = Math.random() * 2 - 1;
      lp1 += 0.24 * (white - lp1);
      lp2 += 0.07 * (lp1 - lp2);
      const rustle = (lp1 - lp2) * Math.sin(Math.min(1, t / dur) * Math.PI) * Math.exp(-t * 14) * 0.42;
      // Warm gentle wooden/kopuz micro-tap at start
      const f1 = 360 + 90 * Math.exp(-t * 48);
      const f2 = 690 + 110 * Math.exp(-t * 60);
      ph1 += (2 * Math.PI * f1) / SR;
      ph2 += (2 * Math.PI * f2) / SR;
      const tapEnv = (n < 18 ? n / 18 : 1) * Math.exp(-t * 46);
      const tap = (Math.sin(ph1) * 0.72 + Math.sin(ph2) * 0.28) * tapEnv * 0.26;
      pcm[n] = rustle + tap;
    }
    this.playSnippet(pcm, 0.28);
  }

  playSave() {
    const pcm = new Float32Array(Math.floor(0.55 * SR));
    addPluck(pcm, 0, 146.83, 0.5, 0.35, 0.45, 0.995);
    addPluck(pcm, 0.045, 220.0, 0.48, 0.3, 0.45, 0.995);
    this.playSnippet(pcm, 0.38);
  }

  playGate() {
    if (this.tryPlaySample('gate', 0.34, 0, 0.94, 1.05)) return;
    const pcm = new Float32Array(Math.floor(0.26 * SR));
    addFrameDrum(pcm, 0, 'dum', 0.48);
    this.playSnippet(pcm, 0.48);
  }

  playEquip() {
    if (this.tryPlaySample('equip', 0.34, 0, 0.94, 1.06)) return;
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

  /** Crisp, rewarding recruitment confirmation sound (war drum thump + rising kopuz/steel ready chime) */
  playRecruit(fromOwnOba = false) {
    if (this._muted) return;
    const pcm = new Float32Array(Math.floor(0.75 * SR));
    addFrameDrum(pcm, 0.0, 'dum', 0.46);
    addFrameDrum(pcm, 0.14, 'tek', 0.24);
    addPluck(pcm, 0.03, 196.0, 0.55, 0.34, 0.55, 0.9955);
    addPluck(pcm, 0.13, 293.66, 0.55, 0.38, 0.58, 0.996);
    if (fromOwnOba) {
      addPluck(pcm, 0.24, 392.0, 0.5, 0.38, 0.62, 0.996);
      addFrameDrum(pcm, 0.24, 'kos', 0.34);
    }
    this.playSnippet(pcm, 0.52);
  }

  /** Fast, uplifting promotion chime for instant in-tab soldier rank-up */
  playPromote() {
    if (this._muted) return;
    const pcm = new Float32Array(Math.floor(0.65 * SR));
    addFrameDrum(pcm, 0.0, 'dum', 0.38);
    addPluck(pcm, 0.02, 220.0, 0.45, 0.34, 0.58, 0.9955);
    addPluck(pcm, 0.11, 293.66, 0.45, 0.36, 0.62, 0.996);
    addPluck(pcm, 0.2, 440.0, 0.45, 0.4, 0.66, 0.9965);
    addMehterZil(pcm, 0.2, 0.35, 0.12);
    this.playSnippet(pcm, 0.5);
  }

  playCoin() {
    if (this.tryPlaySample('coin', 0.34, 0, 0.95, 1.08)) return;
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

  /** Realistic forged-steel sword clashes (prominent Still North Media real blade-on-blade + StarNinjas steel clangs!) */
  playSword(pan = 0) {
    if (!this.claimSfxVoice('sword', 68, 180)) return;
    // 55% real studio blade-on-blade forged steel clashes from Still North Media CC0 reel!
    if (Math.random() < 0.55) {
      const clashOffsets = [0.12, 0.82, 1.52, 2.32, 3.02, 3.82, 4.42, 5.12];
      const off = clashOffsets[Math.floor(Math.random() * clashOffsets.length)];
      if (this.tryPlaySampleSlice('steelReel', off, 0.56, 0.62, pan, 0.92, 1.1, 0.01)) return;
    }
    if (this.tryPlaySample('sword', 0.56, pan, 0.9, 1.12)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.createPannedOutput(ctx, pan, 0.85 + Math.random() * 0.2);
    const style = Math.floor(Math.random() * 4);
    const j = 0.88 + Math.random() * 0.24;

    if (style === 0) {
      // 1. Sharp steel-on-steel parry & short blade slide
      this.battleNoiseBurst(ctx, out, 0, 0.014, 'highpass', 3600 * j, 1.1, 0.36);
      this.battleNoiseBurst(ctx, out, 0.004, 0.085, 'bandpass', 4600 * j, 4.2, 0.22, 2200 * j);
      this.battleNoiseBurst(ctx, out, 0, 0.028, 'lowpass', 260 * j, 0.9, 0.18, 110);
      // Euler-Bernoulli inharmonic steel bar modes (1 : 2.756 : 5.404) — realistic blade ring, not a bell!
      const f0 = 1180 * j;
      this.battleBarPartials(
        ctx,
        out,
        0,
        [
          [f0, 0.22, 0.13],
          [f0 * 1.018, 0.14, 0.11], // second blade slight detune
          [f0 * 2.756, 0.26, 0.14],
          [f0 * 5.404, 0.14, 0.09],
        ],
        0.42
      );
    } else if (style === 1) {
      // 2. Heavy broadsword / armor plate impact
      this.battleNoiseBurst(ctx, out, 0, 0.055, 'lowpass', 240 * j, 1.0, 0.34, 85);
      this.battleNoiseBurst(ctx, out, 0.002, 0.048, 'bandpass', 1780 * j, 1.8, 0.28, 760 * j);
      this.battleNoiseBurst(ctx, out, 0.006, 0.032, 'highpass', 4200 * j, 1.0, 0.14);
      const f0 = 860 * j;
      this.battleBarPartials(
        ctx,
        out,
        0,
        [
          [f0, 0.24, 0.09],
          [f0 * 2.756, 0.22, 0.085],
          [f0 * 4.35, 0.12, 0.06],
        ],
        0.38
      );
    } else if (style === 2) {
      // 3. Fast cross-blade lock & double clink
      const f0 = 1320 * j;
      this.battleNoiseBurst(ctx, out, 0, 0.018, 'bandpass', 4100 * j, 2.5, 0.28, 2500 * j);
      this.battleBarPartials(
        ctx,
        out,
        0,
        [
          [f0, 0.18, 0.07],
          [f0 * 2.756, 0.2, 0.075],
        ],
        0.34
      );
      this.battleNoiseBurst(ctx, out, 0.062, 0.075, 'bandpass', 3600 * j, 3.6, 0.24, 1850 * j);
      this.battleBarPartials(
        ctx,
        out,
        0.062,
        [
          [f0 * 0.91, 0.2, 0.12],
          [f0 * 2.48, 0.22, 0.11],
        ],
        0.38
      );
    } else {
      // 4. Glancing slash across chainmail & leather
      this.battleNoiseBurst(ctx, out, 0, 0.072, 'bandpass', 5400 * j, 2.6, 0.2, 2400 * j);
      this.battleNoiseBurst(ctx, out, 0.008, 0.044, 'bandpass', 1250 * j, 1.5, 0.26, 520 * j);
      this.battleNoiseBurst(ctx, out, 0.012, 0.055, 'lowpass', 220 * j, 0.9, 0.24, 80);
      this.battleBarPartials(
        ctx,
        out,
        0.008,
        [
          [2680 * j, 0.12, 0.055],
          [4120 * j, 0.1, 0.045],
        ],
        0.3
      );
    }
  }

  /** Realistic wooden/rawhide shield impact + iron boss/rim clank (distinct & punchy for melee vs arrow) */
  playShieldBlock(pan = 0, fromArrow = false) {
    if (!this.claimSfxVoice('shield', 75, 175)) return;
    if (this.tryPlaySample('shield', fromArrow ? 0.48 : 0.62, pan, fromArrow ? 1.04 : 0.9, fromArrow ? 1.18 : 1.08)) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.createPannedOutput(ctx, pan, 0.9);
    const j = 0.88 + Math.random() * 0.24;

    if (fromArrow) {
      // Arrow embedding into wooden shield: crisp deep THOK + slight arrow shaft vibration
      this.battleNoiseBurst(ctx, out, 0, 0.052, 'lowpass', 220 * j, 1.2, 0.44, 72);
      this.battleNoiseBurst(ctx, out, 0, 0.026, 'bandpass', 880 * j, 1.8, 0.3, 380);
      this.battleBarPartials(
        ctx,
        out,
        0.004,
        [
          [245 * j, 0.24, 0.065],
          [490 * j, 0.12, 0.045],
        ],
        0.36
      );
      return;
    }

    // Hollow oak shield thud + leather/wood slap + iron boss ring
    this.battleNoiseBurst(ctx, out, 0, 0.082, 'lowpass', 175 * j, 1.15, 0.48, 56);
    this.battleNoiseBurst(ctx, out, 0.002, 0.055, 'bandpass', 285 * j, 3.2, 0.3, 180);
    this.battleNoiseBurst(ctx, out, 0.003, 0.036, 'bandpass', 840 * j, 1.5, 0.28, 360);
    // Occasional iron-rim glancing clank
    if (Math.random() < 0.65) {
      this.battleNoiseBurst(ctx, out, 0.006, 0.03, 'bandpass', 2450 * j, 4.0, 0.18, 1550);
      this.battleBarPartials(
        ctx,
        out,
        0.005,
        [
          [1120 * j, 0.16, 0.075],
          [2960 * j, 0.14, 0.06],
        ],
        0.34
      );
    }
  }

  /** Synchronized heavy oak-and-iron shield-wall lock slam (Kalkan Duvarı / Kalkan Keneti) */
  playShieldWall() {
    if (!this.claimSfxVoice('shieldWall', 260, 440, true)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Layer real studio oak/iron shield slams across left -> center -> right for unmistakable shield-wall locking!
    const hasRealShield = (this.sampleBank.get('shield')?.length || 0) > 0;
    const slams: Array<[number, number]> = [
      [0, -0.42],
      [62, -0.1],
      [125, 0.24],
      [188, 0.44],
    ];
    if (hasRealShield) {
      slams.forEach(([delayMs, p]) => {
        window.setTimeout(() => {
          if (!this.isSfxSilent) {
            this.tryPlaySample('shield', 0.58, p, 0.85, 1.02);
          }
        }, delayMs);
      });
    } else {
      slams.forEach(([delayMs, p], idx) => {
        const d = delayMs / 1000;
        const out = this.createPannedOutput(ctx, p, 0.82);
        const j = 0.9 + idx * 0.05;
        this.battleNoiseBurst(ctx, out, d, 0.085, 'lowpass', 165 * j, 1.1, 0.42, 52);
        this.battleNoiseBurst(ctx, out, d + 0.003, 0.048, 'bandpass', 320 * j, 2.8, 0.26, 170);
        this.battleNoiseBurst(ctx, out, d + 0.005, 0.032, 'bandpass', 1850 * j, 3.2, 0.16, 980);
      });
    }
    const pcm = new Float32Array(Math.floor(0.38 * SR));
    addFrameDrum(pcm, 0.0, 'kos', 0.48);
    addFrameDrum(pcm, 0.12, 'dum', 0.34);
    this.playSnippet(pcm, 0.42);
  }

  /** Authentic studio-recorded CC0 bowstring release + whistling feathered arrow flight (zero synth buzz!) */
  playBow(pan = 0) {
    if (!this.claimSfxVoice('bow', 110, 175)) return;
    if (this.tryPlaySample('bow', 0.54, pan, 0.94, 1.1)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.createPannedOutput(ctx, pan, 0.72);
    const j = 0.92 + Math.random() * 0.16;
    this.battleNoiseBurst(ctx, out, 0.004, 0.09, 'bandpass', 2300 * j, 1.9, 0.18, 880 * j, 0.012);
  }

  /** Realistic multi-arrow volley: sweeping stereo chorus of real CC0 bow releases & whistling arrows */
  playArrowVolley(pan = -0.15) {
    if (!this.claimSfxVoice('arrowVolley', 260, 560, true)) return;
    const hasRealBow = (this.sampleBank.get('bow')?.length || 0) > 0;
    const volleyCount = 6;
    for (let i = 0; i < volleyCount; i++) {
      const delayMs = Math.round(i * 58 + Math.random() * 20);
      const p = Math.max(-0.68, Math.min(0.68, pan + (i / (volleyCount - 1) - 0.5) * 1.1));
      window.setTimeout(() => {
        if (this.isSfxSilent) return;
        if (hasRealBow) {
          this.tryPlaySample('bow', 0.52, p, 0.9, 1.12);
        } else {
          const c = this.ensureContext();
          if (!c) return;
          const out = this.createPannedOutput(c, p, 0.65);
          this.battleNoiseBurst(c, out, 0.008, 0.11, 'bandpass', 2200, 1.9, 0.16, 860, 0.014);
        }
      }, delayMs);
    }
  }

  /** Authentic studio-recorded CC0 arrow impact thwacking into wood/shield/target */
  playArrowHit(pan = 0, material: 'wood' | 'armor' | 'flesh' = 'flesh') {
    if (!this.claimSfxVoice('arrowHit', 105, 150)) return;
    if (this.tryPlaySample('arrowHit', material === 'armor' ? 0.46 : 0.44, pan, 0.94, 1.14)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.createPannedOutput(ctx, pan, 0.82);
    const j = 0.9 + Math.random() * 0.2;

    if (material === 'wood') {
      this.battleNoiseBurst(ctx, out, 0, 0.048, 'lowpass', 210 * j, 1.1, 0.38, 75);
      this.battleNoiseBurst(ctx, out, 0, 0.026, 'bandpass', 780 * j, 1.9, 0.26, 320);
      this.battleBarPartials(ctx, out, 0.003, [[260 * j, 0.18, 0.055]], 0.34);
    } else if (material === 'armor') {
      this.battleNoiseBurst(ctx, out, 0, 0.02, 'highpass', 3000 * j, 1.3, 0.22);
      this.battleNoiseBurst(ctx, out, 0.004, 0.04, 'lowpass', 240 * j, 1.0, 0.24, 90);
      this.battleBarPartials(
        ctx,
        out,
        0,
        [
          [2640 * j, 0.14, 0.055],
          [4420 * j, 0.1, 0.042],
        ],
        0.32
      );
    } else {
      // Dry leather/body impact thwack
      this.battleNoiseBurst(ctx, out, 0, 0.042, 'lowpass', 225 * j, 1.0, 0.34, 78);
      this.battleNoiseBurst(ctx, out, 0.002, 0.028, 'bandpass', 920 * j, 1.4, 0.22, 340);
    }
  }

  /** Soft earthen 2-step horse walk / trot cadence when cavalry repositions or kites */
  playHorseWalk(pan = 0) {
    if (!this.claimSfxVoice('hoof', 720, 480)) return;
    if (this.tryPlaySample('horseWalk', 0.34, pan, 0.92, 1.08)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.createPannedOutput(ctx, pan, 0.65);

    [0, 0.25].forEach((d, idx) => {
      const j = 0.88 + Math.random() * 0.24;
      const w = idx === 0 ? 1.0 : 0.84;
      // Ground thump + hollow hoof tap + dry gravel dust
      this.battleNoiseBurst(ctx, out, d, 0.044, 'lowpass', 135 * j, 1.0, 0.26 * w, 62);
      this.battleNoiseBurst(ctx, out, d + 0.004, 0.028, 'bandpass', 520 * j, 1.7, 0.14 * w, 240);
      this.battleNoiseBurst(ctx, out, d + 0.012, 0.036, 'bandpass', 2100 * j, 1.1, 0.055 * w, 980);
    });
  }

  /** Grounded 3-beat cavalry gallop on earth + subtle leather saddle & bridle bit clink */
  playCavalryGallop(pan = 0, intensity = 1) {
    if (!this.claimSfxVoice('hoof', 680, 620)) return;
    if (this.tryPlaySample('horseGallop', 0.42 * Math.min(1.15, intensity), pan, 0.92, 1.08)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const vol = Math.min(0.95, 0.68 + intensity * 0.2);
    const out = this.createPannedOutput(ctx, pan, vol);

    // Authentic 3-beat gallop stride + suspension pause + 2nd stride
    const beats = [0, 0.082, 0.17, 0.355, 0.438, 0.525];
    beats.forEach((d, idx) => {
      const j = 0.85 + Math.random() * 0.3;
      const w = idx % 3 === 0 ? 1.0 : idx % 3 === 1 ? 0.78 : 0.9;
      this.battleNoiseBurst(ctx, out, d, 0.052, 'lowpass', 148 * j, 1.1, 0.3 * w, 58);
      this.battleNoiseBurst(ctx, out, d + 0.004, 0.032, 'bandpass', 560 * j, 1.6, 0.15 * w, 230);
      this.battleNoiseBurst(ctx, out, d + 0.01, 0.038, 'bandpass', 2250 * j, 1.2, 0.065 * w, 1050);
    });
    // Subtle iron bridle ring jingle + leather creak on stride peak
    if (Math.random() < 0.55) {
      this.battleBarPartials(ctx, out, 0.17, [[3450, 0.045, 0.04], [4890, 0.03, 0.035]], 0.45);
    }
  }

  /** Natural warhorse snort ("prrrff") or warm, muted distant equine whinny (no synth siren!) */
  playHorseWhinny(pan = 0, subtle = true) {
    if (!this.claimSfxVoice('whinny', 5200, 750)) return;
    if (this.tryPlaySample('horseWhinny', subtle ? 0.34 : 0.44, pan, 0.92, 1.08)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.createPannedOutput(ctx, pan, subtle ? 0.62 : 0.82);
    const now = ctx.currentTime;

    // 60%: Realistic warhorse nasal snort / nostril flutter (sounds extraordinarily organic!)
    if (Math.random() < 0.6) {
      const dur = 0.44;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);

      const bp1 = ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.setValueAtTime(390, now);
      bp1.frequency.exponentialRampToValueAtTime(220, now + dur);
      bp1.Q.value = 2.2;

      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.setValueAtTime(1080, now);
      bp2.frequency.exponentialRampToValueAtTime(620, now + dur);
      bp2.Q.value = 2.8;

      // Nostril lip-flutter amplitude modulation (~20 Hz)
      const flutter = ctx.createOscillator();
      flutter.frequency.setValueAtTime(21 + Math.random() * 4, now);
      const flutterDepth = ctx.createGain();
      flutterDepth.gain.value = 0.14;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.28, now + 0.045);
      env.gain.setValueAtTime(0.22, now + dur * 0.55);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      flutter.connect(flutterDepth);
      flutterDepth.connect(env.gain);

      src.connect(bp1);
      src.connect(bp2);
      bp1.connect(env);
      bp2.connect(env);
      env.connect(out);

      src.start(now, Math.random() * 0.4, dur + 0.04);
      flutter.start(now);
      flutter.stop(now + dur + 0.04);
      return;
    }

    // 40%: Soft, distant formant-filtered equine whinny + exhale
    const dur = 0.64;
    const j = 0.92 + Math.random() * 0.16;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520 * j, now);
    osc.frequency.exponentialRampToValueAtTime(640 * j, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(270 * j, now + dur);

    // Subtle organic whinny warble on oscillator pitch
    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(21, now);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(28, now);
    lfoGain.gain.exponentialRampToValueAtTime(8, now + dur);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    // Nasal equine formant filters + distance air rolloff
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(620, now);
    f1.Q.value = 3.5;

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(1480, now);
    f2.Q.value = 4.2;

    const airLp = ctx.createBiquadFilter();
    airLp.type = 'lowpass';
    airLp.frequency.setValueAtTime(2100, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.18, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(airLp);
    f2.connect(airLp);
    airLp.connect(env);
    env.connect(out);

    osc.start(now);
    osc.stop(now + dur + 0.03);
    lfo.start(now);
    lfo.stop(now + dur + 0.03);

    // Natural breathy snort tail
    this.battleNoiseBurst(ctx, out, 0.42, 0.16, 'bandpass', 580, 1.8, 0.14, 240, 0.02);
  }

  /** Internal helper: runs a real broadband glottal + breath excitation through 3 parallel vocal-tract formants */
  private triggerFormantVoice(
    ctx: AudioContext,
    out: AudioNode,
    delaySec: number,
    durSec: number,
    startPitchHz: number,
    endPitchHz: number,
    formants: [number, number, number],
    volume: number,
    breathRatio = 0.42
  ) {
    const now = ctx.currentTime + delaySec;

    // 1. Rich glottal pulse source (sawtooth filtered warm)
    const glottal = ctx.createOscillator();
    glottal.type = 'sawtooth';
    glottal.frequency.setValueAtTime(startPitchHz, now);
    glottal.frequency.exponentialRampToValueAtTime(Math.max(65, endPitchHz), now + durSec);

    // Subtle vocal cord vibrato/roughness
    const rough = ctx.createOscillator();
    rough.frequency.setValueAtTime(17 + Math.random() * 8, now);
    const roughAmt = ctx.createGain();
    roughAmt.gain.value = startPitchHz * 0.028;
    rough.connect(roughAmt);
    roughAmt.connect(glottal.frequency);

    const glottalGain = ctx.createGain();
    glottalGain.gain.value = 1 - breathRatio * 0.5;
    glottal.connect(glottalGain);

    // 2. Turbulent breath/aspiration noise
    const breath = ctx.createBufferSource();
    breath.buffer = this.getNoiseBuffer(ctx);
    const breathGain = ctx.createGain();
    breathGain.gain.value = breathRatio;
    breath.connect(breathGain);

    // Mix excitation into 3 parallel vocal-tract bandpass formants (F1, F2, F3)
    const excite = ctx.createGain();
    glottalGain.connect(excite);
    breathGain.connect(excite);

    const formantSum = ctx.createGain();
    const qs = [4.5, 6.2, 8.0];
    const gains = [0.62, 0.36, 0.18];
    formants.forEach((fHz, idx) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(fHz, now);
      bp.frequency.exponentialRampToValueAtTime(fHz * 0.86, now + durSec);
      bp.Q.value = qs[idx];
      const fg = ctx.createGain();
      fg.gain.value = gains[idx];
      excite.connect(bp);
      bp.connect(fg);
      fg.connect(formantSum);
    });

    // Warm outdoor air distance rolloff
    const airLp = ctx.createBiquadFilter();
    airLp.type = 'lowpass';
    airLp.frequency.setValueAtTime(2450, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + Math.min(0.055, durSec * 0.22));
    env.gain.setValueAtTime(volume * 0.82, now + durSec * 0.58);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

    formantSum.connect(airLp);
    airLp.connect(env);
    env.connect(out);

    glottal.start(now);
    glottal.stop(now + durSec + 0.03);
    rough.start(now);
    rough.stop(now + durSec + 0.03);
    breath.start(now, Math.random() * 0.5, durSec + 0.03);
  }

  /** Short, understated close-quarters struggle effort / grunt + leather/armor rustle */
  playBattleStruggle(pan = 0) {
    if (!this.claimSfxVoice('struggle', 2100, 360)) return;
    if (this.tryPlaySample('battleStruggle', 0.32, pan, 0.9, 1.12)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const out = this.createPannedOutput(ctx, pan, 0.72);
    const dur = 0.2 + Math.random() * 0.14;
    const pitch = 108 + Math.random() * 38;
    // Closed/effort vowel formants ("uh / hıh")
    const vowelSets: Array<[number, number, number]> = [
      [560, 1140, 2380],
      [640, 1220, 2450],
      [480, 1020, 2280],
    ];
    const vf = vowelSets[Math.floor(Math.random() * vowelSets.length)];
    this.triggerFormantVoice(ctx, out, 0, dur, pitch * 1.12, pitch * 0.82, vf, 0.24, 0.55);
    // Subtle cloth/leather struggle rustle underneath
    this.battleNoiseBurst(ctx, out, 0.01, 0.14, 'bandpass', 780, 1.2, 0.09, 340, 0.02);
  }

  /** Authentic battlefield war-cry / group shout (separate cooldown from grunts so shouts ring out clearly!) */
  playWarriorShout(intense = false, pan = 0) {
    if (!this.claimSfxVoice('shout', intense ? 1100 : 2200, 720, intense)) return;
    if (this.tryPlaySample('warriorShout', intense ? 0.44 : 0.34, pan, 0.9, 1.08)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const voices = intense ? 3 : 2;
    const vowelSets: Array<[number, number, number]> = [
      [680, 1180, 2460], // open "AA"
      [580, 960, 2360],  // deep "OO"
      [640, 1320, 2520], // crisp "HA"
    ];

    for (let v = 0; v < voices; v++) {
      const voicePan = Math.max(-0.68, Math.min(0.68, pan + (v - (voices - 1) * 0.5) * 0.28));
      const out = this.createPannedOutput(ctx, voicePan, intense ? 0.72 : 0.56);
      const delay = v * 0.048 + Math.random() * 0.026;
      const dur = (intense ? 0.52 : 0.38) + Math.random() * 0.14;
      const baseP = 116 + v * 17 + Math.random() * 14;
      const vf = vowelSets[(v + Math.floor(Math.random() * vowelSets.length)) % vowelSets.length];
      this.triggerFormantVoice(
        ctx,
        out,
        delay,
        dur,
        baseP * 1.18,
        baseP * 0.84,
        vf,
        (intense ? 0.24 : 0.19) / Math.sqrt(voices),
        0.48
      );
    }
  }

  /* ================= DISTINCT SIGNATURE SFX FOR EVERY KP COMMANDER ABILITY ================= */

  /** Atmospheric distant army battle roar during active melee clashes (makes combat feel truly alive!) */
  playBattleAmbienceRoar(intensity = 0.6, pan = 0) {
    if (!this.claimSfxVoice('crowdAmb', 4200, 1800)) return;
    const off = 0.4 + Math.random() * 5.2;
    const vol = 0.17 + Math.min(0.1, intensity * 0.1);
    this.tryPlaySampleSlice('crowdRoar', off, 2.1, vol, pan, 0.92, 1.04, 0.32);
  }

  /** 2 KP — Kalkan Keneti: heavy synchronized oak & iron shield-wall slam + army brace shout */
  playSkillShieldWall() {
    if (this.isSfxSilent) return;
    this.playShieldWall();
    window.setTimeout(() => {
      if (!this.isSfxSilent) {
        this.tryPlaySampleSlice('crowdRoar', 1.2 + Math.random() * 3.0, 1.2, 0.26, 0, 0.94, 1.02, 0.16);
      }
    }, 110);
  }

  /** Dedicated heroic Charge Order battle roar when pressing Hücum / Süvari Yarma */
  playChargeOrderShout(isCavalry = false) {
    if (!this.claimSfxVoice('chargeOrder', 650, 620, true)) return;
    const pcm = new Float32Array(Math.floor(0.34 * SR));
    addFrameDrum(pcm, 0.0, 'kos', 0.48);
    this.playSnippet(pcm, 0.42);
    // Deep baritone warrior charge roar + live army shouting surge!
    const played = this.tryPlaySample('warriorShout', 0.42, -0.22, 0.94, 1.04);
    if (!played) {
      this.playWarriorShout(true, 0);
    }
    this.tryPlaySampleSlice('crowdRoar', 0.4 + Math.random() * 4.5, 1.55, 0.3, 0.12, 0.95, 1.05, 0.18);
    if (isCavalry) {
      window.setTimeout(() => this.playCavalryGallop(0, 1.15), 110);
    }
  }

  /** 3 KP — Ok Yağmuru: dual sweeping waves of real CC0 whistling arrows + staggered target impact rain! */
  playSkillArrowRain() {
    if (this.isSfxSilent) return;
    this.playArrowVolley(-0.28);
    window.setTimeout(() => {
      if (!this.isSfxSilent) this.playArrowVolley(0.28);
    }, 240);
    // Crisp staggered arrow-impact rain landing solidly on enemy ranks
    [420, 495, 570, 650, 730, 815].forEach((delayMs, idx) => {
      window.setTimeout(() => {
        if (!this.isSfxSilent) {
          this.tryPlaySample('arrowHit', 0.46, -0.4 + idx * 0.16, 0.94, 1.14);
        }
      }, delayMs);
    });
  }

  /** 4 KP — Börü Narası: real cinematic war-horn blast + deep baritone warrior roar + army battle surge */
  playSkillBoruRoar() {
    if (this.isSfxSilent) return;
    if (!this.tryPlaySampleSlice('warHorn', 0.0, 2.6, 0.42, 0, 1.0, 1.04, 0.08)) {
      const pcm = new Float32Array(Math.floor(1.25 * SR));
      addFrameDrum(pcm, 0.0, 'kos', 0.62);
      addWarHorn(pcm, 0.04, 146.83, 0.48, 0.5);
      addWarHorn(pcm, 0.3, 220.0, 0.78, 0.54);
      applyWrapReverb(pcm, 0.25);
      this.playSnippet(pcm, 0.58);
    }
    this.tryPlaySample('warriorShout', 0.44, -0.25, 0.9, 1.0);
    window.setTimeout(() => {
      this.tryPlaySampleSlice('crowdRoar', 0.6 + Math.random() * 4.0, 1.8, 0.34, 0.15, 0.96, 1.04, 0.2);
    }, 140);
  }

  /** 5 KP — Sancak Hücumu (Sancak/Uç Beyi) or Sultan Fermanı (Sultan): epic real war horns + army thunder! */
  playSkillBannerCharge(isSultan = false) {
    if (this.isSfxSilent) return;
    const playedHorn = this.tryPlaySampleSlice('warHorn', 0.0, isSultan ? 4.2 : 3.2, 0.5, 0, 0.98, 1.02, 0.1);
    if (!playedHorn) {
      const pcm = new Float32Array(Math.floor(1.55 * SR));
      addFrameDrum(pcm, 0.0, 'kos', 0.68);
      addWarHorn(pcm, 0.04, 146.83, 0.45, 0.48);
      addWarHorn(pcm, 0.32, isSultan ? 293.66 : 220.0, 0.95, 0.54);
      applyWrapReverb(pcm, 0.28);
      this.playSnippet(pcm, 0.62);
    }
    this.playCavalryGallop(0, 1.15);
    this.tryPlaySample('warriorShout', 0.44, -0.18, 0.92, 1.02);
    this.tryPlaySampleSlice('crowdRoar', 1.0 + Math.random() * 3.5, 2.0, 0.36, 0.15, 0.95, 1.04, 0.22);
    if (isSultan) {
      window.setTimeout(() => this.playSkillArrowRain(), 260);
    } else {
      window.setTimeout(() => this.playSiegeImpact(), 260);
    }
  }

  /** Heavy battering-ram / siege wall breach / boss smash crash */
  playSiegeImpact() {
    if (this.isSfxSilent) return;
    const pcm = new Float32Array(Math.floor(0.75 * SR));
    addFrameDrum(pcm, 0.0, 'kos', 0.72);
    addFrameDrum(pcm, 0.06, 'dum', 0.52);
    addMehterZil(pcm, 0.02, 0.45, 0.14);
    this.playSnippet(pcm, 0.56);
    this.foleyImpulse(0, 0.26, 'lowpass', 140, 0.9, 0.52, 42);
    this.foleyImpulse(0.02, 0.18, 'bandpass', 780, 1.1, 0.34, 210);
    this.foleyImpulse(0.08, 0.22, 'bandpass', 1450, 1.3, 0.22, 420);
  }

  /** Fierce Battle Start War Horns + Army Battle Cry */
  playBattleCry() {
    if (this.isSfxSilent) return;
    const playedHorn = this.tryPlaySampleSlice('warHorn', 0.0, 3.6, 0.46, 0, 0.99, 1.02, 0.1);
    if (!playedHorn) {
      const pcm = new Float32Array(Math.floor(1.15 * SR));
      addFrameDrum(pcm, 0.0, 'kos', 0.56);
      addFrameDrum(pcm, 0.14, 'dum', 0.42);
      addFrameDrum(pcm, 0.28, 'kos', 0.6);
      addMehterZil(pcm, 0.28, 0.65, 0.2);
      addWarHorn(pcm, 0.04, 146.83, 0.42, 0.46);
      addWarHorn(pcm, 0.28, 220.0, 0.72, 0.52);
      addZurnaLead(pcm, 0.32, 440.0, 0.64, 0.24);
      this.playSnippet(pcm, 0.52);
    }
    window.setTimeout(() => {
      if (!this.isSfxSilent) {
        this.tryPlaySampleSlice('crowdRoar', 0.4 + Math.random() * 3.5, 1.7, 0.32, 0, 0.95, 1.03, 0.2);
      }
    }, 240);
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
    addWarHorn(pcm, 0.05, 196.0, 0.42, 0.32);
    this.playSnippet(pcm, 0.5);
  }

  playCrowdCheer() {
    this.playVictory();
  }

  /** Prominent, authentic medieval brass/orchestral Victory & choir/bell Defeat themes (loop smoothly until player continues!) */
  playBattleResult(tier: BattleResultTier) {
    if (this._muted) return;
    if (tier !== 'taktik_ricat' && this.isMusicSilent) return;

    if (tier === 'mutlak_zafer') {
      // Full looping Medieval Brass Fanfare + War Drums + Lute + Army Victory Roar!
      if (this.tryPlayLoopingResultTheme('victory', 0.42, 1.0)) {
        window.setTimeout(() => {
          if (!this.isSfxSilent) {
            this.tryPlaySampleSlice('crowdRoar', 0.8, 2.2, 0.26, 0, 0.96, 1.02, 0.25);
          }
        }, 550);
        return;
      }
      const pcm = new Float32Array(Math.floor(2.55 * SR));
      addFrameDrum(pcm, 0.0, 'kos', 0.62);
      addFrameDrum(pcm, 0.32, 'kos', 0.66);
      addWarHorn(pcm, 0.04, 146.83, 0.42, 0.45);
      addWarHorn(pcm, 0.64, 293.66, 0.78, 0.54);
      applyWrapReverb(pcm, 0.32);
      this.playSnippet(pcm, 0.72);
      return;
    }

    if (tier === 'zafer') {
      if (this.tryPlayLoopingResultTheme('victory', 0.38, 1.0)) {
        return;
      }
      const pcm = new Float32Array(Math.floor(2.05 * SR));
      addFrameDrum(pcm, 0.0, 'kos', 0.58);
      addWarHorn(pcm, 0.04, 146.83, 0.45, 0.46);
      addWarHorn(pcm, 0.96, 293.66, 0.95, 0.52);
      applyWrapReverb(pcm, 0.3);
      this.playSnippet(pcm, 0.68);
      return;
    }

    if (tier === 'pirus_zaferi') {
      if (this.tryPlayLoopingResultTheme('victory', 0.34, 0.94)) {
        return;
      }
      const pcm = new Float32Array(Math.floor(2.15 * SR));
      addFrameDrum(pcm, 0.0, 'kos', 0.56);
      addFrameDrum(pcm, 0.56, 'kos', 0.52);
      addMehterZil(pcm, 0.56, 0.65, 0.14);
      addWarHorn(pcm, 0.04, 146.83, 0.52, 0.44); // D3
      addWarHorn(pcm, 0.56, 220.0, 0.68, 0.46); // A3
      addWarHorn(pcm, 1.12, 174.61, 0.92, 0.42); // F3 (minor bittersweet!)
      addFluteNote(pcm, 0.72, 349.23, 0.65, 0.22, 'ney'); // F4
      addFluteNote(pcm, 1.25, 293.66, 0.85, 0.24, 'ney'); // D4
      addPluck(pcm, 0.06, 146.83, 1.0, 0.32, 0.46, 0.996);
      addPluck(pcm, 0.56, 220.0, 0.9, 0.32, 0.48, 0.996);
      addPluck(pcm, 1.12, 174.61, 0.95, 0.3, 0.42, 0.996);
      applyWrapReverb(pcm, 0.36);
      this.playSnippet(pcm, 0.64);
      return;
    }

    if (tier === 'taktik_ricat') {
      // Tactical Retreat (1.7s): crisp double falling horn call + retreating hooves
      this.duckMusic(1.7, 0.3);
      const pcm = new Float32Array(Math.floor(1.7 * SR));
      addFrameDrum(pcm, 0.0, 'dum', 0.42);
      addWarHorn(pcm, 0.05, 220.0, 0.45, 0.46); // A3
      addWarHorn(pcm, 0.52, 174.61, 0.42, 0.44); // F3
      addWarHorn(pcm, 0.96, 146.83, 0.65, 0.42); // D3
      applyWrapReverb(pcm, 0.3);
      this.playSnippet(pcm, 0.6);
      setTimeout(() => this.playCavalryGallop(), 320);
      return;
    }

    if (tier === 'kilpayi_maglubiyet') {
      if (this.tryPlayLoopingResultTheme('defeat', 0.36, 1.0)) return;
      const pcm = new Float32Array(Math.floor(2.15 * SR));
      addFrameDrum(pcm, 0.0, 'kos', 0.52);
      addWarHorn(pcm, 0.04, 220.0, 0.54, 0.44);
      addWarHorn(pcm, 1.08, 174.61, 0.95, 0.44);
      applyWrapReverb(pcm, 0.38);
      this.playSnippet(pcm, 0.64);
      return;
    }

    if (tier === 'agir_yenilgi') {
      if (this.tryPlayLoopingResultTheme('defeat', 0.4, 0.95)) return;
      const pcm = new Float32Array(Math.floor(2.65 * SR));
      addFrameDrum(pcm, 0.0, 'kos', 0.66);
      addWarHorn(pcm, 0.04, 146.83, 0.68, 0.48);
      addWarHorn(pcm, 1.44, 98.0, 1.1, 0.52);
      applyWrapReverb(pcm, 0.42);
      this.playSnippet(pcm, 0.7);
      return;
    }

    // Standard Defeat ('maglubiyet')
    if (this.tryPlayLoopingResultTheme('defeat', 0.38, 1.0)) return;
    const pcm = new Float32Array(Math.floor(2.25 * SR));
    addFrameDrum(pcm, 0.0, 'kos', 0.58);
    addWarHorn(pcm, 0.04, 174.61, 0.58, 0.46);
    addWarHorn(pcm, 1.22, 130.81, 0.95, 0.48);
    applyWrapReverb(pcm, 0.38);
    this.playSnippet(pcm, 0.66);
  }

  playVictory() {
    if (this.isSfxSilent) return;
    this.duckMusic(2.2, 0.24);
    if (this.tryPlaySampleSlice('victory', 0.0, 2.2, 0.44, 0, 1.02, 1.04, 0.12)) return;
    const pcm = new Float32Array(Math.floor(1.35 * SR));
    addFrameDrum(pcm, 0, 'kos', 0.46);
    addWarHorn(pcm, 0.04, 220.0, 0.42, 0.38);
    addWarHorn(pcm, 0.34, 293.66, 0.78, 0.42);
    applyWrapReverb(pcm, 0.26);
    this.playSnippet(pcm, 0.56);
  }

  playDefeat() {
    if (this.tryPlaySampleSlice('defeat', 0.0, 5.5, 0.46, 0, 1.0, 1.0, 0.15, true)) return;
    const pcm = new Float32Array(Math.floor(1.45 * SR));
    addFrameDrum(pcm, 0.0, 'kos', 0.48);
    addFrameDrum(pcm, 0.52, 'dum', 0.42);
    addWarHorn(pcm, 0.04, 174.61, 0.48, 0.4);
    addWarHorn(pcm, 0.5, 130.81, 0.82, 0.42);
    addPluck(pcm, 0.0, 220.0, 0.55, 0.34, 0.38, 0.995);
    addPluck(pcm, 0.32, 174.61, 0.58, 0.32, 0.36, 0.995);
    addPluck(pcm, 0.64, 146.83, 0.75, 0.36, 0.34, 0.996);
    applyWrapReverb(pcm, 0.32);
    this.playSnippet(pcm, 0.54);
  }

  /** Metallic iron chain rattle + heavy low thud for captivity / heavy item & troop loss reveal */
  playCaptivityLoss() {
    if (this.isSfxSilent) return;
    const pcm = new Float32Array(Math.floor(1.25 * SR));
    addFrameDrum(pcm, 0.0, 'kos', 0.58);
    addFrameDrum(pcm, 0.48, 'kos', 0.46);
    // Metallic chain clinks (short high-frequency metallic bursts)
    [0.08, 0.2, 0.34, 0.54, 0.72].forEach((offset, i) => {
      const start = Math.floor(offset * SR);
      const len = Math.floor(0.095 * SR);
      const baseF = 1650 + i * 240;
      for (let n = 0; n < len && start + n < pcm.length; n++) {
        const t = n / SR;
        const env = Math.exp(-t * 36);
        const clink =
          (Math.sin(2 * Math.PI * baseF * t) * 0.45 +
            Math.sin(2 * Math.PI * (baseF * 1.47) * t) * 0.35 +
            (Math.random() * 2 - 1) * 0.25) *
          env *
          0.26;
        pcm[start + n] += clink;
      }
    });
    addWarHorn(pcm, 0.12, 130.81, 0.95, 0.34);
    applyWrapReverb(pcm, 0.34);
    this.playSnippet(pcm, 0.52);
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

  /** Distinct construction completion confirmation chime (final hammer tap + warm triumphant building chord) */
  playBuildComplete() {
    if (this.isSfxSilent) return;
    const pcm = new Float32Array(Math.floor(1.15 * SR));
    addFrameDrum(pcm, 0.0, 'dum', 0.44);
    addDistantAnvil(pcm, 0.02, 0.22);
    addPluck(pcm, 0.1, 220.0, 0.75, 0.36, 0.56, 0.996);
    addPluck(pcm, 0.22, 293.66, 0.78, 0.38, 0.6, 0.9965);
    addPluck(pcm, 0.34, 369.99, 0.82, 0.42, 0.64, 0.9965);
    addPluck(pcm, 0.44, 440.0, 0.78, 0.4, 0.66, 0.9965);
    addFrameDrum(pcm, 0.34, 'kos', 0.4);
    applyWrapReverb(pcm, 0.24);
    this.playSnippet(pcm, 0.58);
  }

  playCamp() {
    const pcm = new Float32Array(Math.floor(0.95 * SR));
    addPluck(pcm, 0.0, 146.83, 0.85, 0.32, 0.42, 0.996);
    addPluck(pcm, 0.06, 220.0, 0.82, 0.3, 0.42, 0.996);
    addPluck(pcm, 0.12, 293.66, 0.78, 0.28, 0.44, 0.996);
    this.playSnippet(pcm, 0.42);
  }

  /** Distinct wax-seal thump + warm rising Anatolian Kopuz ferman chord when accepting a quest */
  playQuestAccept() {
    const pcm = new Float32Array(Math.floor(1.05 * SR));
    addFrameDrum(pcm, 0, 'dum', 0.42);
    addPluck(pcm, 0.04, 146.83, 0.75, 0.34, 0.48, 0.996);
    addPluck(pcm, 0.15, 174.61, 0.72, 0.36, 0.52, 0.996);
    addPluck(pcm, 0.27, 220.0, 0.75, 0.4, 0.56, 0.9965);
    addFrameDrum(pcm, 0.27, 'tek', 0.16);
    this.playSnippet(pcm, 0.5);
  }

  /** Celebratory Bendir + shimmering Kanun/Oud fanfare when a quest is completed! */
  playQuestComplete() {
    const pcm = new Float32Array(Math.floor(1.35 * SR));
    addFrameDrum(pcm, 0, 'dum', 0.42);
    addPluck(pcm, 0.02, 146.83, 0.85, 0.32, 0.56, 0.996);
    addPluck(pcm, 0.12, 220.0, 0.85, 0.35, 0.6, 0.996);
    addPluck(pcm, 0.22, 293.66, 0.9, 0.38, 0.64, 0.9965);
    addPluck(pcm, 0.34, 369.99, 0.95, 0.4, 0.68, 0.9965);
    addPluck(pcm, 0.355, 370.8, 0.9, 0.24, 0.7, 0.996);
    addPluck(pcm, 0.46, 440.0, 0.88, 0.36, 0.68, 0.9965);
    addFrameDrum(pcm, 0.34, 'kos', 0.38);
    this.playSnippet(pcm, 0.52);
  }

  /** Crisp blacksmith double hammer-on-anvil ring + hot steel temper glow for + upgrades */
  playAnvilForge() {
    if (this.isSfxSilent) return;
    const pcm = new Float32Array(Math.floor(1.05 * SR));
    addDistantAnvil(pcm, 0.0, 0.52);
    addFrameDrum(pcm, 0.0, 'tek', 0.24);
    addDistantAnvil(pcm, 0.22, 0.68);
    addFrameDrum(pcm, 0.22, 'dum', 0.28);
    // Warm tempered steel shimmer chord
    addPluck(pcm, 0.36, 293.66, 0.55, 0.22, 0.65, 0.996);
    addPluck(pcm, 0.44, 440.0, 0.55, 0.25, 0.7, 0.9965);
    applyWrapReverb(pcm, 0.22);
    this.playSnippet(pcm, 0.62);
    // Crisp high-frequency quench hiss
    this.foleyImpulse(0.32, 0.24, 'bandpass', 4200, 1.3, 0.14, 1800);
  }

  /** Stately, dignified Bey Otağı wax-seal thump + royal Kopuz/Ney chord (NOT a quest jingle!) */
  playDivanSeal(isAdverse = false) {
    if (this.isSfxSilent) return;
    const pcm = new Float32Array(Math.floor(1.15 * SR));
    // Heavy wax seal stamp onto parchment table
    addFrameDrum(pcm, 0.0, 'kos', 0.48);
    addFrameDrum(pcm, 0.02, 'dum', 0.32);
    if (isAdverse) {
      // Solemn low brass horn + minor Kopuz drone for adverse council outcomes
      addWarHorn(pcm, 0.1, 130.81, 0.88, 0.34);
      addPluck(pcm, 0.14, 146.83, 0.8, 0.28, 0.38, 0.996);
      addPluck(pcm, 0.24, 155.56, 0.75, 0.26, 0.36, 0.996);
    } else {
      // Dignified, warm Anatolian Beylik court fifth chord (D3 + A3 + subtle Ney breath)
      addPluck(pcm, 0.08, 146.83, 0.92, 0.34, 0.46, 0.9965);
      addPluck(pcm, 0.18, 220.0, 0.88, 0.34, 0.48, 0.9965);
      addFluteNote(pcm, 0.14, 293.66, 0.82, 0.2, 'ney');
    }
    applyWrapReverb(pcm, 0.32);
    this.playSnippet(pcm, 0.52);
  }

  /** Joyful battlefield army cheer + triumphant horn burst right when the last enemy falls! */
  playVictoryCheer() {
    if (this.isSfxSilent) return;
    this.tryPlaySampleSlice('crowdRoar', 0.2, 2.2, 0.44, 0, 0.98, 1.04, 0.18);
    this.tryPlaySampleSlice('warHorn', 0.0, 1.9, 0.38, 0, 1.02, 1.05, 0.1);
  }
}

export const sound = new SoundEngine();
