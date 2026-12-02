// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { AuctionScreen } from './AuctionScreen';
import { useGame } from '../../store/gameStore';
import { useAuctionUi } from '../../store/auctionUi';
import { createInitialState } from '../../core/state';
import { NO_FILTER } from '../../core/lots/filter';
import { balance, auctions, carById } from '../../data';
import { generateLots } from '../../core/lots/generate';
import { bodyColorOf } from '../../core/lots/color';
import { spriteManifest } from '../../scene/assets';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';

const DAY_MS = balance.dayLengthMinutes * 60_000;
const hall = auctions[0]!;

function setDay(day: number) {
  const g = createInitialState('ui-seed', 0);
  useGame.setState({ game: { ...g, clock: { ...g.clock, gameMs: day * DAY_MS + 1000 } } });
}
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<AuctionScreen />, root);
  return root;
}
const change = (el: Element, value: string) => {
  (el as HTMLSelectElement).value = value;
  el.dispatchEvent(new Event('change', { bubbles: true }));
};

describe('экран аукциона', () => {
  beforeEach(() => {
    useAuctionUi.setState({ filter: NO_FILTER, selectedLotId: null, ahead: false, batch: null });
    setDay(0); // понедельник — зал торгует
  });

  it('показывает лоты дня и их число', () => {
    const root = mount();
    expect(root.querySelectorAll('.lot-card')).toHaveLength(hall.lotsPerDay);
    expect(root.querySelector('[data-testid=count]')!.textContent).toBe(t('auction.lots.count', { count: hall.lotsPerDay }));
  });

  it('шапка зала — пиксельный баннер; у каждого зала он есть', () => {
    const root = mount();
    expect(root.querySelector(`[data-testid=hall-banner-${hall.id}]`)).not.toBeNull();
    for (const h of auctions) expect(spriteManifest.sprites[`hall_${h.id}`], h.id).toBeDefined();
  });

  it('в выходной зал закрыт и показывает, когда откроется', () => {
    setDay(5); // суббота
    const root = mount();
    expect(root.querySelectorAll('.lot-card')).toHaveLength(0);
    expect(root.querySelector('[data-testid=closed]')!.textContent).toBe(
      t('auction.closed', { when: t('auction.in', { count: 2 }) }),
    );
  });

  it('тап по лоту открывает аукционный лист с дефектами, «назад» возвращает к списку', async () => {
    const lot = generateLots(hall, 0, 'ui-seed').find((l) => l.defects.length > 0)!;
    const root = mount();
    (root.querySelector(`[data-lot="${lot.id}"]`) as HTMLButtonElement).click();
    await vi.waitFor(() => expect(root.querySelector('[data-testid=sheet]')).not.toBeNull());

    const sheet = root.querySelector('[data-testid=sheet]')!;
    expect(sheet.querySelectorAll('[data-defective=true]').length).toBe(new Set(lot.defects.map((d) => d.zone)).size);
    for (const d of lot.defects) expect(sheet.textContent).toContain(d.code);
    expect(sheet.querySelectorAll('.defect-list li')).toHaveLength(lot.defects.length);
    // Машина сбоку: спрайт класса, цвет лота (тот же в строке «Цвет»), отметка на каждый заявленный дефект.
    const side = sheet.querySelector<HTMLElement>('[data-testid=car-side]')!;
    expect(side.dataset.sprite).toBe(`car_${carById.get(lot.modelId)!.class}`);
    expect(side.dataset.color).toBe(bodyColorOf(lot).id);
    expect(sheet.querySelector('[data-testid=sheet-color]')!.textContent).toBe(t(`color.${bodyColorOf(lot).id}`));
    expect(side.dataset.marks!.split(' ')).toHaveLength(lot.defects.length);

    (sheet.querySelector('.btn') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(root.querySelectorAll('.lot-card').length).toBe(hall.lotsPerDay));
  });

  it('аукционный лист не раскрывает резерв и скрытые дефекты', () => {
    const day = [0, 1, 2, 3, 4].find((d) =>
      generateLots(hall, d, 'ui-seed').some((l) => l.reserve !== null && l.reserve > l.startPrice && l.hidden.hiddenDefects.length > 0),
    )!;
    const lot = generateLots(hall, day, 'ui-seed').find((l) => l.reserve !== null && l.reserve > l.startPrice && l.hidden.hiddenDefects.length > 0)!;
    setDay(day);
    useAuctionUi.setState({ selectedLotId: lot.id });
    const root = mount();
    expect(root.textContent).not.toContain(formatYen(lot.reserve!));
    expect(root.querySelectorAll('.defect-list li')).toHaveLength(lot.defects.length); // без скрытых
  });

  it('фильтр по марке сужает ленту', async () => {
    const root = mount();
    const selects = root.querySelectorAll('select');
    change(selects[0]!, 'nisun');
    await vi.waitFor(() => expect(root.querySelectorAll('.lot-card').length).toBeLessThan(hall.lotsPerDay));
    const n = root.querySelectorAll('.lot-card').length;
    expect(n).toBeGreaterThan(0);
    expect(root.querySelector('[data-testid=count]')!.textContent).toBe(t('auction.lots.count', { count: n }));
  });

  it('пустая выдача по фильтрам показывает сообщение', async () => {
    useAuctionUi.setState({ filter: { ...NO_FILTER, maxPrice: 1 } });
    expect(mount().querySelector('.panel:last-child')!.textContent).toBe(t('auction.empty.filtered'));
  });

  it('с биддером: лоты следующих торгов — только поручения; без биддера кнопки нет', () => {
    expect(mount().querySelector('[data-testid=ahead-show]')).toBeNull();
    const g = useGame.getState().game;
    const bidder = { id: 'bidder-1', roleId: 'bidder', level: 1, traits: [], hiredAtMs: 0, trainingUntilMs: null, fatigue: 0, restUntilMs: null };
    useGame.setState({ game: { ...g, staff: { ...g.staff, hired: [bidder] } } });
    const root = mount();
    (root.querySelector('[data-testid=ahead-show]') as HTMLButtonElement).click();
    return vi.waitFor(() => {
      expect(root.querySelector('[data-testid=ahead-note]')).not.toBeNull();
      const next = generateLots(hall, 1, g.seed); // вторник — следующий день торгов зала
      expect(root.querySelectorAll('.lot-card')).toHaveLength(next.length);
      useAuctionUi.getState().select(next[0]!.id);
    }).then(() =>
      vi.waitFor(() => {
        expect(root.querySelector('[data-testid=future]')!.textContent).toBe(t('bidding.future', { day: 2 }));
        expect(root.querySelector('[data-testid=enter]')).toBeNull();
        expect(root.querySelector('[data-testid=order-place]')).not.toBeNull();
      }),
    );
  });
});

