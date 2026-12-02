import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { furniture, offices, staffRoles } from '../data';
import { createInitialState, type GameState } from '../core/state';
import { color, drawScene, type Painter } from './draw';
import { palette, palettes, sceneData, spriteManifest } from './assets';
import { buildScene, SCENE_H, SCENE_W, type SceneItem } from './layout';

const emp = (roleId: string, n: number) => ({ id: `${roleId}-${n}`, roleId, level: 1, traits: [], hiredAtMs: 0 , trainingUntilMs: null, fatigue: 0, restUntilMs: null});
const world = (level: number, o: { furniture?: string[]; roles?: string[] } = {}): GameState => {
  const s = createInitialState('scene', 0);
  return {
    ...s,
    office: { ...s.office, level, furniture: o.furniture ?? [] },
    staff: { ...s.staff, hired: (o.roles ?? []).map((r, i) => emp(r, i + 1)) },
  };
};
const sprites = (items: SceneItem[]) => items.filter((i): i is Extract<SceneItem, { kind: 'sprite' }> => i.kind === 'sprite');

describe('ассеты сцены', () => {
  it('цвета спрайтов и фонов есть в палитре', () => {
    for (const name of Object.values(spriteManifest.palette)) if (!name.startsWith('#')) expect(palette, name).toHaveProperty([name]);
    for (const rects of Object.values(sceneData.backgrounds)) for (const r of rects) expect(palette, r.color).toHaveProperty([r.color]);
  });
  it('палитра канваса совпадает с CSS-переменными (один источник цветов)', () => {
    const css = readFileSync(join(__dirname, '../ui/styles.css'), 'utf8');
    for (const [name, hex] of Object.entries(palette)) expect(css, name).toContain(`--c-${name}: ${hex}`);
  });
  it('у каждого уровня офиса есть фон, у каждой мебели и роли — спрайт', () => {
    for (const o of offices) expect(sceneData.backgrounds, o.id).toHaveProperty([o.id]);
    for (const f of furniture) expect(spriteManifest.sprites, f.id).toHaveProperty([`furniture_${f.id}`]);
    for (const r of staffRoles) expect(spriteManifest.sprites, r.id).toHaveProperty([`worker_${r.id}`]);
    expect(spriteManifest.sprites).toHaveProperty(['desk']);
    expect(spriteManifest.sprites).toHaveProperty(['missing']);
  });
  it('фоны и спрайты укладываются в сцену', () => {
    for (const rects of Object.values(sceneData.backgrounds)) {
      for (const r of rects) expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= SCENE_W && r.y + r.h <= SCENE_H, JSON.stringify(r)).toBe(true);
    }
    for (const o of offices) {
      const s = world(o.level, { furniture: furniture.slice(0, o.furnitureSlots).map((f) => f.id), roles: Array(o.seats).fill('bidder') });
      for (const it of sprites(buildScene(s))) {
        const sp = spriteManifest.sprites[it.id]!;
        expect(it.x >= 0 && it.y >= 0 && it.x + sp.rows[0]!.length <= SCENE_W && it.y + sp.rows.length <= SCENE_H, `${o.id}:${it.id}@${it.x},${it.y}`).toBe(true);
      }
    }
  });
  it('масштаб ×2 помещается на самом узком экране (360 px минус поля)', () => {
    expect(SCENE_W * 2).toBeLessThanOrEqual(360 - 32);
  });
});

