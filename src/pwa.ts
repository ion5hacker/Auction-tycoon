import { registerSW } from 'virtual:pwa-register';
import { useUpdate } from './store/updateStore';

const CHECK_EVERY_MS = 60 * 60_000;

/**
 * Service worker с обновлением по согласию: новая версия скачивается в фоне, игрок видит плашку «Обновить».
 * Перед перезагрузкой `beforeReload` пишет сейв (иначе последние секунды игры потерялись бы).
 * Новую версию ищем раз в час и когда игрок возвращается в игру: PWA может жить открытой днями.
 */
export function registerUpdates(beforeReload: () => Promise<void>): void {
  const updateSW = registerSW({
    onNeedRefresh() {
      useUpdate.getState().set({
        apply: async () => {
          await beforeReload();
          await updateSW(true);
        },
      });
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => void registration.update().catch(() => undefined); // нет сети — проверим позже
      setInterval(check, CHECK_EVERY_MS);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
    },
  });
}
