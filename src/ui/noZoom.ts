/**
 * iOS Safari ignores `user-scalable=no` and can still zoom on double-tap or pinch, which pushes
 * the layout (bottom nav) out of place. Cancel pinch gestures and any second tap within `gapMs`.
 * Returns an unsubscribe function.
 */
export function blockZoomGestures(doc: Document, now: () => number = () => Date.now(), gapMs = 350): () => void {
  let lastTap = 0;
  const stop = (e: Event) => e.preventDefault();
  const onTouchEnd = (e: Event) => {
    const t = now();
    if (t - lastTap < gapMs) e.preventDefault();
    lastTap = t;
  };
  const gestures = ['gesturestart', 'gesturechange', 'gestureend'];
  for (const g of gestures) doc.addEventListener(g, stop, { passive: false });
  doc.addEventListener('touchend', onTouchEnd, { passive: false });
  return () => {
    for (const g of gestures) doc.removeEventListener(g, stop);
    doc.removeEventListener('touchend', onTouchEnd);
  };
}
