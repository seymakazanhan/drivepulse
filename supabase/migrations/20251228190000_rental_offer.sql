-- Şeffaf kiralama koşulları, ek ekipman, kupon, teslim tutanağı ve acil destek.

alter table public.cars
  add column if not exists home_station text not null default 'istanbul-merkez';

alter table public.cars drop constraint if exists cars_home_station_check;
alter table public.cars
  add constraint cars_home_station_check
  check (home_station in ('istanbul-merkez', 'sabiha', 'ist-havalimani', 'esenboga'));

update public.cars
set home_station = case category
  when 'suv' then 'sabiha'
  when 'luxury' then 'ist-havalimani'
  when 'electric' then 'esenboga'
  else 'istanbul-merkez'
end;

alter table public.bookings
  add column if not exists extra_snow_chains boolean not null default false,
  add column if not exists extra_mini_damage boolean not null default false,
  add column if not exists coupon_code text,
  add column if not exists discount_amount numeric(12, 2) not null default 0;

alter table public.bookings drop constraint if exists bookings_coupon_code_check;
alter table public.bookings
  add constraint bookings_coupon_code_check
  check (coupon_code is null or coupon_code ~ '^[A-Z0-9]{4,16}$');

alter table public.bookings drop constraint if exists bookings_discount_check;
alter table public.bookings
  add constraint bookings_discount_check
  check (discount_amount >= 0 and discount_amount <= total_amount + discount_amount);

create table if not exists public.coupons (
  code text primary key,
  label text not null,
  percent integer,
  amount numeric(12, 2),
  active boolean not null default true,
  expires_on date not null,
  constraint coupons_offer_check check (
    (percent is not null and amount is null and percent between 1 and 40)
    or (amount is not null and percent is null and amount > 0)
  )
);

insert into public.coupons (code, label, percent, amount, active, expires_on)
values
  ('YAZ2026', 'Yaz kampanyası', 10, null, true, date '2027-12-31'),
  ('HOSGELDIN', 'İlk kiralama', null, 500, true, date '2027-12-31'),
  ('BITTI', 'Süresi dolmuş deneme', 15, null, true, date '2024-01-01')
on conflict (code) do nothing;

alter table public.coupons enable row level security;
revoke all on table public.coupons from public, anon, authenticated;

create function public.rental_total(
  daily_price numeric,
  starts_at timestamptz,
  ends_at timestamptz,
  full_coverage boolean,
  extra_driver boolean,
  baby_seat boolean,
  delivery boolean,
  snow_chains boolean default false,
  mini_damage boolean default false
)
returns numeric
language plpgsql
immutable
as $$
declare
  minutes integer;
  billable_days integer;
  daily_kurus integer;
  rental_kurus integer;
  discount_kurus integer;
  insurance_kurus integer;
  extras_kurus integer := 0;
begin
  minutes := round(extract(epoch from (ends_at - starts_at)) / 60.0);
  if minutes <= 0 then
    raise exception 'booking_window_invalid' using errcode = '22023';
  end if;
  billable_days := ceil(minutes / 1440.0);
  daily_kurus := round(daily_price * 100);
  rental_kurus := daily_kurus * billable_days;
  discount_kurus := case when billable_days >= 7 then round(rental_kurus * 0.15) else 0 end;
  insurance_kurus := round(rental_kurus * 0.10);
  if full_coverage then
    extras_kurus := extras_kurus + 22000 * billable_days;
  end if;
  if extra_driver then
    extras_kurus := extras_kurus + 15000 * billable_days;
  end if;
  if baby_seat then
    extras_kurus := extras_kurus + 18000;
  end if;
  if snow_chains then
    extras_kurus := extras_kurus + 12000;
  end if;
  if mini_damage then
    extras_kurus := extras_kurus + 9000 * billable_days;
  end if;
  if delivery then
    extras_kurus := extras_kurus + 45000;
  end if;
  return (rental_kurus - discount_kurus + insurance_kurus + extras_kurus) / 100.0;
end;
$$;

