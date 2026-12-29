-- Yönetici rolü, ehliyet onayı, destek yanıtı ve sunucu tarafı rezervasyon bütünlüğü.

alter table public.profiles
  add column if not exists role text not null default 'user';

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('user', 'admin'));

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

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
     and new.license_expires_on is not distinct from old.license_expires_on then
    new.license_status := 'valid';
    return new;
  end if;

  new.license_status := 'pending';
  return new;
end;
$$;

revoke all on function public.guard_profile_write() from public, anon;
grant execute on function public.guard_profile_write() to authenticated, service_role;

drop trigger if exists profiles_guard_write on public.profiles;
create trigger profiles_guard_write
before insert or update on public.profiles
for each row execute function public.guard_profile_write();

grant insert, update, delete on table public.cars to authenticated;

drop policy if exists cars_admin_insert on public.cars;
create policy cars_admin_insert
on public.cars
for insert
to authenticated
with check (public.is_admin());

drop policy if exists cars_admin_update on public.cars;
create policy cars_admin_update
on public.cars
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists cars_admin_delete on public.cars;
create policy cars_admin_delete
on public.cars
for delete
to authenticated
using (public.is_admin());

drop policy if exists profiles_admin_select on public.profiles;
create policy profiles_admin_select
on public.profiles
for select
to authenticated
using (public.is_admin());

drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_admin_update
on public.profiles
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists bookings_admin_select on public.bookings;
create policy bookings_admin_select
on public.bookings
for select
to authenticated
using (public.is_admin());

drop policy if exists bookings_admin_update on public.bookings;
create policy bookings_admin_update
on public.bookings
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

alter table public.support_requests
  add column if not exists status text not null default 'open',
  add column if not exists admin_reply text,
  add column if not exists updated_at timestamptz not null default now();

alter table public.support_requests drop constraint if exists support_requests_status_check;
alter table public.support_requests
  add constraint support_requests_status_check check (status in ('open', 'in_progress', 'resolved'));

alter table public.support_requests drop constraint if exists support_requests_reply_len;
alter table public.support_requests
  add constraint support_requests_reply_len
  check (admin_reply is null or char_length(admin_reply) between 1 and 2000);

drop trigger if exists support_requests_set_updated_at on public.support_requests;
create trigger support_requests_set_updated_at
before update on public.support_requests
for each row execute function public.set_updated_at();

grant update on table public.support_requests to authenticated;

drop policy if exists support_requests_admin_select on public.support_requests;
create policy support_requests_admin_select
on public.support_requests
for select
to authenticated
using (public.is_admin());

drop policy if exists support_requests_admin_update on public.support_requests;
create policy support_requests_admin_update
on public.support_requests
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

alter table public.bookings
  add column if not exists extra_full_coverage boolean not null default false,
  add column if not exists extra_driver boolean not null default false,
  add column if not exists extra_baby_seat boolean not null default false;

create or replace function public.rental_total(
  daily_price numeric,
  starts_at timestamptz,
  ends_at timestamptz,
  full_coverage boolean,
  extra_driver boolean,
  baby_seat boolean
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
  return (rental_kurus - discount_kurus + insurance_kurus + extras_kurus) / 100.0;
end;
$$;

create or replace function public.next_booking_pnr()
returns text
language plpgsql
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  token text := '';
  idx integer;
begin
  for idx in 1..6 loop
    token := token || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return 'DP-' || token;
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
  new.total_amount := public.rental_total(
    car_price,
    new.starts_at,
    new.ends_at,
    new.extra_full_coverage,
    new.extra_driver,
    new.extra_baby_seat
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

drop trigger if exists bookings_guard_insert on public.bookings;
create trigger bookings_guard_insert
before insert on public.bookings
for each row execute function public.guard_booking_insert();

create or replace function public.create_booking(
  p_car_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_full_coverage boolean default false,
  p_extra_driver boolean default false,
  p_baby_seat boolean default false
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
    extra_full_coverage, extra_driver, extra_baby_seat
  ) values (
    auth.uid(), p_car_id, p_starts_at, p_ends_at, 0, 'active',
    coalesce(p_full_coverage, false), coalesce(p_extra_driver, false), coalesce(p_baby_seat, false)
  )
  returning bookings.id, bookings.pnr, bookings.total_amount
  into new_id, new_pnr, new_total;

  return query select new_id, new_pnr, new_total;
end;
$$;

revoke all on function public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean) from public, anon;
grant execute on function public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean) to authenticated, service_role;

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
     or new.extra_baby_seat is distinct from old.extra_baby_seat then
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

revoke all on function public.guard_booking_update() from public, anon;
grant execute on function public.guard_booking_update() to authenticated, service_role;

create or replace function public.sync_own_booking_status()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  if auth.uid() is null then
    return 0;
  end if;
  update public.bookings
     set status = 'completed'
   where user_id = auth.uid()
     and status = 'active'
     and ends_at <= now();
  get diagnostics changed = row_count;
  return changed;
end;
$$;

revoke all on function public.sync_own_booking_status() from public, anon;
grant execute on function public.sync_own_booking_status() to authenticated, service_role;

-- İlk yönetici service_role veya postgres ile atanır:
-- update public.profiles set role = 'admin' where id = '<kullanici-uuid>';

notify pgrst, 'reload schema';
