-- Ehliyet fotoğrafı: kullanıcı kendi belgesini yükler, yönetici inceler.
-- Fotoğraf değişince ehliyet yeniden incelemeye düşer.

alter table public.profiles
  add column if not exists license_document_updated_at timestamptz;

create table if not exists public.license_documents (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  mime_type text not null default 'image/jpeg'
    check (mime_type = 'image/jpeg'),
  byte_length integer not null
    check (byte_length between 32 and 1500000),
  image_base64 text not null
    check (
      char_length(image_base64) between 32 and 2100000
      and image_base64 ~ '^/9j/'
    ),
  updated_at timestamptz not null default now()
);

drop trigger if exists license_documents_set_updated_at on public.license_documents;
create trigger license_documents_set_updated_at
before update on public.license_documents
for each row execute function public.set_updated_at();

create or replace function public.sync_license_from_document()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  serial text;
  expires date;
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;

  if public.is_admin() then
    return coalesce(new, old);
  end if;

  select license_serial, license_expires_on
    into serial, expires
  from public.profiles
  where id = coalesce(new.user_id, old.user_id);

  perform set_config('drivepulse.license_document_sync', '1', true);

  if serial is null or expires is null then
    update public.profiles
      set license_status = 'missing',
          license_document_updated_at = case when tg_op = 'DELETE' then null else now() end
    where id = coalesce(new.user_id, old.user_id);
    return coalesce(new, old);
  end if;

  if expires < current_date then
    update public.profiles
      set license_status = 'expired',
          license_document_updated_at = case when tg_op = 'DELETE' then null else now() end
    where id = coalesce(new.user_id, old.user_id);
    return coalesce(new, old);
  end if;

  update public.profiles
    set license_status = 'pending',
        license_document_updated_at = case when tg_op = 'DELETE' then null else now() end
  where id = coalesce(new.user_id, old.user_id);

  return coalesce(new, old);
end;
$$;

revoke all on function public.sync_license_from_document() from public, anon;
grant execute on function public.sync_license_from_document() to authenticated, service_role;

drop trigger if exists license_documents_sync_status on public.license_documents;
create trigger license_documents_sync_status
after insert or update or delete on public.license_documents
for each row execute function public.sync_license_from_document();

revoke all on table public.license_documents from public, anon, authenticated;
grant select, insert, update, delete on table public.license_documents to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on table public.license_documents to service_role;
  end if;
end $$;

alter table public.license_documents enable row level security;

drop policy if exists license_documents_select_own on public.license_documents;
create policy license_documents_select_own
on public.license_documents
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists license_documents_insert_own on public.license_documents;
create policy license_documents_insert_own
on public.license_documents
for insert
to authenticated
with check (user_id = auth.uid());

drop policy if exists license_documents_update_own on public.license_documents;
create policy license_documents_update_own
on public.license_documents
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists license_documents_delete_own on public.license_documents;
create policy license_documents_delete_own
on public.license_documents
for delete
to authenticated
using (user_id = auth.uid());

drop policy if exists license_documents_admin_select on public.license_documents;
create policy license_documents_admin_select
on public.license_documents
for select
to authenticated
using (public.is_admin());

create or replace function public.guard_profile_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_is_admin boolean := public.is_admin();
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if not actor_is_admin then
      new.role := 'user';
    end if;
  elsif new.role is distinct from old.role and not actor_is_admin then
    raise exception 'profile_role_locked' using errcode = '42501';
  end if;

  if actor_is_admin then
    return new;
  end if;

  if current_setting('drivepulse.license_document_sync', true) = '1' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    new.license_document_updated_at := old.license_document_updated_at;
  else
    new.license_document_updated_at := null;
  end if;

  if new.license_expires_on is null or new.license_serial is null then
    if tg_op = 'INSERT' then
      new.license_status := coalesce(new.license_status, 'missing');
    elsif new.license_serial is null and new.license_expires_on is null then
      new.license_status := 'missing';
    end if;
    return new;
  end if;

  if new.license_expires_on < current_date then
    new.license_status := 'expired';
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.license_status = 'valid'
     and new.license_serial is not distinct from old.license_serial
     and new.license_expires_on is not distinct from old.license_expires_on
     and new.license_document_updated_at is not distinct from old.license_document_updated_at then
    new.license_status := 'valid';
    return new;
  end if;

  new.license_status := 'pending';
  return new;
end;
$$;

notify pgrst, 'reload schema';
