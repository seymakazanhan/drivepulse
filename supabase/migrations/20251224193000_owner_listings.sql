-- Araç sahibi ilanı: sahip kaydı, onay durumu ve satır kilidi.

alter table public.cars
  add column if not exists owner_id uuid references public.profiles (id) on delete set null,
  add column if not exists listing_status text not null default 'approved',
  add column if not exists listing_note text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.cars drop constraint if exists cars_listing_status_check;
alter table public.cars
  add constraint cars_listing_status_check
  check (listing_status in ('pending', 'approved', 'rejected', 'paused'));

alter table public.cars drop constraint if exists cars_listing_note_len;
alter table public.cars
  add constraint cars_listing_note_len
  check (listing_note is null or char_length(listing_note) between 1 and 280);

alter table public.cars drop constraint if exists cars_image_urls_present;
alter table public.cars
  add constraint cars_image_urls_present
  check (cardinality(image_urls) between 1 and 3);

create index if not exists cars_owner_idx on public.cars (owner_id);
create index if not exists cars_listing_status_idx on public.cars (listing_status);

drop trigger if exists cars_set_updated_at on public.cars;
create trigger cars_set_updated_at
before update on public.cars
for each row execute function public.set_updated_at();

create or replace function public.car_images_valid(urls text[])
returns boolean
language plpgsql
immutable
as $$
declare
  item text;
begin
  if urls is null or cardinality(urls) < 1 or cardinality(urls) > 3 then
    return false;
  end if;
  foreach item in array urls loop
    if item is null or btrim(item) = '' then
      return false;
    end if;
    if item !~ '^https://' and item !~ '^data:image/jpeg;base64,' then
      return false;
    end if;
    if char_length(item) > 2100000 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

alter table public.cars drop constraint if exists cars_image_urls_format;
alter table public.cars
  add constraint cars_image_urls_format check (public.car_images_valid(image_urls));

create or replace function public.car_listing_content_same(old_row public.cars, new_row public.cars)
returns boolean
language sql
immutable
as $$
  select
    new_row.brand is not distinct from old_row.brand
    and new_row.model is not distinct from old_row.model
    and new_row.year is not distinct from old_row.year
    and new_row.category is not distinct from old_row.category
    and new_row.daily_price is not distinct from old_row.daily_price
    and new_row.fuel_type is not distinct from old_row.fuel_type
    and new_row.transmission is not distinct from old_row.transmission
    and new_row.recommended_tire_pressure_psi is not distinct from old_row.recommended_tire_pressure_psi
    and new_row.engine_type is not distinct from old_row.engine_type
    and new_row.image_urls is not distinct from old_row.image_urls
    and new_row.power_hp is not distinct from old_row.power_hp
    and new_row.fuel_consumption_l_per_100km is not distinct from old_row.fuel_consumption_l_per_100km
    and new_row.electric_range_km is not distinct from old_row.electric_range_km
    and new_row.seats is not distinct from old_row.seats
    and new_row.trunk_liters is not distinct from old_row.trunk_liters
    and new_row.owner_id is not distinct from old_row.owner_id;
$$;

create or replace function public.guard_car_write()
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

  if actor_is_admin then
    if tg_op = 'INSERT' and new.owner_id is null then
      new.listing_status := 'approved';
      new.listing_note := null;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.owner_id := auth.uid();
    new.listing_status := 'pending';
    new.listing_note := null;
    return new;
  end if;

  if old.owner_id is distinct from auth.uid() then
    raise exception 'car_owner_locked' using errcode = '42501';
  end if;

  new.owner_id := old.owner_id;
  new.created_at := old.created_at;
  new.listing_note := old.listing_note;

  if new.listing_status = 'paused'
     and old.listing_status in ('approved', 'pending', 'paused')
     and public.car_listing_content_same(old, new) then
    new.listing_status := 'paused';
    return new;
  end if;

  new.listing_status := 'pending';
  new.listing_note := null;
  return new;
end;
$$;

revoke all on function public.guard_car_write() from public, anon;
grant execute on function public.guard_car_write() to authenticated, service_role;

drop trigger if exists cars_guard_write on public.cars;
create trigger cars_guard_write
before insert or update on public.cars
for each row execute function public.guard_car_write();

drop policy if exists cars_public_read on public.cars;
drop policy if exists cars_visible_read on public.cars;
drop policy if exists cars_approved_read on public.cars;
drop policy if exists cars_owner_select on public.cars;
drop policy if exists cars_admin_select on public.cars;
drop policy if exists cars_renter_select on public.cars;

create policy cars_approved_read
on public.cars
for select
to anon, authenticated
using (listing_status = 'approved');

create policy cars_owner_select
on public.cars
for select
to authenticated
using (owner_id = auth.uid());

create policy cars_admin_select
on public.cars
for select
to authenticated
using (public.is_admin());

create policy cars_renter_select
on public.cars
for select
to authenticated
using (
  exists (
    select 1
    from public.bookings b
    where b.car_id = cars.id
      and b.user_id = auth.uid()
  )
);

drop policy if exists cars_admin_insert on public.cars;
create policy cars_admin_insert
on public.cars
for insert
to authenticated
with check (public.is_admin());

drop policy if exists cars_owner_insert on public.cars;
create policy cars_owner_insert
on public.cars
for insert
to authenticated
with check (owner_id = auth.uid() and listing_status = 'pending');

drop policy if exists cars_admin_update on public.cars;
create policy cars_admin_update
on public.cars
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists cars_owner_update on public.cars;
create policy cars_owner_update
on public.cars
for update
to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists cars_admin_delete on public.cars;
create policy cars_admin_delete
on public.cars
for delete
to authenticated
using (public.is_admin());

drop policy if exists cars_owner_delete on public.cars;
create policy cars_owner_delete
on public.cars
for delete
to authenticated
using (owner_id = auth.uid());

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

notify pgrst, 'reload schema';
