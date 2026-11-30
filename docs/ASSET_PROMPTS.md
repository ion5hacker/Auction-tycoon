# Промпты для генерации ассетов

Игра — пиксельный tycoon про экспорт японских авто, стиль «вечерняя Япония в 16 битах». Промпты на английском: генераторы понимают его лучше. Пояснения — по-русски.

## Как работать (важно)

ИИ-генераторы **не умеют рисовать пиксель в пиксель** и не знают нашей палитры. Рабочая схема:

1. Генерируешь картинку **крупно** (512–1024 px) по промпту.
2. Приводишь к нужному размеру **методом ближайшего соседа** (nearest neighbor, без сглаживания) и к палитре игры: Aseprite → *Color Mode → Indexed → Load palette*, или бесплатные Pixelorama / LibreSprite, или сайт lospec.com (конвертер палитры).
3. Подчищаешь руками (лишние пиксели, контур).
4. Кидаешь мне PNG в `public/art/…` (или прямо в чат) — я напишу скрипт, который превращает PNG в записи `src/assets/sprites.json`, и подключу. Код игры при этом не меняется.

**Палитра игры (12 цветов, из `src/assets/palette.json`):**
`#181425` ink · `#262b44` night · `#3a4466` dusk · `#5a6988` slate · `#8b9bb4` mist · `#c0cbdc` snow · `#ffffff` white · `#fee761` gold · `#feae34` amber · `#e43b44` red · `#2ce8f5` neon · `#63c74d` green.
Если захочешь богаче (по плану 24–32 цвета, например Endesga 32) — скажи, расширим палитру.

**Размеры и масштаб:** иконки 16×16, портреты 32×32, машины сбоку 64×32, сцена офиса 160×96, карта 160×128. Показываются целыми ×2/×3/×4.

## Общий префикс (вставляй в начало каждого промпта)

```
pixel art, 16-bit style, limited palette of 12 colors (dark navy ink #181425, night blue #262b44, dusk blue #3a4466, slate #5a6988, mist #8b9bb4, snow #c0cbdc, white, gold #fee761, amber #feae34, red #e43b44, neon cyan #2ce8f5, green #63c74d), evening Japan mood, warm light and neon accents, crisp 1-pixel outlines, flat shading with at most 2 shades per color, no anti-aliasing, no gradients, no blur, no dithering noise, no text, no watermark, transparent or solid flat background
```

**Негативный промпт (если генератор поддерживает):**
`photo, realistic, 3d render, smooth gradients, anti-aliasing, blurry, text, letters, logo, watermark, extra limbs, high detail noise, painterly`

---

## 1. Портреты дилеров, 32×32 (4 шт. + 3 соперника)

Постфикс для всех: `front-facing bust portrait, head and shoulders, neutral dark background, 32x32 pixel art character portrait, expressive face readable at small size`

| Файл | Кто | Промпт (после префикса) |
| --- | --- | --- |
| `portrait_dealer_vadim` | Вадим, Владивосток, придирчивый, торгуется жёстко | middle-aged Russian car dealer, short stubble, fur-trimmed leather jacket, suspicious squint, port cranes silhouette behind |
| `portrait_dealer_bat` | Бат, Улан-Батор, берёт много дёшево | broad-faced Mongolian trader, warm friendly smile, deel-collar jacket with fur hat, relaxed look |
| `portrait_dealer_asan` | Асан, Бишкек, любит седаны, торгуется | Kyrgyz dealer in his 40s, kalpak felt hat, mustache, clever half-smile, tea cup in hand |
| `portrait_dealer_jack` | Джек, Окленд, платит много, строгий | New Zealand businessman, sharp suit with open collar, tan, strict look, harbor with sailboats behind |
| `portrait_rival_tanaka_trade` | Танака Трейд, быстрый, агрессивный | Japanese auction trader, 30s, slick hair, bright tie, sharp confident grin, hand raised bidding |
| `portrait_rival_mori_motors` | Мори Моторс, любит внедорожники, переплачивает | stocky older Japanese man, work jacket with company logo patch (no readable text), boastful smile |
| `portrait_rival_kobayashi_auto` | Кобаяси Авто, нервный, охотится за кей-карами | thin nervous young Japanese man, round glasses, sweat drop, tiny kei car keychain |

---

## 2. Машины сбоку, 64×32 (7 шаблонов по классам)

