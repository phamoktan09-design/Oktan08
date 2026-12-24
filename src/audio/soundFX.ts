type AudioTask = (ctx: AudioContext, output: AudioNode) => void;

interface QueuedTask {
  fn: AudioTask;
  expiresAt: number;
}

// Tiny valid silent PCM WAV (44 bytes header + 2 samples) to wake iOS/Android playback routing
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

class SoundFX {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private hasGesture = false;
  private unlockedOnce = false;
  private htmlAudioWoken = false;
  private silentAudio: HTMLAudioElement | null = null;
  private resuming = false;
  private resumeTimer: number | null = null;
  private pendingQueue: QueuedTask[] = [];
  private activeVoices = 0;
  private readonly maxVoices = 24;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      try {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : 1.0, this.ctx.currentTime, 0.015);
      } catch {
        // ignore
      }
    }
    if (!muted) {
      if (this.hasGesture) {
        this.unlock();
      }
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

  private setPlaybackAudioSession(): void {
    if (typeof navigator === 'undefined') return;
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Unsupported browser or restricted context
    }
  }

  private wakeHtmlAudioOnce(): void {
    if (this.htmlAudioWoken || typeof Audio === 'undefined') return;
    this.htmlAudioWoken = true;
    try {
      const el = new Audio(SILENT_WAV_DATA_URI);
      el.setAttribute('playsinline', 'true');
      el.volume = 0.01;
      this.silentAudio = el;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Allow retry on next user gesture
          this.htmlAudioWoken = false;
        });
      }
    } catch {
      this.htmlAudioWoken = false;
    }
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 1.0;

    // Gentle limiter/compressor keeps overlapping sounds punchy on tiny phone speakers without clipping
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 16;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.1;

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
        this.clearResumeGuard();
        this.flushQueue();
      }
    };
  }

  private clearResumeGuard(): void {
    this.resuming = false;
    if (this.resumeTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
  }

  private ensureContext(): AudioContext | null {
    // Do NOT create AudioContext before the first real user gesture so mobile/desktop browsers never emit
    // autoplay-blocked warnings or trap the context in a permanently suspended state.
    if (!this.hasGesture) return null;

    const AudioCtx = this.getAudioCtor();
    if (!AudioCtx) return null;

    if (!this.ctx || (this.ctx.state as string) === 'closed') {
      try {
        this.ctx = new AudioCtx();
        this.buildGraph(this.ctx);
        this.unlockedOnce = false;
        this.clearResumeGuard();
        this.activeVoices = 0;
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
    this.hasGesture = true;
    this.setPlaybackAudioSession();
    this.wakeHtmlAudioOnce();

    const ctx = this.ensureContext();
    if (!ctx) return;

    const state = ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      if (!this.resuming) {
        this.resuming = true;
        // Safety fallback if a mobile browser hangs the resume() promise indefinitely
        if (typeof window !== 'undefined') {
          if (this.resumeTimer !== null) window.clearTimeout(this.resumeTimer);
          this.resumeTimer = window.setTimeout(() => {
            this.resuming = false;
            this.resumeTimer = null;
          }, 1000);
        }
        ctx
          .resume()
          .then(() => {
            this.clearResumeGuard();
            if (!this.unlockedOnce && ctx.state === 'running') {
              this.playSilentWakePulse(ctx);
            }
            this.flushQueue();
          })
          .catch(() => {
            this.clearResumeGuard();
          });
      }
    } else if (state === 'running') {
      if (!this.unlockedOnce) {
        this.playSilentWakePulse(ctx);
      }
      this.flushQueue();
    }
  }

  public getDiagnostics(): { hasGesture: boolean; state: string; muted: boolean; activeVoices: number } {
    return {
      hasGesture: this.hasGesture,
      state: this.ctx ? (this.ctx.state as string) : 'idle',
      muted: this.muted,
      activeVoices: this.activeVoices,
    };
  }

  private withCtx(fn: AudioTask): void {
    if (this.muted || !this.hasGesture) return;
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
    this.pendingQueue.push({ fn, expiresAt: Date.now() + 650 });
    this.unlock();
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.2,
    delay = 0
  ): void {
    const safeDur = Math.max(0.02, duration);
    const safeDelay = Math.max(0, delay);
    const safeStart = Math.max(30, freqStart);
    const safeEnd = Math.max(30, freqEnd);
    const safePeak = Math.max(0.005, Math.min(0.6, gainPeak));

    this.withCtx((ctx, output) => {
      if (this.activeVoices >= this.maxVoices) return;
      this.activeVoices++;
      let cleaned = false;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };

      const now = ctx.currentTime + safeDelay;
      osc.type = type;
      osc.frequency.setValueAtTime(safeStart, now);
      if (safeEnd !== safeStart) {
        osc.frequency.exponentialRampToValueAtTime(safeEnd, now + safeDur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(safePeak, now + Math.min(0.012, safeDur * 0.22));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);

      osc.connect(gain);
      gain.connect(output);
      osc.onended = cleanup;

      // Safety cleanup timer if onended fails to fire after mobile tab/app backgrounding
      if (typeof window !== 'undefined') {
        window.setTimeout(cleanup, Math.ceil((safeDelay + safeDur + 0.35) * 1000));
      }

      osc.start(now);
      osc.stop(now + safeDur + 0.025);
    });
  }

  private playNoise(duration: number, gainPeak = 0.14, highpass = 900, delay = 0): void {
    const safeDur = Math.max(0.02, Math.min(0.9, duration));
    const safeDelay = Math.max(0, delay);
    const safePeak = Math.max(0.005, Math.min(0.5, gainPeak));

    this.withCtx((ctx, output) => {
      if (!this.noiseBuffer || this.activeVoices >= this.maxVoices) return;
      this.activeVoices++;
      let cleaned = false;

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = highpass;

      const gain = ctx.createGain();

      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        try {
          src.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };

      const now = ctx.currentTime + safeDelay;
      gain.gain.setValueAtTime(safePeak, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(output);

      const maxOffset = Math.max(0, this.noiseBuffer.duration - safeDur - 0.01);
      const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

      src.onended = cleanup;
      if (typeof window !== 'undefined') {
        window.setTimeout(cleanup, Math.ceil((safeDelay + safeDur + 0.35) * 1000));
      }

      src.start(now, offset, safeDur + 0.01);
    });
  }

  public testChime(): void {
    this.unlock();
    if (this.muted) return;
    this.playTone(587.33, 587.33, 0.14, 'triangle', 0.28, 0);
    this.playTone(880, 1046.5, 0.24, 'triangle', 0.3, 0.1);
  }

  public shuffle(): void {
    for (let i = 0; i < 6; i++) {
      this.playNoise(0.055, 0.14, 1200, i * 0.055);
      this.playTone(280 + i * 38, 160, 0.045, 'triangle', 0.1, i * 0.055);
    }
  }

  public cardPlay(): void {
    const jitter = 0.92 + Math.random() * 0.16;
    this.playNoise(0.065, 0.2, 1500);
    this.playTone(420 * jitter, 175 * jitter, 0.1, 'triangle', 0.24);
    this.playTone(820 * jitter, 520 * jitter, 0.045, 'sine', 0.09);
  }

  public cardDraw(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    this.playNoise(0.075, 0.15, 1800);
    this.playTone(300 * jitter, 520 * jitter, 0.09, 'triangle', 0.16);
  }

  public reverse(): void {
    this.playTone(620, 260, 0.16, 'sawtooth', 0.14);
    this.playTone(320, 760, 0.2, 'triangle', 0.2, 0.08);
  }

  public skip(): void {
    this.playTone(480, 240, 0.13, 'square', 0.12);
    this.playTone(340, 170, 0.15, 'square', 0.12, 0.08);
  }

  public flipSide(): void {
    this.playNoise(0.18, 0.18, 700);
    this.playTone(260, 920, 0.28, 'sine', 0.24);
    this.playTone(520, 1220, 0.26, 'triangle', 0.18, 0.12);
  }

  public unoCall(): void {
    this.playTone(523.25, 523.25, 0.12, 'triangle', 0.28, 0);
    this.playTone(659.25, 659.25, 0.12, 'triangle', 0.28, 0.08);
    this.playTone(783.99, 1046.5, 0.28, 'triangle', 0.32, 0.16);
  }

  public unoCaught(): void {
    this.playTone(360, 175, 0.22, 'sawtooth', 0.2, 0);
    this.playTone(240, 120, 0.28, 'sawtooth', 0.22, 0.14);
  }

  public drawPenalty(amount: number): void {
    if (amount >= 99) {
      this.mythic99();
      return;
    }
    if (amount >= 6) {
      this.playTone(170, 62, 0.42, 'sawtooth', 0.28, 0);
      this.playTone(560, 210, 0.26, 'square', 0.16, 0.05);
      this.playNoise(0.28, 0.22, 400, 0.04);
      return;
    }
    this.playTone(320, 150, 0.2, 'sawtooth', 0.2, 0);
    this.playTone(240, 115, 0.24, 'triangle', 0.22, 0.09);
  }

  public noUReflect(): void {
    this.playTone(300, 1040, 0.16, 'sawtooth', 0.18, 0);
    this.playTone(1040, 360, 0.18, 'triangle', 0.22, 0.12);
    this.playTone(660, 1320, 0.24, 'sine', 0.22, 0.22);
  }

  public mythic99(): void {
    // Siren + punchy drop tuned to stay clear on mobile speakers
    this.playTone(660, 1040, 0.22, 'sawtooth', 0.22, 0);
    this.playTone(1040, 660, 0.22, 'sawtooth', 0.22, 0.22);
    this.playTone(190, 48, 0.85, 'sine', 0.4, 0.05);
    this.playTone(150, 42, 0.8, 'sawtooth', 0.22, 0.08);
    this.playNoise(0.55, 0.26, 260, 0.08);
  }

  public tickUrgent(): void {
    this.playTone(960, 960, 0.065, 'triangle', 0.18);
  }

  public heartbeat(): void {
    this.playTone(120, 58, 0.14, 'sine', 0.34, 0);
    this.playTone(105, 52, 0.16, 'sine', 0.28, 0.14);
  }

  public revealFlip(): void {
    this.playNoise(0.055, 0.16, 2100);
    this.playTone(560 + Math.random() * 160, 820, 0.08, 'triangle', 0.18);
  }

  public buzzer(): void {
    this.playTone(210, 155, 0.34, 'sawtooth', 0.26, 0);
    this.playTone(180, 130, 0.38, 'square', 0.18, 0.04);
  }

  public victory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.11, 0.22, 0.34, 0.5, 0.62];
    notes.forEach((n, i) => {
      this.playTone(n, n, i === notes.length - 1 ? 0.48 : 0.17, 'triangle', 0.28, times[i]);
    });
  }
}

export const soundFX = new SoundFX();
