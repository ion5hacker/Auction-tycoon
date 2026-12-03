import { describe, expect, it } from 'vitest';
import { auctions, carriers, countries, ports } from '../data';
import type { Car } from '../core/logistics/types';
import { createInitialState, type GameState } from '../core/state';
import { anims, mapData, palette, spriteManifest } from './assets';
import { drawMap } from './mapDraw';
import { buildMap, compass, inPolygon, KM_TO_PX, MAP_H, MAP_W, onLand, project, routeLabels, shipPosition, type MapItem } from './mapLayout';
import { alongPath, coastDistance, crossesLand, HARBOR_KM, seaRoute } from './mapRoutes';
import type { Painter } from './draw';

const MIN = 60_000;
const car = (id: string, status: Car['status'], sh: Partial<NonNullable<Car['shipment']>> = {}, carrierId = 'tokai_line'): Car => ({
  id,
  lot: { id } as never,
  price: 1, cost: 1, boughtAtMs: 0, damage: 0, seized: null, status,
  shipment: status === 'in_garage' ? null : { countryId: 'russia', portId: 'toyama', carrierId, departedAtMs: 10 * MIN, arrivesAtMs: 20 * MIN, fee: 1, insured: false, ...sh },
});
const world = (garage: Car[], nowMs = 0): GameState => {
  const s = createInitialState('map', 0);
  return { ...s, garage, clock: { ...s.clock, gameMs: nowMs } };
};
/** Суда на карте: анимация качки (под ней — волны). */
const sprites = (items: MapItem[]) => items.filter((i): i is Extract<MapItem, { kind: 'anim' }> => i.kind === 'anim' && i.anim === 'ship_bob');

describe('данные карты', () => {
  it('порты и залы лежат на суше, порт — у самого берега, точки назначения — в море', () => {
    for (const p of ports) expect(onLand(p.pos.x, p.pos.y), p.id).toBe(true);
    for (const p of ports) expect(coastDistance(p.pos.x, p.pos.y), p.id).toBeLessThan(HARBOR_KM / 2);
    for (const h of auctions) expect(onLand(h.pos.x, h.pos.y), h.id).toBe(true);
    for (const c of countries) expect(onLand(c.mapPos.x, c.mapPos.y), c.id).toBe(false);
  });
  it('четыре главных острова, точки пути — в море', () => {
    expect(mapData.land).toHaveLength(4);
    for (const [x, y] of mapData.waypoints) expect(onLand(x, y), `${x},${y}`).toBe(false);
  });
  it('страны — у края карты, в своей стороне света', () => {
    const { minX, maxX, minY, maxY } = mapData.world;
    for (const c of countries) {
      const { x, y } = c.mapPos;
      expect(Math.min(x - minX, maxX - x, y - minY, maxY - y), c.id).toBeLessThan(60);
    }
    const dir = (id: string) => { const c = countries.find((x) => x.id === id)!.mapPos; return compass(c.x, c.y); };
    expect(dir('russia')).toBe('nw');
    expect(dir('uae')).toBe('sw');
    expect(dir('kenya')).toBe('sw');
    expect(dir('usa')).toBe('e');
  });
  it('всё нужное внутри рамки мира, а холст соответствует его пропорциям', () => {
    const { minX, maxX, minY, maxY } = mapData.world;
    const pts = [...ports.map((p) => p.pos), ...auctions.map((h) => h.pos), ...countries.map((c) => c.mapPos), ...mapData.land.flat().map(([x, y]) => ({ x, y }))];
    for (const p of pts) expect(p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY, JSON.stringify(p)).toBe(true);
    expect(Math.round((maxY - minY) * KM_TO_PX)).toBe(MAP_H);
  });
  it('цвета есть в палитре, у каждого перевозчика свой цвет, есть спрайт судна', () => {
    for (const name of Object.values(mapData.colors)) expect(palette, name).toHaveProperty([name]);
    for (const c of carriers) expect(palette, c.id).toHaveProperty([mapData.carrierColors[c.id] ?? '']);
    expect(new Set(carriers.map((c) => mapData.carrierColors[c.id])).size).toBe(carriers.length);
    expect(spriteManifest.sprites).toHaveProperty(['ship']);
  });
  it('масштаб ×2 помещается на самом узком экране', () => {
    expect(MAP_W * 2).toBeLessThanOrEqual(360 - 32);
  });
});

