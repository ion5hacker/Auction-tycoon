import { dealers } from '../../data';
import { t } from '../../i18n';
import { useGame } from '../../store/gameStore';
import { CarRow } from '../garage/CarRow';
import { SalePanel } from './SalePanel';

/** Dealers: the cars that have arrived, and the haggling with the dealer of their country. */
export function DealersScreen() {
  const game = useGame((s) => s.game);
  const openSale = useGame((s) => s.openSale);
  const arrived = game.garage.filter((c) => c.status === 'arrived');
  const dealer = dealers[0]!; // MVP: a single dealer; the list comes with Stage 3

  return (
    <section class="garage">
      <div class="panel dealer-card" data-testid="dealer-card">
        <h2 class="section-title">{t(dealer.nameKey)}</h2>
        <p class="live-note">{t(dealer.traitKey)}</p>
      </div>
      {arrived.length === 0 && <div class="panel" data-testid="dealers-empty">{t('dealers.noCars')}</div>}
      {arrived.length > 0 && <h2 class="section-title">{t('dealers.cars.title')}</h2>}
      {arrived.map((c) => (
        <CarRow key={c.id} lot={c.lot} testId={`sellable-${c.id}`}>
          {game.sales.offers[c.id] ? (
            <SalePanel car={c} />
          ) : (
            <button class="bid-btn small" data-testid={`sale-open-${c.id}`} onClick={() => openSale(c.id, dealer.id)}>
              {t('dealers.show')}
            </button>
          )}
        </CarRow>
      ))}
    </section>
  );
}
