import type { SoundId, SoundManifest } from '../schemas/sounds';
import type { SoundSettings } from '../store/soundPrefs';

/** Минимум WebAudio, который нужен движку (в тестах — двойник). */
export interface AudioLike {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: unknown;
  resume(): Promise<void>;
  createOscillator(): {
    type: string;
    frequency: { setValueAtTime(v: number, t: number): void; exponentialRampToValueAtTime(v: number, t: number): void };
    connect(node: unknown): void;
    start(t: number): void;
    stop(t: number): void;
  };
  createGain(): {
    gain: { setValueAtTime(v: number, t: number): void; linearRampToValueAtTime(v: number, t: number): void; exponentialRampToValueAtTime(v: number, t: number): void };
    connect(node: unknown): void;
  };
}

/**
 * Звуковой движок. Контекст создаётся только по первому касанию (`unlock`): iOS и Chrome не дают звучать до жеста игрока.
 * До этого `play` молча ничего не делает. Громкость — общая × эффекты; «выкл. звук» глушит всё.
 */
export class SoundEngine {
  private ctx: AudioLike | null = null;

  constructor(
    private readonly manifest: SoundManifest,
    private readonly settings: () => SoundSettings,
    private readonly createContext: () => AudioLike | null,
  ) {}

  /** Вызывается из обработчика первого касания. Повторные вызовы только будят приостановленный контекст. */
  unlock(): void {
    try {
      this.ctx ??= this.createContext();
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null; // no WebAudio: the game stays silent
    }
  }

  get unlocked(): boolean {
    return this.ctx !== null;
  }

  /** Сыграть звук; возвращает true, если он действительно запущен. */
  play(id: SoundId): boolean {
    const s = this.settings();
    const volume = s.master * s.sfx;
    const ctx = this.ctx;
    if (!ctx || s.muted || volume <= 0) return false;
    const def = this.manifest[id];
    try {
      const t0 = ctx.currentTime;
      for (const n of def.notes) {
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        const start = t0 + n.at;
        const end = start + n.dur;
        osc.type = def.wave;
        osc.frequency.setValueAtTime(n.freq, start);
        if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, end);
        // Short attack and an exponential tail: no clicks at note edges.
        amp.gain.setValueAtTime(0.0001, start);
        amp.gain.linearRampToValueAtTime(n.gain * volume, start + 0.005);
        amp.gain.exponentialRampToValueAtTime(0.0001, end);
        osc.connect(amp);
        amp.connect(ctx.destination);
        osc.start(start);
        osc.stop(end + 0.02);
      }
      return true;
    } catch {
      return false;
    }
  }
}
