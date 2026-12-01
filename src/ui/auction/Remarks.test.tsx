// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { useAuctionUi } from '../../store/auctionUi';
import { createInitialState } from '../../core/state';
import { NO_FILTER } from '../../core/lots/filter';
import { generateLots } from '../../core/lots/generate';
import { applyAction } from '../../core/game';
import { auctions, remarkById } from '../../data';
import { t } from '../../i18n';

const T0 = 5_000_000;
const lots = generateLots(auctions[0]!, 0, 'remarks-ui');
const withHint = lots.find((l) => l.remarks.some((id) => remarkById.get(id)!.signal === 'warning'))!;
const without = lots.find((l) => l.remarks.length === 0)!;
const warnId = withHint.remarks.find((id) => remarkById.get(id)!.signal === 'warning')!;

function open(lotId: string, translator: boolean) {
  time.now = () => T0;
  let g = { ...createInitialState('remarks-ui', T0), rank: 3 };
  if (translator) g = applyAction(g, { type: 'staff.hire', roleId: 'translator' }).state;
  useGame.setState({ game: g, tab: 'auction', saveEnabled: true });
  useAuctionUi.setState({ filter: NO_FILTER, selectedLotId: lotId });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const $ = (root: Element, tid: string) => root.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;

describe('замечания инспектора в листе лота', () => {
  beforeEach(() => expect(withHint && without).toBeTruthy());

  it('без переводчика: аукционный жаргон (ни одного японского символа) и подсказка нанять переводчика', () => {
    const root = open(withHint.id, false);
    const r = remarkById.get(warnId)!;
    expect($(root, `remark-${warnId}`)!.textContent).toBe(t(r.jargonKey));
    expect(root.textContent).not.toMatch(/[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]/);
    expect($(root, `remark-${warnId}`)!.getAttribute('data-signal')).toBe('unknown');
    expect(root.textContent).not.toContain(t(r.textKey));
    expect($(root, 'remarks-hint')!.textContent).toBe(t('remarks.needTranslator'));
  });

  it('с переводчиком: русский текст с сигналом, подсказки нанять нет', () => {
    const root = open(withHint.id, true);
    const r = remarkById.get(warnId)!;
    expect($(root, `remark-${warnId}`)!.textContent).toBe(t(r.textKey));
    expect($(root, `remark-${warnId}`)!.getAttribute('data-signal')).toBe('warning');
    expect($(root, 'remarks-hint')).toBeNull();
  });

  it('нет замечаний — так и написано', () => {
    expect($(open(without.id, false), 'remarks-none')!.textContent).toBe(t('remarks.none'));
  });

  it('скрытая правда (lot.hidden) в листе по-прежнему не показывается', () => {
    const root = open(withHint.id, true);
    expect(root.textContent).not.toContain(String(withHint.reserve ?? '__none__'));
  });
});

describe('справочник цен в листе лота', () => {
  it('показывает вилку для открытой страны с фрахтом; без продаж строки «твои продажи» нет', () => {
    const root = open(withHint.id, false);
    const row = $(root, 'price-ref-russia')!;
    expect(row.textContent).toContain(t('country.russia.name'));
    expect(row.textContent).toMatch(/¥|￥|\d/);
    expect($(root, 'price-ref-sold-russia')).toBeNull();
  });
});
