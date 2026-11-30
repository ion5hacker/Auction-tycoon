// Запуск симуляции баланса: `npm run sim -- [дни] [сид]`. Собирает src/sim/cli.ts через Vite (SSR) и запускает.
import { build } from 'vite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = mkdtempSync(join(tmpdir(), 'sim-'));
try {
  await build({
    logLevel: 'error',
    configFile: false,
    resolve: { alias: { react: 'preact/compat' } },
    build: { ssr: 'src/sim/cli.ts', outDir: out, emptyOutDir: true, minify: false, rollupOptions: { output: { entryFileNames: 'cli.mjs', format: 'es' } } },
    ssr: { noExternal: true },
  });
  const { main } = await import(pathToFileURL(join(out, 'cli.mjs')).href);
  main(process.argv.slice(2));
} finally {
  rmSync(out, { recursive: true, force: true });
}
