import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { balance } from '../data';
import { STATE_VERSION } from '../core/state';
import { advanceTo } from '../core/offline/advance';
import { parseSave, saveProblem } from './codec';

/**
 * «Золотые» сейвы: настоящие сейвы прошлых версий формата, собранные ботом кодом той версии (последний коммит с этой
 * версией), и замороженные. Тесты миграций строят старые сейвы вручную и видят только то, что в них положили; эти —
 * со всем, что игра тогда писала. Каждый проходит все миграции до текущей версии без потерь и играется дальше.
 * Файлы не меняются. Сменили STATE_VERSION — `npm run save:golden` кладёт сейв новой версии.
 */
const DIR = join(__dirname, 'golden');
const files = readdirSync(DIR).filter((f) => /^v\d+\.json\.gz$/.test(f));
const versionOf = (f: string) => Number(f.slice(1, f.indexOf('.')));
const DAY_MS = balance.dayLengthMinutes * 60_000;

interface RawSave {
  version: number;
  money: number;
  xp?: number;
  rank?: number;
  clock: { gameMs: number };
  garage: { id: string }[];
}

describe('золотые сейвы', () => {
  it('есть сейв текущей версии формата (сменили STATE_VERSION — `npm run save:golden`)', () => {
    expect(files.map(versionOf)).toContain(STATE_VERSION);
  });

  it.each(files.sort((a, b) => versionOf(a) - versionOf(b)))('%s: миграции до текущей версии без потерь, игра идёт дальше', (f) => {
    const raw = JSON.parse(gunzipSync(readFileSync(join(DIR, f))).toString('utf8')) as RawSave;
    expect(raw.version).toBe(versionOf(f));

    const s = parseSave(structuredClone(raw));
    expect(s.version).toBe(STATE_VERSION);
    // Нажитое не теряется: деньги, машины, время, опыт и ранг (где они уже были).
    expect(s.money).toBe(raw.money);
    expect(s.garage.map((c) => c.id)).toEqual(raw.garage.map((c) => c.id));
    expect(s.clock.gameMs).toBe(raw.clock.gameMs);
    if (raw.xp !== undefined) expect(s.xp).toBe(raw.xp);
    if (raw.rank !== undefined) expect(s.rank).toBe(raw.rank);

    const after = advanceTo(s, { ...s.clock, gameMs: s.clock.gameMs + 3 * DAY_MS }).state;
    expect(saveProblem(after)).toBeNull();
    expect(parseSave(JSON.parse(JSON.stringify(after)))).toEqual(after);
  });
});
