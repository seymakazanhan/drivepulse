-- Ödeme, PII ve rezervasyon yazması RLS ile kilitlenir. Kapı atlanırsa da sınır durur.

alter table public.bookings
  alter column payment_status set default 'pending';

revoke insert on table public.bookings from authenticated;
drop policy if exists bookings_insert_own on public.bookings;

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
  car_hold text;
  license text;
  expires date;
  attempt integer := 0;
  rental_only numeric;
  full_total numeric;
begin
  if current_setting('drivepulse.booking_create', true) is distinct from '1' then
    if current_user in ('postgres', 'supabase_admin') and auth.uid() is null then
      new.payment_status := coalesce(new.payment_status, 'pending');
      return new;
    end if;
    raise exception 'booking_insert_locked' using errcode = '42501';
  end if;

  if auth.uid() is null then
    raise exception 'booking_auth_required' using errcode = '42501';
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

  select daily_price, listing_status, owner_id,
         public.compliance_hold_reason(inspection_due_on, traffic_insurance_due_on, kasko_due_on, service_due_on, current_date)
    into car_price, car_status, car_owner, car_hold
  from public.cars
  where id = new.car_id;

  if car_price is null or car_status is distinct from 'approved' then
    raise exception 'booking_car_missing' using errcode = '23503';
  end if;

  if car_hold is not null then
    raise exception 'booking_car_hold' using errcode = 'P0001';
  end if;

  if car_owner is not null and car_owner = auth.uid() then
    raise exception 'booking_own_car' using errcode = '42501';
  end if;

  new.status := 'active';
  new.payment_status := 'pending';
  new.iyzico_token := null;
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

  perform set_config('drivepulse.booking_create', '1', true);

  insert into public.bookings (
    user_id, car_id, starts_at, ends_at, total_amount, status, payment_status,
    extra_full_coverage, extra_driver, extra_baby_seat, extra_snow_chains, extra_mini_damage,
    fulfillment, delivery_address, coupon_code
  ) values (
    auth.uid(), p_car_id, p_starts_at, p_ends_at, 0, 'active', 'pending',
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

create or replace function public.guard_booking_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_setting('drivepulse.payment_apply', true) = '1' then
    return new;
  end if;

  if public.is_admin() then
    if new.id is distinct from old.id
       or new.user_id is distinct from old.user_id
       or new.car_id is distinct from old.car_id
       or new.created_at is distinct from old.created_at
       or new.payment_status is distinct from old.payment_status
       or new.iyzico_token is distinct from old.iyzico_token
       or new.total_amount is distinct from old.total_amount then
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
     or new.delivery_fee is distinct from old.delivery_fee
     or new.payment_status is distinct from old.payment_status
     or new.iyzico_token is distinct from old.iyzico_token then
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

revoke execute on function public.coupon_discount(text, numeric) from public, anon;
revoke execute on function public.preview_coupon(text, numeric) from public, anon;
revoke execute on function public.busy_car_ids(timestamptz, timestamptz) from public, anon;
grant execute on function public.coupon_discount(text, numeric) to authenticated, service_role;
grant execute on function public.preview_coupon(text, numeric) to authenticated, service_role;
grant execute on function public.busy_car_ids(timestamptz, timestamptz) to authenticated, service_role;

revoke select (image_base64) on table public.handover_photos from authenticated;

create or replace function public.read_handover_photos(target_booking uuid)
returns table (id uuid, report_id uuid, captured_at timestamptz, created_at timestamptz, image_base64 text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'handover_auth_required' using errcode = '42501';
  end if;

  return query
  select p.id, p.report_id, p.captured_at, p.created_at, p.image_base64
  from public.handover_photos p
  join public.handover_reports r on r.id = p.report_id
  where r.booking_id = target_booking
    and (r.user_id = auth.uid() or public.is_staff());
end;
$$;

revoke all on function public.read_handover_photos(uuid) from public, anon;
grant execute on function public.read_handover_photos(uuid) to authenticated, service_role;

revoke select (tc_kimlik_no) on table public.profiles from authenticated;

create or replace function public.read_own_identity_fields()
returns table (tc_kimlik_no text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'profile_auth_required' using errcode = '42501';
  end if;
  return query
  select p.tc_kimlik_no
  from public.profiles p
  where p.id = auth.uid();
end;
$$;

revoke all on function public.read_own_identity_fields() from public, anon;
grant execute on function public.read_own_identity_fields() to authenticated, service_role;

create or replace function public.read_kps_profile(target_user uuid)
returns table (
  id uuid,
  role text,
  tc_kimlik_no text,
  license_serial text,
  kps_fail_count integer,
  kps_locked_until timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'kps_auth_required' using errcode = '42501';
  end if;
  if target_user <> auth.uid() and not public.is_super_admin() then
    raise exception 'kps_forbidden' using errcode = '42501';
  end if;
  return query
  select p.id, p.role, p.tc_kimlik_no, p.license_serial, p.kps_fail_count, p.kps_locked_until
  from public.profiles p
  where p.id = target_user;
end;
$$;

revoke all on function public.read_kps_profile(uuid) from public, anon;
grant execute on function public.read_kps_profile(uuid) to authenticated, service_role;

create or replace function public.admin_profile_directory()
returns table (
  id uuid,
  full_name text,
  phone text,
  license_status text,
  license_serial text,
  license_expires_on date,
  masked_tc text,
  kps_verification_status text,
  role text,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'admin_forbidden' using errcode = '42501';
  end if;
  return query
  select
    p.id,
    p.full_name,
    p.phone,
    p.license_status,
    p.license_serial,
    p.license_expires_on,
    case
      when p.tc_kimlik_no is null then null
      else left(p.tc_kimlik_no, 3) || '******' || right(p.tc_kimlik_no, 2)
    end,
    p.kps_verification_status,
    p.role,
    p.updated_at
  from public.profiles p
  order by p.updated_at desc;
end;
$$;

revoke all on function public.admin_profile_directory() from public, anon;
grant execute on function public.admin_profile_directory() to authenticated, service_role;

notify pgrst, 'reload schema';
