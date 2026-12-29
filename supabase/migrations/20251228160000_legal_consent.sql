-- Yasal metin sürümleri ve kullanıcının onay kaydı.
-- Onay satırı istemciden güncellenmez; kayıt tetikleyicisi ve create_booking yazar.

create table if not exists public.legal_documents (
  id text primary key,
  slug text not null unique,
  title text not null,
  version text not null,
  published_at timestamptz not null default now(),
  constraint legal_documents_id_check check (id in ('kvkk_notice', 'explicit_consent', 'membership', 'rental_terms')),
  constraint legal_documents_version_len check (char_length(btrim(version)) between 4 and 32)
);

create table if not exists public.consent_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  document_id text not null references public.legal_documents (id),
  document_version text not null,
  accepted boolean not null,
  context text not null,
  booking_id uuid references public.bookings (id) on delete set null,
  accepted_at timestamptz not null default now(),
  constraint consent_logs_context_check check (context in ('register', 'checkout')),
  constraint consent_logs_version_len check (char_length(btrim(document_version)) between 4 and 32)
);

create index if not exists consent_logs_user_idx on public.consent_logs (user_id, accepted_at desc);
create index if not exists consent_logs_document_idx on public.consent_logs (document_id, document_version, accepted_at desc);
create index if not exists consent_logs_booking_idx on public.consent_logs (booking_id);

insert into public.legal_documents (id, slug, title, version) values
  ('kvkk_notice', 'kvkk', 'KVKK Aydınlatma Metni', '2026-12-28.1'),
  ('explicit_consent', 'acik-riza', 'Açık Rıza Metni', '2026-12-28.1'),
  ('membership', 'uyelik', 'Üyelik ve Kullanım Sözleşmesi', '2026-12-28.1'),
  ('rental_terms', 'kiralama', 'Kiralama Koşulları ve Mesafeli Satış / Ön Bilgilendirme Sözleşmesi', '2026-12-28.1')
on conflict (id) do update
set slug = excluded.slug,
    title = excluded.title,
    version = excluded.version;

create or replace function public.current_legal_version(target_id text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select version from public.legal_documents where id = target_id;
$$;

revoke all on function public.current_legal_version(text) from public, anon;
grant execute on function public.current_legal_version(text) to authenticated, service_role;

create or replace function public.write_consent_log(
  target_user uuid,
  target_document text,
  target_accepted boolean,
  target_context text,
  target_booking uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  next_version text;
begin
  next_version := public.current_legal_version(target_document);
  if next_version is null then
    raise exception 'legal_document_missing' using errcode = 'P0001';
  end if;

  insert into public.consent_logs (
    user_id, document_id, document_version, accepted, context, booking_id
  ) values (
    target_user, target_document, next_version, target_accepted, target_context, target_booking
  );
end;
$$;

revoke all on function public.write_consent_log(uuid, text, boolean, text, uuid) from public, anon, authenticated;
grant execute on function public.write_consent_log(uuid, text, boolean, text, uuid) to service_role;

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
  kvkk_ok boolean := lower(coalesce(meta ->> 'kvkk_accepted', '')) in ('true', 't', '1');
  membership_ok boolean := lower(coalesce(meta ->> 'membership_accepted', '')) in ('true', 't', '1');
  marketing_ok boolean := lower(coalesce(meta ->> 'marketing_accepted', '')) in ('true', 't', '1');
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, next_name, next_phone)
  on conflict (id) do nothing;

  if kvkk_ok then
    perform public.write_consent_log(new.id, 'kvkk_notice', true, 'register', null);
  end if;
  if membership_ok then
    perform public.write_consent_log(new.id, 'membership', true, 'register', null);
  end if;
  if meta ? 'marketing_accepted' then
    perform public.write_consent_log(new.id, 'explicit_consent', marketing_ok, 'register', null);
  end if;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

alter table public.legal_documents enable row level security;
alter table public.consent_logs enable row level security;

revoke all on table public.legal_documents from public, anon, authenticated;
revoke all on table public.consent_logs from public, anon, authenticated;
grant select on table public.legal_documents to anon, authenticated;
grant select on table public.consent_logs to authenticated;
grant all on table public.legal_documents to service_role;
grant all on table public.consent_logs to service_role;

drop policy if exists legal_documents_read on public.legal_documents;
create policy legal_documents_read
on public.legal_documents
for select
to anon, authenticated
using (true);

drop policy if exists consent_logs_select_own on public.consent_logs;
create policy consent_logs_select_own
on public.consent_logs
for select
to authenticated
using (user_id = auth.uid() or public.is_admin());

drop function if exists public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text);

create or replace function public.create_booking(
  p_car_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_full_coverage boolean default false,
  p_extra_driver boolean default false,
  p_baby_seat boolean default false,
  p_fulfillment text default 'pickup',
  p_delivery_address text default null,
  p_rental_terms_accepted boolean default false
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

revoke all on function public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text, boolean) from public, anon;
grant execute on function public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text, boolean) to authenticated, service_role;

notify pgrst, 'reload schema';
