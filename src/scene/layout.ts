import { currentOffice } from '../core/office/info';
import type { GameState } from '../core/state';
import type { SceneRect } from '../schemas/scene';
import { sceneData, spriteManifest } from './assets';
import type { AnimItem } from './draw';

export type SceneItem = ({ kind: 'rect' } & SceneRect) | { kind: 'sprite'; id: string; x: number; y: number } | AnimItem;

/** Неоновая вывеска на стене офиса (над мебелью, левее окон). */
const NEON_SIGN = { x: 58, y: 4 };

export const SCENE_W = sceneData.size[0];
export const SCENE_H = sceneData.size[1];

const COLS = 4;
const COL_STEP = 38;
const ROW_STEP = 11;
const SEATS_X = 8;
/** Ряд столов начинается чуть ниже линии пола. */
const SEATS_BELOW_FLOOR = 2;
const FURNITURE_X = 8;
const FURNITURE_STEP = 18;
/** Линия пола у фона из прямоугольников: мебель стоит на ней (низ спрайта), какой бы высоты спрайт ни был. */
const FLOOR_Y = 40;

/** Спрайт по id; нет в манифесте — заметная заглушка `missing`, а не падение. */
const spriteOr = (id: string): string => (id in spriteManifest.sprites ? id : 'missing');

/** Фон офиса: нарисованный (если есть спрайт) со своей линией пола и местом вывески, иначе прямоугольники. */
function backdrop(officeId: string): { items: SceneItem[]; floorY: number; neon: { x: number; y: number } } {
  const b = sceneData.backdrops[officeId];
  if (b && b.sprite in spriteManifest.sprites) return { items: [{ kind: 'sprite', id: b.sprite, x: 0, y: 0 }], floorY: b.floorY, neon: { x: b.neon[0], y: b.neon[1] } };
  return { items: (sceneData.backgrounds[officeId] ?? []).map((r) => ({ kind: 'rect' as const, ...r })), floorY: FLOOR_Y, neon: NEON_SIGN };
}

/**
 * Состояние → что рисовать. Чистая функция без канваса: фон по уровню офиса, мигающая неоновая вывеска, мебель на линии пола,
 * столы по числу мест (сотрудники сидят за столами в порядке найма). Порядок — порядок отрисовки.
 */
export function buildScene(state: GameState): SceneItem[] {
  const office = currentOffice(state);
  const bg = backdrop(office.id);
  const items: SceneItem[] = [...bg.items];

  items.push({ kind: 'anim', anim: 'neon_sign', ...bg.neon });

  state.office.furniture.slice(0, office.furnitureSlots).forEach((id, i) => {
    const sprite = spriteOr(`furniture_${id}`);
    items.push({ kind: 'sprite', id: sprite, x: FURNITURE_X + i * FURNITURE_STEP, y: bg.floorY - spriteManifest.sprites[sprite]!.rows.length });
  });

  for (let seat = 0; seat < office.seats; seat++) {
    const x = SEATS_X + (seat % COLS) * COL_STEP;
    const y = bg.floorY + SEATS_BELOW_FLOOR + Math.floor(seat / COLS) * ROW_STEP;
    const worker = state.staff.hired[seat];
    if (worker) items.push({ kind: 'sprite', id: spriteOr(`worker_${worker.roleId}`), x: x + 8, y });
    items.push({ kind: 'sprite', id: 'desk', x, y: y + 8 });
  }
  return items;
}
