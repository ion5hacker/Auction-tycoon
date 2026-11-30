import { DaySummary } from './DaySummary';
import { OfficeScene } from './OfficeScene';
import { OfficePanel } from './OfficePanel';
import { StaffPanel } from './StaffPanel';

/** Office tab: day summary and staff. */
export function OfficeScreen() {
  return (
    <div class="garage">
      <OfficeScene />
      <DaySummary />
      <OfficePanel />
      <StaffPanel />
    </div>
  );
}
