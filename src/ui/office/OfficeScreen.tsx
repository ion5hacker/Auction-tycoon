import { DaySummary } from './DaySummary';
import { OfficePanel } from './OfficePanel';
import { StaffPanel } from './StaffPanel';

/** Office tab: day summary and staff. */
export function OfficeScreen() {
  return (
    <div class="garage">
      <DaySummary />
      <OfficePanel />
      <StaffPanel />
    </div>
  );
}
