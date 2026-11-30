import { balance } from './data';
import { createInitialState } from './core/state';
import { IndexedDbBackend, MemoryBackend, SaveManager, type SaveBackend } from './save';
import { useGame } from './store/gameStore';

function pickBackend(): SaveBackend {
  return typeof indexedDB === 'undefined' ? new MemoryBackend() : new IndexedDbBackend();
}

/** Загружает сейв (с миграцией), считает офлайн-прогресс, включает автосейв. */
export async function boot(): Promise<SaveManager> {
  const store = useGame.getState();
  const manager = new SaveManager(pickBackend(), { throttleMs: balance.autosaveThrottleMs });
  const now = Date.now();

  try {
    const loaded = await manager.load();
    store.setGame(loaded ?? createInitialState(`run-${now}`, now));
    store.tick(now);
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
      void manager.flush();
    }
  };
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && useGame.getState().tick(Date.now()));

  return manager;
}
