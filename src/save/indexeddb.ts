import { createStore, del, get, set, type UseStore } from 'idb-keyval';
import type { SaveBackend, SaveRecord } from './types';

export class IndexedDbBackend implements SaveBackend {
  private store: UseStore;
  constructor(dbName = 'auction-tycoon', storeName = 'saves') {
    this.store = createStore(dbName, storeName);
  }
  async load(slot: string): Promise<SaveRecord | null> {
    return (await get<SaveRecord>(slot, this.store)) ?? null;
  }
  async save(record: SaveRecord): Promise<void> {
    await set(record.slot, record, this.store);
  }
  async remove(slot: string): Promise<void> {
    await del(slot, this.store);
  }
}

/** Для тестов и режима «хранилище недоступно» (приватный режим): живёт до перезагрузки. */
export class MemoryBackend implements SaveBackend {
  private map = new Map<string, SaveRecord>();
  async load(slot: string) {
    const r = this.map.get(slot);
    return r ? structuredClone(r) : null;
  }
  async save(record: SaveRecord) {
    this.map.set(record.slot, structuredClone(record));
  }
  async remove(slot: string) {
    this.map.delete(slot);
  }
}
