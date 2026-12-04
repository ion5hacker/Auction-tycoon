// Смоук-тест собранной игры: `npm run build && npm run smoke`. Ловит то, что не видят юнит-тесты:
// base path, service worker, шрифты и чанки, падение при старте, нарушения политики безопасности (CSP). Открывает dist через `vite preview`
// в портрете 390×844 и проходит: загрузка без ошибок → все 6 вкладок → новая игра → первый лот. Затем середина партии на 360 px:
// каждая вкладка и каждый её раздел — ничего не шире экрана, кнопки не меньше 44 px (CLAUDE.md, «Мобильный UX»).
// Облако (Supabase) в смоуке отрезано: игра должна жить без него, а боевой проект не копит анонимов.
// SMOKE_BROWSERS=chromium,webkit — в каких движках (по умолчанию chromium; CI гоняет и WebKit — движок Safari на iPhone).
// SMOKE_SHOTS=<папка> — сохранить скриншоты шагов.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { preview } from 'vite';
import { loadSsr } from './ssr.mjs';

const playwright = createRequire(import.meta.url)('playwright'); // CJS: находит и локальный, и предустановленный пакет
const BROWSERS = (process.env.SMOKE_BROWSERS ?? 'chromium').split(',').map((b) => b.trim()).filter(Boolean);
const TABS = ['office', 'auction', 'garage', 'shipping', 'dealers', 'orders'];
const shots = process.env.SMOKE_SHOTS;
const failures = [];
let engine = BROWSERS[0];
const fail = (msg) => failures.push(`[${engine}] ${msg}`);

const server = await preview({ logLevel: 'error', preview: { port: 4173 } });
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error('vite preview did not start');
const origin = new URL(url).origin;
// Середина партии для проверки вёрстки (src/sim/midGame.ts) — одна на все движки.
const { midGame } = await loadSsr('src/sim/midGame.ts');
const midSave = midGame();
let browser;

