// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { AuctionScreen } from './AuctionScreen';
import { useGame, time } from '../../store/gameStore';
import { useAuctionUi } from '../../store/auctionUi';
import { createInitialState, type GameState } from '../../core/state';
import { NO_FILTER } from '../../core/lots/filter';
import { generateLots } from '../../core/lots/generate';
import { purchaseCost } from '../../core/bidding/cost';
import { costsAt, play, started } from '../../core/testing/bidKit';
import { auctions } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';

const hall = auctions[0]!;
const T0 = 1_000_000;
let nowMs = T0;
const lot = generateLots(hall, 0, 'live-ui').find((l) => l.startPrice >= 200_000)!;

function setup(money?: number) {
  nowMs = T0;
  time.now = () => nowMs;
  const g = createInitialState('live-ui', T0);
  useGame.setState({ game: money === undefined ? g : { ...g, money }, saveEnabled: true });
  useAuctionUi.setState({ filter: NO_FILTER, selectedLotId: lot.id });
}
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<AuctionScreen />, root);
  return root;
}
const $ = (root: Element, id: string) => root.querySelector(`[data-testid=${id}]`) as HTMLElement | null;
const click = (el: Element | null) => (el as HTMLButtonElement).click();
const session = () => useGame.getState().game.bidding.sessions[0];

describe('лимит в интерфейсе', () => {
  beforeEach(() => setup());

  it('до торгов есть ввод лимита; «Поставить лимит» запускает торги с автоставкой', async () => {
    const root = mount();
    expect($(root, 'limit')).not.toBeNull();
    click($(root, 'limit-set'));
    await vi.waitFor(() => expect($(root, 'live')).not.toBeNull());
    expect(session()!.autoBid!.limit).toBeGreaterThanOrEqual(lot.startPrice);
    expect($(root, 'limit-active')!.textContent).toBe(t('limit.active', { amount: formatYen(session()!.autoBid!.limit) }));
  });

  it('автоставка ставит сама, без нажатия на кнопку ставки', async () => {
    const root = mount();
    click($(root, 'limit-set'));
    await vi.waitFor(() => expect($(root, 'live')).not.toBeNull());
    nowMs = T0 + 700; // чуть больше задержки автоставки, раньше первых NPC
    useGame.getState().tick(nowMs);
    await vi.waitFor(() => expect(root.querySelector('.live-leader')!.getAttribute('data-leader')).toBe('player'));
  });

  it('можно закрыть игру: на «следующем запуске» торги догоняются и показан итог', async () => {
    const root = mount();
    click($(root, 'limit-set'));
    await vi.waitFor(() => expect($(root, 'live')).not.toBeNull());
    const saved = JSON.parse(JSON.stringify(useGame.getState().game)) as GameState; // сейв посреди торгов
    useGame.setState({ game: saved });
    nowMs = T0 + 600_000; // игрок вернулся через 10 минут
    useGame.getState().tick(nowMs); // boot() делает то же
    await vi.waitFor(() => expect($(root, 'result')).not.toBeNull());
    expect(useGame.getState().game.bidding.sessions).toEqual([]);
  });

  it('смена игрового дня не убирает лот, по которому идут торги', async () => {
    const root = mount();
    click($(root, 'enter'));
    await vi.waitFor(() => expect($(root, 'live')).not.toBeNull());
    nowMs = T0 + 1; // пока торги идут, наступает следующий день
    useGame.setState((s) => ({ game: { ...s.game, clock: { ...s.game.clock, gameMs: 25 * 60_000 } } }));
    await vi.waitFor(() => expect($(root, 'live')).not.toBeNull()); // лист остался на экране
    useAuctionUi.setState({ selectedLotId: null });
    await vi.waitFor(() => expect($(root, 'banner')).not.toBeNull());
    click($(root, 'banner'));
    await vi.waitFor(() => expect($(root, 'live')).not.toBeNull()); // плашка снова открывает лот
  });

  it('лимит можно изменить и снять во время торгов', async () => {
    const root = mount();
    click($(root, 'enter'));
    await vi.waitFor(() => expect($(root, 'live')).not.toBeNull());
    expect($(root, 'limit-clear')).toBeNull(); // лимита пока нет
    click($(root, 'limit-set'));
    await vi.waitFor(() => expect(session()!.autoBid).not.toBeNull());
    expect($(root, 'limit-clear')).not.toBeNull();
    click($(root, 'limit-clear'));
    await vi.waitFor(() => expect(session()!.autoBid).toBeNull());
  });

  it('лимит ограничен бюджетом и это видно игроку', async () => {
    const cost = purchaseCost(Math.round(lot.startPrice * 1.1), costsAt(1));
    setup(cost); // хватает на ставку чуть выше старта, но не на лимит ×1.3
    const root = mount();
    await vi.waitFor(() => expect($(root, 'limit-capped')).not.toBeNull());
    click($(root, 'limit-set'));
    await vi.waitFor(() => expect(session()).not.toBeNull());
    expect(session()!.autoBid!.limit).toBeLessThan(lot.startPrice * 1.3);
    expect(purchaseCost(session()!.autoBid!.limit, session()!.costs)).toBeLessThanOrEqual(cost);
  });

  it('денег не хватает даже на старт — кнопки лимита нет, есть пояснение', () => {
    setup(lot.startPrice);
    const root = mount();
    expect($(root, 'limit-set')).toBeNull();
    expect($(root, 'limit')!.textContent).toContain(t('limit.noFunds'));
  });
});

