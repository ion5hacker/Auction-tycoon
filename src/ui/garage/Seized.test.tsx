// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render } from 'preact';
import { DealersScreen } from '../dealers/DealersScreen';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { mkLot } from '../../core/testing/bidKit';
import { formatYen } from '../../i18n/format';

const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLButtonElement | null;

describe('машина у таможни', () => {
  it('на «Дилерах»: вместо продажи — срок и штраф; заплатил — можно показывать дилеру', async () => {
    const lot = mkLot({ id: 'sz' });
    const car = { id: 'sz', lot, price: 1, cost: 1_000_000, boughtAtMs: 0, damage: 0, status: 'arrived' as const,
      seized: { untilMs: 10 * 60_000, fine: 50_000 },
      shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 1, insured: false } };
    time.now = () => 0;
    useGame.setState({ game: { ...createInitialState('seized-ui', 0), garage: [car] }, tab: 'dealers', saveEnabled: false, report: null });
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    render(<DealersScreen />, root);
    expect($(root, 'seized-sz')).not.toBeNull();
    expect($(root, 'sale-open-sz')).toBeNull();
    expect($(root, 'release-sz')!.textContent).toContain(formatYen(50_000));
    const before = useGame.getState().game.money;
    $(root, 'release-sz')!.click();
    await vi.waitFor(() => expect($(root, 'sale-open-sz')).not.toBeNull());
    expect(before - useGame.getState().game.money).toBe(50_000);
  });
});
