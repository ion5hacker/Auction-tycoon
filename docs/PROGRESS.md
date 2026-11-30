# Прогресс

## Сейчас в работе
Этап 1 · Первый аукцион (MVP). Этап 0 завершён и влит в main.

## Сделано (Этап 0)
- [x] Шаг 1: CLAUDE.md, docs/PROGRESS.md, docs/DECISIONS.md, .gitignore
- [x] Шаг 2: Vite + TS strict + Preact + Zustand + vite-plugin-pwa + Vitest + zod; build/test/typecheck зелёные
- [x] Шаг 3: структура папок; core: rng, clock, state (v1), events, effects; 12 заготовок систем; balance.json + схемы; тесты чистоты core/ и валидности data/
- [x] Шаг 4: i18n — ru.json, t() с Intl.PluralRules, formatYen/Number/Date через Intl; тесты: плюралы, полнота ключей/форм/плейсхолдеров между языками, все используемые ключи существуют; скрипт check:i18n-ui
- [x] Шаг 5: save/ — интерфейс SaveBackend, IndexedDbBackend + MemoryBackend, migrate() с цепочкой vN→vN+1, zod-валидация после миграции, SaveManager (троттлинг + flush), экспорт/импорт строкой `AT1.…`; тесты на fake-indexeddb
- [x] Шаг 6: UI-оболочка — zustand-стор, MoneyBar (formatYen), BottomNav (5 вкладок, 8×8 пиксельные иконки-заглушки), панель 9-slice через border-image, шрифты Pixelify Sans + Press Start 2P (локально, OFL), safe-area, подсказка в landscape, PWA-иконки (scripts/gen-icons.mjs), boot() с загрузкой сейва/автосейвом/flush на visibilitychange; проверено в Chromium 390×844 @3x
- [x] Шаг 7: .github/workflows/ci.yml — test (`npm run check`) на push/PR; build с `VITE_BASE=/<имя репо>/` и deploy на Pages только из main; проверено локальной сборкой с разными base
- [x] Шаг 8: PROGRESS.md/DECISIONS.md вычитаны, чекбоксы Этапа 0 в PLAN.md отмечены

## Сделано (Этап 1)
- [x] Данные: 3 марки, 10 моделей, 1 зал (tokyo_central), Россия, balance.json (лоты, рынок, комиссия посредника). Схемы в src/schemas, тест целостности ссылок, замок ID в src/data/locks/ids.json (при добавлении id дописывать туда)
- [x] Генератор лотов: `core/lots/` (types, pricing, generate) — чистая `generateLots(hall, day, worldSeed)`; оценки, салон, дефекты A/U/W/C/X по зонам, скрытое состояние (оценка врёт на шаг, скрытые дефекты), рыночная цена, стартовая цена и скрытый резерв. 134 теста, в т.ч. статистика на ~5700 лотах

## Следующий шаг
Этап 1 · «Экран ленты лотов и аукционного листа» (ui: лента с фильтрами, карточка с схемой кузова и кодами дефектов; все тексты через t()).
Нужно решить заранее: что такое «игровой день» (реальные сутки или ускоренный) — `generateLots` принимает целый `day`, а привязку к часам даст стор/clock.

## Известные баги / вопросы
- Кириллица в Pixelify Sans на мелких размерах читается плохо (ь/д/я стилизованы). Для длинных текстов в Этапе 1 проверить альтернативу или поднять размер; решить до Этапа 4 (финальный арт).
- Нижняя навигация: подписи 12px — на узких экранах 360px проверить длинные слова при добавлении локалей.
