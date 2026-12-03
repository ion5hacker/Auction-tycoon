import { carById, staffRoleById } from '../../data';
import { t } from '../../i18n';
import { formatDuration } from '../../i18n/format';
import { useGame } from '../../store/gameStore';
import { crewWorkLine } from './crewWork';

/** In "Staff": today's team totals and a short feed of the latest things the crew did on its own. */
export function CrewLog() {
  const crew = useGame((s) => s.game.crew);
  const now = useGame((s) => s.game.clock.gameMs);
  const hasCrew = useGame((s) => s.game.staff.hired.some((e) => staffRoleById.get(e.roleId)?.work));
  if (!hasCrew && crew.log.length === 0) return null;
  const line = crewWorkLine(crew.work);
  return (
    <div class="crew-log" data-testid="crew-log">
      <h3 class="section-title">{t('crew.log.title')}</h3>
      {line && <p class="live-note" data-testid="crew-log-today">{line}</p>}
      {crew.log.length === 0 && <p class="live-note" data-testid="crew-log-empty">{t('crew.log.empty')}</p>}
      {crew.log.map((e, i) => {
        const role = staffRoleById.get(e.roleId);
        const what = t(`crew.log.${e.work}`);
        const model = e.modelId ? carById.get(e.modelId) : undefined;
        return (
          <p key={`${e.atMs}-${i}`} class="lot-sub" data-testid={`crew-log-${i}`}>
            {t('crew.log.row', { ago: formatDuration(Math.max(0, now - e.atMs)), role: role ? t(role.nameKey) : e.roleId, what: model ? t('crew.log.model', { what, model: t(model.nameKey) }) : what })}
          </p>
        );
      })}
    </div>
  );
}
