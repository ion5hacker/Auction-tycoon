import { worldEventById } from '../data';
import { t } from '../i18n';
import { formatDuration, formatYen } from '../i18n/format';
import { useGame } from '../store/gameStore';
import { crewWorkLine } from './office/crewWork';

/** "While you were away": what happened during the catch-up and what is waiting for the player. */
export function AwayReport() {
  const r = useGame((s) => s.report);
  const dismiss = useGame((s) => s.dismissReport);
  if (!r) return null;
  const lines: [string, string][] = [];
  const add = (key: string, params: Record<string, string | number>, n = 1) => n > 0 && lines.push([key, t(key, params)]);
  add('away.lotsWon', { count: r.lotsWon }, r.lotsWon);
  add('away.carsSold', { count: r.carsSold, profit: formatYen(r.salesProfit) }, r.carsSold);
  add('away.shipsArrived', { count: r.shipsArrived }, r.shipsArrived);
  add('away.shipsDamaged', { count: r.shipsDamaged }, r.shipsDamaged);
  add('away.ordersDone', { count: r.ordersDone }, r.ordersDone);
  add('away.ordersFailed', { count: r.ordersFailed }, r.ordersFailed);
  add('away.questsDone', { count: r.questsDone }, r.questsDone);
  add('away.staffLeft', { count: r.staffLeft }, r.staffLeft);
  add('away.biddersDropped', { count: r.biddersDropped }, r.biddersDropped);
  if (r.rankUp) add('away.rankUp', { rank: r.rankUp });
  if (r.levelUp) add('away.levelUp', { level: r.levelUp });
  const crew = crewWorkLine(r.crew);
  if (crew) lines.push(['away.crew', crew]);
  const quiet = lines.length === 0 && r.worldEvents.length === 0;
  return (
    <div class="modal" role="dialog" aria-modal="true" data-testid="away">
      <div class="panel modal-body">
        <span class="lot-title">{t('away.title')}</span>
        <p class="live-note" data-testid="away-time">{t(r.capped ? 'away.timeCapped' : 'away.time', { time: formatDuration(r.awayMs) })}</p>
        <p class="live-leader" data-leader={r.moneyDelta >= 0 ? 'player' : undefined} data-testid="away-money">{t('away.money', { delta: `${r.moneyDelta > 0 ? '+' : ''}${formatYen(r.moneyDelta)}` })}</p>
        {lines.map(([k, text]) => <p key={k} class="live-note" data-testid={k}>{text}</p>)}
        {r.worldEvents.map((id) => <p key={id} class="live-note" data-testid={`away-event-${id}`}>{t('away.worldEvent', { name: t(worldEventById.get(id)?.nameKey ?? 'away.title') })}</p>)}
        {quiet && <p class="live-note">{t('away.quiet')}</p>}
        {(r.waiting.arrived > 0 || r.waiting.unpaid > 0 || r.waiting.orders > 0) && <p class="live-note" data-testid="away-waiting">{t('away.waiting', { arrived: r.waiting.arrived, unpaid: r.waiting.unpaid, orders: r.waiting.orders })}</p>}
        <button class="bid-btn" data-testid="away-close" onClick={dismiss}>{t('away.close')}</button>
      </div>
    </div>
  );
}
