import { describe, expect, it, vi } from 'vitest';
import soundsRaw from '../assets/sounds.json';
import { SOUND_IDS, soundsSchema } from '../schemas/sounds';
import { DEFAULT_SOUND, type SoundSettings } from '../store/soundPrefs';
import { SoundEngine, type AudioLike } from './engine';

const manifest = soundsSchema.parse(soundsRaw);

/** Двойник AudioContext: записывает созданные осцилляторы и пики громкости. */
function fakeContext(state = 'running') {
  const log = { oscillators: [] as { type: string; freq: number }[], peaks: [] as number[], resumed: 0 };
  const ctx: AudioLike = {
    currentTime: 10,
    state,
    destination: {},
    resume: async () => void log.resumed++,
    createOscillator() {
      const o = { type: '', freq: 0 };
      log.oscillators.push(o);
      return {
        set type(v: string) { o.type = v; },
        get type() { return o.type; },
        frequency: { setValueAtTime: (v: number) => void (o.freq = v), exponentialRampToValueAtTime: () => {} },
        connect: () => {}, start: () => {}, stop: () => {},
      };
    },
    createGain: () => ({
      gain: { setValueAtTime: () => {}, linearRampToValueAtTime: (v: number) => void log.peaks.push(v), exponentialRampToValueAtTime: () => {} },
      connect: () => {},
    }),
  };
  return { ctx, log };
}

const engine = (settings: Partial<SoundSettings> = {}, ctx: AudioLike | null = fakeContext().ctx) => {
  const create = vi.fn(() => ctx);
  return { e: new SoundEngine(manifest, () => ({ ...DEFAULT_SOUND, ...settings }), create), create };
};

describe('звуковой движок', () => {
  it('в манифесте есть все звуки', () => {
    for (const id of SOUND_IDS) expect(manifest[id].notes.length, id).toBeGreaterThan(0);
  });

  it('до первого касания молчит; контекст создаётся один раз', () => {
    const { e, create } = engine();
    expect(e.play('bid')).toBe(false);
    expect(create).not.toHaveBeenCalled();
    e.unlock();
    e.unlock();
    expect(create).toHaveBeenCalledTimes(1);
    expect(e.play('bid')).toBe(true);
  });

  it('одна нота — один осциллятор; громкость = нота × общая × эффекты', () => {
    const { ctx, log } = fakeContext();
    const { e } = engine({ master: 0.5, sfx: 0.5 }, ctx);
    e.unlock();
    e.play('win');
    expect(log.oscillators.map((o) => o.freq)).toEqual(manifest.win.notes.map((n) => n.freq));
    expect(log.oscillators.every((o) => o.type === manifest.win.wave)).toBe(true);
    expect(log.peaks).toEqual(manifest.win.notes.map((n) => n.gain * 0.25));
  });

  it('«выкл. звук» и нулевая громкость — тишина', () => {
    for (const s of [{ muted: true }, { master: 0 }, { sfx: 0 }]) {
      const { ctx, log } = fakeContext();
      const { e } = engine(s, ctx);
      e.unlock();
      expect(e.play('money'), JSON.stringify(s)).toBe(false);
      expect(log.oscillators).toEqual([]);
    }
  });

  it('приостановленный контекст будится касанием; без WebAudio — тихо', () => {
    const { ctx, log } = fakeContext('suspended');
    const { e } = engine({}, ctx);
    e.unlock();
    expect(log.resumed).toBe(1);
    const none = engine({}, null).e;
    none.unlock();
    expect(none.play('bid')).toBe(false);
  });
});
