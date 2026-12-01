/**
 * Политика безопасности страницы (T11). GitHub Pages не отдаёт заголовков, поэтому политика — `<meta http-equiv>`,
 * её вставляет сборка (`vite.config.ts`, только production: dev-серверу Vite нужны свои встроенные скрипты).
 * Скрипты, стили, шрифты и воркеры — только свои; сеть — только свой домен и проект Supabase (REST и realtime).
 * Картинки ещё `data:` и `blob:` (канвас, карточка сделки), шрифты — `data:` (Vite встраивает мелкие файлы в CSS). `frame-ancestors` в meta не работает — не указываем.
 */
export function buildCsp(supabaseUrl: string): string {
  const api = new URL(supabaseUrl);
  if (api.protocol !== 'https:') throw new Error(`Supabase URL must be https: ${supabaseUrl}`);
  const directives: [string, string[]][] = [
    ['default-src', ["'self'"]],
    ['script-src', ["'self'"]],
    ['style-src', ["'self'"]],
    ['img-src', ["'self'", 'data:', 'blob:']],
    ['font-src', ["'self'", 'data:']],
    ['connect-src', ["'self'", api.origin, `wss://${api.host}`]],
    ['worker-src', ["'self'"]],
    ['manifest-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
  ];
  return directives.map(([name, values]) => `${name} ${values.join(' ')}`).join('; ');
}

/** Тег для `<head>`: до скриптов, чтобы политика действовала с самого начала. */
export const cspMetaTag = (supabaseUrl: string): string =>
  `<meta http-equiv="Content-Security-Policy" content="${buildCsp(supabaseUrl).replace(/"/g, '&quot;')}" />`;
