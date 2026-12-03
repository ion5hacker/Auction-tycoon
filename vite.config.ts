/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { cspMetaTag } from './src/csp.ts';
import { DEFAULT_SUPABASE_URL } from './src/cloud/project.ts';

// Base path репозитория на GitHub Pages; для локалки/смены имени репо — VITE_BASE.
const base = process.env.VITE_BASE ?? '/Auction-tycoon/';

/** Политика безопасности страницы — meta сразу после charset, до скриптов; только в сборке (T11). */
const csp = (supabaseUrl: string): Plugin => ({
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: (html) => html.replace(/(<meta charset="UTF-8" \/>)/, `$1\n    ${cspMetaTag(supabaseUrl)}`),
});

export default defineConfig(({ mode }) => ({
  base,
  plugins: [
    preact(),
    csp(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL),
    VitePWA({
      // Новая версия ждёт согласия игрока (плашка «Обновить»): сейв пишется до перезагрузки.
      registerType: 'prompt',
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'Auction Tycoon',
        short_name: 'AuctionTycoon',
        description: 'Pixel tycoon about exporting Japanese cars',
        lang: 'ru',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#181425',
        theme_color: '#181425',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          // Отдельная maskable: арт в безопасном круге, поля — продолжение неба и дороги (scripts/art/icon.mjs).
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg,woff2,json}'] },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        // Редко меняющееся — отдельными чанками: обновление игры докачивает только изменившийся код, а библиотеки
        // и арт остаются в кэше service worker. Supabase и английский словарь грузятся лениво и сюда не попадают.
        codeSplitting: {
          groups: [
            { name: 'vendor', test: /node_modules[\\/](preact|zod|zustand|idb-keyval)[\\/]/ },
            { name: 'art', test: /src[\\/]assets[\\/][^\\/]+\.json$/ },
          ],
        },
      },
    },
  },
  // zustand импортирует react: в сборке его подменяет preact-preset, в тестах — алиас.
  resolve: { alias: { react: 'preact/compat', 'react-dom': 'preact/compat' } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['src/test/setup.ts'],
    // T6: под нагрузкой UI-тесты с монтированием App не укладывались в стандартные 5 с; симуляции — свои 30 с.
    testTimeout: 15_000,
    server: { deps: { inline: ['zustand'] } },
  },
}));
