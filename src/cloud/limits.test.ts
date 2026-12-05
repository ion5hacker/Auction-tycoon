import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CLOUD_SAVE_MAX_BYTES, CLOUD_SLOTS, cloudSaveBytes } from './limits';
import { SupabaseBackend } from './supabaseBackend';
import { STATE_VERSION } from '../core/state';

const SQL = readFileSync(join(__dirname, '../../supabase/migrations/20261205000000_saves_hardening.sql'), 'utf8');

/** Клиент, к которому нельзя обращаться: отказ должен случиться до сети. */
const untouchable = {
  auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
  from: () => { throw new Error('network must not be reached'); },
} as unknown as SupabaseClient;

describe('пределы облачного сейва', () => {
  it('совпадают с проверками в базе (миграция supabase/migrations/…_saves_hardening.sql)', () => {
    expect(SQL).toContain(`octet_length(data::text) <= ${CLOUD_SAVE_MAX_BYTES}`);
    const slots = /check \(slot in \(([^)]*)\)\)/.exec(SQL)?.[1];
    expect(slots?.split(',').map((s) => s.trim().replace(/'/g, ''))).toEqual([...CLOUD_SLOTS]);
  });

  it('права в базе: сперва отозвано всё (в том числе TRUNCATE, на который RLS не действует), выдано только нужное', () => {
    const revoke = SQL.indexOf('revoke all on public.saves from public, anon, authenticated;');
    const grant = SQL.indexOf('grant select, insert, update, delete on public.saves to authenticated;');
    expect(revoke).toBeGreaterThanOrEqual(0);
    expect(grant).toBeGreaterThan(revoke);
  });

  it('настоящий сейв (золотой, ≈ 80 KB; поздняя партия ≈ 90 KB) влезает с восьмикратным запасом', () => {
    const golden = JSON.parse(gunzipSync(readFileSync(join(__dirname, `../save/golden/v${STATE_VERSION}.json.gz`))).toString('utf8'));
    expect(cloudSaveBytes(golden)).toBeLessThan(CLOUD_SAVE_MAX_BYTES / 8);
  });

  it('клиент не шлёт сейв больше предела и в чужой слот — отказ до сети', async () => {
    const b = new SupabaseBackend(untouchable);
    const huge = { blob: 'x'.repeat(CLOUD_SAVE_MAX_BYTES) };
    await expect(b.save({ slot: 'main', version: 1, data: huge, updatedAt: 1 })).rejects.toThrow('too large');
    await expect(b.save({ slot: 'other', version: 1, data: {}, updatedAt: 1 })).rejects.toThrow('slot');
  });

  it('размер считается в байтах UTF-8, как в базе (кириллица — 2 байта)', () => {
    expect(cloudSaveBytes({ a: 'я' })).toBe(new TextEncoder().encode('{"a":"я"}').length);
  });
});
