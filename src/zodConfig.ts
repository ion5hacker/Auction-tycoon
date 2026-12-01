import { z } from 'zod';

/**
 * Zod без компиляции схем через `new Function`: политика безопасности страницы (src/csp.ts) запрещает eval,
 * а проба zod иначе пишет в консоль нарушение CSP. Импортируется в main.tsx первым — до загрузки данных.
 */
z.config({ jitless: true });
