// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render } from 'preact';
import { createInitialState, type GameState } from '../../core/state';
import { balance } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { Backups, setActiveBackups } from '../../save/backups';
import { exportSave } from '../../save/codec';
import { MemoryBackend } from '../../save/indexeddb';
import { useCloud } from '../../store/cloudStore';
import { useDevice } from '../../store/deviceStore';
import { time, useGame } from '../../store/gameStore';
import { SavesPanel } from './SavesPanel';
import { StorageHint } from './StorageHint';

const DAY = balance.dayLengthMinutes * 60_000;
const onDay = (day: number, money: number): GameState => {
  const s = createInitialState('saves-ui', 0);
  return { ...s, money, clock: { gameMs: day * DAY + 5, lastRealMs: 1, rewindDebtMs: 0 } };
};
const $ = (root: HTMLElement, id: string) => root.querySelector<HTMLElement>(`[data-testid=${id}]`);
const items = (root: HTMLElement) => [...root.querySelectorAll('[data-testid=saves-item]')].map((e) => e.textContent);
function mount(node = <SavesPanel />) {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(node, root);
  return root;
}

let backups: Backups;
const realNow = time.now;
beforeEach(() => {
  const backend = new MemoryBackend();
  backups = new Backups(backend, 'main', 3);
  setActiveBackups(backups);
  useGame.setState({ game: onDay(9, 999), saveEnabled: false, report: null });
  time.now = () => 777_000;
});
afterEach(() => {
  setActiveBackups(null);
  time.now = realNow;
});

describe('панель «Сохранения»', () => {
  it('копий нет — так и сказано', async () => {
    const root = mount();
    await vi.waitFor(() => expect($(root, 'saves-none')).not.toBeNull());
    expect($(root, 'saves')!.textContent).toContain(t('saves.hint', { count: balance.saveBackups }));
  });

  it('список: от новой копии к старой, снимок до обновления — в конце', async () => {
    await backups.addDaily(onDay(1, 100), 10);
    await backups.addDaily(onDay(2, 200), 20);
    await backups.savePremigration({ slot: 'main', version: 26, data: { ...onDay(0, 1), version: 26 }, updatedAt: 1 }, 30);
    const root = mount();
    await vi.waitFor(() => expect(items(root)).toHaveLength(3));
    expect(items(root)[0]).toContain(t('saves.daily', { day: 3, money: formatYen(200), date: '' }).replace(/ · $/, ''));
    expect(items(root)[1]).toContain(formatYen(100));
    expect(items(root)[2]).toContain(t('saves.premigration', { version: 26, date: '' }).replace(/ · $/, ''));
  });

  it('восстановление: подтверждение, игра заменена, без офлайн-прогресса, автосейв снова включён', async () => {
    await backups.addDaily(onDay(4, 444), 10);
    const root = mount();
    await vi.waitFor(() => expect($(root, 'saves-restore-0')).not.toBeNull());
    $(root, 'saves-restore-0')!.click();
    await vi.waitFor(() => expect($(root, 'saves-confirm')).not.toBeNull());
    expect(useGame.getState().game.money).toBe(999); // до подтверждения ничего не меняется
    $(root, 'saves-yes')!.click();
    const g = useGame.getState();
    expect(g.game.money).toBe(444);
    expect(g.game.clock).toEqual({ gameMs: 4 * DAY + 5, lastRealMs: 777_000, rewindDebtMs: 0 });
    expect(g.saveEnabled).toBe(true);
    await vi.waitFor(() => expect($(root, 'saves-note')!.textContent).toBe(t('saves.note.restored')));
  });

  it('отмена ничего не трогает; нечитаемая копия не предлагается к восстановлению', async () => {
    await backups.addDaily({ ...onDay(1, 1), staff: 'broken' } as unknown as GameState, 10); // не проходит схему
    await backups.addDaily(onDay(2, 222), 20);
    const root = mount();
    await vi.waitFor(() => expect(items(root)).toHaveLength(2));
    expect(items(root)[1]).toBe(t('saves.unreadable'));
    $(root, 'saves-restore-0')!.click();
    await vi.waitFor(() => expect($(root, 'saves-no')).not.toBeNull());
    $(root, 'saves-no')!.click();
    await vi.waitFor(() => expect($(root, 'saves-confirm')).toBeNull());
    $(root, 'saves-restore-1')!.click();
    await vi.waitFor(() => expect($(root, 'saves-note')!.textContent).toBe(t('saves.note.unreadable')));
    expect($(root, 'saves-confirm')).toBeNull();
    expect(useGame.getState().game.money).toBe(999);
  });

  it('импорт строкой: мусор — сообщение, настоящий сейв — после подтверждения', async () => {
    const root = mount();
    const area = $(root, 'saves-import-text') as HTMLTextAreaElement;
    const type = async (v: string) => {
      area.value = v;
      area.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 0)); // перерисовка с новым текстом
    };
    await type('AT1.garbage');
    expect(($(root, 'saves-import') as HTMLButtonElement).disabled).toBe(false);
    $(root, 'saves-import')!.click();
    await vi.waitFor(() => expect($(root, 'saves-note')!.textContent).toBe(t('saves.note.bad')));
    await type(exportSave(onDay(6, 666)));
    $(root, 'saves-import')!.click();
    await vi.waitFor(() => expect($(root, 'saves-yes')).not.toBeNull());
    $(root, 'saves-yes')!.click();
    expect(useGame.getState().game.money).toBe(666);
  });
});

describe('подсказка про хранилище', () => {
  beforeEach(() => {
    localStorage.clear();
    useDevice.setState({ storagePersisted: false, standalone: false });
    useCloud.setState({ email: null });
  });

  it('браузер отказал, почты нет, игра не установлена — подсказка; «Понятно» скрывает навсегда', async () => {
    const root = mount(<StorageHint />);
    expect($(root, 'storage-hint')!.textContent).toContain(t('storage.hint'));
    $(root, 'storage-hint-close')!.click();
    await vi.waitFor(() => expect($(root, 'storage-hint')).toBeNull());
    expect($(mount(<StorageHint />), 'storage-hint')).toBeNull();
  });

  it.each([
    ['хранилище постоянное', () => useDevice.setState({ storagePersisted: true })],
    ['ещё неизвестно', () => useDevice.setState({ storagePersisted: null })],
    ['игра установлена', () => useDevice.setState({ standalone: true })],
    ['почта привязана', () => useCloud.setState({ email: 'a@b.c' })],
  ])('не показывается: %s', (_, arrange) => {
    arrange();
    expect($(mount(<StorageHint />), 'storage-hint')).toBeNull();
  });
});
