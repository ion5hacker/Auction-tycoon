import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** CLAUDE.md, правило 10: файлы до ~300 строк. Допуск — до 320; больше — делить по смыслу. Данные (JSON) не в счёт. */
const LIMIT = 320;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe('размер файлов', () => {
  it(`код, тесты и стили в src/ — не длиннее ${LIMIT} строк`, () => {
    const long = walk(__dirname)
      .filter((f) => /\.(ts|tsx|css)$/.test(f))
      .map((f) => ({ file: relative(__dirname, f), lines: readFileSync(f, 'utf8').split('\n').length }))
      .filter((x) => x.lines > LIMIT);
    expect(long).toEqual([]);
  });
});
