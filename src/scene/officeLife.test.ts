import { describe, expect, it } from 'vitest';
import { balance, offices } from '../data';
import { createInitialState, type GameState } from '../core/state';
import { spriteManifest } from './assets';
import { buildScene, resolveScene, SCENE_H, SCENE_W, type SceneItem, type SpriteItem } from './layout';
import { LIFE, poseAt, type Walk } from './officeLife';
import { WALK_FRAMES, walkSpriteId } from './walk';

const emp = (roleId: string, n: number, o: Partial<{ fatigue: number; trainingUntilMs: number; restUntilMs: number }> = {}) => ({
  id: `${roleId}-${n}`, roleId, level: 1, traits: [], hiredAtMs: 0, trainingUntilMs: o.trainingUntilMs ?? null, fatigue: o.fatigue ?? 0, restUntilMs: o.restUntilMs ?? null,
});
const world = (level: number, furniture: string[], hired: ReturnType<typeof emp>[]): GameState => {
  const s = createInitialState('life', 0);
  return { ...s, office: { ...s.office, level, furniture }, staff: { ...s.staff, hired } };
};
const sprites = (items: SceneItem[]) => items.filter((i): i is SpriteItem => i.kind === 'sprite');
const workers = (items: SceneItem[]) => sprites(items).filter((i) => i.id.startsWith('worker_'));

const HOME: [number, number] = [100, 80];
const walk: Walk = { seed: 'bidder-1', spots: [[10, 60], [40, 60]] };
/** Все позы за `span` мс шагом `step`. */
const poses = (w: Walk, span = 10 * LIFE.periodMaxMs, step = 50) => Array.from({ length: span / step }, (_, i) => ({ ms: i * step, ...poseAt(HOME, w, i * step) }));

describe('кадры ходьбы (кодом)', () => {
  it('у каждой фигурки сотрудника есть стоя и два шага, того же размера', () => {
    for (const id of Object.keys(spriteManifest.sprites).filter((k) => /^worker_[a-z_]+$/.test(k) && !/_(stand|walk\d)$/.test(k))) {
      const base = spriteManifest.sprites[id]!.rows;
      const frames = WALK_FRAMES.map((f) => spriteManifest.sprites[walkSpriteId(id, f)]?.rows);
      for (const rows of frames) {
        expect(rows, id).toBeDefined();
        expect([rows![0]!.length, rows!.length], id).toEqual([base[0]!.length, base.length]);
        for (const c of rows!.join('')) if (c !== '.') expect(spriteManifest.palette, `${id} ${c}`).toHaveProperty([c]);
      }
      expect(new Set(frames.map((r) => r!.at(-1))).size, id).toBe(3); // ноги разные на каждом кадре
    }
  });
});

