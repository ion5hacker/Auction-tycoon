import { achievementById } from '../data';
import { t } from '../i18n';
import { onGameStep } from '../store/gameStore';
import { useToast } from '../store/toastStore';

/** Toast for every achievement unlocked by a game step; the last one wins when several come at once. */
export function installAchievementToasts(): () => void {
  return onGameStep((events) => {
    for (const e of events) {
      if (e.type !== 'achievement.unlocked') continue;
      const a = achievementById.get(e.achievementId);
      if (a) useToast.getState().show('achievements.toast', { name: t(a.nameKey) });
    }
  });
}
