import type { AnimItem } from './draw';
import { auctions, countryById, ports } from '../data';
import { alongPath, seaRoute } from './mapRoutes';
import type { Car } from '../core/logistics/types';
import type { GameState } from '../core/state';
import { mapData } from './assets';

export type MapItem =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; color: string }
  | { kind: 'polygon'; points: [number, number][]; fill: string; edge: string }
  | { kind: 'line'; from: [number, number]; to: [number, number]; color: string }
  | { kind: 'sprite'; id: string; x: number; y: number; tint?: string }
  | AnimItem;

export const MAP_W = mapData.size[0];
export const MAP_H = mapData.size[1];

const { world } = mapData;
/** Пикселей на километр: единый масштаб, мир подобран под соотношение сторон холста. */
export const KM_TO_PX = MAP_W / (world.maxX - world.minX);

/** Километры мира → пиксели холста (ось y вверх у мира, вниз у холста). */
export function project(x: number, y: number): [number, number] {
  return [Math.round((x - world.minX) * KM_TO_PX), Math.round((world.maxY - y) * KM_TO_PX)];
}

export { inPolygon, onLand } from './mapRoutes';

/** Положение судна в километрах: до вылета — в порту, в пути — на морском пути порт → страна по времени, после прибытия — в стране назначения. */
export function shipPosition(car: Car, nowMs: number): { x: number; y: number } | null {
  const sh = car.shipment;
  if (car.status !== 'shipping' || !sh) return null;
  const path = seaRoute(sh.portId, sh.countryId);
  if (!path) return null;
  const done = (nowMs - sh.departedAtMs) / Math.max(1, sh.arrivesAtMs - sh.departedAtMs);
  return alongPath(path, done);
}

export type Compass = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';
const COMPASS: Compass[] = ['e', 'ne', 'n', 'nw', 'w', 'sw', 's', 'se'];

/** Куда уходит маршрут из Японии (от Токио к точке страны на краю карты): одна из восьми сторон света. */
export function compass(x: number, y: number): Compass {
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return COMPASS[(Math.round(deg / 45) + 8) % 8]!;
}

/** Подписи направлений у края карты: страны, сгруппированные по стороне света, и точка (пиксели холста) — середина их отметок. */
export function routeLabels(): { dir: Compass; countryIds: string[]; x: number; y: number }[] {
  const groups = new Map<Compass, { countryIds: string[]; xs: number[]; ys: number[] }>();
  for (const c of countryById.values()) {
    const dir = compass(c.mapPos.x, c.mapPos.y);
    const g = groups.get(dir) ?? { countryIds: [], xs: [], ys: [] };
    const [x, y] = project(c.mapPos.x, c.mapPos.y);
    g.countryIds.push(c.id);
    g.xs.push(x);
    g.ys.push(y);
    groups.set(dir, g);
  }
  const mean = (a: number[]) => Math.round(a.reduce((s, v) => s + v, 0) / a.length);
  return [...groups].map(([dir, g]) => ({ dir, countryIds: g.countryIds, x: mean(g.xs), y: mean(g.ys) }));
}

const SHIP_W = 7;
const SHIP_H = 4;

/**
 * Состояние → что рисовать на карте (чистая функция, как `buildScene`): море, суша, пунктир маршрутов
 * порт → страна по морю, залы и порты точками (порты поверх: в портовом городе зал не прячет порт), точки назначения, суда в пути с цветом перевозчика.
 * Суда в одной точке сдвигаются по вертикали, чтобы не слипаться.
 */
export function buildMap(state: GameState): MapItem[] {
  const c = mapData.colors;
  const items: MapItem[] = [{ kind: 'rect', x: 0, y: 0, w: MAP_W, h: MAP_H, color: c.sea }];
  for (const poly of mapData.land) items.push({ kind: 'polygon', points: poly.map(([x, y]) => project(x, y)), fill: c.land, edge: c.coast });

  const used = new Set(state.garage.flatMap((car) => (car.shipment ? [car.shipment.countryId] : [])));
  for (const country of countryById.values()) {
    for (const portId of country.ports) {
      const path = seaRoute(portId, country.id)!.map(([x, y]) => project(x, y));
      for (let i = 1; i < path.length; i++) items.push({ kind: 'line', from: path[i - 1]!, to: path[i]!, color: c.route });
    }
    const [x, y] = project(country.mapPos.x, country.mapPos.y);
    items.push({ kind: 'rect', x: x - 2, y: y - 2, w: 5, h: used.has(country.id) ? 5 : 3, color: c.country });
  }
  for (const hall of auctions) {
    const [x, y] = project(hall.pos.x, hall.pos.y);
    items.push({ kind: 'rect', x: x - 1, y: y - 1, w: 3, h: 3, color: c.hall });
  }
  for (const port of ports) {
    const [x, y] = project(port.pos.x, port.pos.y);
    items.push({ kind: 'rect', x: x - 1, y: y - 1, w: 3, h: 3, color: c.port });
  }

  const stack = new Map<string, number>();
  for (const car of state.garage) {
    const pos = shipPosition(car, state.clock.gameMs);
    if (!pos) continue;
    const [x, y] = project(pos.x, pos.y);
    const key = `${x},${y}`;
    const n = stack.get(key) ?? 0;
    stack.set(key, n + 1);
    // У края карты (страны стоят на кромке) судно с волнами прижимается внутрь холста.
    const sx = Math.min(MAP_W - SHIP_W - 2, Math.max(2, x - Math.floor(SHIP_W / 2)));
    const sy = y - SHIP_H - n * (SHIP_H + 1);
    // Судно качается на волнах: волны под корпусом, само судно — кадры с вертикальным сдвигом (anims.json).
    items.push({ kind: 'anim', anim: 'waves', x: sx - 2, y: sy + SHIP_H - 1 });
    items.push({ kind: 'anim', anim: 'ship_bob', x: sx, y: sy, tint: mapData.carrierColors[car.shipment!.carrierId] ?? 'snow' });
  }
  return items;
}
