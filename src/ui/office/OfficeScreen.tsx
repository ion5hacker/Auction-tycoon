import { perkPoints } from '../../core/perks/info';
import { overdueDays } from '../../core/loans/info';
import { useGame } from '../../store/gameStore';
import { Hub } from '../Hub';
import { NewsPanel } from '../NewsPanel';
import { CloudPanel } from './CloudPanel';
import { DaySummary } from './DaySummary';
import { FinancePanel } from './FinancePanel';
import { LanguagePanel } from './LanguagePanel';
import { OfficePanel } from './OfficePanel';
import { OfficeScene } from './OfficeScene';
import { PerksPanel } from './PerksPanel';
import { QuestsPanel } from './QuestsPanel';
import { RankPanel } from './RankPanel';
import { RivalsPanel } from './RivalsPanel';
import { AchievementsPanel, CollectionPanel, LegacyPanel, RecordsPanel } from './LegacyPanel';
import { SavesPanel } from './SavesPanel';
import { StoryPanel } from './StoryPanel';
import { ThemePanel } from './ThemePanel';
import { SoundPanel } from './SoundPanel';
import { LinkHint } from './LinkHint';
import { HelpPanel } from '../help/HelpPanel';
import { StaffPanel } from './StaffPanel';
import { StorageHint } from './StorageHint';
import { TipPanel } from './TipPanel';

/** Office hub: the scene and the day at a glance; staff, perks, finances and the rest open as sections. */
export function OfficeScreen() {
  const quests = useGame((s) => s.game.quests.active.filter((q) => !q.done).length);
  const points = useGame((s) => perkPoints(s.game));
  const overdue = useGame((s) => s.game.loans.items.filter((l) => overdueDays(s.game, l) > 0).length);
  return (
    <Hub
      tab="office"
      head={
        <>
          <OfficeScene />
          <LinkHint />
          <StorageHint />
          <NewsPanel />
          <TipPanel />
        </>
      }
      foot={<DaySummary />}
      sections={[
        { id: 'quests', titleKey: 'hub.quests', badge: quests, content: () => <QuestsPanel /> },
        { id: 'rank', titleKey: 'hub.rank', content: () => <RankPanel /> },
        { id: 'perks', titleKey: 'hub.perks', badge: points, content: () => <PerksPanel /> },
        { id: 'staff', titleKey: 'hub.staff', content: () => <StaffPanel /> },
        { id: 'office', titleKey: 'hub.office', content: () => <OfficePanel /> },
        { id: 'finance', titleKey: 'hub.finance', badge: overdue, content: () => <FinancePanel /> },
        { id: 'rivals', titleKey: 'hub.rivals', content: () => <RivalsPanel /> },
        {
          id: 'legacy',
          titleKey: 'hub.legacy',
          content: () => (
            <>
              <LegacyPanel />
              <CollectionPanel />
              <RecordsPanel />
              <AchievementsPanel />
            </>
          ),
        },
        { id: 'help', titleKey: 'hub.help', content: () => <HelpPanel /> },
        {
          id: 'settings',
          titleKey: 'hub.settings',
          content: () => (
            <>
              <CloudPanel />
              <LanguagePanel />
              <ThemePanel />
              <SoundPanel />
              <StoryPanel />
              <SavesPanel />
            </>
          ),
        },
      ]}
    />
  );
}
