import { useState } from 'preact/hooks';
import type { Car } from '../../core/logistics/types';
import { countryAccepts } from '../../core/market/age';
import { meetsRequires } from '../../core/requires';
import { countries } from '../../data';
import { t } from '../../i18n';
import { useGame } from '../../store/gameStore';
import { requirementText } from '../requirements';
import { RoutePicker } from './RoutePicker';

/** Where to ship a car in stock: pick a country (closed ones show what unlocks them), then the route. */
export function ShipPanel({ car }: { car: Car }) {
  const game = useGame((s) => s.game);
  const open = countries.filter((c) => meetsRequires(game, c.requires));
  const [pick, setPick] = useState(open[0]?.id ?? countries[0]!.id);
  const country = countries.find((c) => c.id === pick)!;
  const locked = !meetsRequires(game, country.requires);
  const tooYoung = !locked && !countryAccepts(country, car.lot.year);
  const id = car.id;
  return (
    <div class="route">
      <p class="live-note">{t('garage.country')}</p>
      <div class="chips">
        {countries.map((c) => (
          <button key={c.id} class="btn chip" aria-pressed={c.id === pick} data-testid={`country-${id}-${c.id}`} data-locked={!meetsRequires(game, c.requires)} onClick={() => setPick(c.id)}>
            {t(c.nameKey)}
          </button>
        ))}
      </div>
      {locked ? (
        <p class="live-note" data-sign="neg" data-testid={`country-locked-${id}`}>{t('dealers.locked', { need: requirementText(country.requires) })}</p>
      ) : tooYoung ? (
        <p class="live-note" data-sign="neg" data-testid={`country-young-${id}`}>{t('garage.country.tooYoung', { country: t(country.nameKey), years: country.minAgeYears ?? 0 })}</p>
      ) : (
        <RoutePicker key={country.id} car={car} countryId={country.id} />
      )}
    </div>
  );
}
