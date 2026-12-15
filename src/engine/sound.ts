// Rich Offline Web Audio API Engine — procedural SFX + gentle weather/campfire/steppe ambience
// Respects muted (PiP Quiet Mode) immediately and starts cleanly on first user interaction.

import { WeatherType } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private ambientGain: GainNode | null = null;
  private ambientSrc: AudioBufferSourceNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private drumTimer: number | null = null;
  private currentWeather: WeatherType = 'acik';
  private _muted = false;

  public get muted() {
    return this._muted;
  }

  public set muted(val: boolean) {
    this._muted = val;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(val ? 0 : 0.035, this.ctx.currentTime, 0.15);
    }
    if (val) {
      this.stopDrumPulse();
    }
  }

  private ensureContext(): AudioContext | null {
    if (this._muted) return null;
    if (typeof window === 'undefined') return null;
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
    if (!this.noiseBuf && this.ctx) {
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuf = buf;
    }
    return this.ctx;
  }

  public syncAmbience(weather: WeatherType, inGame: boolean) {
    this.currentWeather = weather;
    if (!inGame || this._muted) {
      if (this.ambientGain && this.ctx) {
        this.ambientGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      }
      this.stopDrumPulse();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuf) return;

    if (!this.ambientSrc) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 0.8;

      const gain = ctx.createGain();
      gain.gain.value = 0.0;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.ambientSrc = src;
      this.ambientFilter = filter;
      this.ambientGain = gain;
    }

    if (this.ambientFilter && this.ambientGain) {
      const freq =
        weather === 'tipi'
          ? 520
          : weather === 'yagmur'
            ? 1100
            : weather === 'kar'
              ? 380
              : 240;
      const vol =
        weather === 'tipi'
          ? 0.055
          : weather === 'yagmur'
            ? 0.045
            : weather === 'kar'
              ? 0.032
              : 0.016;
      this.ambientFilter.frequency.setTargetAtTime(freq, ctx.currentTime, 0.4);
      this.ambientGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.4);
    }

    this.startGentleSteppePulse();
  }

  private startGentleSteppePulse() {
    if (this.drumTimer !== null || this._muted) return;
    // Soft meditative steppe frame-drum pulse every ~3.4s
    this.drumTimer = window.setInterval(() => {
      if (this._muted || !this.ctx || this.ctx.state !== 'running') return;
      this.tone(82, 0.24, 'sine', 0.028, 48);
      if (this.currentWeather === 'acik' && Math.random() < 0.35) {
        // Distant soft pentatonic kopuz pluck
        const notes = [220, 247, 293.6, 329.6, 392];
        const n = notes[Math.floor(Math.random() * notes.length)];
        setTimeout(() => this.tone(n, 0.45, 'triangle', 0.018, n * 0.995), 280);
      }
    }, 3400);
  }

  private stopDrumPulse() {
    if (this.drumTimer !== null) {
      clearInterval(this.drumTimer);
      this.drumTimer = null;
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.08,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  private noiseBurst(duration: number, freq: number, q: number, volume: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration);
  }

  playClick() {
    this.tone(440, 0.055, 'triangle', 0.055, 310);
  }

  playCoin() {
    this.tone(1046, 0.08, 'sine', 0.065, 1396);
    setTimeout(() => this.tone(1396, 0.14, 'sine', 0.055, 1864), 60);
  }

  playMarch() {
    // Rhythmic Anatolian horse gallop
    [0, 120, 260, 380].forEach((delay, idx) => {
      setTimeout(() => {
        this.tone(idx % 2 === 0 ? 115 : 95, 0.075, 'triangle', 0.085, 55);
        this.noiseBurst(0.05, 420, 1.5, 0.04);
      }, delay);
    });
  }

  playSword() {
    // Crisp steel clash + ring
    this.noiseBurst(0.11, 2600, 3.2, 0.08);
    this.tone(920, 0.12, 'sawtooth', 0.045, 290);
    setTimeout(() => this.tone(1480, 0.09, 'triangle', 0.03, 980), 25);
  }

  playShieldBlock() {
    this.tone(160, 0.14, 'square', 0.07, 75);
    this.noiseBurst(0.09, 950, 2.0, 0.06);
  }

  playBow() {
    this.tone(520, 0.12, 'triangle', 0.065, 175);
    setTimeout(() => this.noiseBurst(0.16, 1800, 1.8, 0.05), 40);
  }

  playHorn() {
    this.tone(185, 0.45, 'sawtooth', 0.065, 207);
    setTimeout(() => this.tone(246, 0.6, 'sawtooth', 0.065, 277), 190);
  }

  playAlert() {
    this.tone(330, 0.22, 'sawtooth', 0.065, 310);
    setTimeout(() => this.tone(247, 0.32, 'sawtooth', 0.07, 220), 220);
  }

  playCrowdCheer() {
    this.noiseBurst(0.55, 880, 1.1, 0.07);
    this.playVictory();
  }

  playVictory() {
    const notes = [294, 370, 440, 587];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, 0.3, 'triangle', 0.075), i * 105);
    });
  }

  playDefeat() {
    const notes = [260, 230, 196, 146];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, 0.32, 'sawtooth', 0.055), i * 130);
    });
  }

  playBuild() {
    this.tone(180, 0.11, 'square', 0.055, 110);
    this.noiseBurst(0.08, 600, 1.4, 0.05);
    setTimeout(() => this.tone(280, 0.14, 'triangle', 0.065, 360), 110);
  }

  playCamp() {
    this.noiseBurst(0.35, 950, 0.9, 0.035);
    this.tone(240, 0.28, 'sine', 0.05, 185);
    setTimeout(() => this.tone(320, 0.32, 'sine', 0.045, 245), 140);
  }
}

export const sound = new SoundEngine();
