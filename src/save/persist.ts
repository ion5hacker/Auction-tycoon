/** Часть StorageManager, которая нужна для постоянного хранилища (подменяется в тестах). */
export type PersistApi = Partial<Pick<StorageManager, 'persist' | 'persisted'>>;

/**
 * Просит браузер не выселять IndexedDB (Safari на iOS чистит данные сайта без визита за 7 дней, если игра
 * не установлена на экран «Домой»). true — хранилище постоянное, false — отказано, null — API нет.
 */
export async function requestPersistentStorage(api: PersistApi | undefined = typeof navigator === 'undefined' ? undefined : navigator.storage): Promise<boolean | null> {
  if (!api?.persist) return null;
  try {
    if (await api.persisted?.()) return true;
    return await api.persist();
  } catch {
    return false;
  }
}

/** Игра запущена как установленное приложение (с экрана «Домой»). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || window.matchMedia?.('(display-mode: standalone)').matches === true;
}
