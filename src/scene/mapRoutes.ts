import { countryById, portById } from '../data';
import { mapData } from './assets';

export type Pt = readonly [number, number];

/** Точка внутри многоугольника (чётность пересечений луча). */
export function inPolygon(x: number, y: number, poly: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const onLand = (x: number, y: number): boolean => mapData.land.some((p) => inPolygon(x, y, p));

/** Порт стоит на суше, а суда отходят от берега: участок пути у порта (км) на пересечение с сушей не проверяется. */
export const HARBOR_KM = 30;

const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const segmentsCross = (a: Pt, b: Pt, c: Pt, d: Pt) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;

/** Отрезок задевает сушу: пересекает берег или целиком лежит на острове. `skipA` — сколько км от начала не проверять. */
export function crossesLand(a: Pt, b: Pt, skipA = 0): boolean {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len <= skipA) return false;
  const k = skipA / len;
  const s: Pt = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  for (const poly of mapData.land) {
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if (segmentsCross(s, b, poly[j]!, poly[i]!)) return true;
  }
  return onLand((s[0] + b[0]) / 2, (s[1] + b[1]) / 2);
}

/** Расстояние (км) от точки до ближайшего берега. */
export function coastDistance(x: number, y: number): number {
  let best = Infinity;
  for (const poly of mapData.land) {
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[j]!;
      const [bx, by] = poly[i]!;
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2));
      best = Math.min(best, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
    }
  }
  return best;
}

/** Кратчайшая ломаная порт → морские точки → страна, не задевающая сушу (Дейкстра по графу видимости). */
function findRoute(from: Pt, to: Pt): Pt[] {
  const nodes: Pt[] = [from, ...mapData.waypoints, to];
  const n = nodes.length;
  const dist = new Array<number>(n).fill(Infinity);
  const prev = new Array<number>(n).fill(-1);
  const done = new Array<boolean>(n).fill(false);
  dist[0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && dist[i]! < Infinity && (u < 0 || dist[i]! < dist[u]!)) u = i;
    if (u < 0 || u === n - 1) break;
    done[u] = true;
    for (let v = 1; v < n; v++) {
      if (done[v]) continue;
      const a = nodes[u]!;
      const b = nodes[v]!;
      if (crossesLand(a, b, u === 0 ? HARBOR_KM : 0)) continue;
      const d = dist[u]! + Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d < dist[v]!) { dist[v] = d; prev[v] = u; }
    }
  }
  if (prev[n - 1] === -1) return [from, to]; // пути нет (битые данные): прямая, тест это ловит
  const path: Pt[] = [];
  for (let i = n - 1; i >= 0; i = prev[i]!) path.unshift(nodes[i]!);
  return path;
}

const cache = new Map<string, Pt[]>();

/** Путь судна порт → страна в километрах (кэшируется: данные карты неизменны). null — нет порта или страны. */
export function seaRoute(portId: string, countryId: string): Pt[] | null {
  const port = portById.get(portId);
  const country = countryById.get(countryId);
  if (!port || !country) return null;
  const key = `${portId}>${countryId}`;
  let path = cache.get(key);
  if (!path) {
    path = findRoute([port.pos.x, port.pos.y], [country.mapPos.x, country.mapPos.y]);
    cache.set(key, path);
  }
  return path;
}

/** Точка на ломаной по доле пройденной длины (0 — начало, 1 — конец). */
export function alongPath(path: readonly Pt[], done: number): { x: number; y: number } {
  const lens = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i]![0], p[1] - path[i]![1]));
  let left = Math.min(1, Math.max(0, done)) * lens.reduce((s, l) => s + l, 0);
  for (let i = 0; i < lens.length; i++) {
    const l = lens[i]!;
    if (left <= l || i === lens.length - 1) {
      const k = l > 0 ? Math.min(1, left / l) : 1;
      const [ax, ay] = path[i]!;
      const [bx, by] = path[i + 1]!;
      return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k };
    }
    left -= l;
  }
  return { x: path[0]![0], y: path[0]![1] };
}
