# Прогресс

## Сейчас в работе
Этап 0 — Фундамент.

## Сделано
- [x] Шаг 1: CLAUDE.md, docs/PROGRESS.md, docs/DECISIONS.md, .gitignore
- [x] Шаг 2: Vite + TS strict + Preact + Zustand + vite-plugin-pwa + Vitest + zod; build/test/typecheck зелёные
- [x] Шаг 3: структура папок; core: rng, clock, state (v1), events, effects; 12 заготовок систем; balance.json + схемы; тесты чистоты core/ и валидности data/
- [x] Шаг 4: i18n — ru.json, t() с Intl.PluralRules, formatYen/Number/Date через Intl; тесты: плюралы, полнота ключей/форм/плейсхолдеров между языками, все используемые ключи существуют; скрипт check:i18n-ui
- [x] Шаг 5: save/ — интерфейс SaveBackend, IndexedDbBackend + MemoryBackend, migrate() с цепочкой vN→vN+1, zod-валидация после миграции, SaveManager (троттлинг + flush), экспорт/импорт строкой `AT1.…`; тесты на fake-indexeddb

## Следующий шаг
Шаг 6: пиксельная оболочка UI (store, навигация, счётчик денег, safe-area, портрет).

## Известные баги
—