revoke all on function public.rental_total(numeric, timestamptz, timestamptz, boolean, boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.rental_total(numeric, timestamptz, timestamptz, boolean, boolean, boolean, boolean, boolean, boolean) to authenticated, service_role;

create or replace function public.coupon_discount(target_code text, rental_amount numeric)
returns numeric
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  offer public.coupons%rowtype;
  discount numeric;
begin
  if target_code is null or btrim(target_code) = '' then
    return 0;
  end if;
  if rental_amount is null or rental_amount < 0 then
    raise exception 'coupon_invalid' using errcode = '22023';
  end if;
  select * into offer from public.coupons where code = upper(btrim(target_code));
  if not found or offer.active is not true or offer.expires_on < current_date then
    raise exception 'coupon_invalid' using errcode = '22023';
  end if;
  if offer.percent is not null then
    discount := round(rental_amount * offer.percent) / 100.0;
  else
    discount := least(offer.amount, rental_amount);
  end if;
  if discount < 0 then
    discount := 0;
  end if;
  return discount;
end;
$$;

revoke all on function public.coupon_discount(text, numeric) from public, anon;
grant execute on function public.coupon_discount(text, numeric) to anon, authenticated, service_role;

create or replace function public.preview_coupon(target_code text, rental_amount numeric)
returns table (discount numeric, label text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  offer public.coupons%rowtype;
  value numeric;
begin
  value := public.coupon_discount(target_code, rental_amount);
  select * into offer from public.coupons where code = upper(btrim(target_code));
  return query select value, coalesce(offer.label, 'İndirim');
end;
$$;

revoke all on function public.preview_coupon(text, numeric) from public, anon;
grant execute on function public.preview_coupon(text, numeric) to anon, authenticated, service_role;

create or replace function public.busy_car_ids(p_starts timestamptz, p_ends timestamptz)
returns table (car_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select distinct b.car_id
  from public.bookings b
  where b.status = 'active'
    and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(p_starts, p_ends, '[)');
$$;

revoke all on function public.busy_car_ids(timestamptz, timestamptz) from public;
grant execute on function public.busy_car_ids(timestamptz, timestamptz) to anon, authenticated, service_role;

create or replace function public.guard_booking_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  car_price numeric;
  car_status text;
  car_owner uuid;
  license text;
  expires date;
  attempt integer := 0;
  rental_only numeric;
  full_total numeric;
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.user_id is distinct from auth.uid() then
    raise exception 'booking_owner_locked' using errcode = '42501';
  end if;

  if new.starts_at <= now() then
    raise exception 'booking_starts_in_past' using errcode = '22023';
  end if;

  select license_status, license_expires_on
    into license, expires
  from public.profiles
  where id = auth.uid();

  if license is distinct from 'valid' or expires is null or expires < current_date then
    raise exception 'booking_license_required' using errcode = '42501';
  end if;

  select daily_price, listing_status, owner_id
    into car_price, car_status, car_owner
  from public.cars
  where id = new.car_id;

  if car_price is null or car_status is distinct from 'approved' then
    raise exception 'booking_car_missing' using errcode = '23503';
  end if;

  if car_owner is not null and car_owner = auth.uid() then
    raise exception 'booking_own_car' using errcode = '42501';
  end if;

  new.status := 'active';
  new.extra_full_coverage := coalesce(new.extra_full_coverage, false);
  new.extra_driver := coalesce(new.extra_driver, false);
  new.extra_baby_seat := coalesce(new.extra_baby_seat, false);
  new.extra_snow_chains := coalesce(new.extra_snow_chains, false);
  new.extra_mini_damage := coalesce(new.extra_mini_damage, false);
  new.coupon_code := nullif(upper(btrim(coalesce(new.coupon_code, ''))), '');
  new.fulfillment := case when lower(coalesce(new.fulfillment, 'pickup')) = 'delivery' then 'delivery' else 'pickup' end;

  if new.fulfillment = 'delivery' then
    new.delivery_address := nullif(btrim(coalesce(new.delivery_address, '')), '');
    if new.delivery_address is null or char_length(new.delivery_address) < 10 or char_length(new.delivery_address) > 180 then
      raise exception 'booking_delivery_address' using errcode = '22023';
    end if;
    new.delivery_fee := 450;
  else
    new.delivery_address := null;
    new.delivery_fee := 0;
  end if;

  rental_only := public.rental_total(car_price, new.starts_at, new.ends_at, false, false, false, false, false, false);
  full_total := public.rental_total(
    car_price,
    new.starts_at,
    new.ends_at,
    new.extra_full_coverage,
    new.extra_driver,
    new.extra_baby_seat,
    new.fulfillment = 'delivery',
    new.extra_snow_chains,
    new.extra_mini_damage
  );
  new.discount_amount := public.coupon_discount(new.coupon_code, rental_only);
  new.total_amount := greatest(full_total - new.discount_amount, 0);

  if new.pnr is null or new.pnr !~ '^DP-[A-Z0-9]{6}$' then
    loop
      attempt := attempt + 1;
      new.pnr := public.next_booking_pnr();
      exit when not exists (select 1 from public.bookings where pnr = new.pnr) or attempt >= 8;
    end loop;
  end if;

  return new;
end;
$$;

drop function if exists public.rental_total(numeric, timestamptz, timestamptz, boolean, boolean, boolean, boolean);

drop function if exists public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text, boolean, uuid);

create function public.create_booking(
  p_car_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_full_coverage boolean default false,
  p_extra_driver boolean default false,
  p_baby_seat boolean default false,
  p_fulfillment text default 'pickup',
  p_delivery_address text default null,
  p_rental_terms_accepted boolean default false,
  p_otp_ticket uuid default null,
  p_snow_chains boolean default false,
  p_mini_damage boolean default false,
  p_coupon_code text default null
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
    extra_full_coverage, extra_driver, extra_baby_seat, extra_snow_chains, extra_mini_damage,
    fulfillment, delivery_address, coupon_code
  ) values (
    auth.uid(), p_car_id, p_starts_at, p_ends_at, 0, 'active',
    coalesce(p_full_coverage, false), coalesce(p_extra_driver, false), coalesce(p_baby_seat, false),
    coalesce(p_snow_chains, false), coalesce(p_mini_damage, false),
    coalesce(p_fulfillment, 'pickup'), p_delivery_address, p_coupon_code
  )
  returning bookings.id, bookings.pnr, bookings.total_amount
  into new_id, new_pnr, new_total;

  perform public.write_consent_log(auth.uid(), 'rental_terms', true, 'checkout', new_id);

  return query select new_id, new_pnr, new_total;
end;
$$;

revoke all on function public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text, boolean, uuid, boolean, boolean, text) from public, anon;
grant execute on function public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text, boolean, uuid, boolean, boolean, text) to authenticated, service_role;

