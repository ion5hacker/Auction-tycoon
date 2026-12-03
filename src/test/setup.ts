import { afterEach, vi } from 'vitest';

/**
 * T6: `vi.waitFor` по умолчанию ждёт 1 с — под нагрузкой (параллельные воркеры, CI) UI-тесты падали без причины.
 * Значение по умолчанию — 5 с; явный `{ timeout }` в тесте по-прежнему главнее. Зелёный тест быстрее не станет:
 * ожидание заканчивается, как только условие выполнено.
 */
export const WAIT_FOR_TIMEOUT_MS = 5_000;
const waitFor = vi.waitFor;
vi.waitFor = ((cb: Parameters<typeof waitFor>[0], options?: Parameters<typeof waitFor>[1]) =>
  waitFor(cb, typeof options === 'number' ? options : { timeout: WAIT_FOR_TIMEOUT_MS, ...options })) as typeof vi.waitFor;

/**
 * UI-тесты монтируют компоненты и уходят, а интервалы `useClockTick` живут дальше. Если такой интервал
 * срабатывает после остановки окружения jsdom, Preact планирует эффект через уже несуществующий
 * `requestAnimationFrame` — и вся прогонка заканчивается «unhandled error», хотя тесты зелёные.
 * Поэтому после каждого теста гасим все интервалы, созданные в нём, и даём отрисовке доиграть, пока окружение живо.
 */
/*
 * Корень проблемы: хуки Preact планируют эффекты через `requestAnimationFrame` с запасным таймером на 100 мс.
 * Таймер срабатывает уже после остановки jsdom и зовёт `cancelAnimationFrame`, которого больше нет.
 * Preact проверяет наличие rAF один раз при загрузке: в тестах его не показываем, и он обходится `setTimeout`.
 */
if (typeof document !== 'undefined') {
  Object.defineProperty(globalThis, 'requestAnimationFrame', { value: undefined, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'cancelAnimationFrame', { value: undefined, configurable: true, writable: true });
}

/*
 * В jsdom нет canvas: `getContext` печатает «Not implemented» на каждую отрисовку сцены, портрета и карты — десятки строк,
 * за которыми не видно настоящих предупреждений. Компоненты и так переживают null (контекста нет — не рисуют);
 * тесты, которым нужен контекст, подменяют метод сами.
 */
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
}

const live = new Set<Parameters<typeof clearInterval>[0]>();
if (typeof document !== 'undefined') {
  const set = globalThis.setInterval;
  const clear = globalThis.clearInterval;
  globalThis.setInterval = ((...args: Parameters<typeof setInterval>) => {
    const id = set(...args);
    live.add(id);
    return id;
  }) as typeof setInterval;
  globalThis.clearInterval = ((id?: Parameters<typeof clearInterval>[0]) => {
    if (id !== undefined) live.delete(id);
    clear(id);
  }) as typeof clearInterval;
  afterEach(async () => {
    for (const id of live) clear(id);
    live.clear();
    // Дать Preact дорисовать то, что запланировал последний setState теста, пока окружение живо.
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
  });
}
