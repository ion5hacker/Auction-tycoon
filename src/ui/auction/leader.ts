import { rivalIdOf } from '../../core/bidding/npc';
import { rivalById } from '../../data';
import { t } from '../../i18n';

/** Who leads an auction, for the player: nobody / you / a named rival / buyer N. */
export function leaderLabel(leader: string | null): string {
  if (leader === null) return t('bidding.leader.none');
  if (leader === 'player') return t('bidding.leader.you');
  const rid = rivalIdOf(leader);
  if (rid && rivalById.has(rid)) return t('bidding.leader.rival', { name: t(rivalById.get(rid)!.nameKey) });
  return t('bidding.leader.buyer', { n: leader.replace('npc', '') });
}
