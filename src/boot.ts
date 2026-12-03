import { balance } from './data';
import { createInitialState, type GameState } from './core/state';
import { CloudController, setCloud } from './cloud/controller';
import { Backups, IndexedDbBackend, isStandalone, MemoryBackend, requestPersistentStorage, SaveManager, setActiveBackups, type SaveBackend } from './save';
import { useDevice } from './store/deviceStore';
import { useGame } from './store/gameStore';
import { useToast } from './store/toastStore';

/**
 * Облако: вход, синк при запуске, фоновая отправка. Любая ошибка (нет сети, нет проекта) — игра идёт локально.
 * Supabase (≈ 270 KB) грузится отдельным чанком уже после первой отрисовки.
 */
async function startCloud(local: SaveBackend, manager: SaveManager): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const { cloudClient } = await import('./cloud/client');
  const onPulled = (state: GameState) => {
    useGame.getState().setGame(state);
    useGame.getState().catchUp(Date.now());
  };
  const c = new CloudController(local, { onPulled }, cloudClient());
  setCloud(c);
  void manager.flush().then(() => c.start(), () => undefined); // локальная запись не удалась — о ней уже сказал onError
  let last = Date.now();
  const push = () => {
    last = Date.now();
    void manager.flush().then(() => c.push(), () => undefined);
  };
  useGame.subscribe((s, prev) => {
    if (s.saveEnabled && s.game !== prev.game && Date.now() - last >= balance.cloudPushThrottleMs) push();
  });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && push());
}

function pickBackend(): SaveBackend {
  return typeof indexedDB === 'undefined' ? new MemoryBackend() : new IndexedDbBackend();
}

/** Загружает сейв (с миграцией), считает офлайн-прогресс, включает автосейв. */
export async function boot(): Promise<SaveManager> {
  const store = useGame.getState();
  const local = pickBackend();
  const backups = new Backups(local);
  setActiveBackups(backups);
  const manager = new SaveManager(local, { throttleMs: balance.autosaveThrottleMs, backups, onError: () => useToast.getState().show('save.error'), onInvalid: () => useToast.getState().show('save.invalid') });
  useDevice.getState().set({ standalone: isStandalone() });
  void requestPersistentStorage().then((storagePersisted) => useDevice.getState().set({ storagePersisted }));
  const now = Date.now();

  try {
    const loaded = await manager.load();
    store.setGame(loaded ?? createInitialState(`run-${now}`, now));
    store.catchUp(now);
  } catch (err) {
    console.error('save load failed', err);
    store.setGame(createInitialState(`run-${now}`, now));
    store.setSaveEnabled(false); // не затираем повреждённый/новый сейв
  }

  useGame.subscribe((s, prev) => {
    if (s.saveEnabled && s.game !== prev.game) manager.requestSave(s.game);
  });
  const flush = () => {
    if (useGame.getState().saveEnabled) {
      manager.requestSave(useGame.getState().game);
      void manager.flush().catch(() => undefined);
    }
  };
  // Ушли из игры — записать сейв; вернулись — догнать время (сводка «пока тебя не было»).
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? flush() : useGame.getState().catchUp(Date.now())));
  addEventListener('pagehide', flush);

  if (useGame.getState().saveEnabled && typeof indexedDB !== 'undefined') {
    startCloud(local, manager).catch((err: unknown) => console.error('cloud load failed', err)); // чанк не загрузился — играем локально
  }
  return manager;
}
