import { useEffect } from 'preact/hooks';
import { t } from '../i18n';
import { useToast } from '../store/toastStore';

/** How long a toast stays; tests shorten it. */
export const toastTiming = { hideAfterMs: 4000 };

/** A thin strip above the navigation; hides itself, or on tap. */
export function Toast() {
  const { key, params, seq, hide } = useToast();
  useEffect(() => {
    if (!key) return;
    const id = setTimeout(hide, toastTiming.hideAfterMs);
    return () => clearTimeout(id);
  }, [key, seq, hide]);
  if (!key) return null;
  return (
    <div role="status">
      <button class="toast" data-testid="toast" onClick={hide}>
        {t(key, params)}
      </button>
    </div>
  );
}