create table if not exists public.handover_reports (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  user_id uuid not null,
  phase text not null,
  note text,
  created_at timestamptz not null default now(),
  constraint handover_reports_phase_check check (phase in ('pickup', 'return')),
  constraint handover_reports_note_check check (note is null or char_length(note) between 1 and 280)
);

create table if not exists public.handover_photos (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.handover_reports (id) on delete cascade,
  image_base64 text not null,
  byte_length integer not null,
  captured_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint handover_photos_size_check check (byte_length between 32 and 900000),
  constraint handover_photos_jpeg_check check (image_base64 like '/9j/%')
);

create index if not exists handover_reports_booking_idx on public.handover_reports (booking_id, created_at desc);

alter table public.handover_reports enable row level security;
alter table public.handover_photos enable row level security;
revoke all on table public.handover_reports from public, anon, authenticated;
revoke all on table public.handover_photos from public, anon, authenticated;
grant select on table public.handover_reports to authenticated;
grant select (id, report_id, byte_length, captured_at, created_at) on table public.handover_photos to authenticated;
grant all on table public.handover_reports to service_role;
grant all on table public.handover_photos to service_role;

drop policy if exists handover_reports_select_own on public.handover_reports;
create policy handover_reports_select_own
on public.handover_reports
for select
to authenticated
using (user_id = auth.uid() or public.is_staff());

drop policy if exists handover_photos_select_own on public.handover_photos;
create policy handover_photos_select_own
on public.handover_photos
for select
to authenticated
using (
  exists (
    select 1 from public.handover_reports r
    where r.id = report_id
      and (r.user_id = auth.uid() or public.is_staff())
  )
);

create or replace function public.save_handover(
  target_booking uuid,
  target_phase text,
  target_note text,
  photos jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
  report_id uuid;
  photo jsonb;
  raw text;
  bytes integer;
  count_photos integer := 0;
begin
  if auth.uid() is null then
    raise exception 'handover_auth_required' using errcode = '42501';
  end if;
  if target_phase not in ('pickup', 'return') then
    raise exception 'handover_phase_invalid' using errcode = '22023';
  end if;
  select user_id into owner from public.bookings where id = target_booking;
  if owner is null or owner is distinct from auth.uid() then
    raise exception 'handover_forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(photos) is distinct from 'array' or jsonb_array_length(photos) < 1 or jsonb_array_length(photos) > 3 then
    raise exception 'handover_photos_invalid' using errcode = '22023';
  end if;

  insert into public.handover_reports (booking_id, user_id, phase, note)
  values (
    target_booking,
    auth.uid(),
    target_phase,
    nullif(btrim(coalesce(target_note, '')), '')
  )
  returning id into report_id;

  for photo in select value from jsonb_array_elements(photos)
  loop
    raw := photo ->> 'image_base64';
    bytes := octet_length(decode(raw, 'base64'));
    if raw is null or raw not like '/9j/%' or bytes < 32 or bytes > 900000 then
      raise exception 'handover_photos_invalid' using errcode = '22023';
    end if;
    insert into public.handover_photos (report_id, image_base64, byte_length, captured_at)
    values (
      report_id,
      raw,
      bytes,
      coalesce((photo ->> 'captured_at')::timestamptz, now())
    );
    count_photos := count_photos + 1;
  end loop;

  if count_photos < 1 then
    raise exception 'handover_photos_invalid' using errcode = '22023';
  end if;
  return report_id;
end;
$$;

revoke all on function public.save_handover(uuid, text, text, jsonb) from public, anon;
grant execute on function public.save_handover(uuid, text, text, jsonb) to authenticated, service_role;

create table if not exists public.assist_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  booking_id uuid references public.bookings (id) on delete set null,
  kind text not null,
  note text,
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  created_at timestamptz not null default now(),
  constraint assist_requests_kind_check check (kind in ('accident', 'breakdown')),
  constraint assist_requests_note_check check (note is null or char_length(note) between 1 and 280),
  constraint assist_requests_fix_check check (
    (latitude is null and longitude is null)
    or (latitude between -90 and 90 and longitude between -180 and 180)
  )
);

