// Lightweight Web Audio API sound effects — 100% offline, instant mute for PiP mode

class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'triangle', volume = 0.08, endFreq?: number) {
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

  playClick() {
    this.tone(420, 0.06, 'triangle', 0.05, 290);
  }

  playCoin() {
    this.tone(980, 0.08, 'sine', 0.06, 1320);
    setTimeout(() => this.tone(1320, 0.12, 'sine', 0.05, 1760), 65);
  }

  playMarch() {
    this.tone(120, 0.09, 'triangle', 0.09, 70);
    setTimeout(() => this.tone(110, 0.08, 'triangle', 0.07, 65), 110);
    setTimeout(() => this.tone(135, 0.09, 'triangle', 0.08, 75), 220);
  }

  playSword() {
    this.tone(760, 0.09, 'sawtooth', 0.05, 220);
    setTimeout(() => this.tone(1120, 0.06, 'square', 0.03, 520), 30);
  }

  playBow() {
    this.tone(540, 0.14, 'triangle', 0.06, 180);
  }

  playHorn() {
    this.tone(196, 0.45, 'sawtooth', 0.06, 220);
    setTimeout(() => this.tone(247, 0.55, 'sawtooth', 0.06, 294), 200);
  }

  playVictory() {
    const notes = [294, 370, 440, 587];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, 0.28, 'triangle', 0.07), i * 110);
    });
  }

  playDefeat() {
    const notes = [260, 230, 196, 146];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, 0.3, 'sawtooth', 0.05), i * 130);
    });
  }

  playBuild() {
    this.tone(180, 0.11, 'square', 0.05, 110);
    setTimeout(() => this.tone(260, 0.12, 'triangle', 0.06, 340), 110);
  }

  playCamp() {
    this.tone(240, 0.25, 'sine', 0.05, 180);
    setTimeout(() => this.tone(320, 0.3, 'sine', 0.04, 240), 140);
  }
}

export const sound = new SoundEngine();
