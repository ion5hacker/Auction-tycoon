# Арт: конвейер и что осталось

Игра — пиксельный tycoon про экспорт японских авто, стиль «вечерняя Япония в 16 битах». Ручной работы в Aseprite больше нет:
картинки генерирует специализированная пиксель-арт модель через API, скрипт сам приводит их к палитре и формату игры,
мелочь (иконки, сотрудники, стол) нарисована кодом.

## Как устроено

| Шаг | Команда / файл | Что делает |
| --- | --- | --- |
| Описание ассетов | `scripts/art/prompts.mjs` | Внешность персонажей, эмоции, мебель, фоны. Список портретов строится из `src/data/characters.json` — новый персонаж или эмоция в данных сразу попадает в генерацию. |
| Генерация | `npm run art:gen -- --max 2` | Retro Diffusion (RD Lite, $0.05 за картинку) с палитрой игры (`input_palette`) и прозрачным фоном. Варианты — в `art/candidates/<id>/<n>.png`. Уже сгенерированное не генерируется повторно, сумма заранее сверяется с `--max`. Флаги: `--only id1,id2`, `--more` (добавить варианты), `--strength 0.3`, `--dry` (только посчитать цену). |
| Эмоции | там же | Генерируются img2img от **выбранного** базового портрета (сила 0.3–0.35) с полной внешностью в промпте: человек и одежда сохраняются, меняется лицо. Поэтому сначала выбирается база в `art/picks.json`, потом запускаются эмоции. |
| Выбор | `art/picks.json` | id → номер варианта. Посмотреть все варианты: `art/candidates.png` (ряды подписаны в выводе `art:build`). |
| Сборка | `npm run art:build` | Выбранное + `scripts/art/handmade.mjs` → `src/assets/sprites.json` (символы палитры арта → hex), лист выбранного `art/picks.png`. |
| Ручной арт | `scripts/art/handmade.mjs` | Сотрудники 8×10, стол, телефон: генератор такие размеры не рисует. |

**Ключ:** переменная `RD_API_KEY` (локально). В облачной сессии Claude ключ подставляет прокси, в коде его нет.
Ключи — https://www.retrodiffusion.ai/app/devtools, баланс пополняется там же.

**Палитра арта — Endesga 32** (`ART` в `scripts/art/lib.mjs`). 12 цветов интерфейса — её часть. В `sprites.json` у арта символы `0–9`, `A–V` → hex:
такие цвета не меняются с темой (лицо в «Светлой бумаге» остаётся лицом). Буквы `k b d s m x w g a r n e h` — имена цветов темы (заглушки, судно на карте).

**Что сработало, а что нет (чтобы не платить за это снова):**
- RD Lite на 32×32 — чистые портреты с контуром; RD Pro ($0.18) немного лучше, но в 3,5 раза дороже; RD Fast и RD Plus на 32×32 мутные.
- Инструмент правки `rd_pro__edit` для эмоций не годится: рисует другого персонажа. Референс-картинка (`reference_images`) тоже меняет одежду.
- Слово «displeased/frown» в эмоции красит лицо в красный — формулировка в `EMOTIONS` уже исправлена.
- Фон комнаты 160×96 стилем `rd_lite__default` выходит в прямой перспективе. `rd_lite__platformer` даёт ровный вид сбоку, но пол ставит низко (y≈64–74): годится офисам с 1–2 рядами столов; линия пола и место вывески — в `scene.json` → `backdrops`. Img2img от сцены из прямоугольников (`scene` в prompts.mjs, сила 0.55) композицию не держит — пол снова уезжает вниз.
- Машины 64×32 «strict side view, facing left, plain light gray paint» — чисто и все мордой влево; серый кузов при сборке становится символами перекраски `y/z/q` (`bodyToTint`: связная область от основного серого, диски за шиной не задеваются).
- Баннеры залов 160×64 с «no text, no letters» — без надписей; у фонов со словом «sign» буквы всё равно проступают (лобби `building`).

## Статус

