import { tipOfDay } from '../../core/tips/today';
import { currentTutorialStep } from '../../core/tutorial/steps';
import { characterById } from '../../data';
import { t } from '../../i18n';
import { useGame } from '../../store/gameStore';
import { CharacterPortrait } from '../story/CharacterPortrait';

/**
 * Gen's tip of the day on the Office: one short line about a mechanic, the same all game day.
 * Hidden while the tutorial runs (the mentor is already talking there).
 */
export function TipPanel() {
  // The tip is a data object: the same reference all day, so clock ticks do not re-render the panel.
  const tip = useGame((s) => (currentTutorialStep(s.game) ? null : tipOfDay(s.game)));
  if (!tip) return null;
  return (
    <div class="panel tip" data-testid="tip" data-tip={tip.id}>
      <CharacterPortrait characterId="gen" emotion="neutral" label={t(characterById.get('gen')!.nameKey)} small />
      <p class="tip-text">
        <span class="lot-title">{t('tip.title')}</span> {t(tip.textKey)}
      </p>
    </div>
  );
}
