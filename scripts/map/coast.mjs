// Контуры четырёх главных островов Японии для карты «Порта» (src/assets/map.json → land, waypoints).
// Источник — Natural Earth 1:50m land (общественное достояние):
//   https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson
// Запуск: node scripts/map/coast.mjs <путь к ne_50m_land.geojson>
// Проекция — равнопромежуточная вокруг Токио (зал tokyo_central = 0,0): x — км на восток, y — км на север.
// Её же формула печатается для портов и залов, чтобы в данных лежали те же километры.
import { readFileSync, writeFileSync } from 'node:fs';

const LON0 = 139.69;
const LAT0 = 35.69;
const KX = 111.32 * Math.cos((36 * Math.PI) / 180); // км на градус долготы на широте Японии
const KY = 110.95; // км на градус широты
export const km = (lon, lat) => [Math.round((lon - LON0) * KX), Math.round((lat - LAT0) * KY)];

/** Морские точки пути (долгота, широта): проливы и мысы, через которые суда огибают сушу. */
const WAYPOINTS = [
  [129.6, 34.0], // Корейский (Цусимский) пролив
  [130.3, 30.7], // южнее Кюсю
  [132.4, 32.2], // Хюга-нада, восточнее Кюсю
  [135.1, 34.45], // Осакский залив
  [134.85, 34.0], // пролив Кии
  [135.0, 33.5], // южный выход из пролива Кии
  [136.0, 33.2], // мыс Сиономисаки
  [136.5, 33.7], // Кумано-нада, восточнее Кии
  [136.95, 34.3], // выход из залива Исе
  [139.4, 34.6], // Сагами, у Идзу
  [140.6, 34.7], // мыс Нодзима (Босо)
  [141.4, 36.2], // у Касимы
  [142.6, 39.2], // у Санрику
  [141.8, 41.4], // восточный вход в Сангарский пролив
  [140.4, 41.45], // Сангарский пролив
  [139.5, 41.4], // западный вход в Сангарский пролив
  [139.0, 39.5], // Японское море у Акиты
  [138.3, 38.1], // у Садо
  [137.4, 37.3], // залив Тояма, у Ното
  [135.8, 37.6], // западнее Ното
  [133.5, 36.6], // у Оки
  [131.0, 35.0], // у Хаги
];

function simplify(pts, eps) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0];
  const [bx, by] = pts[pts.length - 1];
  let best = -1;
  let idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
    if (d > best) { best = d; idx = i; }
  }
  if (best <= eps) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, idx + 1), eps).slice(0, -1), ...simplify(pts.slice(idx), eps)];
}

const area = (p) => Math.abs(p.reduce((s, [x, y], i) => { const [x2, y2] = p[(i + 1) % p.length]; return s + x * y2 - x2 * y; }, 0)) / 2;

function main() {
  const file = process.argv[2];
  if (!file) throw new Error('usage: node scripts/map/coast.mjs <ne_50m_land.geojson>');
  const geo = JSON.parse(readFileSync(file, 'utf8'));
  const rings = [];
  for (const f of geo.features) {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poly of polys) {
      const ring = poly[0];
      if (ring.every(([lon, lat]) => lon > 128 && lon < 147 && lat > 30 && lat < 46.5)) rings.push(ring);
    }
  }
  // Четыре крупнейших кольца — Хонсю, Хоккайдо, Кюсю, Сикоку.
  const islands = rings
    .map((r) => r.map(([lon, lat]) => km(lon, lat)))
    .sort((a, b) => area(b) - area(a))
    .slice(0, 4)
    .map((r) => {
      const open = r.slice(0, -1); // в GeoJSON кольцо замкнуто повтором первой точки
      // Делим кольцо пополам, чтобы упрощение не схлопнуло его в отрезок.
      const mid = Math.floor(open.length / 2);
      return [...simplify(open.slice(0, mid + 1), 7).slice(0, -1), ...simplify([...open.slice(mid), open[0]], 7).slice(0, -1)];
    });
  const mapPath = new URL('../../src/assets/map.json', import.meta.url);
  const map = JSON.parse(readFileSync(mapPath, 'utf8'));
  map.land = islands;
  map.waypoints = WAYPOINTS.map(([lon, lat]) => km(lon, lat));
  // Точки — по одной паре в строке-массиве, иначе файл раздувается до тысячи строк.
  const text = JSON.stringify(map, null, 2).replace(/\[\s+(-?\d+),\s+(-?\d+)\s+\]/g, '[$1, $2]');
  writeFileSync(mapPath, `${text}\n`);
  console.log(`islands: ${islands.map((i) => i.length).join(', ')} points`);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) main();
