import { repairBlock, repairQuote, type RepairKind } from '../../core/repair/quote';
import type { Car } from '../../core/logistics/types';
import { t } from '../../i18n';
import { formatDuration, formatPercent, formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { useClockTick } from '../useClockTick';

/**
 * Repair for a car: prep in the Japanese yard (grade one step up, price follows) or fixing transit damage after arrival.
 * Shows the quote and starts the job; while it runs — what is being done and how long is left. Nothing if no job applies.
 */
export function RepairPanel({ car, kind }: { car: Car; kind: RepairKind }) {
  const game = useGame((s) => s.game);
  const repair = useGame((s) => s.repairCar);
  useClockTick(car.repair !== undefined);
  if (car.repair) {
    return (
      <p class="live-note" data-testid={`repairing-${car.id}`}>
        {t(`repair.busy.${car.repair.kind}`, { time: formatDuration(car.repair.untilMs - game.clock.gameMs) })}
      </p>
    );
  }
  const q = repairQuote(game, car, kind);
  if (!q) return null;
  const block = repairBlock(game, car, kind);
  if (block === 'busy' || block === 'place') return null;
  const label =
    kind === 'grade'
      ? t('repair.grade', { from: car.lot.grade, to: q.grade ?? '', cost: formatYen(q.cost), time: formatDuration(q.ms) })
      : t('repair.damage', { damage: formatPercent(car.damage), cost: formatYen(q.cost), time: formatDuration(q.ms) });
  return (
    <button class="btn small" data-testid={`repair-${car.id}`} disabled={block !== null} onClick={() => repair(car.id, kind)}>
      {block === 'funds' ? t('repair.funds', { cost: formatYen(q.cost) }) : label}
    </button>
  );
}
