import { formatNumber, formatYen } from '../../i18n/format';

/** Amount picker: -/+ one bid step and ten steps. Buttons are 44px+ for thumbs. */
export function AmountStepper({ value, step, min, onChange }: { value: number; step: number; min: number; onChange: (v: number) => void }) {
  const big = step * 10;
  const set = (v: number) => onChange(Math.max(min, v));
  return (
    <div class="stepper">
      <div class="stepper-row">
        <button class="btn" onClick={() => set(value - big)}>−{formatNumber(big)}</button>
        <button class="btn" onClick={() => set(value - step)}>−{formatNumber(step)}</button>
        <button class="btn" onClick={() => set(value + step)}>+{formatNumber(step)}</button>
        <button class="btn" onClick={() => set(value + big)}>+{formatNumber(big)}</button>
      </div>
      <p class="stepper-value" data-testid="stepper-value">{formatYen(value)}</p>
    </div>
  );
}
