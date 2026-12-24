type AudioTask = (ctx: AudioContext, output: AudioNode) => void;

interface QueuedTask {
  fn: AudioTask;
  expiresAt: number;
}

class SoundFX {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlockedOnce = false;
  private resuming = false;
  private pendingQueue: QueuedTask[] = [];
  private activeVoices = 0;
  private readonly maxVoices = 24;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      try {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.92, this.ctx.currentTime, 0.015);
      } catch {
        // ignore
      }
    }
    if (!muted) {
      this.unlock();
    } else {
      this.pendingQueue = [];
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private getAudioCtor(): typeof AudioContext | null {
    if (typeof window === 'undefined') return null;
    const w = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    return w.AudioContext || w.webkitAudioContext || null;
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.92;

    // Gentle limiter/compressor prevents clipping or mobile speaker ducking when effects overlap
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 18;
    comp.ratio.value = 6;
    comp.attack.value = 0.005;
    comp.release.value = 0.12;

    master.connect(comp);
    comp.connect(ctx.destination);

    this.masterGain = master;
    this.compressor = comp;

    // Cache a single 1s white-noise buffer per context to avoid GC/allocation spikes
    const len = Math.max(1, ctx.sampleRate);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;

    ctx.onstatechange = () => {
      if (ctx.state === 'running') {
        this.flushQueue();
      }
    };
  }

  private ensureContext(): AudioContext | null {
    const AudioCtx = this.getAudioCtor();
    if (!AudioCtx) return null;

    if (!this.ctx || this.ctx.state === 'closed') {
      try {
        this.ctx = new AudioCtx();
        this.buildGraph(this.ctx);
        this.unlockedOnce = false;
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  private playSilentWakePulse(ctx: AudioContext): void {
    try {
      const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.onended = () => {
        try {
          src.disconnect();
        } catch {
          // ignore
        }
      };
      src.start(0);
      this.unlockedOnce = true;
    } catch {
      // ignore
    }
  }

  private flushQueue(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    if (this.muted) {
      this.pendingQueue = [];
      return;
    }
    const nowMs = Date.now();
    const items = this.pendingQueue;
    this.pendingQueue = [];
    for (const item of items) {
      if (item.expiresAt >= nowMs) {
        try {
          item.fn(this.ctx, this.masterGain);
        } catch {
          // ignore
        }
      }
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const state = ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      if (!this.resuming) {
        this.resuming = true;
        ctx
          .resume()
          .then(() => {
            this.resuming = false;
            if (!this.unlockedOnce && ctx.state === 'running') {
              this.playSilentWakePulse(ctx);
            }
            this.flushQueue();
          })
          .catch(() => {
            this.resuming = false;
          });
      }
    } else if (state === 'running') {
      if (!this.unlockedOnce) {
        this.playSilentWakePulse(ctx);
      }
      this.flushQueue();
    }
  }

  private withCtx(fn: AudioTask): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (ctx.state === 'running') {
      try {
        fn(ctx, this.masterGain);
      } catch {
        // ignore single-sound scheduling errors
      }
      return;
    }

    // Queue briefly while AudioContext resumes so click/card sounds aren't silently dropped
    if (this.pendingQueue.length > 16) {
      this.pendingQueue.shift();
    }
    this.pendingQueue.push({ fn, expiresAt: Date.now() + 450 });
    this.unlock();
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.14,
    delay = 0
  ): void {
    const safeDur = Math.max(0.02, duration);
    const safeDelay = Math.max(0, delay);
    const safeStart = Math.max(25, freqStart);
    const safeEnd = Math.max(25, freqEnd);
    const safePeak = Math.max(0.002, Math.min(0.45, gainPeak));

    this.withCtx((ctx, output) => {
      if (this.activeVoices >= this.maxVoices) return;
      this.activeVoices++;

      const now = ctx.currentTime + safeDelay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(safeStart, now);
      if (safeEnd !== safeStart) {
        osc.frequency.exponentialRampToValueAtTime(safeEnd, now + safeDur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(safePeak, now + Math.min(0.015, safeDur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);

      osc.connect(gain);
      gain.connect(output);
      osc.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };
      osc.start(now);
      osc.stop(now + safeDur + 0.02);
    });
  }

  private playNoise(duration: number, gainPeak = 0.08, highpass = 900, delay = 0): void {
    const safeDur = Math.max(0.02, Math.min(0.9, duration));
    const safeDelay = Math.max(0, delay);
    const safePeak = Math.max(0.002, Math.min(0.35, gainPeak));

    this.withCtx((ctx, output) => {
      if (!this.noiseBuffer || this.activeVoices >= this.maxVoices) return;
      this.activeVoices++;

      const now = ctx.currentTime + safeDelay;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = highpass;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(safePeak, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(output);

      const maxOffset = Math.max(0, this.noiseBuffer.duration - safeDur - 0.01);
      const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

      src.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        try {
          src.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };
      src.start(now, offset, safeDur + 0.01);
    });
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
