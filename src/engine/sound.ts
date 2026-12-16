// Rich Multi-Track Medieval Anatolian Audio Engine for UÇ BEYİ (v0.9.9)
// 3 unique, authentic soundscapes for EACH of the 4 environments (12 total tracks!):
//   - Map (3):   [0] Bozkır Ney & Vadi Kuşları, [1] Kervan Yolu Çanları & Yayla Ney, [2] Çoban Kavalı & Irmak Şırıltısı
//   - Oba (3):   [0] Ocak Başı Uşşak Kopuz & Ateş, [1] Gece Nöbeti Bozlak Bağlama, [2] Oba Sabahı Dombra & Kuşlar
//   - City (3):  [0] Selçuklu Çarşısı Hicaz Ud & Darbuka, [1] Kervansaray Kanun & Şadırvan, [2] Demirci Çarşısı Aksak 9/8
//   - Battle (3):[0] Mehter Köş & Savaş Borusu, [1] Akıncı Hücumu Hızlı Davul & Bağlama, [2] Kale Kuşatması Ağır Köş & Borazan
// Tracks rotate smoothly every ~24s and vary whenever you re-enter an environment!

import { WeatherType } from '../types/game';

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
    // Subtle deep Bendir heartbeat
    [0, 8].forEach((b) => addFrameDrum(out, b * beat, 'dum', 0.15));
    [4, 12].forEach((b) => addFrameDrum(out, b * beat, 'kos', 0.11));
    applyWrapReverb(out, 0.44);
    return out;
  }

  // ==================== 1. HARİTA (3 FARKLI DOĞA & BOZKIR AMBİYANSI) ====================
  if (scene === 'map') {
    const total = Math.floor(14.0 * SR);
    const out = new Float32Array(total);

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
  private lastVariantByScene: Record<AmbienceScene, 0 | 1 | 2> = {
    menu: 0,
    map: 2, // starts on 0 first time
    oba: 2,
    city: 2,
    battle: 2,
  };

  private marchTimer: number | null = null;
  private marchStep = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        if (this._muted) return;
        const ctx = this.ensureContext();
        if (ctx && !this.activeSource) {
          this.startSceneTrack(this.scene, this.weather, false);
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
    } else {
      this.ensureContext();
      this.startSceneTrack(this.scene, this.weather, false);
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
    const audioBuf = ctx.createBuffer(1, pcm.length, SR);
    audioBuf.getChannelData(0).set(pcm);
    this.loopCache.set(key, audioBuf);
    return audioBuf;
  }

  public syncAmbience(weather: WeatherType, inGame: boolean, scene: AmbienceScene = 'map') {
    const nextScene: AmbienceScene = inGame ? scene : 'menu';
    const sceneChanged = nextScene !== this.scene || !this.inGame;
    const weatherChangedOnMap =
      nextScene === 'map' &&
      ((weather === 'yagmur') !== (this.weather === 'yagmur') ||
        (weather === 'kar' || weather === 'tipi') !== (this.weather === 'kar' || this.weather === 'tipi'));

    this.inGame = inGame;
    this.scene = nextScene;
    this.weather = weather;

    if (this._muted) {
      this.stopMusic(0.35);
      return;
    }

    if (!sceneChanged && !weatherChangedOnMap && this.activeSource) {
      return;
    }
    this.startSceneTrack(nextScene, weather, sceneChanged);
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

  private startSceneTrack(scene: AmbienceScene, weather: WeatherType, advanceVariant: boolean) {
    if (this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const prevVar = this.lastVariantByScene[scene];
    const nextVar = (scene === 'menu' ? 0 : advanceVariant ? (prevVar + 1) % 3 : prevVar) as 0 | 1 | 2;
    this.lastVariantByScene[scene] = nextVar;

    const key = this.makeKey(scene, nextVar, weather);
    if (this.currentPlayingKey === key && this.activeSource) return;

    this.stopMusic(0.55);
    this.currentPlayingKey = key;

    const buf = this.getLoopBuffer(ctx, scene, nextVar, weather);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const gain = ctx.createGain();
    const targetVol = scene === 'battle' ? 0.44 : scene === 'city' ? 0.25 : 0.28;
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(targetVol, now + 0.8);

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

  playFootstep(surface: 'stone' | 'dirt', leftFoot: boolean) {
    if (this._muted) return;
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
    if (this._muted || this.marchTimer !== null) return;
    this.marchStep = 0;

    const triggerHoof = () => {
      if (this._muted) {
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

  /** Realistic physical steel-on-steel blade clash: metallic transient scrape + randomized tempered-steel ring */
  playSword() {
    if (this._muted) return;
    const j = 0.88 + Math.random() * 0.24;
    // 1. Crisp metallic edge impact & scrape transient
    this.foleyImpulse(0, 0.028, 'bandpass', 3400 * j, 1.8, 0.34, 1750 * j);
    this.foleyImpulse(0.004, 0.045, 'highpass', 4800 * j, 1.2, 0.18);
    this.foleyImpulse(0, 0.032, 'lowpass', 240 * j, 0.9, 0.22, 110);
    // 2. Tempered Anatolian steel blade ringing partials (inharmonic, fast natural damping)
    this.playModal(
      [
        [1240 * j, 0.42, 18],
        [2480 * j, 0.48, 22],
        [3890 * j, 0.34, 28],
        [5420 * j, 0.22, 38],
      ],
      0.24,
      0.28
    );
  }

  /** Realistic wooden/leather shield thud + iron boss clank */
  playShieldBlock() {
    if (this._muted) return;
    const j = 0.9 + Math.random() * 0.2;
    this.foleyImpulse(0, 0.068, 'lowpass', 185 * j, 1.1, 0.42, 62);
    this.foleyImpulse(0.003, 0.042, 'bandpass', 520 * j, 1.6, 0.26, 260);
    this.playModal(
      [
        [920 * j, 0.34, 34],
        [2180 * j, 0.24, 48],
      ],
      0.11,
      0.2
    );
  }

  /** Realistic bowstring release snap + arrow air-whoosh */
  playBow() {
    if (this._muted) return;
    const j = 0.9 + Math.random() * 0.2;
    const pcm = new Float32Array(Math.floor(0.18 * SR));
    addPluck(pcm, 0, 148 * j, 0.16, 0.46, 0.62, 0.99);
    this.playSnippet(pcm, 0.34);
    this.foleyImpulse(0.015, 0.095, 'bandpass', 2600 * j, 2.2, 0.18, 920 * j);
  }

  /** Arrow thwack impacting wood/armor */
  playArrowHit() {
    if (this._muted) return;
    const j = 0.9 + Math.random() * 0.2;
    this.foleyImpulse(0, 0.036, 'bandpass', 740 * j, 1.5, 0.26, 320);
    this.foleyImpulse(0, 0.04, 'lowpass', 210 * j, 1.0, 0.24, 90);
  }

  /** Fierce Cavalry / Battle Cry horn + rolling Köş war-drum thunder */
  playBattleCry() {
    if (this._muted) return;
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
}

export const sound = new SoundEngine();
