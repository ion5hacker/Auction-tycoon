import { hasStaff } from '../../core/staff/effects';
import type { Lot } from '../../core/lots/types';
import { remarkById } from '../../data';
import { t } from '../../i18n';
import { useEffect } from 'preact/hooks';
import { useGame } from '../../store/gameStore';

/** Inspector's remarks: fictional auction jargon until a translator is hired, then translated with a signal color. */
export function RemarksPanel({ lot }: { lot: Lot }) {
  const translated = useGame((s) => hasStaff(s.game, 'translator'));
  const cue = useGame((s) => s.storyCue);
  const untranslated = !translated && lot.remarks.length > 0;
  // Remarks the player cannot read: the inspector's scene (plays once; later cues change nothing).
  useEffect(() => {
    if (untranslated) cue('remarks_untranslated');
  }, [untranslated, cue]);
  return (
    <div class="panel" data-testid="remarks">
      <h3 class="limit-title">{t('remarks.title')}</h3>
      {lot.remarks.length === 0 ? (
        <p class="live-note" data-testid="remarks-none">{t('remarks.none')}</p>
      ) : (
        <ul class="remark-list">
          {lot.remarks.map((id) => {
            const r = remarkById.get(id);
            if (!r) return null;
            return (
              <li key={id} data-testid={`remark-${id}`} data-signal={translated ? r.signal : 'unknown'}>
                {t(translated ? r.textKey : r.jargonKey)}
              </li>
            );
          })}
        </ul>
      )}
      {!translated && lot.remarks.length > 0 && <p class="live-note" data-testid="remarks-hint">{t('remarks.needTranslator')}</p>}
    </div>
  );
}
