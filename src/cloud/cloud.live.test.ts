import { describe, it, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { ensureAnonymous } from './auth';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { MemoryBackend } from '../save/indexeddb';
import { CloudSync } from './sync';
import { SupabaseBackend } from './supabaseBackend';
import { CLOUD_SAVE_MAX_BYTES } from './limits';

/** Живая проверка против настоящего проекта. По умолчанию пропускается: `CLOUD_LIVE=1 npx vitest run src/cloud/cloud.live.test.ts`. */
const live = process.env.CLOUD_LIVE ? describe : describe.skip;
const fresh = () => createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

live('Supabase вживую', () => {
  it('анонимный игрок пишет и читает свой сейв; другой игрок его не видит; удаление работает', async () => {
    const a = fresh();
    const b = fresh();
    const ra = await ensureAnonymous(a);
    const rb = await ensureAnonymous(b);
    expect(ra.ok, JSON.stringify(ra)).toBe(true);
    expect(rb.ok, JSON.stringify(rb)).toBe(true);
    if (!ra.ok || !rb.ok) return;
    expect(ra.userId).not.toBe(rb.userId);

    const ba = new SupabaseBackend(a);
    const bb = new SupabaseBackend(b);
    // Слот — 'main': база принимает только слоты игры (миграция …_saves_hardening.sql). Игроки свежие — чужого не тронем.
    const rec = { slot: 'main', version: 21, data: { money: 123, nested: { ok: true } }, updatedAt: 1_700_000_000_123 };
    try {
      await ba.save(rec);
      expect(await ba.load('main')).toEqual(rec);
      await ba.save({ ...rec, version: 22, updatedAt: rec.updatedAt + 5 });
      expect((await ba.load('main'))!.version).toBe(22);
      expect(await bb.load('main')).toBeNull(); // RLS: чужое не видно
      // Чужую строку нельзя ни перезаписать, ни удалить.
      await bb.save({ ...rec, data: { money: 999 } }); // это строка игрока B, не A
      expect((await ba.load('main'))!.data).toEqual(rec.data);
      await bb.remove('main');
      expect(await ba.load('main')).not.toBeNull();
    } finally {
      await ba.remove('main');
      await bb.remove('main');
    }
    expect(await ba.load('main')).toBeNull();
    // Без входа таблица недоступна совсем.
    const anon = await fresh().from('saves').select('slot');
    expect(anon.error).not.toBeNull();
  }, 60_000);

  it('база сама отклоняет чужой слот и слишком большой сейв (мимо проверок клиента)', async () => {
    const c = fresh();
    const r = await ensureAnonymous(c);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const row = (slot: string, data: unknown) => ({ user_id: r.userId, slot, version: 1, data, updated_at_ms: 1 });
    try {
      const badSlot = await c.from('saves').upsert(row('junk', { a: 1 }), { onConflict: 'user_id,slot' });
      expect(badSlot.error?.message).toContain('saves_slot_allowed');
      const huge = await c.from('saves').upsert(row('main', { blob: 'x'.repeat(CLOUD_SAVE_MAX_BYTES) }), { onConflict: 'user_id,slot' });
      expect(huge.error).not.toBeNull(); // ограничение базы (или раньше — предел тела запроса шлюза)
      const notObject = await c.from('saves').upsert(row('main', [1, 2]), { onConflict: 'user_id,slot' });
      expect(notObject.error?.message).toContain('saves_data_size');
    } finally {
      await c.from('saves').delete().eq('user_id', r.userId);
    }
  }, 60_000);

  it('синк двух устройств одного игрока через настоящее облако: отправка, получение, конфликт', async () => {
    const c = fresh();
    const r = await ensureAnonymous(c);
    expect(r.ok).toBe(true);
    const cloudBackend = new SupabaseBackend(c);
    const slot = 'main';
    const devA = new MemoryBackend();
    const devB = new MemoryBackend();
    const a = new CloudSync(devA, cloudBackend, slot);
    const b = new CloudSync(devB, cloudBackend, slot);
    const rec = (updatedAt: number, money: number) => ({ slot, version: 1, updatedAt, data: { money } });
    try {
      await devA.save(rec(1000, 1));
      expect(await a.sync()).toEqual({ kind: 'pushed' });
      const got = await b.sync(); // новое устройство
      expect(got.kind).toBe('pulled');
      expect((await devB.load(slot))!.data).toEqual({ money: 1 });
      await devA.save(rec(2000, 2));
      await devB.save(rec(2500, 3)); // оба играли после синка
      expect(await a.sync()).toEqual({ kind: 'pushed' }); // A первый — облако = 2000
      expect((await b.sync()).kind).toBe('conflict'); // B не перезатирает чужое молча
      expect((await cloudBackend.load(slot))!.data).toEqual({ money: 2 });
    } finally {
      await cloudBackend.remove(slot);
    }
  }, 60_000);
});
