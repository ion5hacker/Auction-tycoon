import { meetsRequires } from '../../core/requires';
import { countries, countryById, dealers } from '../../data';
import { t } from '../../i18n';
import { useGame } from '../../store/gameStore';
import { CarRow } from '../garage/CarRow';
import { requirementText } from '../requirements';
import { FxPanel } from './FxPanel';
import { SalePanel } from './SalePanel';

/** Dealers: exchange rates, the dealer of each open country, and the cars that have arrived with the haggling. */
export function DealersScreen() {
  const game = useGame((s) => s.game);
  const openSale = useGame((s) => s.openSale);
  const arrived = game.garage.filter((c) => c.status === 'arrived');
  const openCountries = countries.filter((c) => meetsRequires(game, c.requires));
  const shown = dealers.filter((d) => openCountries.some((c) => c.id === d.countryId));

  return (
    <section class="garage">
      <FxPanel />
      {shown.map((dealer) => (
        <div key={dealer.id} class="panel dealer-card" data-testid={shown[0] === dealer ? 'dealer-card' : `dealer-${dealer.id}`}>
          <h2 class="section-title">{t(dealer.nameKey)}</h2>
          <p class="live-note">{t(countryById.get(dealer.countryId)!.nameKey)} · {countryById.get(dealer.countryId)!.currency}</p>
          <p class="live-note">{t(dealer.traitKey)}</p>
        </div>
      ))}
      {countries.filter((c) => !meetsRequires(game, c.requires)).map((c) => (
        <p key={c.id} class="live-note" data-testid={`closed-${c.id}`}>{t('dealers.closed', { country: t(c.nameKey), need: requirementText(c.requires) })}</p>
      ))}
      {arrived.length === 0 && <div class="panel" data-testid="dealers-empty">{t('dealers.noCars')}</div>}
      {arrived.length > 0 && <h2 class="section-title">{t('dealers.cars.title')}</h2>}
      {arrived.map((c) => {
        const dealer = dealers.find((d) => d.countryId === c.shipment?.countryId);
        return (
          <CarRow key={c.id} lot={c.lot} testId={`sellable-${c.id}`}>
            {game.sales.offers[c.id] ? (
              <SalePanel car={c} />
            ) : (
              dealer && (
                <button class="bid-btn small" data-testid={`sale-open-${c.id}`} onClick={() => openSale(c.id, dealer.id)}>
                  {t('dealers.show')}
                </button>
              )
            )}
          </CarRow>
        );
      })}
    </section>
  );
}
