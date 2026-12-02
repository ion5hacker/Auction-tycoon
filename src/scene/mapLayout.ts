import type { AnimItem } from './draw';
import { auctions, countryById, ports } from '../data';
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

/** Точка внутри многоугольника (чётность пересечений луча). */
export function inPolygon(x: number, y: number, poly: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const onLand = (x: number, y: number): boolean => mapData.land.some((p) => inPolygon(x, y, p as [number, number][]));

/** Положение судна в километрах: до вылета — в порту, в пути — на линии порт → страна по времени, после прибытия — в порту назначения. */
export function shipPosition(car: Car, nowMs: number): { x: number; y: number } | null {
  const sh = car.shipment;
  if (car.status !== 'shipping' || !sh) return null;
  const port = ports.find((p) => p.id === sh.portId);
  const country = countryById.get(sh.countryId);
  if (!port || !country) return null;
  const done = Math.min(1, Math.max(0, (nowMs - sh.departedAtMs) / Math.max(1, sh.arrivesAtMs - sh.departedAtMs)));
  return { x: port.pos.x + (country.mapPos.x - port.pos.x) * done, y: port.pos.y + (country.mapPos.y - port.pos.y) * done };
}

const SHIP_W = 7;
const SHIP_H = 4;

/**
 * Состояние → что рисовать на карте (чистая функция, как `buildScene`): море, суша, пунктир маршрутов
 * порт → страна, порты и залы точками, точки назначения, суда в пути с цветом перевозчика.
 * Суда в одной точке сдвигаются по вертикали, чтобы не слипаться.
 */
export function buildMap(state: GameState): MapItem[] {
  const c = mapData.colors;
  const items: MapItem[] = [{ kind: 'rect', x: 0, y: 0, w: MAP_W, h: MAP_H, color: c.sea }];
  for (const poly of mapData.land) items.push({ kind: 'polygon', points: poly.map(([x, y]) => project(x, y)), fill: c.land, edge: c.coast });

  const used = new Set(state.garage.flatMap((car) => (car.shipment ? [car.shipment.countryId] : [])));
  for (const country of countryById.values()) {
    for (const portId of country.ports) {
      const port = ports.find((p) => p.id === portId)!;
      items.push({ kind: 'line', from: project(port.pos.x, port.pos.y), to: project(country.mapPos.x, country.mapPos.y), color: c.route });
    }
    const [x, y] = project(country.mapPos.x, country.mapPos.y);
    items.push({ kind: 'rect', x: x - 2, y: y - 2, w: 5, h: used.has(country.id) ? 5 : 3, color: c.country });
  }
  for (const port of ports) {
    const [x, y] = project(port.pos.x, port.pos.y);
    items.push({ kind: 'rect', x: x - 1, y: y - 1, w: 3, h: 3, color: c.port });
  }
  for (const hall of auctions) {
    const [x, y] = project(hall.pos.x, hall.pos.y);
    items.push({ kind: 'rect', x: x - 1, y: y - 1, w: 3, h: 3, color: c.hall });
  }

  const stack = new Map<string, number>();
  for (const car of state.garage) {
    const pos = shipPosition(car, state.clock.gameMs);
    if (!pos) continue;
    const [x, y] = project(pos.x, pos.y);
    const key = `${x},${y}`;
    const n = stack.get(key) ?? 0;
    stack.set(key, n + 1);
    const sx = x - Math.floor(SHIP_W / 2);
    const sy = y - SHIP_H - n * (SHIP_H + 1);
    // Судно качается на волнах: волны под корпусом, само судно — кадры с вертикальным сдвигом (anims.json).
    items.push({ kind: 'anim', anim: 'waves', x: sx - 2, y: sy + SHIP_H - 1 });
    items.push({ kind: 'anim', anim: 'ship_bob', x: sx, y: sy, tint: mapData.carrierColors[car.shipment!.carrierId] ?? 'snow' });
  }
  return items;
}
