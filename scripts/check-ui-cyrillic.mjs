// Падает, если в src/ui есть кириллица (весь текст — только через t('key')).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../src/ui', import.meta.url).pathname;
const exts = /\.(ts|tsx|css)$/;
const bad = [];

function walk(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (exts.test(p) && !/\.test\.tsx?$/.test(p)) {
      readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
        if (/[Ѐ-ӿ]/.test(line)) bad.push(`${p}:${i + 1}: ${line.trim()}`);
      });
    }
  }
}

walk(root);
if (bad.length) {
  console.error('Кириллица в src/ui (используй t(\'key\')):\n' + bad.join('\n'));
  process.exit(1);
}
console.log('ui: кириллицы нет');
