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
const SEATS_Y = 42;
const FURNITURE_X = 8;
const FURNITURE_STEP = 18;
/** Линия пола: мебель стоит на ней (низ спрайта), какой бы высоты спрайт ни был. */
const FLOOR_Y = 40;

/** Спрайт по id; нет в манифесте — заметная заглушка `missing`, а не падение. */
const spriteOr = (id: string): string => (id in spriteManifest.sprites ? id : 'missing');

/**
 * Состояние → что рисовать. Чистая функция без канваса: фон по уровню офиса, мигающая неоновая вывеска, столы по числу мест
 * (сотрудники сидят за столами в порядке найма), мебель на стене. Порядок — порядок отрисовки.
 */
export function buildScene(state: GameState): SceneItem[] {
  const office = currentOffice(state);
  const items: SceneItem[] = (sceneData.backgrounds[office.id] ?? []).map((r) => ({ kind: 'rect' as const, ...r }));

  items.push({ kind: 'anim', anim: 'neon_sign', ...NEON_SIGN });

  state.office.furniture.slice(0, office.furnitureSlots).forEach((id, i) => {
    const sprite = spriteOr(`furniture_${id}`);
    items.push({ kind: 'sprite', id: sprite, x: FURNITURE_X + i * FURNITURE_STEP, y: FLOOR_Y - spriteManifest.sprites[sprite]!.rows.length });
  });

  for (let seat = 0; seat < office.seats; seat++) {
    const x = SEATS_X + (seat % COLS) * COL_STEP;
    const y = SEATS_Y + Math.floor(seat / COLS) * ROW_STEP;
    const worker = state.staff.hired[seat];
    if (worker) items.push({ kind: 'sprite', id: spriteOr(`worker_${worker.roleId}`), x: x + 8, y });
    items.push({ kind: 'sprite', id: 'desk', x, y: y + 8 });
  }
  return items;
}
