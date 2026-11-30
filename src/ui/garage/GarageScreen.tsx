import { countries } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { shippingFee } from '../../core/systems/logistics';
import { useGame } from '../../store/gameStore';
import { CarRow } from './CarRow';

const country = countries[0]!; // MVP: a single export country; picker comes with more countries

/** Garage: purchases waiting for payment and paid cars ready to ship. */
export function GarageScreen() {
  const game = useGame((s) => s.game);
  const pay = useGame((s) => s.pay);
  const shipCar = useGame((s) => s.shipCar);
  const stock = game.garage.filter((c) => c.status === 'in_garage');

  if (game.purchases.length === 0 && stock.length === 0) {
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
        </CarRow>
      ))}
      {stock.length > 0 && <h2 class="section-title">{t('garage.stock.title')}</h2>}
      {stock.map((c) => {
        const fee = shippingFee(game, c.lot.hallId, country.id) ?? 0;
        const poor = game.money < fee;
        return (
          <CarRow key={c.id} lot={c.lot} testId={`stock-${c.id}`}>
            <p class="live-note">{t('garage.ship.fee', { fee: formatYen(fee) })}</p>
            <button class="bid-btn small" data-testid={`ship-${c.id}`} disabled={poor} onClick={() => shipCar(c.id, country.id)}>
              {poor ? t('garage.ship.noFunds') : t('garage.ship', { to: t(country.nameToKey) })}
            </button>
          </CarRow>
        );
      })}
    </section>
  );
}