describe('морские пути', () => {
  const pairs = countries.flatMap((c) => c.ports.map((p) => [p, c.id] as const));
  it('каждый путь идёт от порта к стране и нигде не задевает сушу (у порта — только выход из гавани)', () => {
    for (const [portId, countryId] of pairs) {
      const path = seaRoute(portId, countryId)!;
      const port = ports.find((p) => p.id === portId)!.pos;
      const dest = countries.find((c) => c.id === countryId)!.mapPos;
      expect(path[0]).toEqual([port.x, port.y]);
      expect(path.at(-1)).toEqual([dest.x, dest.y]);
      for (let i = 1; i < path.length; i++) expect(crossesLand(path[i - 1]!, path[i]!, i === 1 ? HARBOR_KM : 0), `${portId}>${countryId} #${i}`).toBe(false);
    }
  });
  it('с Тихоокеанского побережья в ОАЭ — через пролив Кии или вокруг Кии, а не по суше напрямую', () => {
    // Прямая Осака → ОАЭ пересекает Сикоку и Кюсю; путь обязан огибать.
    const osaka = ports.find((p) => p.id === 'osaka')!.pos;
    const uae = countries.find((c) => c.id === 'uae')!.mapPos;
    expect(crossesLand([osaka.x, osaka.y], [uae.x, uae.y], HARBOR_KM)).toBe(true);
    expect(seaRoute('osaka', 'uae')!.length).toBeGreaterThan(2);
  });
  it('неизвестный порт или страна — пути нет', () => {
    expect(seaRoute('nowhere', 'russia')).toBeNull();
    expect(seaRoute('toyama', 'atlantis')).toBeNull();
  });
  it('точка на ломаной: по доле длины, края зажаты', () => {
    const path = [[0, 0], [10, 0], [10, 30]] as const;
    expect(alongPath(path, 0)).toEqual({ x: 0, y: 0 });
    expect(alongPath(path, 0.25)).toEqual({ x: 10, y: 0 });
    expect(alongPath(path, 0.5)).toEqual({ x: 10, y: 10 });
    expect(alongPath(path, 2)).toEqual({ x: 10, y: 30 });
    expect(alongPath(path, -1)).toEqual({ x: 0, y: 0 });
  });
});

describe('подписи направлений', () => {
  it('каждая страна ровно в одной подписи, подпись — в пределах холста', () => {
    const labels = routeLabels();
    expect(labels.flatMap((l) => l.countryIds).sort()).toEqual(countries.map((c) => c.id).sort());
    for (const l of labels) expect(l.x >= 0 && l.x <= MAP_W && l.y >= 0 && l.y <= MAP_H, l.dir).toBe(true);
    expect(labels.find((l) => l.dir === 'nw')!.countryIds).toContain('russia');
  });
});

describe('проекция и многоугольник', () => {
  it('углы мира → углы холста; ось y перевёрнута', () => {
    expect(project(mapData.world.minX, mapData.world.maxY)).toEqual([0, 0]);
    expect(project(mapData.world.maxX, mapData.world.minY)).toEqual([MAP_W, MAP_H]);
    const north = project(0, 100)[1];
    const south = project(0, -100)[1];
    expect(north).toBeLessThan(south);
  });
  it('точка в многоугольнике: внутри и снаружи', () => {
    const sq: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    expect(inPolygon(5, 5, sq)).toBe(true);
    expect(inPolygon(15, 5, sq)).toBe(false);
    expect(inPolygon(5, -1, sq)).toBe(false);
  });
});

describe('суда на карте', () => {
  it('до вылета судно стоит в порту, в пути — на морском пути по времени и не на суше, не доплыло — не в пункте назначения', () => {
    const port = ports.find((p) => p.id === 'toyama')!.pos;
    const dest = countries.find((c) => c.id === 'russia')!.mapPos;
    const c = car('a', 'shipping');
    expect(shipPosition(c, 5 * MIN)).toEqual(port);
    expect(shipPosition(c, 10 * MIN)).toEqual(port);
    expect(shipPosition(c, 15 * MIN)).toEqual(alongPath(seaRoute('toyama', 'russia')!, 0.5));
    for (let m = 10; m <= 20; m += 0.5) {
      const p = shipPosition(c, m * MIN)!;
      if (Math.hypot(p.x - port.x, p.y - port.y) > HARBOR_KM) expect(onLand(p.x, p.y), `${m}`).toBe(false);
    }
    const osaka = car('b', 'shipping', { portId: 'osaka', countryId: 'uae' });
    for (let m = 10; m <= 20; m += 0.25) {
      const p = shipPosition(osaka, m * MIN)!;
      const o = ports.find((x) => x.id === 'osaka')!.pos;
      if (Math.hypot(p.x - o.x, p.y - o.y) > HARBOR_KM) expect(onLand(p.x, p.y), `osaka ${m}`).toBe(false);
    }
    const almost = shipPosition(c, 20 * MIN - 1)!;
    expect(Math.hypot(almost.x - dest.x, almost.y - dest.y)).toBeLessThan(1);
  });
  it('на складе и прибывшие машины на карте не плавают', () => {
    expect(shipPosition(car('a', 'in_garage'), 0)).toBeNull();
    expect(shipPosition(car('b', 'arrived'), 0)).toBeNull();
    expect(sprites(buildMap(world([car('a', 'in_garage'), car('b', 'arrived')])))).toEqual([]);
  });
  it('судно рисуется с цветом своего перевозчика', () => {
    const items = buildMap(world([car('a', 'shipping', {}, 'hayate_express'), car('b', 'shipping', {}, 'kame_maru')], 15 * MIN));
    expect(sprites(items).map((s) => s.tint)).toEqual([mapData.carrierColors.hayate_express, mapData.carrierColors.kame_maru]);
  });
  it('суда в одной точке сдвигаются по вертикали и не слипаются', () => {
    const items = sprites(buildMap(world([car('a', 'shipping'), car('b', 'shipping'), car('c', 'shipping')], 0)));
    expect(new Set(items.map((i) => i.y)).size).toBe(3);
    expect(new Set(items.map((i) => i.x)).size).toBe(1);
  });
  it('карта чиста и детерминирована; без судов — только море, суша, маршруты, порты, залы, страны', () => {
    const s = world([car('a', 'shipping')], 12 * MIN);
    const before = JSON.stringify(s);
    expect(buildMap(s)).toEqual(buildMap(s));
    expect(JSON.stringify(s)).toBe(before);
    const empty = buildMap(world([]));
    expect(sprites(empty)).toEqual([]);
    expect(empty.filter((i) => i.kind === 'line')).toHaveLength(countries.reduce((n, c) => n + c.ports.reduce((k, p) => k + seaRoute(p, c.id)!.length - 1, 0), 0));
    expect(empty.filter((i) => i.kind === 'polygon')).toHaveLength(mapData.land.length);
  });
  it('страна, куда плывут суда, помечена крупнее', () => {
    const size = (items: MapItem[]) => items.find((i) => i.kind === 'rect' && i.color === mapData.colors.country) as Extract<MapItem, { kind: 'rect' }>;
    expect(size(buildMap(world([car('a', 'shipping')]))).h).toBeGreaterThan(size(buildMap(world([]))).h);
  });
});

