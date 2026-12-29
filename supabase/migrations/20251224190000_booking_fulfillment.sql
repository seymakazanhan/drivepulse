-- Gel-al veya adrese teslim. Tutar sunucuda hesaplanır.

alter table public.bookings
  add column if not exists fulfillment text not null default 'pickup',
  add column if not exists delivery_address text,
  add column if not exists delivery_fee numeric(12, 2) not null default 0;

alter table public.bookings drop constraint if exists bookings_fulfillment_check;
alter table public.bookings
  add constraint bookings_fulfillment_check
  check (fulfillment in ('pickup', 'delivery'));

alter table public.bookings drop constraint if exists bookings_delivery_shape;
alter table public.bookings
  add constraint bookings_delivery_shape
  check (
    (fulfillment = 'pickup' and delivery_address is null and delivery_fee = 0)
    or (
      fulfillment = 'delivery'
      and delivery_address is not null
      and char_length(delivery_address) between 10 and 180
      and delivery_fee = 450
    )
  );

drop function if exists public.rental_total(numeric, timestamptz, timestamptz, boolean, boolean, boolean);

create or replace function public.rental_total(
  daily_price numeric,
  starts_at timestamptz,
  ends_at timestamptz,
  full_coverage boolean,
  extra_driver boolean,
  baby_seat boolean,
  delivery boolean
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
  if delivery then
    extras_kurus := extras_kurus + 45000;
  end if;
  return (rental_kurus - discount_kurus + insurance_kurus + extras_kurus) / 100.0;
end;
$$;

create or replace function public.guard_booking_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  car_price numeric;
  license text;
  expires date;
  attempt integer := 0;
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

  select daily_price into car_price from public.cars where id = new.car_id;
  if car_price is null then
    raise exception 'booking_car_missing' using errcode = '23503';
  end if;

  new.status := 'active';
  new.extra_full_coverage := coalesce(new.extra_full_coverage, false);
  new.extra_driver := coalesce(new.extra_driver, false);
  new.extra_baby_seat := coalesce(new.extra_baby_seat, false);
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

  new.total_amount := public.rental_total(
    car_price,
    new.starts_at,
    new.ends_at,
    new.extra_full_coverage,
    new.extra_driver,
    new.extra_baby_seat,
    new.fulfillment = 'delivery'
  );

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

drop function if exists public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean);

create or replace function public.create_booking(
  p_car_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_full_coverage boolean default false,
  p_extra_driver boolean default false,
  p_baby_seat boolean default false,
  p_fulfillment text default 'pickup',
  p_delivery_address text default null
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

  return query select new_id, new_pnr, new_total;
end;
$$;

revoke all on function public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text) from public, anon;
grant execute on function public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text) to authenticated, service_role;

notify pgrst, 'reload schema';
