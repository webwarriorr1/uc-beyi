// Organic Offline Web Audio API Engine for UÇ BEYİ
// - ZERO white-noise hiss & ZERO annoying "dınn / dın-dın" electronic beeps
// - Distinct, smooth, scene-aware continuous soundscapes (Map, Oba, City, Battle)
// - Physical percussive & acoustic SFX (wooden taps, hooves on dirt, leather/iron, hearth fire, war drums)

import { WeatherType } from '../types/game';

export type AmbienceScene = 'menu' | 'map' | 'oba' | 'city' | 'battle';

interface AmbientNodes {
  master: GainNode;
  stops: Array<() => void>;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private brownBuf: AudioBuffer | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private scene: AmbienceScene = 'menu';
  private weather: WeatherType = 'acik';
  private inGame = false;
  private _muted = false;

  private activeBed: AmbientNodes | null = null;
  private activeBedKey = '';
  private eventTimer: number | null = null;
  private battleBeatStep = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        if (this._muted) return;
        const ctx = this.ensureContext();
        if (ctx && this.inGame && !this.activeBed) {
          this.rebuildSceneBed();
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
      this.teardownBed(0.15);
    } else if (this.inGame) {
      this.ensureContext();
      this.rebuildSceneBed();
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

  /** Deep warm brown noise (no harsh high frequencies, never sounds like white-noise static) */
  private getBrownBuffer(ctx: AudioContext): AudioBuffer {
    if (this.brownBuf && this.brownBuf.sampleRate === ctx.sampleRate) return this.brownBuf;
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = Math.max(-1, Math.min(1, last * 3.2));
    }
    this.brownBuf = buf;
    return buf;
  }

