// Запуск симуляции баланса: `npm run sim -- [дни] [сид]`. Собирает src/sim/cli.ts через Vite (SSR) и запускает.
import { loadSsr } from './ssr.mjs';

const { main } = await loadSsr('src/sim/cli.ts');
main(process.argv.slice(2));
