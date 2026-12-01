import { goalShare, goalValue, legacyGoals } from '../../core/achievements/progress';
import { bonusModels, collectedModels } from '../../core/collection/info';
import type { GameState } from '../../core/state';
import { achievements, balance, carById, countryById } from '../../data';
import type { Achievement, DealRecord } from '../../schemas/achievements';
import { t } from '../../i18n';
import { formatPercent, formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';

const MONEY_GOALS = new Set(['profit', 'bestDeal']);

/** "12 / 50" or "¥1.2M / ¥10M" for money goals. */
function goalText(game: GameState, a: Achievement): string {
  const v = Math.min(goalValue(game, a.goal.kind), a.goal.target);
  const f = (n: number) => (MONEY_GOALS.has(a.goal.kind) ? formatYen(n) : String(n));
  return t('achievements.progress', { value: f(v), target: f(a.goal.target) });
}

function GoalRow({ game, a }: { game: GameState; a: Achievement }) {
  const done = game.achievements.done.includes(a.id);
  const share = goalShare(game, a);
  return (
    <div data-testid={`ach-${a.id}`} data-done={done}>
      <p class="live-note">{t(a.nameKey)} · {t(a.descKey)}</p>
      <div class="xp-bar" role="progressbar" aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div class="xp-fill" style={{ width: `${Math.round(share * 20) * 5}%` }} />
      </div>
      <p class="live-leader" data-leader={done ? 'player' : undefined}>{done ? t('achievements.done') : goalText(game, a)}</p>
    </div>
  );
}

/** Gen's legacy: the big goals of the empire; when all are met, the final scene plays. */
export function LegacyPanel() {
  const game = useGame((s) => s.game);
  const goals = legacyGoals();
  const met = goals.filter((a) => game.achievements.done.includes(a.id)).length;
  return (
    <div class="panel" data-testid="legacy">
      <span class="lot-title">{t('legacy.title')}</span>
      <p class="live-note" data-testid="legacy-state">{game.achievements.legacyDone ? t('legacy.complete') : t('legacy.progress', { n: met, total: goals.length })}</p>
      {goals.map((a) => <GoalRow key={a.id} game={game} a={a} />)}
    </div>
  );
}

/** Ordinary achievements: unlocked first, then the rest with progress. */
export function AchievementsPanel() {
  const game = useGame((s) => s.game);
  const list = achievements.filter((a) => !a.legacy);
  const sorted = [...list.filter((a) => game.achievements.done.includes(a.id)), ...list.filter((a) => !game.achievements.done.includes(a.id))];
  return (
    <div class="panel" data-testid="achievements">
      <span class="lot-title">{t('achievements.title', { n: list.filter((a) => game.achievements.done.includes(a.id)).length, total: list.length })}</span>
      {sorted.map((a) => <GoalRow key={a.id} game={game} a={a} />)}
    </div>
  );
}

const recordText = (r: DealRecord) =>
  t('records.deal', { car: t(carById.get(r.modelId)?.nameKey ?? r.modelId), country: t(countryById.get(r.countryId)?.nameKey ?? r.countryId), profit: formatYen(r.profit) });

/** Statistics the sales journal does not keep forever: best deal, the most expensive mistake, models and countries. */
export function RecordsPanel() {
  const game = useGame((s) => s.game);
  const { best, worst, models, countries } = game.achievements;
  return (
    <div class="panel" data-testid="records">
      <span class="lot-title">{t('records.title')}</span>
      <p class="live-note" data-testid="records-best">{t('records.best')}: {best ? recordText(best) : t('records.none')}</p>
      <p class="live-note" data-testid="records-worst">{t('records.worst')}: {worst ? recordText(worst) : t('records.noMistake')}</p>
      <p class="live-note" data-testid="records-totals">
        {t('records.totals', { deals: game.sales.stats.deals, profit: formatYen(game.sales.stats.profit), models: models.length, allModels: carById.size, countries: countries.length })}
      </p>
    </div>
  );
}

/** The garage collection: cars kept instead of sold, and the bonus every distinct model gives. */
export function CollectionPanel() {
  const game = useGame((s) => s.game);
  const cars = game.collection.cars;
  if (cars.length === 0) return <div class="panel" data-testid="collection-empty">{t('collection.none')}</div>;
  const salePct = balance.collection.perModel.filter((e) => e.stat === 'salePrice').reduce((n, e) => n + e.mod, 0) * bonusModels(game);
  return (
    <div class="panel" data-testid="collection">
      <span class="lot-title">{t('collection.title', { n: collectedModels(game).length, max: balance.collection.maxModels })}</span>
      <p class="live-leader" data-leader="player" data-testid="collection-bonus">{t('collection.bonus', { pct: formatPercent(salePct) })}</p>
      {cars.map((c) => (
        <p key={c.carId} class="live-note" data-testid={`kept-${c.carId}`}>
          {t('collection.car', { car: t(carById.get(c.modelId)?.nameKey ?? c.modelId), year: c.year, grade: c.grade, cost: formatYen(c.cost) })}
        </p>
      ))}
    </div>
  );
}
