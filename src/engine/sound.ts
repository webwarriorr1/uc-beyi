// Refined Offline Web Audio API Engine — warm, musical, context-aware ambience & crisp SFX
// ZERO constant white-noise hiss! Adapts gently to Map, Oba, City, Battle, Rain, and Winter.

import { WeatherType } from '../types/game';

export type AmbienceScene = 'menu' | 'map' | 'oba' | 'city' | 'battle';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private loopTimer: number | null = null;
  private scene: AmbienceScene = 'menu';
  private weather: WeatherType = 'acik';
  private _muted = false;
  private unlockBound = false;

  constructor() {
    if (typeof window !== 'undefined' && !this.unlockBound) {
      this.unlockBound = true;
      const unlock = () => {
        if (!this._muted && this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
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
    this._muted = val;
    if (val) {
      this.stopAmbienceLoop();
    } else if (this.scene !== 'menu') {
      this.startAmbienceLoop();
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

  /** Soft low-pass filtered musical tone — never harsh or buzzy on phone speakers */
  private softTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.06,
    endFreq?: number,
    cutoff = 1800
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + duration);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);

    // Gentle attack (8ms) prevents digital clicks/pops
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Short crisp acoustic tick (e.g. campfire wood crackle or raindrop) */
  private microClick(freq: number, volume = 0.025, duration = 0.028) {
    this.softTone(freq, duration, 'triangle', volume, freq * 0.5, 1400);
  }

  public syncAmbience(weather: WeatherType, inGame: boolean, scene: AmbienceScene = 'map') {
    this.weather = weather;
    this.scene = inGame ? scene : 'menu';

    if (!inGame || this._muted) {
      this.stopAmbienceLoop();
      return;
    }
    this.startAmbienceLoop();
  }

  private startAmbienceLoop() {
    if (this.loopTimer !== null || this._muted) return;

    // Gentle, sparse, environment-specific ambient events every ~1.4s — NO continuous water hiss!
    this.loopTimer = window.setInterval(() => {
      if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
      const r = Math.random();

      // 1. Weather-specific subtle touches (discrete & natural, zero static!)
      if (this.weather === 'yagmur' && r < 0.55) {
        // Gentle individual raindrop plinks
        const dropFreq = 580 + Math.random() * 520;
        this.softTone(dropFreq, 0.045, 'sine', 0.014, dropFreq * 0.65, 1200);
      } else if ((this.weather === 'tipi' || this.weather === 'kar') && r < 0.28) {
        // Soft hollow winter wind sigh (pure low sine swell)
        this.softTone(165 + Math.random() * 35, 1.1, 'sine', 0.016, 130, 420);
      }

      // 2. Scene-specific living ambience
      if (this.scene === 'oba') {
        // Warm crackling campfire wood pops & occasional quiet kopuz note
        if (r < 0.48) {
          this.microClick(480 + Math.random() * 340, 0.018, 0.022);
          if (Math.random() < 0.4) {
            setTimeout(() => this.microClick(620 + Math.random() * 280, 0.014, 0.018), 90);
          }
        } else if (r > 0.84) {
          const kopuz = [220, 247, 293.6, 329.6];
          const note = kopuz[Math.floor(Math.random() * kopuz.length)];
          this.softTone(note, 0.75, 'triangle', 0.02, note * 0.996, 900);
        }
      } else if (this.scene === 'city') {
        // Lively distant city details: occasional soft blacksmith ring or bazaar ud pluck
        if (r < 0.16) {
          // Distant soft anvil chime
          this.softTone(1180, 0.22, 'sine', 0.014, 1140, 1600);
        } else if (r > 0.8) {
          const ud = [261.6, 293.6, 329.6, 392, 440];
          const note = ud[Math.floor(Math.random() * ud.length)];
          this.softTone(note, 0.6, 'triangle', 0.018, note * 0.995, 1050);
        }
      } else if (this.scene === 'battle') {
        // Distant deep rhythmic war drum pulse during battle
        if (r < 0.42) {
          this.softTone(86, 0.24, 'sine', 0.04, 48, 220);
        }
      } else if (this.scene === 'map') {
        // Peaceful Anatolian steppe: occasional warm pentatonic melody note + soft frame drum
        if (r < 0.18) {
          this.softTone(82, 0.26, 'sine', 0.024, 50, 200);
        } else if (r > 0.82) {
          const steppe = [196, 220, 261.6, 293.6, 329.6];
          const note = steppe[Math.floor(Math.random() * steppe.length)];
          this.softTone(note, 0.85, 'triangle', 0.017, note * 0.996, 850);
        }
      }
    }, 1450);
  }

  private stopAmbienceLoop() {
    if (this.loopTimer !== null) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  /* ================= CLEAN, WARM, REALISTIC SFX ================= */

  playClick() {
    // Crisp soft wooden tap
    this.softTone(310, 0.042, 'sine', 0.04, 190, 900);
  }

  playSave() {
    // Soft warm parchment/confirmation chime
    this.softTone(523.2, 0.09, 'sine', 0.035, 523.2, 1600);
    setTimeout(() => this.softTone(659.2, 0.14, 'sine', 0.032, 659.2, 1800), 65);
  }

  playEquip() {
    // Tactile leather-and-steel buckle clink
    this.softTone(240, 0.06, 'triangle', 0.045, 140, 620);
    setTimeout(() => this.softTone(980, 0.075, 'sine', 0.028, 760, 1800), 35);
  }

  playCoin() {
    // Clean silvery-gold coin clink
    this.softTone(1568, 0.09, 'sine', 0.045, 1620, 2600);
    setTimeout(() => this.softTone(2093, 0.14, 'sine', 0.038, 2060, 2800), 55);
  }

  playMarch() {
    // Warm earthy double-beat horse hooves (no harsh static)
    [0, 130, 270, 400].forEach((delay, idx) => {
      setTimeout(() => {
        this.softTone(idx % 2 === 0 ? 118 : 96, 0.085, 'triangle', 0.075, 48, 320);
      }, delay);
    });
  }

  playSword() {
    // Clean steel blade ring + dull impact (no buzzing sawtooth!)
    this.softTone(1240, 0.14, 'triangle', 0.035, 860, 2400);
    this.softTone(1860, 0.09, 'sine', 0.028, 1420, 2800);
    this.softTone(190, 0.07, 'sine', 0.045, 95, 450);
  }

  playShieldBlock() {
    // Solid wooden shield knock
    this.softTone(145, 0.13, 'triangle', 0.075, 62, 360);
    setTimeout(() => this.softTone(420, 0.06, 'sine', 0.025, 220, 800), 15);
  }

  playBow() {
    // Authentic taut bowstring twang
    this.softTone(340, 0.13, 'triangle', 0.055, 135, 950);
  }

  playHorn() {
    // Mellow warm low-passed Turkish war horn (boru)
    this.softTone(146.8, 0.42, 'triangle', 0.06, 152, 520);
    setTimeout(() => this.softTone(220, 0.55, 'triangle', 0.06, 224, 620), 160);
  }

  playAlert() {
    this.softTone(293.6, 0.22, 'triangle', 0.055, 277, 720);
    setTimeout(() => this.softTone(220, 0.34, 'triangle', 0.06, 196, 650), 210);
  }

  playCrowdCheer() {
    this.playVictory();
  }

  playVictory() {
    // Warm Anatolian victory chord
    const notes = [293.6, 369.9, 440, 587.3];
    notes.forEach((n, i) => {
      setTimeout(() => this.softTone(n, 0.32, 'triangle', 0.055, n, 1400), i * 100);
    });
  }

  playDefeat() {
    // Somber soft descending motif
    const notes = [293.6, 261.6, 220, 174.6];
    notes.forEach((n, i) => {
      setTimeout(() => this.softTone(n, 0.34, 'triangle', 0.05, n * 0.98, 700), i * 135);
    });
  }

  playBuild() {
    // Crisp wooden construction hammer tap + warm confirmation chime
    this.softTone(195, 0.09, 'triangle', 0.065, 95, 420);
    setTimeout(() => this.softTone(220, 0.09, 'triangle', 0.055, 110, 440), 105);
    setTimeout(() => this.softTone(440, 0.18, 'sine', 0.04, 523.2, 1200), 210);
  }

  playCamp() {
    // Cozy warm campfire chord
    this.softTone(220, 0.36, 'sine', 0.045, 220, 900);
    setTimeout(() => this.softTone(329.6, 0.42, 'sine', 0.04, 329.6, 1000), 120);
  }
}

export const sound = new SoundEngine();
