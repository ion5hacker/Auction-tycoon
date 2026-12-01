import type { Palette, SpriteManifest } from '../../schemas/scene';
import { CARD_FONTS, CARD_H, CARD_SCALE, CARD_W, paintCard, type CardOp, type CardPainter } from './card';

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled' | 'failed';

/** Draws the card on an off-screen canvas at an integer scale and returns a PNG (null if canvas is unavailable). */
export async function renderCard(ops: readonly CardOp[], palette: Palette, manifest: SpriteManifest, doc: Document = document): Promise<Blob | null> {
  try {
    await Promise.all(CARD_FONTS.map((f) => doc.fonts?.load(f)));
  } catch {
    // fonts not ready: the browser falls back to monospace — the card is still readable
  }
  const canvas = doc.createElement('canvas');
  canvas.width = CARD_W * CARD_SCALE;
  canvas.height = CARD_H * CARD_SCALE;
  const ctx = canvas.getContext('2d') as (CardPainter & CanvasRenderingContext2D) | null;
  if (!ctx) return null;
  ctx.scale(CARD_SCALE, CARD_SCALE);
  paintCard(ctx, ops, palette, manifest);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

/**
 * Shares the image through the system sheet (Web Share API with files); where that is unsupported,
 * saves it as a file. A user closing the sheet is not an error.
 */
export async function shareImage(blob: Blob, fileName: string, title: string, nav: Navigator = navigator, doc: Document = document): Promise<ShareOutcome> {
  const file = new File([blob], fileName, { type: 'image/png' });
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if ((e as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
      // share failed (permissions, OS) — fall back to the download
    }
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = doc.createElement('a');
    a.href = url;
    a.download = fileName;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
