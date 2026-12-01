import { useState } from 'preact/hooks';
import { t } from '../../i18n';
import { useCloud } from '../../store/cloudStore';
import { useDevice } from '../../store/deviceStore';
import { useNav } from '../../store/navStore';

const KEY = 'at.linkHint';

function dismissed(): boolean {
  try {
    return localStorage.getItem(KEY) === 'dismissed';
  } catch {
    return false;
  }
}

/**
 * A short strip on the office: the cloud works without an e-mail, so progress is tied to this device — link one in Settings.
 * Gone for good once closed or linked; not shown while the storage hint (which says the same and more) is up.
 */
export function LinkHint() {
  const status = useCloud((s) => s.status);
  const email = useCloud((s) => s.email);
  const storageWarning = useDevice((s) => s.storagePersisted === false && !s.standalone);
  const open = useNav((s) => s.open);
  const [hidden, setHidden] = useState(dismissed);
  if (status === 'off' || email || storageWarning || hidden) return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, 'dismissed');
    } catch {
      /* hidden until reload */
    }
    setHidden(true);
  };
  return (
    <div class="link-hint" data-testid="link-hint">
      <button class="link-hint-open" data-testid="link-hint-open" onClick={() => open('office', 'settings')}>
        {t('cloud.linkHint')}
      </button>
      <button class="btn small" data-testid="link-hint-close" aria-label={t('storage.dismiss')} onClick={close}>
        ×
      </button>
    </div>
  );
}
