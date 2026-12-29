-- Kayıt olan her kullanıcı için profiles satırı.
-- Supabase Auth ham kullanıcı verisini raw_user_meta_data içinde taşır.
-- Yerel kurulumda auth.users sade bir taklittir; eksik kolonlar burada tamamlanır.

alter table auth.users add column if not exists encrypted_password text;
alter table auth.users add column if not exists raw_user_meta_data jsonb not null default '{}'::jsonb;
alter table auth.users add column if not exists created_at timestamptz not null default now();
alter table auth.users add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if to_regclass('auth.refresh_tokens') is null then
    create table auth.refresh_tokens (
      token text primary key,
      user_id uuid not null references auth.users (id) on delete cascade,
      revoked boolean not null default false,
      expires_at timestamptz not null,
      created_at timestamptz not null default now()
    );
    create index refresh_tokens_user_idx on auth.refresh_tokens (user_id);
  end if;
end $$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  next_name text := nullif(btrim(meta ->> 'full_name'), '');
  next_phone text := nullif(btrim(meta ->> 'phone'), '');
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, next_name, next_phone)
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
