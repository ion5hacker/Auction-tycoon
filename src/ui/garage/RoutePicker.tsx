import { useState } from 'preact/hooks';
import type { Car } from '../../core/logistics/types';
import { carrierFull, cheapestRoute, routeOptions, shippingQuote } from '../../core/logistics/quote';
import { carrierById, countryById, portById } from '../../data';
import { t } from '../../i18n';
import { formatDuration, formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { insurancePremium } from '../../core/systems/logistics';
import { storageDue } from '../../core/storage/info';
import { containerFor, containerSlots, fullContainerCost, loadBlock } from '../../core/containers/info';
import { LoanHint } from '../LoanHint';

/** Shipping route for a car in stock: pick the port and the carrier, see the live quote, send. */
export function RoutePicker({ car, countryId }: { car: Car; countryId: string }) {
  const game = useGame((s) => s.game);
  const shipCar = useGame((s) => s.shipCar);
  const loadContainer = useGame((s) => s.loadContainer);
  const country = countryById.get(countryId)!;
  const hallId = car.lot.hallId;
  const start = cheapestRoute(game, hallId, countryId)?.route;
  const [portId, setPort] = useState(start?.portId ?? '');
  const [carrierPick, setCarrier] = useState(start?.carrierId ?? '');
  const [insured, setInsured] = useState(false);

  const options = routeOptions(countryId, game);
  const carriersHere = options.filter((o) => o.portId === portId).map((o) => o.carrierId);
  // The chosen carrier may not serve the chosen port: fall back to the first one that does.
  const carrierId = carriersHere.includes(carrierPick) ? carrierPick : (carriersHere[0] ?? '');
  const quote = shippingQuote(game, { hallId, countryId, portId, carrierId });
  const full = carrierFull(game, carrierId);
  const premium = insurancePremium(car.cost);
  const storage = storageDue(game, car); // paid when the car leaves the yard
  const total = quote ? quote.total + (insured ? premium : 0) + storage : 0;
  const poor = !quote || game.money < total || full;
  const id = car.id;

  return (
    <div class="route" data-testid={`route-${id}`}>
      <p class="live-note">{t('garage.route.port')}</p>
      <div class="chips">
        {country.ports.map((p) => (
          <button key={p} class="btn chip" aria-pressed={p === portId} data-testid={`port-${id}-${p}`} onClick={() => setPort(p)}>
            {t(portById.get(p)!.nameKey)}
          </button>
        ))}
      </div>
      <p class="live-note">{t('garage.route.carrier')}</p>
      <div class="chips">
        {[...new Set(options.map((o) => o.carrierId))].map((c) => (
          <button
            key={c}
            class="btn chip"
            aria-pressed={c === carrierId}
            disabled={!carriersHere.includes(c)}
            data-testid={`carrier-${id}-${c}`}
            onClick={() => setCarrier(c)}
          >
            {t(carrierById.get(c)!.nameKey)}
          </button>
        ))}
      </div>
      {quote && (
        <>
          <p class="live-note" data-testid={`quote-${id}`}>
            {t('garage.quote', { transfer: formatYen(quote.transfer), km: quote.distanceKm, port: formatYen(quote.portFee), freight: formatYen(quote.freight) })}
          </p>
          <p class="live-note" data-testid={`quote-wait-${id}`}>
            {quote.waitMs > 0 ? t('garage.quote.wait', { wait: formatDuration(quote.waitMs), travel: formatDuration(quote.travelMs) }) : t('garage.quote.now', { travel: formatDuration(quote.travelMs) })}
          </p>
          <button class="btn chip" aria-pressed={insured} data-testid={`insure-${id}`} onClick={() => setInsured(!insured)}>
            {t(insured ? 'garage.insured' : 'garage.insure', { amount: formatYen(premium) })}
          </button>
          {storage > 0 && <p class="live-note" data-sign="neg" data-testid={`quote-storage-${id}`}>{t('garage.quote.storage', { amount: formatYen(storage) })}</p>}
          <p class="live-leader" data-leader="player" data-testid={`quote-total-${id}`}>
            {t('garage.quote.total', { total: formatYen(total), time: formatDuration(quote.waitMs + quote.travelMs) })}
          </p>
        </>
      )}
      <button class="bid-btn small" data-testid={`ship-${id}`} disabled={poor} onClick={() => quote && shipCar(id, countryId, portId, carrierId, insured)}>
        {full ? t('garage.ship.full') : !quote || game.money < total ? t('garage.ship.noFunds') : t('garage.ship', { to: t(country.nameToKey) })}
      </button>
      {quote && !full && <LoanHint need={total} testId={`ship-loan-hint-${id}`} />}
      {!loadBlock(game, id, { countryId, portId, carrierId }) && (
        <button class="btn small" data-testid={`container-load-${id}`} onClick={() => loadContainer(id, countryId, portId, carrierId)}>
          {t('container.load', { cost: formatYen(fullContainerCost(game, car, { countryId, portId, carrierId }) ?? 0), n: (containerFor(game, { countryId, portId, carrierId })?.carIds.length ?? 0) + 1, slots: containerSlots(game) })}
        </button>
      )}
    </div>
  );
}
