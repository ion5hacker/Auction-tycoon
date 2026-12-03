// Смоук-тест собранной игры: `npm run build && npm run smoke`. Ловит то, что не видят юнит-тесты:
// base path, service worker, шрифты и чанки, падение при старте, нарушения политики безопасности (CSP). Открывает dist через `vite preview`
// в портрете 390×844 и проходит: загрузка без ошибок → все 6 вкладок → новая игра → первый лот.
// Облако (Supabase) в смоуке отрезано: игра должна жить без него, а боевой проект не копит анонимов.
// SMOKE_SHOTS=<папка> — сохранить скриншоты шагов.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright'); // CJS: находит и локальный, и предустановленный пакет
const TABS = ['office', 'auction', 'garage', 'shipping', 'dealers', 'orders'];
const shots = process.env.SMOKE_SHOTS;
const failures = [];
const fail = (msg) => failures.push(msg);

const server = await preview({ logLevel: 'error', preview: { port: 4173 } });
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error('vite preview did not start');
const origin = new URL(url).origin;
const browser = await chromium.launch();

/** Новая страница с журналом ошибок: исключения, ошибки консоли и 4xx/5xx своего сайта. */
async function open(locale) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale, hasTouch: true, isMobile: true });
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
    fail(`${tag} console: ${m.text()}`);
  });
  page.on('response', (r) => r.url().startsWith(origin) && r.status() >= 400 && fail(`${tag} HTTP ${r.status()} ${r.url()}`));
  page.on('requestfailed', (r) => r.url().startsWith(origin) && fail(`${tag} request failed: ${r.url()}`));
  await page.goto(url);
  await page.locator('.nav-btn').nth(5).waitFor({ timeout: 15_000 });
  return { context, page };
}

const shot = async (page, name) => {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: join(shots, `${name}.png`) });
};

/** Вкладка открылась и не показывает «Что-то сломалось». */
async function visit(page, i) {
  await page.locator('.nav-btn').nth(i).click();
  await page.locator(`main[data-tab=${TABS[i]}]`).waitFor({ timeout: 5_000 });
  if (await page.locator('[data-testid=crash]').count()) fail(`tab ${TABS[i]}: crash panel`);
  if (!(await page.locator('main > *').count())) fail(`tab ${TABS[i]}: empty screen`);
}

try {
  const { context, page } = await open('ru-RU');
  if ((await page.locator('.nav-btn').count()) !== TABS.length) fail(`expected ${TABS.length} tabs`);
  const fontsOk = await page.evaluate(async () => (await document.fonts.ready, document.fonts.check('16px "Pixelify Sans"', 'Аукцион')));
  if (!fontsOk) fail('font Pixelify Sans is not loaded');
  if (!(await page.locator('meta[http-equiv="Content-Security-Policy"]').count())) fail('no Content-Security-Policy meta');
  const sw = await page.evaluate(() =>
    Promise.race([navigator.serviceWorker.ready.then((r) => Boolean(r.active)), new Promise((ok) => setTimeout(() => ok(false), 10_000))]),
  );
  if (!sw) fail('service worker is not active');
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
} catch (err) {
  fail(`smoke aborted: ${err instanceof Error ? err.message : err}`);
} finally {
  await browser.close();
  await new Promise((done) => server.httpServer.close(done));
}

if (failures.length) {
  console.error(`smoke: ${failures.length} problem(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`smoke: ok (${url})`);