describe('раскладка сцены', () => {
  it('фон по уровню офиса (прямоугольники или нарисованный спрайт); уровни выглядят по-разному', () => {
    const bg = (lvl: number) => JSON.stringify(buildScene(world(lvl)).filter((i) => i.kind === 'rect' || (i.kind === 'sprite' && i.id.startsWith('office_'))));
    const all = offices.map((o) => bg(o.level));
    expect(new Set(all).size).toBe(offices.length);
  });
  it('нарисованный фон: спрайт есть, мебель стоит на его линии пола, все столы и сотрудники внутри холста', () => {
    for (const [id, b] of Object.entries(sceneData.backdrops)) expect(spriteManifest.sprites[b.sprite], id).toBeDefined();
    for (const o of offices) {
      const s = world(o.level, { roles: ['bidder', 'translator'], furniture: ['second_monitor'] });
      const items = buildScene(s);
      const floor = sceneData.backdrops[o.id]?.floorY ?? 40;
      const monitor = sprites(items).find((i) => i.id === 'furniture_second_monitor');
      if (o.furnitureSlots > 0) expect(monitor!.y + spriteManifest.sprites.furniture_second_monitor!.rows.length, o.id).toBe(floor);
      for (const it of sprites(items)) {
        const sp = spriteManifest.sprites[it.id]!.rows;
        expect(it.y + sp.length, `${o.id} ${it.id}`).toBeLessThanOrEqual(SCENE_H);
        expect(it.x + sp[0]!.length, `${o.id} ${it.id}`).toBeLessThanOrEqual(SCENE_W);
      }
    }
  });
  it('столов столько же, сколько мест; сотрудники сидят за столами в порядке найма', () => {
    for (const o of offices) {
      const s = world(o.level, { roles: ['bidder', 'translator'] });
      const sp = sprites(buildScene(s));
      expect(sp.filter((i) => i.id === 'desk'), o.id).toHaveLength(o.seats);
      expect(sp.filter((i) => i.id.startsWith('worker_')).map((i) => i.id), o.id).toEqual(['worker_bidder', 'worker_translator']);
    }
  });
  it('мебель на стене по порядку покупки, не больше слотов', () => {
    const s = world(2, { furniture: ['second_monitor', 'phone_line'] });
    expect(sprites(buildScene(s)).filter((i) => i.id.startsWith('furniture_')).map((i) => i.id)).toEqual(['furniture_second_monitor', 'furniture_phone_line']);
    const over = world(1, { furniture: ['phone_line', 'coffee_machine'] }); // сверх слотов — не рисуем
    expect(sprites(buildScene(over)).filter((i) => i.id.startsWith('furniture_'))).toHaveLength(1);
  });
  it('неизвестная роль или мебель — заметная заглушка, а не падение', () => {
    const s = world(1, { furniture: ['ghost'], roles: ['ghost'] });
    expect(sprites(buildScene(s)).filter((i) => i.id === 'missing')).toHaveLength(2);
  });
  it('детерминирована и чиста: тот же вход — тот же результат, состояние не меняется', () => {
    const s = world(2, { furniture: ['phone_line'], roles: ['bidder'] });
    const before = JSON.stringify(s);
    expect(buildScene(s)).toEqual(buildScene(s));
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('отрисовка', () => {
  const record = () => {
    const calls: string[] = [];
    const p: Painter = {
      fillStyle: '',
      fillRect(x, y, w, h) {
        calls.push(`${String(p.fillStyle)} ${x},${y} ${w}x${h}`);
      },
      clearRect(x, y, w, h) {
        calls.push(`clear ${x},${y} ${w}x${h}`);
      },
    };
    return { p, calls };
  };
  it('очищает холст, рисует фон прямоугольниками и спрайты пикселями цветами палитры темы или арта', () => {
    const { p, calls } = record();
    // Фон из прямоугольников (запасной путь, когда нарисованного фона нет) рисуется прямоугольниками, а не пикселями.
    const rects: SceneItem[] = (sceneData.backgrounds.desk ?? []).map((r) => ({ kind: 'rect' as const, ...r }));
    drawScene(p, [...rects, ...buildScene(world(1, { roles: ['bidder'] }))], palette, spriteManifest, sceneData.size);
    expect(calls[0]).toBe(`clear 0,0 ${SCENE_W}x${SCENE_H}`);
    expect(calls.some((c) => !c.endsWith(' 1x1') && !c.startsWith('clear'))).toBe(true);
    const pixels = calls.filter((c) => c.endsWith(' 1x1'));
    expect(pixels.length).toBeGreaterThan(50);
    const allowed = [...Object.values(palette), ...Object.values(spriteManifest.palette).filter((v) => v.startsWith('#'))];
    for (const c of calls.slice(1)) expect(allowed.some((hex) => c.startsWith(hex)), c).toBe(true);
  });
  it('прозрачные клетки (.) не рисуются; рисование идемпотентно', () => {
    const items: SceneItem[] = [{ kind: 'sprite', id: 'missing', x: 10, y: 10 }];
    const a = record();
    const b = record();
    drawScene(a.p, items, palette, spriteManifest, sceneData.size);
    drawScene(b.p, items, palette, spriteManifest, sceneData.size);
    const opaque = spriteManifest.sprites.missing!.rows.join('').replaceAll('.', '').length;
    expect(a.calls.filter((c) => c.endsWith(' 1x1'))).toHaveLength(opaque);
    expect(a.calls).toEqual(b.calls);
  });
});

describe('цвета арта', () => {
  it('hex в палитре манифеста рисуется как есть в любой теме, имя — цветом темы', () => {
    expect(color(palettes.paper, '#e8b796')).toBe('#e8b796');
    expect(color(palettes.evening, '#e8b796')).toBe('#e8b796');
    expect(color(palettes.paper, 'snow')).toBe(palettes.paper.snow);
  });
});

describe('мебель', () => {
  it('стоит на линии пола при любой высоте спрайта', () => {
    const s = world(3, { furniture: ['second_monitor', 'phone_line', 'archive_cabinet'] });
    const floor = sceneData.backdrops[offices.find((o) => o.level === 3)!.id]?.floorY ?? 40;
    for (const it of sprites(buildScene(s)).filter((i) => i.id.startsWith('furniture_'))) {
      expect(it.y + spriteManifest.sprites[it.id]!.rows.length, it.id).toBe(floor);
    }
  });
});
