import { describe, it, expect } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureAnonymous, linkEmail, signInWithEmail } from './auth';
import { SupabaseBackend } from './supabaseBackend';

/** Минимальный двойник клиента: таблица в памяти + управляемая сессия. */
function fake(session: { id: string } | null = { id: 'u1' }) {
  const rows: Record<string, unknown>[] = [];
  const calls: string[] = [];
  let user = session;
  const query = (filters: Record<string, unknown> = {}) => ({
    select: () => query(filters),
    eq: (k: string, v: unknown) => query({ ...filters, [k]: v }),
    maybeSingle: async () => ({ data: rows.find((r) => Object.entries(filters).every(([k, v]) => r[k] === v)) ?? null, error: null }),
    then: undefined,
  });
  const client = {
    auth: {
      getSession: async () => ({ data: { session: user ? { user } : null } }),
      signInAnonymously: async () => { calls.push('anon'); user = { id: 'anon1' }; return { data: { user }, error: null }; },
      updateUser: async (a: unknown, o: unknown) => { calls.push(`link:${JSON.stringify([a, o])}`); return { error: null }; },
      signInWithOtp: async (a: unknown) => { calls.push(`otp:${JSON.stringify(a)}`); return { error: null }; },
    },
    from: (table: string) => {
      expect(table).toBe('saves');
      return {
        select: () => query(),
        upsert: async (row: Record<string, unknown>) => {
          const i = rows.findIndex((r) => r.user_id === row.user_id && r.slot === row.slot);
          if (i >= 0) rows[i] = row; else rows.push(row);
          return { error: null };
        },
        delete: () => ({ eq: (_k: string, uid: unknown) => ({ eq: async (_k2: string, slot: unknown) => { const i = rows.findIndex((r) => r.user_id === uid && r.slot === slot); if (i >= 0) rows.splice(i, 1); return { error: null }; } }) }),
      };
    },
  };
  return { client: client as unknown as SupabaseClient, rows, calls };
}

describe('анонимный вход и почта', () => {
  it('без сессии входит анонимно, с сессией — нет', async () => {
    const f = fake(null);
    expect(await ensureAnonymous(f.client)).toEqual({ ok: true, userId: 'anon1' });
    expect(await ensureAnonymous(f.client)).toEqual({ ok: true, userId: 'anon1' });
    expect(f.calls.filter((c) => c === 'anon')).toHaveLength(1);
  });
  it('привязка почты и вход по ссылке: почта и адрес возврата уходят в Supabase', async () => {
    const f = fake();
    expect(await linkEmail(f.client, 'a@b.c', 'https://x/')).toEqual({ ok: true });
    expect(await signInWithEmail(f.client, 'a@b.c', 'https://x/')).toEqual({ ok: true });
    expect(f.calls[0]).toContain('a@b.c');
    expect(f.calls[1]).toContain('"shouldCreateUser":false');
  });
});

describe('SupabaseBackend', () => {
  const rec = { slot: 'main', version: 21, data: { money: 5 }, updatedAt: 1_700_000_000_000 };
  it('сохраняет строку со своим user_id и читает её назад; повторное сохранение заменяет', async () => {
    const f = fake();
    const b = new SupabaseBackend(f.client);
    expect(await b.load('main')).toBeNull();
    await b.save(rec);
    expect(f.rows[0]).toMatchObject({ user_id: 'u1', slot: 'main', version: 21, updated_at_ms: rec.updatedAt });
    expect(await b.load('main')).toEqual(rec);
    await b.save({ ...rec, version: 22, updatedAt: rec.updatedAt + 1 });
    expect(f.rows).toHaveLength(1);
    expect((await b.load('main'))!.version).toBe(22);
  });
  it('чужие строки не читаются; remove удаляет свою', async () => {
    const f = fake();
    f.rows.push({ user_id: 'other', slot: 'main', version: 1, data: {}, updated_at_ms: 1 });
    const b = new SupabaseBackend(f.client);
    expect(await b.load('main')).toBeNull();
    await b.save(rec);
    await b.remove('main');
    expect(f.rows.map((r) => r.user_id)).toEqual(['other']);
  });
  it('без сессии: чтение пусто, запись — ошибка', async () => {
    const b = new SupabaseBackend(fake(null).client);
    expect(await b.load('main')).toBeNull();
    await expect(b.save(rec)).rejects.toThrow('no session');
  });
});
