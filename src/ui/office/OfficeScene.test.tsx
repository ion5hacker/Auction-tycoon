// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { App } from '../App';
import { useGame, time } from '../../store/gameStore';
import { createInitialState } from '../../core/state';
import { SCENE_H, SCENE_W } from '../../scene/layout';

const T0 = 5_000_000;
const rects: string[] = [];
const ctx = { fillStyle: '', fillRect: (...a: number[]) => void rects.push(a.join(',')), clearRect: () => void rects.splice(0, rects.length) };

beforeEach(() => {
  rects.length = 0;
  HTMLCanvasElement.prototype.getContext = (() => ctx) as never; // в jsdom нет реального canvas
  time.now = () => T0;
  useGame.setState({ game: { ...{ ...createInitialState('scene-ui', T0), rank: 3 }, money: 50_000_000 }, tab: 'office', saveEnabled: true });
});
function mount() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  render(<App />, root);
  return root;
}
const click = (el: Element | null) => (el as HTMLButtonElement).click();

describe('сцена офиса на вкладке «Офис»', () => {
  it('canvas логического размера сцены, рисуется при открытии', async () => {
    const root = mount();
    const canvas = root.querySelector('[data-testid="scene"]') as HTMLCanvasElement;
    expect([canvas.width, canvas.height]).toEqual([SCENE_W, SCENE_H]);
    await vi.waitFor(() => expect(rects.length).toBeGreaterThan(10));
  });

  it('перерисовывается, когда меняется офис: нанять сотрудника и купить мебель', async () => {
    const root = mount();
    const canvas = () => root.querySelector('[data-testid="scene"]') as HTMLCanvasElement;
    await vi.waitFor(() => expect(rects.length).toBeGreaterThan(10));
    const base = Number(canvas().dataset.items);
    click(root.querySelector('[data-testid="hire-bidder"]'));
    await vi.waitFor(() => expect(Number(canvas().dataset.items)).toBe(base + 1));
    click(root.querySelector('[data-testid="buy-phone_line"]'));
    await vi.waitFor(() => expect(Number(canvas().dataset.items)).toBe(base + 2));
    await vi.waitFor(() => expect(rects.length).toBeGreaterThan(10));
  });
});