alter table public.assist_requests enable row level security;
revoke all on table public.assist_requests from public, anon, authenticated;
grant select on table public.assist_requests to authenticated;
grant all on table public.assist_requests to service_role;

drop policy if exists assist_requests_select_own on public.assist_requests;
create policy assist_requests_select_own
on public.assist_requests
for select
to authenticated
using (user_id = auth.uid() or public.is_staff());

create or replace function public.save_assist_request(
  target_booking uuid,
  target_kind text,
  target_note text,
  target_lat numeric,
  target_lng numeric
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  saved uuid;
  owner uuid;
begin
  if auth.uid() is null then
    raise exception 'assist_auth_required' using errcode = '42501';
  end if;
  if target_kind not in ('accident', 'breakdown') then
    raise exception 'assist_kind_invalid' using errcode = '22023';
  end if;
  if target_booking is not null then
    select user_id into owner from public.bookings where id = target_booking;
    if owner is null or owner is distinct from auth.uid() then
      raise exception 'assist_forbidden' using errcode = '42501';
    end if;
  end if;
  if (target_lat is null) is distinct from (target_lng is null) then
    raise exception 'assist_location_invalid' using errcode = '22023';
  end if;

  insert into public.assist_requests (user_id, booking_id, kind, note, latitude, longitude)
  values (
    auth.uid(),
    target_booking,
    target_kind,
    nullif(btrim(coalesce(target_note, '')), ''),
    target_lat,
    target_lng
  )
  returning id into saved;
  return saved;
end;
$$;

revoke all on function public.save_assist_request(uuid, text, text, numeric, numeric) from public, anon;
grant execute on function public.save_assist_request(uuid, text, text, numeric, numeric) to authenticated, service_role;

create or replace function public.guard_booking_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.is_admin() then
    if new.id is distinct from old.id
       or new.user_id is distinct from old.user_id
       or new.car_id is distinct from old.car_id
       or new.created_at is distinct from old.created_at then
      raise exception 'booking_fields_locked' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.car_id is distinct from old.car_id
     or new.starts_at is distinct from old.starts_at
     or new.ends_at is distinct from old.ends_at
     or new.total_amount is distinct from old.total_amount
     or new.pnr is distinct from old.pnr
     or new.created_at is distinct from old.created_at
     or new.extra_full_coverage is distinct from old.extra_full_coverage
     or new.extra_driver is distinct from old.extra_driver
     or new.extra_baby_seat is distinct from old.extra_baby_seat
     or new.extra_snow_chains is distinct from old.extra_snow_chains
     or new.extra_mini_damage is distinct from old.extra_mini_damage
     or new.coupon_code is distinct from old.coupon_code
     or new.discount_amount is distinct from old.discount_amount
     or new.fulfillment is distinct from old.fulfillment
     or new.delivery_address is distinct from old.delivery_address
     or new.delivery_fee is distinct from old.delivery_fee then
    raise exception 'booking_fields_locked' using errcode = '42501';
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  if old.status = 'active' and new.status = 'completed' and old.ends_at <= now() then
    return new;
  end if;

  if old.status is distinct from 'active' or new.status is distinct from 'cancelled' then
    raise exception 'booking_status_locked' using errcode = '42501';
  end if;

  if old.starts_at <= now() then
    raise exception 'booking_already_started' using errcode = '42501';
  end if;

  return new;
end;
$$;

notify pgrst, 'reload schema';
