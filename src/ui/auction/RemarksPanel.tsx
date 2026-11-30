import { hasStaff } from '../../core/staff/effects';
import type { Lot } from '../../core/lots/types';
import { remarkById } from '../../data';
import { t } from '../../i18n';
import { useGame } from '../../store/gameStore';

/** Inspector's remarks: Japanese text until a translator is hired, then translated with a signal color. */
export function RemarksPanel({ lot }: { lot: Lot }) {
  const translated = useGame((s) => hasStaff(s.game, 'translator'));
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
                {t(translated ? r.textKey : r.jaKey)}
              </li>
            );
          })}
        </ul>
      )}
      {!translated && lot.remarks.length > 0 && <p class="live-note" data-testid="remarks-hint">{t('remarks.needTranslator')}</p>}
    </div>
  );
}
