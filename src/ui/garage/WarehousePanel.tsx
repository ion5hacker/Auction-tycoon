import { buyBlock } from '../../core/systems/warehouses';
import { warehouseRentPerDay } from '../../core/warehouses/info';
import { warehouses } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { requirementText } from '../requirements';

/** Own port warehouses: price, rent, what each gives, and buy / sell. */
export function WarehousePanel() {
  const game = useGame((s) => s.game);
  const buy = useGame((s) => s.buyWarehouse);
  const sell = useGame((s) => s.sellWarehouse);
  const rent = warehouseRentPerDay(game);
  return (
    <div class="panel" data-testid="warehouses">
      <span class="lot-title">{t('warehouse.title')}</span>
      <p class="live-note">{t('warehouse.hint')}</p>
      {rent > 0 && <p class="live-note" data-testid="warehouse-rent">{t('warehouse.rent.total', { amount: formatYen(rent) })}</p>}
      {warehouses.map((w) => {
        const owned = game.warehouses.owned.includes(w.id);
        const block = buyBlock(game, w.id);
        return (
          <div key={w.id} class="staff-row" data-owned={owned} data-testid={`warehouse-${w.id}`}>
            <span class="lot-title">{t(w.nameKey)}</span>
            <span class="lot-sub">{t(w.descKey)}</span>
            <span class="lot-sub">{t('warehouse.cost', { cost: formatYen(w.buyCost), rent: formatYen(w.rentPerDay) })}</span>
            {owned ? (
              <button class="btn small" data-testid={`warehouse-sell-${w.id}`} onClick={() => sell(w.id)}>{t('warehouse.sell')}</button>
            ) : (
              <button class="bid-btn small" data-testid={`warehouse-buy-${w.id}`} disabled={block !== null} onClick={() => buy(w.id)}>
                {block === null ? t('warehouse.buy') : t(`warehouse.blocked.${block}`)}
              </button>
            )}
            {!owned && block === 'locked' && <span class="lot-sub" data-testid={`warehouse-need-${w.id}`}>{t('requires.need', { need: requirementText(w.requires) })}</span>}
          </div>
        );
      })}
    </div>
  );
}
