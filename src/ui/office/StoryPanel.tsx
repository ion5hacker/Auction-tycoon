import { t } from '../../i18n';
import { useGame } from '../../store/gameStore';
import { useStoryPrefs } from '../../store/storyPrefs';

/** Story settings: scenes on/off (this device) and replaying the prologue. */
export function StoryPanel() {
  const enabled = useStoryPrefs((s) => s.enabled);
  const setEnabled = useStoryPrefs((s) => s.setEnabled);
  const replay = useGame((s) => s.replayScene);
  return (
    <div class="panel" data-testid="story-settings">
      <span class="lot-title">{t('story.enabled')}</span>
      <div class="filters">
        {([true, false] as const).map((on) => (
          <button key={String(on)} class={on === enabled ? 'bid-btn small' : 'btn small'} aria-pressed={on === enabled} data-testid={`story-${on ? 'on' : 'off'}`} onClick={() => setEnabled(on)}>
            {t(on ? 'story.on' : 'story.off')}
          </button>
        ))}
      </div>
      <button class="btn small" data-testid="story-replay" disabled={!enabled} onClick={() => replay('prologue')}>
        {t('story.replayPrologue')}
      </button>
    </div>
  );
}