| Ассет | Статус |
| --- | --- |
| Портреты: 6 дилеров, Гэн (5 эмоций), Мисаки (5), Ода (2), Кавасима (2), Кумагаи (1), Танака (3), Нисида (2) — 26 шт., 32×32 | ✅ сгенерированы, в игре |
| Мебель: монитор, кофемашина, архивный шкаф (16×16) | ✅ сгенерированы, стоят на линии пола |
| Телефон, стол, 6 ролей сотрудников | ✅ нарисованы вручную (`handmade.mjs`) |
| Иконки нижней навигации и настроек, 16×16 | ✅ нарисованы вручную (`src/ui/icons.tsx`, один цвет — следуют теме) |
| Звуки эффектов | ✅ уже были: синтез WebAudio, `src/assets/sounds.json` |
| Портреты 11 новых дилеров, 32×32 | ✅ сгенерированы (внешность — `LOOKS` в prompts.mjs) |
| Портреты 11 ролей штата, 32×32 (катсцена найма) | ✅ сгенерированы (`roleAssets` в prompts.mjs) |
| Машины сбоку, 7 классов, 64×32 | ✅ сгенерированы, в листе лота; кузов перекрашивается в цвет лота |
| Баннеры 10 залов, 160×64 | ✅ сгенерированы, шапка зала на вкладке «Аукцион» (×2) |
| Фоны офиса: `desk`, `room`, `floor` | ✅ сгенерированы, своя линия пола в `scene.json` |
| Фон офиса `building` (16 мест, 4 ряда столов — нужен пол на y≈40) | ✅ составной: стена 160×40 сгенерирована полосой (`office_building_wall`), пол — плитка с отражениями окон из `handmade.mjs` (`lobbyFloor`); склеивает `art:build` |
| Кадры анимаций: монетка 10×10 (6 кадров вращения, знак ¥), неон 22×9 (горит / барахлит половина / погас), волны 11×3 (4 кадра), искры 7×7 (4 кадра), накладки дефектов 5×5 | ✅ нарисованы кодом (`handmade.mjs`: эллипс монеты, сдвиг гребня волн); порядок и темп — `src/assets/anims.json` |
| Иконка приложения, рамки UI | ⏳ ниже промпты |
| Музыка | ⏸ отложено (у Retro Diffusion её нет) |

## Что осталось — промпты

Промпты описывают только предмет: стиль и палитру задают модель и `input_palette`. Добавлять в `scripts/art/prompts.mjs` по образцу мебели.

**Фоны офиса, 160×96** (`office_<id>` из `offices.json`). Чтобы совпасть со сценой: стена до y≈40, пол ниже, вид строго сбоку (не перспектива), без мебели.
Попробовать стиль `rd_lite__platformer` (боковой вид) вместо `rd_lite__default`.
- `desk`: tiny rented room, bare wall, one small window with night city lights
- `room`: small office room, two windows with rooftops, a shelf line on the wall
- `floor`: open-plan floor, large window wall with skyline, glass partition on the left
- `building`: company lobby wall, glowing sign without readable text, tall windows

**Машины сбоку, 64×32** (7 классов, кузов светло-серый — перекрашивается кодом): `side view facing right, light gray body, dark windows, black wheels` +
`kei`: tiny boxy kei car · `hatch`: compact hatchback · `sedan`: four-door sedan, long trunk · `minivan`: tall sliding-door minivan · `suv`: boxy SUV with roof rails ·
`sport`: low sports coupe, pop-up headlights · `truck`: small kei pickup with open bed. Где показывать — лист лота и склад (нужна правка UI).

**Баннеры залов, 160×64** (id из `auctions.json`): `car auction hall interior seen from the buyers' seats, stage with podium, rows of cars` +
`tokyo_central`: huge modern hall, bright white and cyan lights · `hokkaido_regional`: rustic hall, snowy yard, wooden beams, 4WD and kei trucks ·
`classic_yokohama`: old brick warehouse with classic 80s sports cars · `tender_osaka`: quiet office with sealed envelopes and a bid box ·
`nagoya_network`: big dealer network yard with sedans in rows · `sendai_tohoku`: regional hall, autumn trees outside ·
`niigata_coast`: seaside yard, port cranes behind · `osaka_tradein`: busy trade-in lot, neon signs · `shizuoka_fleet`: lines of identical white fleet vans ·
`tokyo_premium`: luxury showroom, polished floor, spotlights. Где показывать — шапка зала на вкладке «Аукцион».

**Иконка приложения, 512×512:** `a gold gavel crossing a small white sports car silhouette, deep navy night sky, cyan rising sun circle, centered, no text`.
Сейчас её рисует `scripts/gen-icons.mjs` (16×16 ×32).

**Анимации** (`return_spritesheet`): монетка при продаже 16×16 × 4 кадра; искры «продано» 32×16 × 4; судно на волнах 16×8 × 4.

**Рамки UI:** 9-slice панели 24×24 (тёмная заливка, светлая рамка с вырезанными углами), окно диалога с золотой внутренней рамкой. Скорее нарисовать кодом, как иконки.

**Музыка** (Suno или пак CC0): офис — `lo-fi chiptune loop, evening Tokyo, mellow city-pop bassline, 90 BPM, seamless, no vocals`;
торги — `tense upbeat chiptune loop, driving arpeggios, 130 BPM, seamless, no vocals`.

**Лицензии:** перед релизом проверить условия Retro Diffusion на коммерческое использование результата (не проверено); для музыки и паков — тоже (CC0 / CC-BY с указанием автора).
