import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const forbidden = /\b(window|document|localStorage|indexedDB)\b|Math\.random|Date\.now|new Date\(|from 'preact|from 'zustand/;

describe('core/ без DOM и недетерминизма', () => {
  const files = walk(__dirname).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
  it.each(files)('%s', (f) => {
    const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(forbidden);
  });

  it('системы не импортируют друг друга', () => {
    for (const f of files.filter((x) => x.includes('/systems/') && !x.endsWith('index.ts'))) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/from '\.\/(?!types)/);
    }
  });
});