describe('поза сотрудника', () => {
  it('детерминирована от времени и id', () => {
    expect(poses(walk)).toEqual(poses(walk));
    expect(poses({ ...walk, seed: 'bidder-2' })).not.toEqual(poses(walk));
  });
  it('в нулевом кадре (и при «меньше движения») сидит за столом', () => {
    for (const seed of ['a', 'b', 'c', 'bidder-1', 'lawyer-7']) expect(poseAt(HOME, { ...walk, seed }, 0)).toEqual({ x: HOME[0], y: HOME[1], frame: null });
  });
  it('без мебели не ходит', () => {
    expect(poses({ seed: 'x', spots: [] }).every((p) => p.frame === null)).toBe(true);
  });
  it('иногда ходит: доходит до мебели, стоит там пару секунд и возвращается тем же путём', () => {
    const all = poses(walk);
    const away = all.filter((p) => p.frame !== null);
    expect(away.length).toBeGreaterThan(0);
    expect(away.length / all.length).toBeLessThan(0.5); // большую часть времени — за столом
    const standing = away.filter((p) => p.frame === 'stand');
    expect(standing.length).toBeGreaterThan(0);
    for (const p of standing) expect(walk.spots.some(([x, y]) => x === p.x && y === p.y), JSON.stringify(p)).toBe(true);
    // Стоит у мебели около `stayMs` за одну прогулку.
    const first = all.findIndex((p) => p.frame === 'stand');
    const run = all.slice(first).findIndex((p) => p.frame !== 'stand');
    expect(run * 50).toBeGreaterThanOrEqual(LIFE.stayMs - 50);
    expect(run * 50).toBeLessThanOrEqual(LIFE.stayMs + 50);
    // Идёт по полу: вверх от стола, потом вдоль стены — каждая точка на одном из двух отрезков, шаги чередуются.
    for (const p of away.filter((q) => q.frame !== 'stand')) {
      expect(p.x === HOME[0] || p.y === 60, JSON.stringify(p)).toBe(true);
      expect(['walk0', 'walk1']).toContain(p.frame);
    }
    expect(new Set(away.map((p) => p.frame))).toEqual(new Set(['stand', 'walk0', 'walk1']));
  });
  it('за цикл — не больше одной прогулки, и она укладывается в цикл', () => {
    const all = poses(walk, 20 * LIFE.periodMaxMs, 100);
    let trips = 0;
    for (let i = 1; i < all.length; i++) if (all[i - 1]!.frame === null && all[i]!.frame !== null) trips++;
    expect(trips).toBeGreaterThan(2);
    expect(trips).toBeLessThanOrEqual(20 * LIFE.periodMaxMs / LIFE.periodMinMs);
  });
});

describe('офис оживает в сцене', () => {
  const tired = balance.staff.burnout.tiredAt;
  it('на обучении и в отпуске стол пуст; уставший сидит и не ходит; остальные ходят к мебели', () => {
    const s = world(2, ['coffee_machine'], [emp('bidder', 1), emp('translator', 2, { trainingUntilMs: 9e9 }), emp('lawyer', 3, { restUntilMs: 9e9 }), emp('analyst', 4, { fatigue: tired })]);
    const ws = workers(buildScene(s));
    expect(ws.map((w) => w.id)).toEqual(['worker_bidder', 'worker_analyst']);
    expect(ws[0]!.walk?.seed).toBe('bidder-1');
    expect(ws[1]!.walk).toBeUndefined();
    expect(sprites(buildScene(s)).filter((i) => i.id === 'desk')).toHaveLength(4);
  });
  it('без мебели никто не ходит', () => {
    expect(workers(buildScene(world(2, [], [emp('bidder', 1)])))[0]!.walk).toBeUndefined();
  });
  it('resolveScene: кадр 0 — сцена как есть; вставший рисуется кадром ходьбы последним, внутри холста', () => {
    for (const o of offices) {
      const s = world(o.level, ['coffee_machine', 'phone_line', 'second_monitor', 'archive_cabinet', 'tool_cart'], Array.from({ length: o.seats }, (_, i) => emp('bidder', i)));
      const items = buildScene(s);
      expect(resolveScene(items, 0)).toEqual(items);
      let seen = 0;
      for (let ms = 0; ms < 3 * LIFE.periodMaxMs; ms += 250) {
        const r = resolveScene(items, ms);
        expect(r).toHaveLength(items.length);
        const up = sprites(r).filter((i) => /_(stand|walk\d)$/.test(i.id));
        seen += up.length;
        if (up.length) expect(r.slice(-up.length), o.id).toEqual(up);
        for (const it of up) {
          const sp = spriteManifest.sprites[it.id]!.rows;
          expect(it.x >= 0 && it.y >= 0 && it.x + sp[0]!.length <= SCENE_W && it.y + sp.length <= SCENE_H, `${o.id} ${it.id}@${it.x},${it.y}`).toBe(true);
        }
      }
      expect(seen, o.id).toBeGreaterThan(0);
    }
  });
});
