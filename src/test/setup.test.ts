import { describe, expect, it, vi } from 'vitest';
import { WAIT_FOR_TIMEOUT_MS } from './setup';

describe('настройка тестов (T6)', () => {
  it('vi.waitFor по умолчанию ждёт дольше секунды; явный timeout главнее', async () => {
    let n = 0;
    const t0 = performance.now();
    // условие станет верным через ~1,3 с — стандартные 1 с упали бы
    await vi.waitFor(() => {
      n++;
      if (performance.now() - t0 < 1300) throw new Error('not yet');
    });
    expect(n).toBeGreaterThan(1);
    expect(WAIT_FOR_TIMEOUT_MS).toBeGreaterThan(1000);
    await expect(vi.waitFor(() => { throw new Error('never'); }, { timeout: 50 })).rejects.toThrow('never');
  });
});