describe('отрисовка карты', () => {
  const record = () => {
    const calls: string[] = [];
    const p: Painter = {
      fillStyle: '',
      fillRect(x, y, w, h) { calls.push(`${String(p.fillStyle)} ${x},${y} ${w}x${h}`); },
      clearRect(x, y, w, h) { calls.push(`clear ${x},${y} ${w}x${h}`); },
    };
    return { p, calls };
  };
  it('очищает холст, заливает море и сушу, рисует маршруты пунктиром и суда пикселями', () => {
    const { p, calls } = record();
    drawMap(p, buildMap(world([car('a', 'shipping', {}, 'kame_maru')], 15 * MIN)), palette, spriteManifest, mapData.size, 0, anims);
    expect(calls[0]).toBe(`clear 0,0 ${MAP_W}x${MAP_H}`);
    expect(calls).toContain(`${palette.ink} 0,0 ${MAP_W}x${MAP_H}`);
    expect(calls.filter((c) => c.startsWith(palette.dusk!)).length).toBeGreaterThan(50); // суша построчно
    expect(calls.some((c) => c.startsWith(palette.amber!) && c.endsWith(' 1x1'))).toBe(true); // корпус судна Kame Maru
    for (const c of calls.slice(1)) expect(Object.values(palette).some((hex) => c.startsWith(hex)), c).toBe(true);
  });
  it('все пиксели укладываются в холст (судно у края не вылезает)', () => {
    const { p, calls } = record();
    // Оба кадра качки и волн.
    for (const ms of [0, anims.ship_bob!.frameMs]) drawMap(p, buildMap(world([car('a', 'shipping', {}, 'tokai_line')], 19 * MIN + 59_000)), palette, spriteManifest, mapData.size, ms, anims);
    for (const c of calls.filter((x) => !x.startsWith('clear'))) {
      const [x, y, w, h] = (/(-?\d+),(-?\d+) (\d+)x(\d+)$/.exec(c) ?? []).slice(1).map(Number) as [number, number, number, number];
      expect(x >= 0 && y >= 0 && x + w <= MAP_W && y + h <= MAP_H, c).toBe(true);
    }
  });
  it('рисование идемпотентно', () => {
    const items = buildMap(world([car('a', 'shipping')], 14 * MIN));
    const a = record();
    const b = record();
    drawMap(a.p, items, palette, spriteManifest, mapData.size, 0, anims);
    drawMap(b.p, items, palette, spriteManifest, mapData.size, 0, anims);
    expect(a.calls).toEqual(b.calls);
  });
  it('судно качается: на кадре со сдвигом корпус ниже на пиксель, через цикл — как в начале', () => {
    const items = buildMap(world([car('a', 'shipping', {}, 'kame_maru')], 15 * MIN));
    const hull = (ms: number) => {
      const r = record();
      drawMap(r.p, items, palette, spriteManifest, mapData.size, ms, anims);
      return r.calls.filter((c) => c.startsWith(palette.amber!)).map((c) => Number(/,(\d+) /.exec(c)![1]));
    };
    const bob = anims.ship_bob!;
    const down = bob.offsets!.findIndex(([, dy]) => dy === 1) * bob.frameMs; // первый кадр, где судно ниже
    expect(Math.min(...hull(down))).toBe(Math.min(...hull(0)) + 1);
    expect(hull(bob.frames.length * bob.frameMs)).toEqual(hull(0)); // цикл замкнулся
  });
});

describe('залы на карте', () => {
  it('каждый зал стоит на суше в пределах карты', () => {
    for (const h of auctions) expect(onLand(h.pos.x, h.pos.y), h.id).toBe(true);
  });
});
