import type { SupabaseClient } from '@supabase/supabase-js';
import type { SaveBackend, SaveRecord } from '../save/types';
import { currentUserId } from './auth';
import { CLOUD_SAVE_MAX_BYTES, CLOUD_SLOTS, cloudSaveBytes } from './limits';

interface Row {
  slot: string;
  version: number;
  data: unknown;
  updated_at_ms: number;
}

/**
 * Облачное хранилище сейвов (таблица `saves`, защищена RLS: игрок видит только свои строки).
 * Тот же интерфейс, что у IndexedDB. Без сессии читает как «пусто» и писать отказывается (бросает).
 * Разрешение конфликтов локального и облачного сейва — задача синка, не бэкенда.
 */
export class SupabaseBackend implements SaveBackend {
  constructor(private readonly client: SupabaseClient) {}

  private async uid(): Promise<string | null> {
    return currentUserId(this.client);
  }

  async load(slot: string): Promise<SaveRecord | null> {
    const uid = await this.uid();
    if (!uid) return null;
    const { data, error } = await this.client.from('saves').select('slot,version,data,updated_at_ms').eq('user_id', uid).eq('slot', slot).maybeSingle();
    if (error) throw new Error(`cloud load: ${error.message}`);
    const r = data as Row | null;
    return r ? { slot: r.slot, version: r.version, data: r.data, updatedAt: Number(r.updated_at_ms) } : null;
  }

  async save(record: SaveRecord): Promise<void> {
    if (!CLOUD_SLOTS.includes(record.slot)) throw new Error(`cloud save: slot ${record.slot} is not allowed`);
    const bytes = cloudSaveBytes(record.data);
    if (bytes > CLOUD_SAVE_MAX_BYTES) throw new Error(`cloud save: too large (${bytes} > ${CLOUD_SAVE_MAX_BYTES} bytes)`);
    const uid = await this.uid();
    if (!uid) throw new Error('cloud save: no session');
    const row = { user_id: uid, slot: record.slot, version: record.version, data: record.data, updated_at_ms: record.updatedAt };
    const { error } = await this.client.from('saves').upsert(row, { onConflict: 'user_id,slot' });
    if (error) throw new Error(`cloud save: ${error.message}`);
  }

  async remove(slot: string): Promise<void> {
    const uid = await this.uid();
    if (!uid) return;
    const { error } = await this.client.from('saves').delete().eq('user_id', uid).eq('slot', slot);
    if (error) throw new Error(`cloud remove: ${error.message}`);
  }
}
