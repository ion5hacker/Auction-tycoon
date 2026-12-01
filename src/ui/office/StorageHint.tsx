import { useState } from 'preact/hooks';
import { t } from '../../i18n';
import { useCloud } from '../../store/cloudStore';
import { useDevice } from '../../store/deviceStore';

const KEY = 'at.storageHint';

function dismissed(): boolean {
  try {
    return localStorage.getItem(KEY) === 'dismissed';
  } catch {
    return false;
  }
}

/**
 * The browser refused persistent storage (iOS Safari wipes sites unused for 7 days): a soft hint to install
 * the game to the home screen or link an e-mail. Hidden for installed games, linked players, and once dismissed.
 */
export function StorageHint() {
  const persisted = useDevice((s) => s.storagePersisted);
  const standalone = useDevice((s) => s.standalone);
  const email = useCloud((s) => s.email);
  const [hidden, setHidden] = useState(dismissed);
  if (persisted !== false || standalone || email || hidden) return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, 'dismissed');
    } catch {
      /* hidden until reload */
    }
    setHidden(true);
  };
  return (
    <div class="panel" data-testid="storage-hint">
      <p class="live-note">{t('storage.hint')}</p>
      <button class="btn small" data-testid="storage-hint-close" onClick={close}>{t('storage.dismiss')}</button>
    </div>
  );
}
