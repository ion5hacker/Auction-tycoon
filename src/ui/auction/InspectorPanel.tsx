import { inspectorReport } from '../../core/lots/inspect';
import type { Lot } from '../../core/lots/types';
import { meetsRequires } from '../../core/requires';
import { staffRoleById } from '../../data';
import { t } from '../../i18n';
import { useGame } from '../../store/gameStore';
import { useGameValue } from '../useGameValue';

/**
 * The inspector's check before bidding: a suspected fraud (odometer, rebuilt body, flood) or "found nothing" —
 * which is no guarantee. Without an inspector: a hint to hire one, once the rank allows it.
 */
export function InspectorPanel({ lot }: { lot: Lot }) {
  // The report changes only with staff, not with every tick.
  const report = useGameValue((g) => inspectorReport(g, lot));
  const canHire = useGame((s) => {
    const role = staffRoleById.get('inspector');
    return !!role && meetsRequires(s.game, role.requires);
  });
  if (!report && !canHire) return null;
  return (
    <div class="panel" data-testid="inspector">
      <h3 class="limit-title">{t('inspector.title')}</h3>
      {!report ? (
        <p class="live-note" data-testid="inspector-hint">{t('inspector.hint')}</p>
      ) : report.kind === 'suspect' ? (
        <p class="live-leader" data-leader="rival" data-testid="inspector-suspect">{t('inspector.suspect', { what: t(`fraud.${report.fraud}`) })}</p>
      ) : (
        <p class="live-note" data-testid="inspector-clean">{t('inspector.clean')}</p>
      )}
    </div>
  );
}
