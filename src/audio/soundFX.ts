class SoundFX {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
  }

  private getCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.14,
    delay = 0
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, gainPeak = 0.08, highpass = 900, delay = 0): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpass;
    const gain = ctx.createGain();
    const now = ctx.currentTime + delay;
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public shuffle(): void {
    for (let i = 0; i < 6; i++) {
      this.playNoise(0.055, 0.07, 1400, i * 0.055);
      this.playTone(220 + i * 28, 120, 0.04, 'square', 0.02, i * 0.055);
    }
  }

  public cardPlay(): void {
    const jitter = 0.92 + Math.random() * 0.16;
    this.playNoise(0.06, 0.11, 1800);
    this.playTone(340 * jitter, 145 * jitter, 0.09, 'triangle', 0.12);
  }

  public cardDraw(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    this.playNoise(0.07, 0.075, 2200);
    this.playTone(240 * jitter, 420 * jitter, 0.08, 'sine', 0.07);
  }

  public reverse(): void {
    this.playTone(580, 220, 0.16, 'sawtooth', 0.07);
    this.playTone(260, 680, 0.18, 'triangle', 0.1, 0.08);
  }

  public skip(): void {
    this.playTone(420, 210, 0.12, 'square', 0.06);
    this.playTone(300, 140, 0.14, 'square', 0.06, 0.08);
  }

  public flipSide(): void {
    this.playNoise(0.18, 0.1, 700);
    this.playTone(220, 880, 0.28, 'sine', 0.12);
    this.playTone(440, 1174, 0.26, 'triangle', 0.09, 0.12);
  }

  public unoCall(): void {
    this.playTone(523.25, 523.25, 0.11, 'triangle', 0.16, 0);
    this.playTone(659.25, 659.25, 0.11, 'triangle', 0.16, 0.08);
    this.playTone(783.99, 1046.5, 0.26, 'triangle', 0.18, 0.16);
  }

  public unoCaught(): void {
    this.playTone(330, 165, 0.22, 'sawtooth', 0.11, 0);
    this.playTone(220, 110, 0.28, 'sawtooth', 0.12, 0.14);
  }

  public drawPenalty(amount: number): void {
    if (amount >= 99) {
      this.mythic99();
      return;
    }
    if (amount >= 6) {
      this.playTone(130, 42, 0.42, 'sawtooth', 0.18, 0);
      this.playTone(520, 180, 0.25, 'square', 0.09, 0.05);
      this.playNoise(0.28, 0.14, 400, 0.04);
      return;
    }
    this.playTone(280, 130, 0.2, 'sawtooth', 0.11, 0);
    this.playTone(210, 95, 0.24, 'triangle', 0.12, 0.09);
  }

  public noUReflect(): void {
    this.playTone(260, 980, 0.16, 'sawtooth', 0.1, 0);
    this.playTone(980, 320, 0.18, 'triangle', 0.12, 0.12);
    this.playTone(660, 1320, 0.22, 'sine', 0.12, 0.22);
  }

  public mythic99(): void {
    // Siren + sub bass drop
    this.playTone(620, 980, 0.22, 'sawtooth', 0.12, 0);
    this.playTone(980, 620, 0.22, 'sawtooth', 0.12, 0.22);
    this.playTone(150, 32, 0.85, 'sine', 0.28, 0.05);
    this.playTone(110, 28, 0.8, 'sawtooth', 0.14, 0.08);
    this.playNoise(0.55, 0.18, 250, 0.08);
  }

  public tickUrgent(): void {
    this.playTone(880, 880, 0.06, 'sine', 0.08);
  }

  public heartbeat(): void {
    this.playTone(92, 46, 0.14, 'sine', 0.22, 0);
    this.playTone(82, 40, 0.16, 'sine', 0.18, 0.14);
  }

  public revealFlip(): void {
    this.playNoise(0.05, 0.08, 2400);
    this.playTone(520 + Math.random() * 160, 760, 0.07, 'triangle', 0.08);
  }

  public buzzer(): void {
    this.playTone(190, 145, 0.34, 'sawtooth', 0.18, 0);
    this.playTone(160, 120, 0.38, 'square', 0.12, 0.04);
  }

  public victory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.11, 0.22, 0.34, 0.5, 0.62];
    notes.forEach((n, i) => {
      this.playTone(n, n, i === notes.length - 1 ? 0.45 : 0.16, 'triangle', 0.16, times[i]);
    });
  }
}

export const soundFX = new SoundFX();
