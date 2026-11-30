import { fleetBuyBlock, fleetUpkeepPerDay } from '../../core/systems/fleet';
import { carrierLoad } from '../../core/logistics/quote';
import { carriers } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { requirementText } from '../requirements';

/** Own ships: price, upkeep, capacity and load, buy / sell. */
export function FleetPanel() {
  const game = useGame((s) => s.game);
  const buy = useGame((s) => s.buyShip);
  const sell = useGame((s) => s.sellShip);
  const ships = carriers.filter((c) => c.own);
  if (ships.length === 0) return null;
  const upkeep = fleetUpkeepPerDay(game);
  return (
    <div class="panel" data-testid="fleet">
      <span class="lot-title">{t('fleet.title')}</span>
      <p class="live-note">{t('fleet.hint')}</p>
      {upkeep > 0 && <p class="live-note" data-testid="fleet-upkeep">{t('fleet.upkeep.total', { amount: formatYen(upkeep) })}</p>}
      {ships.map((c) => {
        const own = c.own!;
        const owned = game.fleet.owned.includes(c.id);
        const block = fleetBuyBlock(game, c.id);
        const load = carrierLoad(game, c.id);
        return (
          <div key={c.id} class="staff-row" data-owned={owned} data-testid={`ship-${c.id}`}>
            <span class="lot-title">{t(c.nameKey)}</span>
            <span class="lot-sub">{t(c.descKey)}</span>
            <span class="lot-sub">{t('fleet.cost', { cost: formatYen(own.buyCost), upkeep: formatYen(own.upkeepPerDay) })}</span>
            {owned && <span class="lot-sub" data-testid={`ship-load-${c.id}`}>{t('fleet.load', { n: load, cap: own.capacity })}</span>}
            {owned ? (
              <button class="btn small" data-testid={`ship-sell-${c.id}`} disabled={load > 0} onClick={() => sell(c.id)}>{load > 0 ? t('fleet.sell.busy') : t('fleet.sell')}</button>
            ) : (
              <button class="bid-btn small" data-testid={`ship-buy-${c.id}`} disabled={block !== null} onClick={() => buy(c.id)}>
                {block === null ? t('fleet.buy') : t(`fleet.blocked.${block}`)}
              </button>
            )}
            {!owned && block === 'locked' && <span class="lot-sub" data-testid={`ship-need-${c.id}`}>{t('requires.need', { need: requirementText(own.requires) })}</span>}
          </div>
        );
      })}
    </div>
  );
}
