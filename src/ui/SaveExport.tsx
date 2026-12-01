import { useState } from 'preact/hooks';
import { t } from '../i18n';
import { exportSave } from '../save/codec';
import { useGame } from '../store/gameStore';

/** "Export save": the save as an `AT1.…` string in a text field (and the clipboard, if the browser allows). */
export function SaveExport() {
  const [code, setCode] = useState<string | null>(null);
  const exportNow = () => {
    const text = exportSave(useGame.getState().game);
    setCode(text);
    navigator.clipboard?.writeText(text).catch(() => undefined); // no clipboard access: the text field is enough
  };
  return (
    <>
      <button class="btn small" data-testid="save-export" onClick={exportNow}>{t('save.export')}</button>
      {code && (
        <>
          <p class="live-note">{t('save.exported')}</p>
          <textarea class="save-code" readOnly rows={4} data-testid="save-code" value={code} onFocus={(e) => e.currentTarget.select()} />
        </>
      )}
    </>
  );
}
