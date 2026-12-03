import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { CarRow } from './CarRow';
import { ShipPanel } from './ShipPanel';
import { LoanHint } from '../LoanHint';
import { RepairPanel } from './RepairPanel';
import { StorageNote } from './StorageNote';
import { ContainerPanel } from './ContainerPanel';
import { containerOf } from '../../core/containers/info';

/** Garage: purchases waiting for payment and paid cars ready to ship. */
export function GarageScreen() {
  const game = useGame((s) => s.game);
  const pay = useGame((s) => s.pay);
  // Cars already in a container are listed in the container panel, not as stock to ship.
  const stock = game.garage.filter((c) => c.status === 'in_garage' && !containerOf(game, c.id));

  if (game.purchases.length === 0 && stock.length === 0 && game.containers.open.length === 0) {
    return <div class="panel" data-testid="garage-empty">{t('garage.empty')}</div>;
  }

  return (
    <section class="garage">
      {game.purchases.length > 0 && <h2 class="section-title">{t('garage.unpaid.title')}</h2>}
      {game.purchases.map((p) => (
        <CarRow key={p.lot.id} lot={p.lot} testId={`unpaid-${p.lot.id}`}>
          <p class="live-note">{t('garage.price', { price: formatYen(p.price), cost: formatYen(p.cost) })}</p>
          <button class="bid-btn small" data-testid={`pay-${p.lot.id}`} disabled={game.money < p.cost} onClick={() => pay(p.lot.id)}>
            {game.money < p.cost ? t('garage.pay.noFunds') : t('garage.pay', { amount: formatYen(p.cost) })}
          </button>
          <LoanHint need={p.cost} testId={`pay-loan-hint-${p.lot.id}`} />
        </CarRow>
      ))}
      <ContainerPanel />
      {stock.length > 0 && <h2 class="section-title">{t('garage.stock.title')}</h2>}
      {stock.map((c) => (
        <CarRow key={c.id} lot={c.lot} testId={`stock-${c.id}`}>
          <StorageNote car={c} />
          <RepairPanel car={c} kind="grade" />
          {!c.repair && <ShipPanel car={c} />}
        </CarRow>
      ))}
    </section>
  );
}
