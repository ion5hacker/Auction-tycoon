import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataSchemas } from '../schemas';

const dir = __dirname;
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

describe('src/data/*.json', () => {
  it('у каждого файла есть схема', () => {
    for (const f of files) expect(dataSchemas, `нет схемы для ${f}`).toHaveProperty([f]);
  });

  it.each(files)('%s проходит zod-схему', (f) => {
    const schema = dataSchemas[f]!;
    const res = schema.safeParse(JSON.parse(readFileSync(join(dir, f), 'utf8')));
    expect(res.success, res.success ? '' : JSON.stringify(res.error.issues)).toBe(true);
  });
});
