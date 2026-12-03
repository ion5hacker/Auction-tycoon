import { requirementText } from '../requirements';
import { hireBlock, restBlock, trainBlock } from '../../core/systems/staff';
import { isTired, payrollPerDay, salaryOf, trainingQuote } from '../../core/staff/effects';
import { officeSeats } from '../../core/office/info';
import { balance, staffRoleById, staffRoles, traitById } from '../../data';
import { t } from '../../i18n';
import { formatDuration, formatYen } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { DAY_MS } from '../../core/day';
import { CrewLog } from './CrewLog';
import { RunwayWarning, UpkeepForecast } from './UpkeepForecast';
import { runwayAfterHire } from '../../core/finance/upkeep';
import { CrewWork } from './CrewTaskEditor';

/** Office staff: seats, current employees with traits and salary, and who can be hired. */
export function StaffPanel() {
  const game = useGame((s) => s.game);
  const hire = useGame((s) => s.hireStaff);
  const fire = useGame((s) => s.fireStaff);
  const train = useGame((s) => s.trainStaff);
  const rest = useGame((s) => s.restStaff);
  const { hired } = game.staff;
  return (
    <div class="panel" data-testid="staff">
      <h2 class="section-title">{t('staff.title')}</h2>
      <p class="live-note" data-testid="staff-seats">{t('staff.seats', { used: hired.length, total: officeSeats(game) })}</p>
      {hired.length === 0 && <p class="live-note" data-testid="staff-empty">{t('staff.empty')}</p>}
      {hired.map((e) => {
        const role = staffRoleById.get(e.roleId)!;
        const quote = trainingQuote(e);
        const block = trainBlock(game, e.id);
        return (
          <div key={e.id} class="staff-row" data-testid={`emp-${e.id}`}>
            <span class="lot-title">{t(role.nameKey)} · {t('staff.level', { level: e.level })}</span>
            <span class="lot-sub">{e.traits.map((id) => t(traitById.get(id)!.nameKey)).join(', ')}</span>
            <span class="lot-sub">{t('staff.salary', { amount: formatYen(salaryOf(e)) })}</span>
            {role.training && <span class="lot-sub">{t(`staff.${role.id}.levelUp`)}</span>}
            {e.trainingUntilMs ? (
              <span class="live-note" data-testid={`training-${e.id}`}>{t('staff.training', { time: formatDuration(Math.max(0, e.trainingUntilMs - game.clock.gameMs)), level: e.level + 1 })}</span>
            ) : quote ? (
              <button class="btn small" data-testid={`train-${e.id}`} disabled={block !== null} onClick={() => train(e.id)}>
                {t('staff.train', { level: quote.toLevel, cost: formatYen(quote.cost), time: formatDuration(quote.ms) })}
              </button>
            ) : (
              role.training && <span class="lot-sub" data-testid={`maxlevel-${e.id}`}>{t('staff.maxLevel')}</span>
            )}
            <CrewWork e={e} />
            <span class="lot-sub" data-signal={isTired(e) ? 'warning' : undefined} data-testid={`fatigue-${e.id}`}>
              {t(isTired(e) ? 'staff.fatigue.tired' : 'staff.fatigue', { pct: e.fatigue })}
            </span>
            {e.restUntilMs ? (
              <span class="live-note" data-testid={`resting-${e.id}`}>{t('staff.resting', { time: formatDuration(Math.max(0, e.restUntilMs - game.clock.gameMs)) })}</span>
            ) : (
              restBlock(game, e.id) === null && (
                <button class="btn small" data-testid={`rest-${e.id}`} onClick={() => rest(e.id)}>
                  {t('staff.rest', { time: formatDuration(balance.staff.burnout.restDays * DAY_MS) })}
                </button>
              )
            )}
            <button class="btn" data-testid={`fire-${e.id}`} onClick={() => fire(e.id)}>{t('staff.fire')}</button>
          </div>
        );
      })}
      {hired.length > 0 && <p class="live-note" data-testid="staff-payroll">{t('staff.payroll', { amount: formatYen(payrollPerDay(game)) })}</p>}
      {hired.length > 0 && <UpkeepForecast />}
      <CrewLog />
      <h2 class="section-title">{t('staff.hire.title')}</h2>
      {staffRoles.filter((role) => !role.retired).map((role) => {
        const block = hireBlock(game, role.id);
        return (
          <div key={role.id} class="staff-row" data-testid={`role-${role.id}`}>
            <span class="lot-title">{t(role.nameKey)}</span>
            <span class="lot-sub">{t(role.descKey)}</span>
            <span class="lot-sub">{t('staff.salary', { amount: formatYen(role.salaryPerDay) })}</span>
            <button class="bid-btn small" data-testid={`hire-${role.id}`} disabled={block !== null} onClick={() => hire(role.id)}>
              {block === null || block === 'unknown' ? t('staff.hire', { fee: formatYen(role.hireFee) }) : t(`staff.blocked.${block}`)}
            </button>
            {block === null && <RunwayWarning days={runwayAfterHire(game, role.id)} testId={`runway-${role.id}`} />}
            {block === 'locked' && <span class="lot-sub" data-testid={`need-${role.id}`}>{t('requires.need', { need: requirementText(role.requires) })}</span>}
          </div>
        );
      })}
    </div>
  );
}
