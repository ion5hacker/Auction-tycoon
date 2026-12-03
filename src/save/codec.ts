import type { GameState } from '../core/state';
import { migrate } from './migrations';
import { gameStateSchema } from '../schemas/gameState';

/** Экспорт/импорт сейва строкой (резерв, если облака нет): "AT1." + base64(JSON). */
const PREFIX = 'AT1.';

function toBase64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
function fromBase64(s: string): string {
  const bin = atob(s);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function exportSave(state: GameState): string {
  return PREFIX + toBase64(JSON.stringify(state));
}

/** Разбирает строку, мигрирует и валидирует. Бросает Error при мусоре. */
export function parseSave(raw: unknown): GameState {
  return gameStateSchema.parse(migrate(raw)) as GameState;
}

/**
 * Что не так с состоянием текущей версии с точки зрения схемы: «путь: сообщение» первой ошибки или null.
 * Это та же проверка, которую сейв пройдёт при следующей загрузке, — только сразу, в момент записи.
 */
export function saveProblem(state: GameState): string | null {
  const r = gameStateSchema.safeParse(state);
  if (r.success) return null;
  const issue = r.error.issues[0]!;
  return `${issue.path.join('.')}: ${issue.message}`;
}

/** Загрузится ли сейв в этой версии игры (миграция и схема), без исключения. */
export function isReadableSave(raw: unknown): boolean {
  try {
    parseSave(raw);
    return true;
  } catch {
    return false;
  }
}

export function importSave(text: string): GameState {
  const t = text.trim();
  if (!t.startsWith(PREFIX)) throw new Error('not an Auction Tycoon save');
  return parseSave(JSON.parse(fromBase64(t.slice(PREFIX.length))));
}