/** Новая страница с журналом ошибок: исключения, ошибки консоли и 4xx/5xx своего сайта. `save` — начать с этого сейва. */
async function open(locale, { width = 390, height = 844, save } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, locale, hasTouch: true, isMobile: true });
  await context.route(/supabase\.co/, (route) => route.abort());
  // Нарушения CSP (src/csp.ts) — в консоль ошибкой; перехваченные пробы (например, eval) иначе не видны.
  await context.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) => console.error(`csp: ${e.violatedDirective} ${e.blockedURI}`)),
  );
  const page = await context.newPage();
  const tag = `[${locale}]`;
  page.on('pageerror', (e) => fail(`${tag} exception: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const from = m.location().url ?? '';
    if (!/^csp: /.test(m.text()) && (/^cloud /.test(m.text()) || /supabase\.co/.test(from + m.text()))) return; // облако отрезано нарочно
    // Сетевые сбои своего сайта ловят 'response' и 'requestfailed' ниже, а WebKit пишет это сообщение без адреса — и про отрезанное облако.
    if (/^Failed to load resource/.test(m.text())) return;
    fail(`${tag} console: ${m.text()}`);
  });
  page.on('response', (r) => r.url().startsWith(origin) && r.status() >= 400 && fail(`${tag} HTTP ${r.status()} ${r.url()}`));
  page.on('requestfailed', (r) => r.url().startsWith(origin) && fail(`${tag} request failed: ${r.url()}`));
  // Сейв — прямо в IndexedDB игры (src/save/indexeddb.ts) со страницы того же сайта, до запуска игры: иначе автосейв новой партии его перепишет.
  if (save) {
    await page.goto(new URL('icons/icon-192.png', url).href);
    await page.evaluate((data) => new Promise((done, reject) => {
      data.clock.lastRealMs = Date.now(); // без отчёта «пока вас не было» за все годы с эпохи Unix
      const req = indexedDB.open('auction-tycoon');
      req.onupgradeneeded = () => req.result.createObjectStore('saves');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('saves', 'readwrite');
        tx.objectStore('saves').put({ slot: 'main', version: data.version, data, updatedAt: Date.now() }, 'main');
        tx.oncomplete = () => (req.result.close(), done());
        tx.onerror = () => reject(tx.error);
      };
    }), save);
  }
  await page.goto(url);
  await page.locator('.nav-btn').nth(5).waitFor({ timeout: 15_000 });
  return { context, page };
}

const shot = async (page, name) => {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: join(shots, `${engine}-${name}.png`) });
};

/** Вкладка открылась и не показывает «Что-то сломалось». */
async function visit(page, i) {
  await page.locator('.nav-btn').nth(i).click();
  await page.locator(`main[data-tab=${TABS[i]}]`).waitFor({ timeout: 5_000 });
  if (await page.locator('[data-testid=crash]').count()) fail(`tab ${TABS[i]}: crash panel`);
  if (!(await page.locator('main > *').count())) fail(`tab ${TABS[i]}: empty screen`);
}

/** Ничего не шире экрана: ни страница, ни экран, ни панель не уезжают вбок; кнопки и поля не меньше 44 px. */
async function checkLayout(page, where) {
  const bad = await page.evaluate(() => {
    const out = [];
    const name = (el) => `${el.tagName.toLowerCase()}${[...el.classList].map((c) => `.${c}`).join('')}`;
    const text = (el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const doc = document.documentElement;
    if (doc.scrollWidth > innerWidth) out.push(`page is ${doc.scrollWidth}px wide`);
    for (const el of document.querySelectorAll('.screen, .modal-body, .panel, .sheet')) {
      if (el.scrollWidth > el.clientWidth + 1) out.push(`${name(el)} overflows by ${el.scrollWidth - el.clientWidth}px: "${text(el)}"`);
    }
    for (const el of document.querySelectorAll('button, select, input:not([type=hidden]), a[href], [role=button]')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.width < 44 || r.height < 44)) out.push(`${name(el)} is ${Math.round(r.width)}x${Math.round(r.height)}: "${text(el)}"`);
    }
    return out;
  });
  for (const b of bad) fail(`${where}: ${b}`);
}

/** Все шаги смоука в текущем движке. */
async function suite() {
  const { context, page } = await open('ru-RU');
  if ((await page.locator('.nav-btn').count()) !== TABS.length) fail(`expected ${TABS.length} tabs`);
  const fontsOk = await page.evaluate(async () => (await document.fonts.ready, document.fonts.check('16px "Pixelify Sans"', 'Аукцион')));
  if (!fontsOk) fail('font Pixelify Sans is not loaded');
  // Лигатуры пиксельного шрифта: «fi» в Pixelify Sans — один глиф, похожий на «A» (first → «Arst», profit → «proAt»).
  // Без лигатур «fi» в тексте и на кнопке шириной ровно «f» + «i». Замер через CSSOM: инлайновый style запрещён CSP.
  const ligatures = await page.evaluate(() => {
    const width = (parent, text) => {
      const el = document.createElement('span');
      el.textContent = text;
      el.style.position = 'absolute';
      el.style.whiteSpace = 'pre';
      parent.appendChild(el);
      const w = el.getBoundingClientRect().width;
      el.remove();
      return w;
    };
    const btn = document.querySelector('.nav-btn') ?? document.body;
    return [document.body, btn].map((p) => Math.abs(width(p, 'fi') - width(p, 'f') - width(p, 'i')) < 0.5);
  });
  if (!ligatures.every(Boolean)) fail(`"fi" is drawn as a ligature (text, button): ${ligatures}`);
  if (!(await page.locator('meta[http-equiv="Content-Security-Policy"]').count())) fail('no Content-Security-Policy meta');
  const sw = await page.evaluate(() =>
    'serviceWorker' in navigator
      ? Promise.race([navigator.serviceWorker.ready.then((r) => Boolean(r.active)), new Promise((ok) => setTimeout(() => ok(false), 10_000))])
      : 'unsupported',
  );
  // Сборка WebKit в Playwright может быть без service worker вовсе (в Safari он есть): это пометка, а не провал.
  if (sw === 'unsupported') console.log(`[${engine}] no service worker API in this build: offline check skipped`);
  else if (!sw) fail('service worker is not active');
  await shot(page, '0-start');

  // Манифест PWA: иконки 192 и 512, отдельная maskable; каждая иконка и apple-touch отдаются картинкой своего размера.
  const icons = await page.evaluate(async () => {
    const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href');
    if (!href) return { error: 'no manifest link' };
    const manifestUrl = new URL(href, location.href);
    const m = await (await fetch(manifestUrl)).json();
    const list = [...(m.icons ?? []).map((i) => ({ ...i, src: new URL(i.src, manifestUrl).href }))];
    const apple = document.querySelector('link[rel="apple-touch-icon"]');
    if (apple) list.push({ src: apple.href, sizes: apple.getAttribute('sizes'), purpose: 'apple-touch' });
    const sizes = await Promise.all(list.map(async (i) => {
      const img = new Image();
      img.src = i.src;
      await img.decode().catch(() => undefined);
      return { ...i, got: `${img.naturalWidth}x${img.naturalHeight}` };
    }));
    return { icons: sizes };
  });
  if (icons.error) fail(icons.error);
  for (const need of ['192x192 any', '512x512 any', '512x512 maskable', '180x180 apple-touch']) {
    const [size, purpose] = need.split(' ');
    if (!icons.icons?.some((i) => i.sizes === size && (i.purpose ?? 'any') === purpose)) fail(`icon missing: ${need}`);
  }
  for (const i of icons.icons ?? []) if (i.got !== i.sizes) fail(`icon ${i.src}: declared ${i.sizes}, image ${i.got}`);

  for (let i = 0; i < TABS.length; i++) {
    await visit(page, i);
    await shot(page, `${i + 1}-${TABS[i]}`);
  }

  // Новая игра: день 0, первый зал торгует — открываем лист первого лота.
  await visit(page, TABS.indexOf('auction'));
  const first = page.locator('.lot-card').first();
  await first.waitFor({ timeout: 5_000 });
  await first.click();
  await page.locator('[data-testid=sheet]').waitFor({ timeout: 5_000 });
  await shot(page, '7-lot');

  // Необработанная ошибка не гасит игру, а показывает тост.
  await page.evaluate(() => setTimeout(() => { throw new Error('smoke: deliberate error'); }));
  await page.locator('[data-testid=toast]').waitFor({ timeout: 5_000 });
  await shot(page, '8-toast');
  const i = failures.findIndex((f) => f.includes('smoke: deliberate error'));
  if (i >= 0) failures.splice(i, 1); // ожидаемая
  await context.close();

  // Английский словарь грузится отдельным чанком.
  const en = await open('en-US');
  const label = await en.page.locator('.nav-btn').nth(1).innerText();
  if (!/Auction/.test(label)) fail(`[en-US] nav label is "${label}"`);
  await en.context.close();

  // Середина партии (src/sim/midGame.ts: заказы, кредит, штат, склад) на самом узком экране — 360 px.
  const mid = await open('ru-RU', { width: 360, height: 780, save: structuredClone(midSave) });
  for (let i = 0; i < TABS.length; i++) {
    await visit(mid.page, i);
    await checkLayout(mid.page, `[360] ${TABS[i]}`);
    if (TABS[i] === 'orders' && !(await mid.page.locator('[data-testid^=order-]').count())) fail('[360] mid-game save did not load: no orders');
    const sections = await mid.page.locator('.hub-grid .hub-btn:enabled').evaluateAll((els) => els.map((e) => e.dataset.testid));
    for (const id of sections) {
      await mid.page.locator(`.hub-grid [data-testid=${id}]`).click();
      await mid.page.locator('[data-testid=section-back]').waitFor({ timeout: 5_000 });
      await checkLayout(mid.page, `[360] ${TABS[i]}/${id.replace(/^open-/, '')}`);
      await shot(mid.page, `9-360-${id}`);
      await mid.page.locator('[data-testid=section-back]').click();
    }
  }
  // Лист лота: в выходной торгуют не все залы — ищем зал с лотами.
  await visit(mid.page, TABS.indexOf('auction'));
  for (const hall of await mid.page.locator('[data-testid^=hall-tab-]').all()) {
    if (await mid.page.locator('.lot-card').count()) break;
    await hall.click();
  }
  await mid.page.locator('.lot-card').first().click();
  await mid.page.locator('[data-testid=sheet]').waitFor({ timeout: 5_000 });
  await checkLayout(mid.page, '[360] lot sheet');
  await shot(mid.page, '9-360-lot');
  await mid.context.close();
}

try {
  for (const name of BROWSERS) {
    engine = name;
    browser = await playwright[name].launch();
    try {
      await suite();
    } catch (err) {
      fail(`smoke aborted: ${err instanceof Error ? err.message : err}`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await new Promise((done) => server.httpServer.close(done));
}

if (failures.length) {
  console.error(`smoke: ${failures.length} problem(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`smoke: ok (${BROWSERS.join(', ')}; ${url})`);
