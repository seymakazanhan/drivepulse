-- Hesap güvenliği: OTP, oturum kaydı, özel kimlik belgeleri ve hesap silme.

alter table auth.refresh_tokens add column if not exists id uuid default gen_random_uuid();
alter table auth.refresh_tokens add column if not exists device_label text;
alter table auth.refresh_tokens add column if not exists user_agent text;
alter table auth.refresh_tokens add column if not exists last_seen_at timestamptz not null default now();
update auth.refresh_tokens set id = gen_random_uuid() where id is null;
alter table auth.refresh_tokens alter column id set default gen_random_uuid();
alter table auth.refresh_tokens alter column id set not null;
create unique index if not exists refresh_tokens_id_idx on auth.refresh_tokens (id);

create table if not exists public.otp_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete cascade,
  email text,
  purpose text not null,
  channel text not null default 'email',
  code_hash text not null,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint otp_challenges_purpose_check check (purpose in ('login', 'checkout', 'delete_account')),
  constraint otp_challenges_channel_check check (channel in ('email', 'sms'))
);

create table if not exists public.otp_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  purpose text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint otp_tickets_purpose_check check (purpose in ('checkout', 'delete_account'))
);

create table if not exists public.identity_documents (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  mime_type text not null default 'image/jpeg',
  byte_length integer not null,
  image_base64 text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind),
  constraint identity_documents_kind_check check (kind in ('license_front', 'license_back', 'id_photo')),
  constraint identity_documents_mime_check check (mime_type = 'image/jpeg'),
  constraint identity_documents_size_check check (byte_length between 32 and 1500000),
  constraint identity_documents_jpeg_check check (
    char_length(image_base64) between 32 and 2100000
    and image_base64 ~ '^/9j/'
  )
);

insert into public.identity_documents (user_id, kind, mime_type, byte_length, image_base64, updated_at)
select user_id, 'license_front', mime_type, byte_length, image_base64, updated_at
from public.license_documents
on conflict (user_id, kind) do nothing;

create index if not exists otp_challenges_user_idx on public.otp_challenges (user_id, purpose, created_at desc);
create index if not exists otp_tickets_user_idx on public.otp_tickets (user_id, purpose, expires_at desc);

drop trigger if exists identity_documents_set_updated_at on public.identity_documents;
create trigger identity_documents_set_updated_at
before update on public.identity_documents
for each row execute function public.set_updated_at();

create or replace function public.sync_license_front_document()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind <> 'license_front' then
    return new;
  end if;

  insert into public.license_documents (user_id, mime_type, byte_length, image_base64)
  values (new.user_id, new.mime_type, new.byte_length, new.image_base64)
  on conflict (user_id) do update
    set mime_type = excluded.mime_type,
        byte_length = excluded.byte_length,
        image_base64 = excluded.image_base64,
        updated_at = now();
  return new;
end;
$$;

revoke all on function public.sync_license_front_document() from public, anon;
grant execute on function public.sync_license_front_document() to authenticated, service_role;

drop trigger if exists identity_documents_sync_front on public.identity_documents;
create trigger identity_documents_sync_front
after insert or update on public.identity_documents
for each row execute function public.sync_license_front_document();

alter table public.otp_challenges enable row level security;
alter table public.otp_tickets enable row level security;
alter table public.identity_documents enable row level security;

revoke all on table public.otp_challenges from public, anon, authenticated;
revoke all on table public.otp_tickets from public, anon, authenticated;
revoke all on table public.identity_documents from public, anon, authenticated;
grant select (user_id, kind, mime_type, byte_length, updated_at) on table public.identity_documents to authenticated;
grant insert, update, delete on table public.identity_documents to authenticated;
grant all on table public.otp_challenges to service_role;
grant all on table public.otp_tickets to service_role;
grant all on table public.identity_documents to service_role;

revoke select on table public.license_documents from authenticated;
grant select (user_id, mime_type, byte_length, updated_at) on table public.license_documents to authenticated;

drop policy if exists identity_documents_select_own on public.identity_documents;
create policy identity_documents_select_own
on public.identity_documents
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists identity_documents_insert_own on public.identity_documents;
create policy identity_documents_insert_own
on public.identity_documents
for insert
to authenticated
with check (user_id = auth.uid());

drop policy if exists identity_documents_update_own on public.identity_documents;
create policy identity_documents_update_own
on public.identity_documents
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists identity_documents_delete_own on public.identity_documents;
create policy identity_documents_delete_own
on public.identity_documents
for delete
to authenticated
using (user_id = auth.uid());

