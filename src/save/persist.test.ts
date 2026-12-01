import { describe, expect, it, vi } from 'vitest';
import { requestPersistentStorage } from './persist';

describe('постоянное хранилище', () => {
  it('уже постоянное — persist не зовём', async () => {
    const persist = vi.fn(async () => false);
    expect(await requestPersistentStorage({ persisted: async () => true, persist })).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });
  it('просим: браузер разрешил или отказал', async () => {
    expect(await requestPersistentStorage({ persisted: async () => false, persist: async () => true })).toBe(true);
    expect(await requestPersistentStorage({ persisted: async () => false, persist: async () => false })).toBe(false);
  });
  it('API нет — null; ошибка — считаем отказом', async () => {
    expect(await requestPersistentStorage(undefined)).toBeNull();
    expect(await requestPersistentStorage({})).toBeNull();
    expect(await requestPersistentStorage({ persist: async () => Promise.reject(new Error('x')) })).toBe(false);
  });
});
