import { DaySummary } from './DaySummary';
import { StaffPanel } from './StaffPanel';

/** Office tab: day summary and staff. */
export function OfficeScreen() {
  return (
    <div class="garage">
      <DaySummary />
      <StaffPanel />
    </div>
  );
}
