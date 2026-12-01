import { useToast } from '../store/toastStore';

/** Шум браузера, а не наша ошибка: тост не нужен. */
const IGNORED = [/ResizeObserver loop/];

/**
 * Необработанные ошибки (таймеры, обработчики, промисы) не гасят игру: пишем в консоль и показываем тост.
 * Ошибки отрисовки ловит ErrorBoundary. Автосейв подписан на стор отдельно и продолжает работать.
 */
export function installGlobalErrorHandlers(target: Pick<Window, 'addEventListener'>): void {
  target.addEventListener('error', (e: ErrorEvent) => {
    if (IGNORED.some((re) => re.test(e.message ?? ''))) return;
    useToast.getState().show('toast.error');
  });
  target.addEventListener('unhandledrejection', () => useToast.getState().show('toast.error'));
}
