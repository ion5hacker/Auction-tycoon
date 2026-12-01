import { describe, expect, it } from 'vitest';
import type { Deal } from '../../core/sales/types';
import { carById, countryById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { palettes, spriteManifest } from '../../scene/assets';
import { CARD_H, CARD_W, dealCardOps, paintCard, type CardPainter } from './card';

const deal: Deal = {
  carId: 'car-7', modelId: 'tomowa_landcrusa', dealerId: 'dealer_vadim', countryId: 'russia', soldAtMs: 0, salePrice: 4_380_000,
  currency: 'RUB', local: 1, rate: 1, fxEffect: 0, cost: 3_000_000, freight: 200_000, profit: 1_180_000,
};
const texts = (ops: ReturnType<typeof dealCardOps>) => ops.flatMap((o) => (o.kind === 'text' ? [o.text] : []));

/** Records calls instead of drawing. */
function recorder() {
  const calls: string[] = [];
  const ctx: CardPainter = {
    fillStyle: '', font: '', textAlign: 'left', imageSmoothingEnabled: true,
    fillRect: (x, y, w, h) => void calls.push(`rect ${String(ctx.fillStyle)} ${x},${y},${w},${h}`),
    clearRect: () => undefined,
    fillText: (text, x, y) => void calls.push(`text ${String(ctx.fillStyle)} ${ctx.font} ${text} ${x},${y}`),
    save: () => void calls.push('save'), restore: () => void calls.push('restore'),
    scale: (x, y) => void calls.push(`scale ${x},${y}`), translate: (x, y) => void calls.push(`translate ${x},${y}`),
  };
  return { ctx, calls };
}

describe('карточка сделки', () => {
  it('на карточке — модель, страна, цена, прибыль, день и название игры', () => {
    const all = texts(dealCardOps(deal, 'record', 5)).join('\n');
    expect(all).toContain(t(carById.get(deal.modelId)!.nameKey));
    expect(all).toContain(t(countryById.get(deal.countryId)!.nameKey));
    expect(all).toContain(formatYen(deal.salePrice));
    expect(all).toContain(formatYen(deal.profit));
    expect(all).toContain(t('share.card.day', { day: 6 }));
    expect(all).toContain(t('app.title'));
    expect(all).toContain(t('share.card.record'));
    expect(texts(dealCardOps(deal, null, 5))).not.toContain(t('share.card.record'));
  });

  it('всё внутри карточки 320×180; портрет дилера увеличен ровно вдвое', () => {
    const ops = dealCardOps(deal, 'big', 0);
    for (const o of ops) {
      if (o.kind === 'rect') expect(o.x + o.w <= CARD_W && o.y + o.h <= CARD_H).toBe(true);
      else expect(o.x <= CARD_W && o.y <= CARD_H).toBe(true);
    }
    expect(ops).toContainEqual({ kind: 'sprite', id: 'portrait_dealer_vadim', x: 14, y: 42, scale: 2 });
  });

  it('рисуется цветами текущей темы; пиксели без сглаживания', () => {
    for (const theme of ['evening', 'paper'] as const) {
      const { ctx, calls } = recorder();
      paintCard(ctx, dealCardOps(deal, 'record', 0), palettes[theme], spriteManifest);
      expect(ctx.imageSmoothingEnabled).toBe(false);
      expect(calls[0]).toBe(`rect ${palettes[theme].ink} 0,0,${CARD_W},${CARD_H}`);
      expect(calls.some((c) => c.startsWith(`text ${palettes[theme].green}`) && c.includes(formatYen(deal.profit)))).toBe(true);
      expect(calls).toContain('scale 2,2');
    }
  });
});