/** Игра после торгов без ставок: лот не продан, у продавца резерв = startPrice × factor. */
function negotiable(factor: number) {
  const reserve = Math.round((lot.startPrice * factor) / hall.bidStep) * hall.bidStep;
  const snapshot = { ...lot, reserve, marketPrice: 10_000 }; // marketPrice мал: NPC молчат
  const s = play(started(snapshot, 'live-ui'), 500).s;
  return { ...s, clock: { gameMs: s.clock.gameMs, lastRealMs: T0 } };
}

describe('переговоры в интерфейсе', () => {
  beforeEach(() => setup());

  it('у непроданного лота есть панель переговоров с числом предложений', () => {
    useGame.setState({ game: negotiable(1) });
    const root = mount();
    expect($(root, 'result')!.className).toContain('result-unsold');
    expect($(root, 'neg')).not.toBeNull();
    expect($(root, 'neg-rounds')!.textContent).toBe(t('negotiation.rounds', { count: 3 }));
    expect($(root, 'neg-accept')).toBeNull(); // встречной цены ещё нет
  });

  it('предложение не ниже резерва — сделка: лот куплен, панель исчезает', async () => {
    useGame.setState({ game: negotiable(1) });
    const root = mount();
    click($(root, 'neg-offer'));
    await vi.waitFor(() => expect($(root, 'result')!.className).toContain('result-won'));
    expect($(root, 'neg')).toBeNull();
    expect(useGame.getState().game.purchases).toHaveLength(1);
  });

  it('низкое предложение → встречная цена → её можно принять', async () => {
    useGame.setState({ game: negotiable(2) });
    const root = mount();
    click($(root, 'neg-offer')); // по умолчанию ≈ старт × 1.1: сильно ниже резерва
    await vi.waitFor(() => expect($(root, 'neg-counter')).not.toBeNull());
    expect($(root, 'neg-rounds')!.textContent).toBe(t('negotiation.rounds', { count: 2 }));
    const counter = useGame.getState().game.bidding.results[lot.id]!.negotiation!.counter!;
    expect($(root, 'neg-accept')!.textContent).toBe(t('negotiation.accept', { amount: formatYen(counter) }));
    click($(root, 'neg-accept'));
    await vi.waitFor(() => expect($(root, 'result')!.className).toContain('result-won'));
    expect(useGame.getState().game.purchases[0]!.price).toBe(counter);
  });

  it('панель не раскрывает резерв продавца', () => {
    useGame.setState({ game: negotiable(2) });
    const reserve = useGame.getState().game.bidding.results[lot.id]!.negotiation!.lot.reserve!;
    expect(mount().textContent).not.toContain(formatYen(reserve));
  });

  it('по истечении срока — «продавец уже продал»', async () => {
    useGame.setState({ game: negotiable(1) });
    const root = mount();
    nowMs = T0 + 21 * 60_000; // срок переговоров 20 игровых минут; позже вчерашнего дня итог уже убран
    useGame.getState().tick(nowMs);
    await vi.waitFor(() => expect($(root, 'neg-expired')!.textContent).toBe(t('negotiation.expired')));
  });
});