Цвет кузова меняется программно, поэтому просим **нейтральный светло-серый кузов** (snow/mist), а стёкла, колёса, фары — отдельными цветами. Если генератор позволяет — отдельно просить «body only, windows, wheels» как слои.

Постфикс: `side view, facing right, 64x32 pixel art car sprite, light gray body (so it can be recolored), dark tinted windows, black wheels with mist-colored rims, yellow headlight, red taillight, 1px dark outline, flat color, transparent background, Japanese domestic market car`

| Класс | Промпт (после префикса) |
| --- | --- |
| `kei` | tiny boxy kei car, very short and tall, small wheels, JDM microcar |
| `hatch` | compact hatchback, sloped rear, short hood |
| `sedan` | classic four-door sedan, long trunk |
| `minivan` | tall sliding-door minivan, flat roof, large windows |
| `suv` | boxy SUV with roof rails and raised suspension, spare wheel on the rear |
| `sport` | low wide sports coupe, pop-up headlights, small spoiler |
| `truck` | small pickup kei truck with open cargo bed |

Накладки (по желанию, отдельные спрайты 64×32 с прозрачным фоном): `spoiler`, `roof rack`, `bull bar`, `racing stripes`, `rust patches`, `dented door`.

---

## 3. Офис, сцена 160×96 (4 уровня)

Постфикс: `side-view cutaway of a small Japanese trading company office, 160x96 pixel art scene, evening, warm lamp light, window with city lights and neon signs in the background, no people, empty floor space for characters and furniture`

| Уровень | Промпт (после префикса) |
| --- | --- |
| 1 `desk` | a single cluttered desk with old CRT computer and paper stacks in the corner of a tiny rented room, bare walls, one small window |
| 2 `room` | small room office with two desks, filing shelves on the wall, big window with a view of rooftops |
| 3 `floor` | whole open-plan floor with eight desk spots, glass partition meeting corner, large window wall with skyline |
| 4 `building` | lobby and several floors of a company building shown as a cross-section, glowing company sign on the roof (no readable text), city lights |

Отдельные элементы (прозрачный фон):

| Что | Размер | Промпт |
| --- | --- | --- |
| Сотрудник: биддер / переводчик / юрист | 8×10 → лучше сделать 16×20 | office worker in profile, `bidder` holds a paddle, `translator` with headset and dictionary, `lawyer` with briefcase and glasses; seated at a desk, upper body |
| Мебель: телефонная линия, кофемашина, второй монитор, архивный шкаф | 12×14 → 24×28 | `landline phone with cable`, `espresso coffee machine with steam`, `second computer monitor on arm`, `metal archive filing cabinet` — each a single small sprite, 3/4 view |

---

## 4. Иконки, 16×16

Нижняя навигация (сейчас 8×8-заглушки): `office`, `auction`, `garage`, `shipping`, `dealers`, `orders`.
Постфикс: `16x16 pixel art icon, centered, single object, 2 colors plus outline, readable at small size, transparent background`

| Иконка | Промпт |
| --- | --- |
| office | small office building with lit windows |
| auction | wooden auction gavel hitting a block |
| garage | car parked in a garage with open door |
| shipping | cargo ship with containers, side view |
| dealers | handshake |
| orders | clipboard with a checklist |

Прочие: `money` (стопка монет иен), `trophy` (ранг), `bell` (новость), `lock` (закрыто), `cloud` (облако), `star` (опыт), `warning` (штраф).

---

## 5. UI

| Что | Размер | Промпт |
| --- | --- | --- |
| Рамка панели для 9-slice | 24×24 (угол 8×8, середина 8×8) | seamless 9-slice pixel art panel frame, 24x24, dark navy fill #262b44, 2px lighter border #5a6988 with notched corners, no shadow, no rounded corners, no text |
| Кнопка (нормальная / нажатая) | 24×24, 2 кадра | 9-slice pixel art button, gold #fee761 face with amber #feae34 bottom edge; second frame pressed down 1px, darker |
| Полоска прогресса | 64×8 | pixel art progress bar frame, empty and full states, green fill #63c74d |
| Значки грейда A/B/C/R | 16×16 | tiny pixel badge with plain geometric shape (no letters, letters are added in code) in tiers: gold, snow, mist, red |

---

## 6. Карта портов, 160×128

```
(префикс) top-down simplified map of Honshu island Japan, 160x128 pixel art, deep navy sea #262b44 with sparse wave pixels, land in dusk blue #3a4466 with slate #5a6988 coast outline, coastline simplified into blocky shapes, no text, no borders, no labels
```
Ещё: корабль 16×8 в 4 направлениях (`cargo ship top-down, white hull, red stripe`), значок порта 8×8 (`harbor crane`), значок зала 8×8 (`red pennant flag`).

