import { useState } from 'preact/hooks';
import { t } from '../i18n';
import { useUpdate } from '../store/updateStore';

/** A thin strip above the navigation when a new version is ready: tap to save and restart on it. */
export function UpdateBar() {
  const apply = useUpdate((s) => s.apply);
  const [busy, setBusy] = useState(false);
  if (!apply) return null;
  const run = () => {
    setBusy(true);
    apply().catch(() => setBusy(false)); // failed: let the player try again
  };
  return (
    <div role="status">
      <button class="update-bar" data-testid="update-bar" disabled={busy} onClick={run}>
        <span>{t('update.ready')}</span>
        <b>{t(busy ? 'update.applying' : 'update.apply')}</b>
      </button>
    </div>
  );
}
