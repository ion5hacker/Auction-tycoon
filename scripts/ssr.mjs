// Игровой код на TypeScript из Node-скриптов: Vite собирает модуль src/ в один файл (SSR) во временную папку, скрипт его импортирует.
import { build } from 'vite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Собрать и загрузить модуль, например `src/sim/cli.ts`; возвращает его экспорты. */
export async function loadSsr(entry) {
  const out = mkdtempSync(join(tmpdir(), 'ssr-'));
  try {
    await build({
      logLevel: 'error',
      configFile: false,
      resolve: { alias: { react: 'preact/compat' } },
      build: { ssr: entry, outDir: out, emptyOutDir: true, minify: false, rollupOptions: { output: { entryFileNames: 'entry.mjs', format: 'es' } } },
      ssr: { noExternal: true },
    });
    return await import(pathToFileURL(join(out, 'entry.mjs')).href);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}
