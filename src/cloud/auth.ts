import type { SupabaseClient } from '@supabase/supabase-js';

/** Результат операции входа: ошибка — текстом для журнала, UI показывает свой ключ локализации. */
export type AuthResult = { ok: true; userId: string } | { ok: false; error: string };

/** Текущий игрок или null (сессии нет). */
export async function currentUserId(c: SupabaseClient): Promise<string | null> {
  const { data } = await c.auth.getSession();
  return data.session?.user.id ?? null;
}

/** Анонимный вход: игрок получает свой user_id без почты и пароля; сессия живёт в браузере. Уже вошедшего не перелогинивает. */
export async function ensureAnonymous(c: SupabaseClient): Promise<AuthResult> {
  const have = await currentUserId(c);
  if (have) return { ok: true, userId: have };
  const { data, error } = await c.auth.signInAnonymously();
  return error || !data.user ? { ok: false, error: error?.message ?? 'no user' } : { ok: true, userId: data.user.id };
}

/**
 * Привязать почту к анонимному игроку: на неё уходит письмо со ссылкой, после перехода игрок тот же (тот же user_id),
 * а вернуться к игре можно с любого устройства.
 */
export async function linkEmail(c: SupabaseClient, email: string, redirectTo: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await c.auth.updateUser({ email }, { emailRedirectTo: redirectTo });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Вход на новом устройстве: письмо со ссылкой для уже привязанной почты (новых пользователей не создаёт). */
export async function signInWithEmail(c: SupabaseClient, email: string, redirectTo: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await c.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo, shouldCreateUser: false } });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function signOut(c: SupabaseClient): Promise<void> {
  await c.auth.signOut();
}
