// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState, type GameState } from '../../core/state';
import { contractPayout } from '../../core/contracts/info';
import type { Car } from '../../core/logistics/types';
import type { Contract } from '../../schemas/contracts';
import { mkLot } from '../../core/testing/bidKit';
import { balance, contractTemplateById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { requirementText } from '../requirements';

const T0 = 5_000_000;
const DAY = balance.dayLengthMinutes * 60_000;
const vlad = contractTemplateById.get('vladivostok_suv')!;
const lot = mkLot({ id: 'suv1', modelId: 'tomowa_ravo', year: 2023, grade: '4.5', marketPrice: 2_000_000, hidden: { trueGrade: '4.5', hiddenDefects: [], fraud: null } });
const car: Car = {
  id: 'suv1', lot, price: 1, cost: 2_000_000, boughtAtMs: 0, damage: 0, seized: null, status: 'arrived',
  shipment: { countryId: 'russia', portId: 'toyama', carrierId: 'tokai_line', departedAtMs: 0, arrivesAtMs: 1, fee: 100_000, insured: false },
};
const contract = (over: Partial<Contract> = {}): Contract => ({ id: 'k1', templateId: vlad.id, offeredAtMs: T0, buyByMs: T0 + 3 * DAY, accepted: false, deadlineMs: 0, delivered: 0, earned: 0, ...over });

function mount(over: Partial<GameState> = {}) {
  time.now = () => T0;
  const s = createInitialState('contracts-ui', T0);
  useGame.setState({ game: { ...s, rank: 6, money: 20_000_000, contracts: { list: [], nextId: 2, lastOfferDay: 0 }, ...over }, tab: 'orders', saveEnabled: false });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;

describe('крупные контракты на вкладке «Заказы»', () => {
  it('до ранга 6 — закрыто, написано что нужно', () => {
    const root = mount({ rank: 5 });
    expect($(root, 'contracts-locked')!.textContent).toContain(requirementText(balance.contracts.requires));
    expect($(root, 'contracts')).toBeNull();
  });

  it('предложение: условия и залог; «Принять» списывает залог и запускает срок', async () => {
    const root = mount({ contracts: { list: [contract()], nextId: 2, lastOfferDay: 0 } });
    expect($(root, 'contracts-reputation')!.textContent).toBe(t('contracts.reputation', { count: 0 }));
    const btn = $(root, 'contract-accept-k1') as HTMLButtonElement;
    expect(btn.textContent).toBe(t('contracts.accept', { amount: formatYen(vlad.deposit) }));
    btn.click();
    await vi.waitFor(() => expect($(root, 'contract-progress-k1')).not.toBeNull());
    expect(useGame.getState().game.money).toBe(20_000_000 - vlad.deposit);
    expect($(root, 'contract-nocar-k1')).not.toBeNull();
  });

  it('непринятое предложение видно на счётчике вкладки «Заказы»; принятое — нет', () => {
    const offered = mount({ contracts: { list: [contract()], nextId: 2, lastOfferDay: 0 } });
    expect($(offered, 'orders-badge')!.textContent).toBe('1');
    const taken = mount({ contracts: { list: [contract({ accepted: true, deadlineMs: T0 + DAY })], nextId: 2, lastOfferDay: 0 } });
    expect($(taken, 'orders-badge')).toBeNull();
  });

  it('без денег на залог кнопка закрыта и говорит почему', () => {
    const root = mount({ money: vlad.deposit - 1, contracts: { list: [contract()], nextId: 2, lastOfferDay: 0 } });
    const btn = $(root, 'contract-accept-k1') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toBe(t('contracts.blocked.funds'));
  });

  it('принятый: подходящая машина с ценой; «Сдать» закрывает сделку и двигает прогресс', async () => {
    const accepted = contract({ accepted: true, deadlineMs: T0 + 10 * DAY });
    const root = mount({ garage: [car], contracts: { list: [accepted], nextId: 2, lastOfferDay: 0 } });
    const btn = $(root, 'contract-deliver-k1-suv1')!;
    expect(btn.textContent).toBe(t('contracts.deliver', { amount: formatYen(contractPayout(car, accepted)) }));
    btn.click();
    await vi.waitFor(() => expect(useGame.getState().game.contracts.list[0]!.delivered).toBe(1));
    expect(useGame.getState().game.garage).toEqual([]);
  });
});
