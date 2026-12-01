import { useToast } from '../store/toastStore';

/** Browser noise, not our error: no toast. */
const IGNORED = [/ResizeObserver loop/];

/**
 * Unhandled errors (timers, handlers, promises) do not take the game down: the browser logs them, we show a toast.
 * Render errors are caught by ErrorBoundary. Autosave subscribes to the store separately and keeps working.
 */
export function installGlobalErrorHandlers(target: Pick<Window, 'addEventListener'>): void {
  target.addEventListener('error', (e: ErrorEvent) => {
    if (IGNORED.some((re) => re.test(e.message ?? ''))) return;
    useToast.getState().show('toast.error');
  });
  target.addEventListener('unhandledrejection', () => useToast.getState().show('toast.error'));
}
