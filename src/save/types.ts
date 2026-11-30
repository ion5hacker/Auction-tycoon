/** Запись в хранилище. `data` — сырой GameState (любой версии ≤ текущей). */
export interface SaveRecord {
  slot: string;
  version: number;
  data: unknown;
  /** Реальное время записи, мс (epoch). Нужно для разрешения конфликтов с облаком. */
  updatedAt: number;
}

/**
 * Куда пишем сейвы. Сейчас — IndexedDB, в Этапе 4 добавится SupabaseBackend
 * (таблица saves: user_id, slot, version, data jsonb, updated_at) с тем же интерфейсом.
 */
export interface SaveBackend {
  load(slot: string): Promise<SaveRecord | null>;
  save(record: SaveRecord): Promise<void>;
  remove(slot: string): Promise<void>;
}

export const DEFAULT_SLOT = 'main';
