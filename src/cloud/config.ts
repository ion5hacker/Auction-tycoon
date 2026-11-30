/**
 * Проект Supabase. URL и публичный ключ (`sb_publishable_…`) для клиента не секретны: защищает данные RLS
 * (см. supabase/migrations). Секретный ключ и пароль БД в репозиторий не попадают никогда.
 * Для другого проекта значения переопределяются `VITE_SUPABASE_URL` / `VITE_SUPABASE_KEY`.
 */
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://hwztjxdoinzbmvqjubza.supabase.co';
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_0ANdNhsHPRTseM7MlrJdTw_bMAgwuTs';