---

## 7. Залы аукциона, баннеры 160×64

Постфикс: `wide banner of a car auction hall interior seen from the buyers' seats, 160x64 pixel art, stage with a lit podium, rows of cars waiting, neon signs without readable text`

| Зал | Промпт |
| --- | --- |
| `tokyo_central` | huge modern Tokyo auction hall, bright white and neon cyan lights, many sedans and hatchbacks |
| `hokkaido_regional` | rustic regional hall on Hokkaido, snowy yard outside, wooden beams, rugged 4WD SUVs and kei trucks |

---

## 8. Иконка приложения (PWA)

512×512, потом уменьшится до 192:
`pixel art app icon, 512x512, a gold gavel crossing a small white sports car silhouette on a deep navy night sky with a neon cyan rising sun circle, thick outline, centered, high contrast, no text`

---

## 9. Анимации (спрайт-листы, кадры в ряд)

| Что | Кадры | Промпт |
| --- | --- | --- |
| Монетки при продаже | 4 × 16×16 | gold coin spinning and flying up, 4 frames sprite sheet, horizontal strip |
| Вспышка лота «Продано» | 4 × 32×16 | stamp-like burst of gold sparkles, 4 frames, no text |
| Мигание неона | 2 × 32×16 | neon sign glow on/off, cyan, two frames, no readable text |
| Судно на волнах | 4 × 16×8 | cargo ship bobbing on waves, 4 frames, top-down |
| Тряска кнопки ставки | делает код | — (рисовать не нужно) |

---

## 10. Звуки и музыка (для ElevenLabs SFX, Suno, Udio, jsfxr)

Формат: короткие `.ogg`/`.mp3`, моно, до 1 с для эффектов. **Сам звук для 8-бит проще всего сделать в jsfxr (sfxr.me)** — там есть пресеты `Coin`, `Powerup`, `Hit`, `Blip`.

| Звук | Промпт для генератора | Пресет jsfxr |
| --- | --- | --- |
| `bid` | short crisp 8-bit blip, positive, 0.1s | Blip/Select |
| `outbid` | short descending 8-bit buzz, alert, 0.2s | Hit |
| `win` | cheerful 8-bit fanfare, 3 ascending notes with a gavel knock, 1s | Powerup |
| `lose` | sad descending 8-bit two-note, 0.5s | Hit |
| `coin` | classic 8-bit coin pickup sparkle, 0.3s | Coin |
| `tap` | very soft 8-bit button click, 0.05s | Blip |
| `timer` | quiet ticking clock for last 5 seconds, 8-bit, loopable | Blip |
| `ship` | distant ship horn, low, chiptune style, 1.2s | — |
| `rank_up` | triumphant 8-bit level-up jingle, 1.5s | Powerup |

Музыка (петля 60–90 с, без вокала):
- **Офис/меню:** `lo-fi chiptune loop, evening Tokyo, mellow city-pop bassline, warm electric piano, 90 BPM, seamless loop, no vocals`
- **Торги:** `tense upbeat chiptune loop, auction hall energy, driving arpeggios, 130 BPM, seamless loop, no vocals`

---

## 11. Сюжетные персонажи (см. docs/STORY.md)

Два размера: **портрет для диалога 64×64** (показывается ×2 в окне диалога) и **мини-портрет 32×32** (баннер обучения, открытки, список). Для главного героя — 5 эмоций, для остальных — 2–3. Эмоции рисуй **на одной основе** (тот же ракурс, одежда, фон — меняется только лицо и руки): генерируй сначала `neutral`, потом проси вариации «same character, same pose, only expression changed».

Постфикс для портретов: `front-facing bust portrait, head and shoulders, plain dark night-blue background, expressive face readable at small size, consistent character design`

### Дед Гэн (Хаями Гэндзо), главный персонаж

**Описание (вставлять во все его промпты):** `78-year-old Japanese man, former car mechanic and auction trader, short white crew-cut hair, thick white eyebrows, deep smile wrinkles, small white mustache, a toothpick in the corner of his mouth, faded navy hanten work jacket over a white undershirt, old rag in breast pocket, grease-stained fingers, warm stubborn eyes`

