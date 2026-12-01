// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from 'preact';
import { SoundPanel } from './SoundPanel';
import { DEFAULT_SOUND, useSoundPrefs } from '../../store/soundPrefs';
import { onGameStep, time, useGame } from '../../store/gameStore';
import { createInitialState } from '../../core/state';

const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLInputElement | null;
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<SoundPanel />, root);
  return root;
}

beforeEach(() => {
  localStorage.clear();
  useSoundPrefs.setState(DEFAULT_SOUND);
});

describe('настройки звука', () => {
  it('«Выкл» глушит звук и блокирует ползунки; выбор запоминается на устройстве', async () => {
    const root = mount();
    $(root, 'sound-off')!.click();
    await vi.waitFor(() => expect($(root, 'sound-master')!.disabled).toBe(true));
    expect(useSoundPrefs.getState().muted).toBe(true);
    expect(JSON.parse(localStorage.getItem('at.sound')!)).toMatchObject({ muted: true });
  });

  it('ползунки — громкость 0–1 шагом 10%; вибрация выключается', async () => {
    const root = mount();
    const range = $(root, 'sound-sfx')!;
    range.value = '30';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(useSoundPrefs.getState().sfx).toBeCloseTo(0.3));
    $(root, 'vibration-off')!.click();
    await vi.waitFor(() => expect(useSoundPrefs.getState().vibration).toBe(false));
    expect(JSON.parse(localStorage.getItem('at.sound')!)).toMatchObject({ sfx: 0.3, vibration: false });
  });
});

describe('шаги игры для звука', () => {
  it('тик и действие игрока доходят до слушателей; падение слушателя игру не ломает', () => {
    time.now = () => 0;
    useGame.setState({ game: createInitialState('steps', 0), saveEnabled: false, report: null });
    const seen: (string | null)[] = [];
    const off1 = onGameStep(() => { throw new Error('boom'); });
    const off2 = onGameStep((_e, _b, _a, action) => void seen.push(action?.type ?? null));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useGame.getState().placeBid('missing');
    off1();
    off2();
    expect(seen).toEqual([null, 'bid.place']);
  });
});
