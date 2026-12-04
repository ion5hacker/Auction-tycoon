import { acceptBlock, contractPayout, contractsOpen, countryOf, fitsContract, templateOf } from '../../core/contracts/info';
import { balance, countryById, dealerById } from '../../data';
import { t } from '../../i18n';
import { formatDuration, formatPercent, formatYen } from '../../i18n/format';
import type { Contract } from '../../schemas/contracts';
import { useGame } from '../../store/gameStore';
import { CarRow } from '../garage/CarRow';
import { requirementText } from '../requirements';
import { useClockTick } from '../useClockTick';

/** One contract: who and what, the terms, then either the accept button or the progress and the cars that fit. */
function ContractCard({ c }: { c: Contract }) {
  const game = useGame((s) => s.game);
  const accept = useGame((s) => s.acceptContract);
  const deliver = useGame((s) => s.deliverContract);
  const tpl = templateOf(c);
  const country = tpl && countryById.get(countryOf(tpl) ?? '');
  const dealer = tpl && dealerById.get(tpl.dealerId);
  if (!tpl || !country || !dealer) return null;
  const block = acceptBlock(game, c.id);
  const fits = c.accepted ? game.garage.filter((car) => fitsContract(car, c) && !game.sales.offers[car.id]) : [];
  const classes = tpl.classes.map((cls) => t(`car.class.${cls}`)).join(' / ');
  return (
    <div class="panel" data-testid={`contract-${c.id}`} data-accepted={c.accepted}>
      <span class="lot-title">{t(tpl.nameKey)}</span>
      <p class="live-note">{t(tpl.descKey)}</p>
      <p class="live-leader" data-leader="player" data-testid={`contract-spec-${c.id}`}>
        {t('contracts.spec', { count: tpl.count, classes, grade: tpl.minGrade })}
        {tpl.maxAgeYears !== undefined && `, ${t('contracts.maxAge', { years: tpl.maxAgeYears })}`}
      </p>
      <p class="live-note">{t('contracts.where', { country: t(country.nameKey), dealer: t(dealer.nameKey) })}</p>
      <p class="live-note">{t('contracts.terms', { days: tpl.days, deposit: formatYen(tpl.deposit), rep: tpl.reputation })}</p>
      {!c.accepted ? (
        <>
          <p class="live-note" data-testid={`contract-offer-left-${c.id}`}>{t('contracts.offerLeft', { time: formatDuration(Math.max(0, c.buyByMs - game.clock.gameMs)) })}</p>
          <button class="bid-btn small" data-testid={`contract-accept-${c.id}`} disabled={block !== null} onClick={() => accept(c.id)}>
            {block === 'funds' ? t('contracts.blocked.funds') : block === 'active' ? t('contracts.blocked.active') : t('contracts.accept', { amount: formatYen(tpl.deposit) })}
          </button>
        </>
      ) : (
        <>
          <p class="live-note" data-testid={`contract-progress-${c.id}`}>{t('contracts.progress', { done: c.delivered, count: tpl.count, amount: formatYen(c.earned) })}</p>
          <p class="live-note" data-testid={`contract-left-${c.id}`}>{t('contracts.left', { time: formatDuration(Math.max(0, c.deadlineMs - game.clock.gameMs)) })}</p>
          {fits.length === 0 && <p class="live-note" data-testid={`contract-nocar-${c.id}`}>{t('contracts.noCar', { country: t(country.nameInKey) })}</p>}
          {fits.map((car) => (
            <CarRow key={car.id} lot={car.lot} testId={`contract-car-${c.id}-${car.id}`}>
              <button class="bid-btn small" data-testid={`contract-deliver-${c.id}-${car.id}`} onClick={() => deliver(c.id, car.id)}>
                {t('contracts.deliver', { amount: formatYen(contractPayout(car, c)) })}
              </button>
            </CarRow>
          ))}
        </>
      )}
    </div>
  );
}

/** Big contracts (endgame): locked until rank 6; then offers, active contracts and reputation. */
export function ContractsPanel() {
  const game = useGame((s) => s.game);
  const list = game.contracts.list;
  useClockTick(list.length > 0);
  if (!contractsOpen(game)) {
    return (
      <div class="panel" data-testid="contracts-locked">
        <span class="lot-title">{t('contracts.title')}</span>
        <p class="live-note">{t('contracts.locked', { need: requirementText(balance.contracts.requires) })}</p>
      </div>
    );
  }
  const cfg = balance.contracts;
  return (
    <>
      <div class="panel" data-testid="contracts">
        <span class="lot-title">{t('contracts.title')}</span>
        <p class="live-note" data-testid="contracts-reputation">{t('contracts.reputation', { count: game.reputation })}</p>
        <p class="live-note">{t('contracts.hint', { premium: formatPercent(cfg.premium), bonus: formatPercent(cfg.bonusShare) })}</p>
        {list.length === 0 && <p class="live-note" data-testid="contracts-empty">{t('contracts.empty')}</p>}
      </div>
      {[...list].sort((a, b) => Number(b.accepted) - Number(a.accepted)).map((c) => <ContractCard key={c.id} c={c} />)}
    </>
  );
}