| Файл | Размер | Эмоция / промпт (после префикса и описания) |
| --- | --- | --- |
| `portrait_gen_neutral` | 64×64 и 32×32 | calm, slightly grumpy, appraising look |
| `portrait_gen_happy` | 64×64 и 32×32 | wide toothy laugh, eyes squeezed shut, toothpick raised |
| `portrait_gen_stern` | 64×64 и 32×32 | frowning, one eyebrow raised, pointing finger at viewer |
| `portrait_gen_sad` | 64×64 и 32×32 | quiet, looking down, small nostalgic smile, eyes glistening |
| `portrait_gen_surprised` | 64×64 и 32×32 | eyebrows up, toothpick falling from mouth |
| `sprite_gen_stand` | 16×24 | full body, standing with hands behind back, side view facing right, for office scene |
| `sprite_gen_sit` | 16×24 | full body sitting on an overturned crate, holding a tea thermos, side view |

### Остальные

| Файл | Размер | Кто | Промпт (после префикса) |
| --- | --- | --- | --- |
| `portrait_misaki_neutral` / `_happy` | 64×64, 32×32 | Ито Мисаки, диспетчер порта | 31-year-old Japanese woman, port dispatcher, orange high-visibility vest over navy uniform, headset with microphone, short practical bob haircut, clipboard; cranes and container stacks behind; neutral: focused, quick glance / happy: teasing grin |
| `portrait_oda_neutral` | 64×64, 32×32 | Инспектор Ода | Japanese man in his 50s, car auction inspector, gray work cap, thin rectangular glasses, white inspection coat, pen behind ear, expressionless face, faint dry smirk |
| `portrait_kawashima_neutral` / `_bow` | 64×64, 32×32 | Кавасима, банк «Сакура» | slim Japanese bank manager, perfect suit, slicked hair, polite closed-eye smile that feels slightly scary; bow: same character bowing politely, top of head visible |
| `portrait_kumagai_neutral` / `_happy` | 64×64, 32×32 | Кумагаи Тэцу, Хоккайдо | 75-year-old big bearded Japanese man, thick wool hat with earflaps, padded winter jacket, snow on shoulders, booming laugh; neutral: arms crossed, mock-offended |
| `portrait_tanaka_neutral` / `_respect` | 64×64, 32×32 | Танака Рё (соперник, тот же, что `portrait_rival_tanaka_trade`) | Japanese auction trader in his 30s, slick hair, bright tie, sharp lopsided grin; respect: same man, serious, head slightly bowed, no grin |
| `portrait_customs_nishida` | 64×64, 32×32 | Таможенник Нисида (позже) | bored middle-aged customs officer, peaked cap, rubber stamp in hand, stack of papers |

### Сюжетные иллюстрации (по желанию, 160×96, как сцена офиса)

| Файл | Промпт (после общего префикса) |
| --- | --- |
| `story_garage_prologue` | old small garage at night in the rain, single hanging lamp, tools on the wall, a car shape under a dusty tarp in the center, open garage door, wet street with neon reflections |
| `story_card_handover` | close-up of an old worn auction membership card and a key on a wooden table, warm lamp light (no readable text) |
| `story_supro_reveal` | the same garage, tarp pulled off revealing a 1989 Japanese sports coupe with pop-up headlights, old man silhouette beside it |
| `story_postcard_hokkaido` | postcard-style view: frozen lake with two old men ice fishing, snowy mountains, small hut (no readable text) |

Окно диалога (UI): `9-slice dialog box frame, pixel art, dark panel with gold 1px inner border and small corner ornaments, 24x24 tile for border-image` → файл `ui/dialog_9slice.png`.

---

## Что присылать и как называть

Файлы в `public/art/` (PNG, прозрачный фон, nearest neighbor):
`portraits/portrait_dealer_vadim.png`, `portraits/portrait_gen_happy_64.png` (у персонажей с двумя размерами — суффикс `_64`/`_32`), `cars/car_sedan.png`, `office/office_desk.png`, `ui/panel_9slice.png`, `icons/nav_orders.png`, `map/map_japan.png`, `halls/hall_tokyo_central.png`, `anim/coin_4f.png`, `sfx/bid.ogg` и т. д. Имена сохраняйте как в таблицах: по ним я привяжу ассеты к `sprites.json` и данным.

**Лицензии:** проверь условия генератора на коммерческое использование результата; для звуков и музыки — тоже. Если ассеты берутся из готовых паков (itch.io), нужны лицензии CC0 / CC-BY (с указанием авторства в игре).
