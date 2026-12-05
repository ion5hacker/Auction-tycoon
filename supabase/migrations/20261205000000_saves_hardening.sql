-- Защита таблицы saves сверх RLS. Выполнить один раз после 20260101000000_saves.sql:
-- Supabase Dashboard → SQL Editor → вставить файл целиком → Run. Повторный запуск безопасен.
--
-- Зачем. Анонимный вход открыт любому, у кого есть публичный ключ (он в коде игры, так и задумано). RLS не даёт
-- читать и менять чужое, но своё не ограничивает: без проверок ниже один «игрок» мог бы завести сколько угодно
-- слотов любого размера и забить базу. Пределы совпадают с клиентом: src/cloud/limits.ts (тест src/cloud/limits.test.ts
-- сверяет числа). Сейв поздней партии ≈ 90 KB и с днями не растёт — предел 1 MB с большим запасом.

-- 1. Права — только нужные клиенту. Supabase по умолчанию выдаёт authenticated все права на новые таблицы, в том числе
--    TRUNCATE (на него RLS не действует), REFERENCES и TRIGGER; первая миграция их не отзывала.
revoke all on public.saves from public, anon, authenticated;
grant select, insert, update, delete on public.saves to authenticated;

-- 2. Проверки данных. NOT VALID: уже лежащие строки не перепроверяются (миграция не упадёт из-за них),
--    а каждая новая запись и каждое обновление — проверяются.
alter table public.saves drop constraint if exists saves_slot_allowed;
alter table public.saves add constraint saves_slot_allowed
  check (slot in ('main')) not valid;

alter table public.saves drop constraint if exists saves_data_size;
alter table public.saves add constraint saves_data_size
  check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 1048576) not valid;
