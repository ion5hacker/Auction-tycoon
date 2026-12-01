import { currentTutorialStep } from '../core/tutorial/steps';
import { characterById, tutorial } from '../data';
import { t } from '../i18n';
import { useGame } from '../store/gameStore';
import { CharacterPortrait } from './story/CharacterPortrait';

/** The current first-car hint (voiced by the mentor, hence his mini portrait): what to do next, and a way out. Gone when finished or skipped. */
export function TutorialBanner() {
  // The step is a data object: the same reference while it lasts, so ticks do not re-render the banner.
  const step = useGame((s) => currentTutorialStep(s.game));
  const skip = useGame((s) => s.skipTutorial);
  if (!step) return null;
  const n = tutorial.findIndex((x) => x.id === step.id) + 1;
  return (
    <div class="tutorial" data-testid="tutorial" data-step={step.id} role="status">
      <CharacterPortrait characterId="gen" emotion="neutral" label={t(characterById.get('gen')!.nameKey)} small />
      <p class="tutorial-text">
        <span class="tutorial-n">{t('tutorial.progress', { n, total: tutorial.length })}</span> {t(step.textKey)}
      </p>
      <button class="btn small" data-testid="tutorial-skip" onClick={skip}>{t('tutorial.skip')}</button>
    </div>
  );
}
