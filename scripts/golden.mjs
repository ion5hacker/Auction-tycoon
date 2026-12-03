// Золотой сейв текущей версии формата: `npm run save:golden`. Середина партии от бота (src/sim/midGame.ts) — в
// src/save/golden/v<версия>.json.gz. Файлы замораживаются: существующий не перезаписывается. Зачем — src/save/golden.test.ts.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { loadSsr } from './ssr.mjs';

const { midGame } = await loadSsr('src/sim/midGame.ts');
const state = midGame();
const dir = 'src/save/golden';
const file = `${dir}/v${state.version}.json.gz`;
if (existsSync(file)) {
  console.log(`${file} уже есть — золотые сейвы не меняются`);
} else {
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, gzipSync(JSON.stringify(state), { level: 9 }));
  console.log(`${file}: день ${Math.floor(state.clock.gameMs / 1_200_000) + 1}, ранг ${state.rank}, ¥${state.money}`);
}