  /** Short white noise buffer strictly for crisp percussive transients (wood, hooves, blade whoosh, fire pop) */
  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ctx.sampleRate) return this.noiseBuf;
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = buf;
    return buf;
  }

  /** Short shaped noise burst for organic foley (wood knock, leather, hooves, hearth pop, sword slash) */
  private foleyBurst(
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    volume: number,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);
    if (endFreq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.006, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(now, Math.random() * 0.2, duration + 0.02);
  }

  /** Soft low-passed body resonance (used for deep drums, wood thuds, warm brass, subtle cadence) */
  private warmBody(
    freq: number,
    endFreq: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine',
    cutoff = 600,
    attack = 0.01
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + duration);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  /* ================= SCENE-AWARE CONTINUOUS AMBIENCE ================= */

  public syncAmbience(weather: WeatherType, inGame: boolean, scene: AmbienceScene = 'map') {
    const nextScene: AmbienceScene = inGame ? scene : 'menu';
    const nextKey = `${nextScene}|${weather}|${inGame}`;

    this.weather = weather;
    this.inGame = inGame;
    this.scene = nextScene;

    if (!inGame || this._muted) {
      this.activeBedKey = '';
      this.teardownBed(0.25);
      return;
    }

    if (nextKey === this.activeBedKey && this.activeBed) {
      return;
    }

    this.activeBedKey = nextKey;
    this.rebuildSceneBed();
  }

  private teardownBed(fadeSec = 0.35) {
    if (this.eventTimer !== null) {
      clearInterval(this.eventTimer);
      this.eventTimer = null;
    }
    if (!this.activeBed) return;

    const old = this.activeBed;
    this.activeBed = null;
    try {
      const ctx = this.ctx;
      if (ctx) {
        const now = ctx.currentTime;
        old.master.gain.cancelScheduledValues(now);
        old.master.gain.setValueAtTime(Math.max(0.0001, old.master.gain.value), now);
        old.master.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      }
      setTimeout(() => {
        old.stops.forEach((fn) => {
          try {
            fn();
          } catch {
            // ignore already stopped
          }
        });
      }, Math.round(fadeSec * 1000) + 60);
    } catch {
      // ignore teardown errors
    }
  }

  private addWarmDrone(
    ctx: AudioContext,
    dest: AudioNode,
    stops: Array<() => void>,
    freqs: number[],
    cutoff: number,
    vol: number,
    lfoHz = 0.14
  ) {
    const droneGain = ctx.createGain();
    droneGain.gain.value = vol;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;

    // Gentle breathing LFO so it feels alive like a distant Anatolian ney / yaylı tambur
    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = lfoHz;
    lfoDepth.gain.value = vol * 0.28;
    lfo.connect(lfoDepth);
    lfoDepth.connect(droneGain.gain);
    lfo.start();
    stops.push(() => lfo.stop());

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.65 : 0.35;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      stops.push(() => osc.stop());
    });

    filter.connect(droneGain);
    droneGain.connect(dest);
  }

  private addBrownBed(
    ctx: AudioContext,
    dest: AudioNode,
    stops: Array<() => void>,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    vol: number,
    lfoHz = 0.18
  ) {
    const src = ctx.createBufferSource();
    src.buffer = this.getBrownBuffer(ctx);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.value = vol;

    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = lfoHz;
    lfoDepth.gain.value = freq * 0.18;
    lfo.connect(lfoDepth);
    lfoDepth.connect(filter.frequency);
    lfo.start();
    stops.push(() => lfo.stop());

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start();
    stops.push(() => src.stop());
  }

  private rebuildSceneBed() {
    this.teardownBed(0.35);
    if (!this.inGame || this._muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(1.0, now + 0.65);
    master.connect(ctx.destination);

    const stops: Array<() => void> = [];
    this.activeBed = { master, stops };

    // 1. DISTINCT CONTINUOUS ENVIRONMENT BEDS (zero white-noise water hiss!)
    if (this.scene === 'map') {
      // Expansive, calm Anatolian Steppe warm drone (D3 + A3) + very gentle mountain breeze low-passed deeply
      this.addWarmDrone(ctx, master, stops, [146.8, 220.0], 340, 0.048, 0.11);
      this.addBrownBed(ctx, master, stops, 'lowpass', 175, 0.7, 0.028, 0.13);
    } else if (this.scene === 'oba') {
      // Cozy Oba Hearth: warm deep fire ember rumble + intimate G2-D3 drone
      this.addBrownBed(ctx, master, stops, 'lowpass', 150, 0.9, 0.065, 0.35);
      this.addWarmDrone(ctx, master, stops, [98.0, 146.8], 260, 0.036, 0.09);

      // Authentic dry campfire wood crackles ONLY (short 7ms foley pop, NEVER a pitched "dınn"!)
      this.eventTimer = window.setInterval(() => {
        if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
        if (Math.random() < 0.65) {
          this.foleyBurst(0.011, 'bandpass', 1600 + Math.random() * 1400, 3.0, 0.038);
          if (Math.random() < 0.35) {
            setTimeout(() => {
              this.foleyBurst(0.009, 'bandpass', 1900 + Math.random() * 1200, 3.2, 0.025);
            }, 70 + Math.random() * 80);
          }
        }
      }, 950);
    } else if (this.scene === 'city') {
      // Living Seljuk City Bazaar: warm distant town murmur (deep modulated brown bed) + calm modal drone
      this.addBrownBed(ctx, master, stops, 'bandpass', 240, 0.85, 0.055, 0.26);
      this.addWarmDrone(ctx, master, stops, [130.8, 196.0], 310, 0.032, 0.12);

      // Occasional distant soft town bustle (muffled cart wood creak or soft distant blacksmith strike, low & natural)
      this.eventTimer = window.setInterval(() => {
        if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
        const r = Math.random();
        if (r < 0.25) {
          // Muffled wooden cart / footsteps bustle
          this.foleyBurst(0.035, 'bandpass', 360 + Math.random() * 120, 1.8, 0.024);
        }
      }, 1700);
    } else if (this.scene === 'battle') {
      // Dramatic Battlefield: deep low string tension + steady rhythmic war drum (davul)
      this.addWarmDrone(ctx, master, stops, [73.4, 110.0], 220, 0.06, 0.22);
      this.battleBeatStep = 0;
      this.eventTimer = window.setInterval(() => {
        if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
        const step = this.battleBeatStep % 4;
        this.battleBeatStep++;
        if (step === 0 || step === 2) {
          // Deep dum
          this.warmBody(92, 42, 0.22, 0.075, 'sine', 190, 0.006);
          this.foleyBurst(0.028, 'lowpass', 240, 1, 0.035);
        } else if (step === 3) {
          // Quick double-accent tak
          this.warmBody(115, 58, 0.13, 0.048, 'sine', 240, 0.005);
        }
      }, 520);
    }

    // 2. WEATHER LAYER (only when raining or snowing/blizzard — soft & natural)
    if (this.weather === 'yagmur') {
      // Soft steady rain patter (band-limited warm rain, low volume)
      this.addBrownBed(ctx, master, stops, 'bandpass', 520, 0.55, 0.055, 0.22);
    } else if (this.weather === 'tipi' || this.weather === 'kar') {
      // Deep howling winter wind (low warm sweep, never harsh static)
      this.addBrownBed(ctx, master, stops, 'bandpass', 210, 2.1, 0.065, 0.16);
    }
  }

  /* ================= ORGANIC, PHYSICAL SFX (ZERO "DINN" BEEPS!) ================= */

  /** Subtle muted wooden/leather UI tap */
  playClick() {
    this.foleyBurst(0.022, 'bandpass', 420, 1.8, 0.055, 220);
    this.warmBody(175, 95, 0.032, 0.035, 'sine', 320, 0.003);
  }

  /** Soft wooden seal / parchment rustle for Save or Entering a settlement (NO "dın-dın"!) */
  playSave() {
    this.foleyBurst(0.06, 'bandpass', 680, 1.1, 0.045, 360);
    this.warmBody(145, 82, 0.065, 0.045, 'sine', 280, 0.006);
  }

  /** Heavy wooden gate / footstep thud when entering a city or oba */
  playGate() {
    this.warmBody(118, 52, 0.12, 0.07, 'sine', 240, 0.006);
    this.foleyBurst(0.055, 'lowpass', 380, 1.0, 0.055, 160);
  }

  /** Tactile leather strap & muted steel clack when equipping or recruiting */
  playEquip() {
    this.foleyBurst(0.038, 'bandpass', 520, 1.5, 0.065, 240);
    setTimeout(() => {
      this.foleyBurst(0.025, 'bandpass', 2400, 4.5, 0.035, 1700);
    }, 35);
  }

  /** Crisp subtle silver akçe coin clink */
  playCoin() {
    this.foleyBurst(0.025, 'bandpass', 3800, 8.0, 0.04, 3200);
    this.warmBody(2350, 2280, 0.075, 0.022, 'sine', 3400, 0.003);
    setTimeout(() => {
      this.warmBody(2950, 2890, 0.09, 0.018, 'sine', 3600, 0.003);
    }, 45);
  }

  /** Authentic muffled horse hooves on Anatolia dirt road */
  playMarch() {
    [0, 115, 260, 375].forEach((delay, idx) => {
      setTimeout(() => {
        const pitch = idx % 2 === 0 ? 112 : 94;
        this.warmBody(pitch, 46, 0.065, 0.068, 'sine', 220, 0.004);
        this.foleyBurst(0.028, 'bandpass', idx % 2 === 0 ? 480 : 390, 1.6, 0.05, 180);
      }, delay);
    });
  }

  /** Clean blade swoosh & metallic steel clash */
  playSword() {
    this.foleyBurst(0.095, 'bandpass', 2600, 3.2, 0.055, 1100);
    this.warmBody(165, 78, 0.065, 0.055, 'sine', 360, 0.004);
  }

  /** Solid oak-and-iron shield block thud */
  playShieldBlock() {
    this.warmBody(135, 52, 0.12, 0.085, 'sine', 260, 0.004);
    this.foleyBurst(0.045, 'bandpass', 520, 1.4, 0.07, 190);
  }

  /** Taut bowstring snap + arrow air whoosh */
  playBow() {
    this.foleyBurst(0.085, 'bandpass', 1800, 2.0, 0.048, 700);
    this.warmBody(240, 105, 0.08, 0.042, 'triangle', 520, 0.004);
  }

  /** Mellow warm low Anatolian war horn (used ONLY when battle / arena starts) */
  playHorn() {
    this.warmBody(146.8, 152, 0.45, 0.065, 'triangle', 420, 0.06);
    setTimeout(() => this.warmBody(220.0, 224, 0.55, 0.058, 'triangle', 480, 0.06), 190);
  }

  /** Deep urgent warning drum (for raid alert) */
  playAlert() {
    this.warmBody(120, 62, 0.18, 0.075, 'sine', 240, 0.006);
    setTimeout(() => this.warmBody(105, 54, 0.24, 0.075, 'sine', 220, 0.006), 190);
  }

  playCrowdCheer() {
    this.playVictory();
  }

  /** Brief warm victorious war-drum + horn cadence */
  playVictory() {
    this.warmBody(98, 48, 0.18, 0.07, 'sine', 220, 0.005);
    const notes = [220, 293.6, 329.6];
    notes.forEach((n, i) => {
      setTimeout(() => this.warmBody(n, n, 0.28, 0.042, 'triangle', 750, 0.02), 60 + i * 110);
    });
  }

  /** Somber low drum fade */
  playDefeat() {
    const notes = [196, 174.6, 146.8];
    notes.forEach((n, i) => {
      setTimeout(() => this.warmBody(n, n * 0.96, 0.34, 0.045, 'triangle', 450, 0.02), i * 150);
    });
  }

  /** Realistic double wooden hammer knock (construction) */
  playBuild() {
    [0, 125].forEach((delay) => {
      setTimeout(() => {
        this.warmBody(185, 78, 0.075, 0.07, 'sine', 340, 0.004);
        this.foleyBurst(0.032, 'bandpass', 620, 2.0, 0.06, 260);
      }, delay);
    });
  }

  /** Cozy warm fire-kindling whoosh when camping/resting (NO "dın-dın"!) */
  playCamp() {
    this.foleyBurst(0.28, 'lowpass', 320, 0.9, 0.075, 140);
    this.warmBody(110, 74, 0.25, 0.045, 'sine', 240, 0.03);
  }
}

export const sound = new SoundEngine();