create or replace function public.consume_otp_ticket(target_ticket uuid, target_purpose text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  found uuid;
begin
  if auth.uid() is null then
    raise exception 'otp_auth_required' using errcode = '42501';
  end if;

  update public.otp_tickets
    set consumed_at = now()
  where id = target_ticket
    and user_id = auth.uid()
    and purpose = target_purpose
    and consumed_at is null
    and expires_at > now()
  returning id into found;

  return found is not null;
end;
$$;

revoke all on function public.consume_otp_ticket(uuid, text) from public, anon;
grant execute on function public.consume_otp_ticket(uuid, text) to authenticated, service_role;

create or replace function public.list_own_sessions()
returns table (
  id uuid,
  device_label text,
  created_at timestamptz,
  last_seen_at timestamptz,
  current boolean
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'session_auth_required' using errcode = '42501';
  end if;

  return query
  select
    t.id,
    coalesce(nullif(btrim(t.device_label), ''), 'Bu cihaz'),
    t.created_at,
    t.last_seen_at,
    false
  from auth.refresh_tokens t
  where t.user_id = auth.uid()
    and t.revoked = false
    and t.expires_at > now()
  order by t.last_seen_at desc;
end;
$$;

revoke all on function public.list_own_sessions() from public, anon;
grant execute on function public.list_own_sessions() to authenticated, service_role;

create or replace function public.revoke_own_session(target_session uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  updated integer;
begin
  if auth.uid() is null then
    raise exception 'session_auth_required' using errcode = '42501';
  end if;

  update auth.refresh_tokens
    set revoked = true
  where id = target_session
    and user_id = auth.uid()
    and revoked = false;
  get diagnostics updated = row_count;
  return updated > 0;
end;
$$;

revoke all on function public.revoke_own_session(uuid) from public, anon;
grant execute on function public.revoke_own_session(uuid) to authenticated, service_role;

create or replace function public.read_identity_document(target_user uuid, target_kind text)
returns table (kind text, mime_type text, image_base64 text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'identity_auth_required' using errcode = '42501';
  end if;
  if target_user <> auth.uid() and not public.is_admin() then
    raise exception 'identity_forbidden' using errcode = '42501';
  end if;
  if target_kind not in ('license_front', 'license_back', 'id_photo') then
    raise exception 'identity_kind_invalid' using errcode = '22023';
  end if;

  return query
  select d.kind, d.mime_type, d.image_base64
  from public.identity_documents d
  where d.user_id = target_user
    and d.kind = target_kind;
end;
$$;

revoke all on function public.read_identity_document(uuid, text) from public, anon;
grant execute on function public.read_identity_document(uuid, text) to authenticated, service_role;

create or replace function public.delete_own_account(target_ticket uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then
    raise exception 'account_auth_required' using errcode = '42501';
  end if;
  if not public.consume_otp_ticket(target_ticket, 'delete_account') then
    raise exception 'account_otp_required' using errcode = 'P0001';
  end if;

  delete from auth.users where id = actor;
  return true;
end;
$$;

revoke all on function public.delete_own_account(uuid) from public, anon;
grant execute on function public.delete_own_account(uuid) to authenticated, service_role;

drop function if exists public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text, boolean);

create or replace function public.create_booking(
  p_car_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_full_coverage boolean default false,
  p_extra_driver boolean default false,
  p_baby_seat boolean default false,
  p_fulfillment text default 'pickup',
  p_delivery_address text default null,
  p_rental_terms_accepted boolean default false,
  p_otp_ticket uuid default null
)
returns table (id uuid, pnr text, total_amount numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
  new_pnr text;
  new_total numeric;
begin
  if auth.uid() is null then
    raise exception 'booking_auth_required' using errcode = '42501';
  end if;

  if coalesce(p_rental_terms_accepted, false) is not true then
    raise exception 'booking_rental_consent_required' using errcode = 'P0001';
  end if;

  if p_otp_ticket is null or not public.consume_otp_ticket(p_otp_ticket, 'checkout') then
    raise exception 'booking_otp_required' using errcode = 'P0001';
  end if;

  insert into public.bookings (
    user_id, car_id, starts_at, ends_at, total_amount, status,
    extra_full_coverage, extra_driver, extra_baby_seat, fulfillment, delivery_address
  ) values (
    auth.uid(), p_car_id, p_starts_at, p_ends_at, 0, 'active',
    coalesce(p_full_coverage, false), coalesce(p_extra_driver, false), coalesce(p_baby_seat, false),
    coalesce(p_fulfillment, 'pickup'), p_delivery_address
  )
  returning bookings.id, bookings.pnr, bookings.total_amount
  into new_id, new_pnr, new_total;

  perform public.write_consent_log(auth.uid(), 'rental_terms', true, 'checkout', new_id);

  return query select new_id, new_pnr, new_total;
end;
$$;

revoke all on function public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text, boolean, uuid) from public, anon;
grant execute on function public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text, boolean, uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
