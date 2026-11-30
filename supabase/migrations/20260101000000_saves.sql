-- Облачные сохранения: одна строка на (игрок, слот). Игрок — auth.users (в том числе анонимный).
-- Выполнить один раз: Supabase Dashboard → SQL Editor → вставить файл целиком → Run.

create table if not exists public.saves (
  user_id       uuid   not null references auth.users (id) on delete cascade,
  slot          text   not null default 'main',
  version       int    not null check (version >= 1),
  data          jsonb  not null,
  -- Реальное время записи на клиенте, мс (epoch): по нему клиент разрешает конфликты с облаком.
  updated_at_ms bigint not null,
  primary key (user_id, slot)
);

-- Строки видны и меняются только владельцем. Без RLS таблица была бы открыта всем с публичным ключом.
alter table public.saves enable row level security;

drop policy if exists "saves: select own" on public.saves;
drop policy if exists "saves: insert own" on public.saves;
drop policy if exists "saves: update own" on public.saves;
drop policy if exists "saves: delete own" on public.saves;

create policy "saves: select own" on public.saves for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "saves: insert own" on public.saves for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "saves: update own" on public.saves for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "saves: delete own" on public.saves for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Роль anon (без входа) к таблице доступа не имеет.
revoke all on public.saves from anon;
grant select, insert, update, delete on public.saves to authenticated;
