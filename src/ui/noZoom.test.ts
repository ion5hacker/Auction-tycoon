// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { blockZoomGestures } from './noZoom';

let off: (() => void) | null = null;
afterEach(() => off?.());

const fire = (type: string, target: EventTarget = document.body) => {
  const e = new Event(type, { cancelable: true, bubbles: true });
  target.dispatchEvent(e);
  return e.defaultPrevented;
};

describe('защита от зума на iOS', () => {
  it('жесты щипка (gesturestart/change/end) отменяются', () => {
    off = blockZoomGestures(document);
    for (const g of ['gesturestart', 'gesturechange', 'gestureend']) expect(fire(g), g).toBe(true);
  });

  it('второй тап быстрее 350 мс отменяется, одиночный и медленный — нет', () => {
    let now = 1000;
    off = blockZoomGestures(document, () => now);
    expect(fire('touchend')).toBe(false); // первый тап
    now += 200;
    expect(fire('touchend')).toBe(true); // двойной тап
    now += 1000;
    expect(fire('touchend')).toBe(false); // медленный — обычный тап
  });

  it('после отписки события снова проходят', () => {
    off = blockZoomGestures(document);
    off();
    off = null;
    expect(fire('gesturestart')).toBe(false);
  });
});
