import type { ShareReason } from '../../core/sales/share';
import type { Deal } from '../../core/sales/types';
import { carById, countryById, dealerById } from '../../data';
import { t } from '../../i18n';
import { formatYen } from '../../i18n/format';
import { color, drawSprite } from '../../scene/draw';
import type { Palette, SpriteManifest } from '../../schemas/scene';

/** Card size in logical pixels; the image is exported at an integer scale (pixels stay square). */
export const CARD_W = 320;
export const CARD_H = 180;
export const CARD_SCALE = 3;

const HEAD = "'Press Start 2P', monospace";
const BODY = "'Pixelify Sans', monospace";

export type CardOp =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; color: string }
  | { kind: 'text'; text: string; x: number; y: number; size: number; font: 'head' | 'body'; color: string; align: 'left' | 'right' }
  | { kind: 'sprite'; id: string; x: number; y: number; scale: number };

/**
 * Deal card layout: what was sold, where, for how much and the profit, plus the game day and title.
 * Only deal data — nothing about the player (no money, seed, cloud account).
 */
export function dealCardOps(deal: Deal, reason: ShareReason | null, gameDay: number): CardOp[] {
  const car = carById.get(deal.modelId);
  const country = countryById.get(deal.countryId);
  const dealer = dealerById.get(deal.dealerId);
  const ops: CardOp[] = [
    { kind: 'rect', x: 0, y: 0, w: CARD_W, h: CARD_H, color: 'ink' },
    // pixel frame: gold outline 2 px, inset 4 px
    { kind: 'rect', x: 4, y: 4, w: CARD_W - 8, h: 2, color: 'gold' },
    { kind: 'rect', x: 4, y: CARD_H - 6, w: CARD_W - 8, h: 2, color: 'gold' },
    { kind: 'rect', x: 4, y: 4, w: 2, h: CARD_H - 8, color: 'gold' },
    { kind: 'rect', x: CARD_W - 6, y: 4, w: 2, h: CARD_H - 8, color: 'gold' },
    { kind: 'rect', x: 10, y: 30, w: CARD_W - 20, h: 1, color: 'dusk' },
    { kind: 'text', text: t('app.title'), x: 12, y: 22, size: 8, font: 'head', color: 'gold', align: 'left' },
    { kind: 'text', text: t('share.card.day', { day: gameDay + 1 }), x: CARD_W - 12, y: 22, size: 10, font: 'body', color: 'mist', align: 'right' },
    { kind: 'rect', x: 12, y: 40, w: 68, h: 68, color: 'night' },
  ];
  if (dealer) ops.push({ kind: 'sprite', id: `portrait_${dealer.id}`, x: 14, y: 42, scale: 2 });
  ops.push(
    { kind: 'text', text: car ? t(car.nameKey) : deal.modelId, x: 92, y: 54, size: 14, font: 'body', color: 'snow', align: 'left' },
    { kind: 'text', text: t('share.card.sold', { country: country ? t(country.nameKey) : deal.countryId }), x: 92, y: 72, size: 10, font: 'body', color: 'mist', align: 'left' },
    { kind: 'text', text: t('share.card.price', { amount: formatYen(deal.salePrice) }), x: 92, y: 92, size: 12, font: 'body', color: 'white', align: 'left' },
    { kind: 'text', text: t('share.card.profit', { amount: formatYen(deal.profit) }), x: 92, y: 112, size: 14, font: 'body', color: 'green', align: 'left' },
  );
  if (reason) ops.push({ kind: 'text', text: t(`share.card.${reason}`), x: 12, y: 140, size: 8, font: 'head', color: 'amber', align: 'left' });
  ops.push({ kind: 'text', text: t('share.card.tagline'), x: CARD_W - 12, y: 162, size: 10, font: 'body', color: 'mist', align: 'right' });
  return ops;
}

/** The subset of CanvasRenderingContext2D the card needs (tests pass a recorder). */
export interface CardPainter {
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  textAlign: CanvasTextAlign;
  imageSmoothingEnabled: boolean;
  fillRect(x: number, y: number, w: number, h: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  save(): void;
  restore(): void;
  scale(x: number, y: number): void;
  translate(x: number, y: number): void;
}

/** Paints the ops in logical pixels; the caller scales the context by an integer factor. */
export function paintCard(ctx: CardPainter, ops: readonly CardOp[], palette: Palette, manifest: SpriteManifest): void {
  ctx.imageSmoothingEnabled = false;
  for (const op of ops) {
    if (op.kind === 'rect') {
      ctx.fillStyle = color(palette, op.color);
      ctx.fillRect(op.x, op.y, op.w, op.h);
    } else if (op.kind === 'text') {
      ctx.fillStyle = color(palette, op.color);
      ctx.font = `${op.size}px ${op.font === 'head' ? HEAD : BODY}`;
      ctx.textAlign = op.align;
      ctx.fillText(op.text, op.x, op.y);
    } else {
      ctx.save();
      ctx.translate(op.x, op.y);
      ctx.scale(op.scale, op.scale);
      drawSprite(ctx, op.id, 0, 0, palette, manifest);
      ctx.restore();
    }
  }
}

/** Fonts used on the card, to wait for before painting (canvas does not load web fonts itself). */
export const CARD_FONTS = [`8px ${HEAD}`, `10px ${BODY}`];
