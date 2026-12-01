import { DaySummary } from './DaySummary';
import { FinancePanel } from './FinancePanel';
import { NewsPanel } from '../NewsPanel';
import { CloudPanel } from './CloudPanel';
import { LanguagePanel } from './LanguagePanel';
import { SavesPanel } from './SavesPanel';
import { StorageHint } from './StorageHint';
import { QuestsPanel } from './QuestsPanel';
import { RivalsPanel } from './RivalsPanel';
import { RankPanel } from './RankPanel';
import { PerksPanel } from './PerksPanel';
import { OfficeScene } from './OfficeScene';
import { OfficePanel } from './OfficePanel';
import { StaffPanel } from './StaffPanel';

/** Office tab: day summary and staff. */
export function OfficeScreen() {
  return (
    <div class="garage">
      <OfficeScene />
      <StorageHint />
      <CloudPanel />
      <LanguagePanel />
      <SavesPanel />
      <NewsPanel />
      <QuestsPanel />
      <RivalsPanel />
      <RankPanel />
      <DaySummary />
      <FinancePanel />
      <PerksPanel />
      <OfficePanel />
      <StaffPanel />
    </div>
  );
}
