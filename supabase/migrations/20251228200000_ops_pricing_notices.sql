-- Bakım ve sigorta takibi, ceza eşlemesi, dinamik fiyat, hata kaydı ve bildirim taslakları.

alter table public.cars
  add column if not exists inspection_due_on date,
  add column if not exists traffic_insurance_due_on date,
  add column if not exists kasko_due_on date,
  add column if not exists service_due_on date,
  add column if not exists compliance_hold text;

alter table public.cars drop constraint if exists cars_compliance_hold_check;
alter table public.cars
  add constraint cars_compliance_hold_check
  check (compliance_hold is null or compliance_hold in ('inspection', 'traffic_insurance', 'kasko', 'service'));

create or replace function public.compliance_hold_reason(
  inspection date,
  traffic date,
  kasko date,
  service date,
  on_date date
)
returns text
language sql
immutable
as $$
  select case
    when inspection is not null and inspection < on_date + 3 then 'inspection'
    when traffic is not null and traffic < on_date + 3 then 'traffic_insurance'
    when kasko is not null and kasko < on_date + 3 then 'kasko'
    when service is not null and service < on_date + 3 then 'service'
    else null
  end;
$$;

create or replace function public.stamp_car_compliance()
returns trigger
language plpgsql
as $$
begin
  new.compliance_hold := public.compliance_hold_reason(
    new.inspection_due_on,
    new.traffic_insurance_due_on,
    new.kasko_due_on,
    new.service_due_on,
    current_date
  );
  return new;
end;
$$;

drop trigger if exists cars_compliance_stamp on public.cars;
create trigger cars_compliance_stamp
before insert or update of inspection_due_on, traffic_insurance_due_on, kasko_due_on, service_due_on
on public.cars
for each row
execute function public.stamp_car_compliance();

create or replace function public.refresh_fleet_compliance()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  update public.cars
  set compliance_hold = public.compliance_hold_reason(
    inspection_due_on,
    traffic_insurance_due_on,
    kasko_due_on,
    service_due_on,
    current_date
  )
  where compliance_hold is distinct from public.compliance_hold_reason(
    inspection_due_on,
    traffic_insurance_due_on,
    kasko_due_on,
    service_due_on,
    current_date
  );
  get diagnostics changed = row_count;
  return changed;
end;
$$;

revoke all on function public.refresh_fleet_compliance() from public;
grant execute on function public.refresh_fleet_compliance() to anon, authenticated, service_role;

update public.cars
set
  inspection_due_on = coalesce(inspection_due_on, date '2027-06-15'),
  traffic_insurance_due_on = coalesce(traffic_insurance_due_on, date '2027-06-15'),
  kasko_due_on = coalesce(kasko_due_on, date '2027-06-15'),
  service_due_on = coalesce(service_due_on, date '2027-06-15');

select public.refresh_fleet_compliance();

create table if not exists public.fleet_charges (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references public.cars (id) on delete cascade,
  kind text not null,
  occurred_at timestamptz not null,
  amount numeric(12, 2) not null,
  note text,
  booking_id uuid references public.bookings (id) on delete set null,
  matched_user_id uuid,
  created_at timestamptz not null default now(),
  constraint fleet_charges_kind_check check (kind in ('fine', 'toll')),
  constraint fleet_charges_amount_check check (amount > 0),
  constraint fleet_charges_note_check check (note is null or char_length(note) between 1 and 180)
);

alter table public.fleet_charges enable row level security;
revoke all on table public.fleet_charges from public, anon, authenticated;
grant select, insert, update on table public.fleet_charges to authenticated;
grant all on table public.fleet_charges to service_role;

drop policy if exists fleet_charges_staff_select on public.fleet_charges;
create policy fleet_charges_staff_select
on public.fleet_charges
for select
to authenticated
using (public.is_staff());

drop policy if exists fleet_charges_admin_write on public.fleet_charges;
create policy fleet_charges_admin_write
on public.fleet_charges
for insert
to authenticated
with check (public.is_super_admin());

drop policy if exists fleet_charges_admin_update on public.fleet_charges;
create policy fleet_charges_admin_update
on public.fleet_charges
for update
to authenticated
using (public.is_super_admin())
with check (public.is_super_admin());

create or replace function public.match_fleet_charge(target_car uuid, target_at timestamptz)
returns table (booking_id uuid, user_id uuid, pnr text, full_name text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'charge_forbidden' using errcode = '42501';
  end if;
  return query
  select b.id, b.user_id, b.pnr, p.full_name
  from public.bookings b
  left join public.profiles p on p.id = b.user_id
  where b.car_id = target_car
    and b.status in ('active', 'completed')
    and target_at >= b.starts_at
    and target_at < b.ends_at
  order by b.starts_at desc
  limit 1;
end;
$$;

revoke all on function public.match_fleet_charge(uuid, timestamptz) from public, anon;
grant execute on function public.match_fleet_charge(uuid, timestamptz) to authenticated, service_role;

create table if not exists public.pricing_rules (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  kind text not null,
  percent integer not null,
  starts_on date,
  ends_on date,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  constraint pricing_rules_kind_check check (kind in ('weekend', 'holiday', 'range')),
  constraint pricing_rules_percent_check check (percent between -40 and 80),
  constraint pricing_rules_label_check check (char_length(label) between 2 and 60),
  constraint pricing_rules_window_check check (
    kind = 'weekend'
    or (starts_on is not null and ends_on is not null and ends_on >= starts_on)
  )
);

insert into public.pricing_rules (label, kind, percent, starts_on, ends_on, active)
select * from (values
  ('Hafta sonu', 'weekend', 15, null::date, null::date, false),
  ('Yılbaşı', 'holiday', 20, date '2026-12-31', date '2027-01-01', false)
) as seed(label, kind, percent, starts_on, ends_on, active)
where not exists (select 1 from public.pricing_rules);

alter table public.pricing_rules enable row level security;
revoke all on table public.pricing_rules from public, anon, authenticated;
grant select on table public.pricing_rules to anon, authenticated;
grant insert, update, delete on table public.pricing_rules to authenticated;
grant all on table public.pricing_rules to service_role;

drop policy if exists pricing_rules_read on public.pricing_rules;
create policy pricing_rules_read
on public.pricing_rules
for select
to anon, authenticated
using (active or public.is_super_admin());

drop policy if exists pricing_rules_admin_write on public.pricing_rules;
create policy pricing_rules_admin_write
on public.pricing_rules
for all
to authenticated
using (public.is_super_admin())
with check (public.is_super_admin());

create or replace function public.pricing_percent(starts_at timestamptz, ends_at timestamptz)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  day date;
  last_day date;
  total integer := 0;
  rule public.pricing_rules%rowtype;
  hit boolean;
begin
  day := (starts_at at time zone 'Europe/Istanbul')::date;
  last_day := ((ends_at - interval '1 second') at time zone 'Europe/Istanbul')::date;
  if last_day < day then
    last_day := day;
  end if;

  for rule in select * from public.pricing_rules where active
  loop
    hit := false;
    if rule.kind = 'weekend' then
      hit := exists (
        select 1
        from generate_series(day, last_day, interval '1 day') as span(value)
        where extract(isodow from span.value::date) in (6, 7)
      );
    else
      hit := day <= rule.ends_on and last_day >= rule.starts_on;
    end if;
    if hit then
      total := total + rule.percent;
    end if;
  end loop;

  if total < -40 then
    total := -40;
  elsif total > 80 then
    total := 80;
  end if;
  return total;
end;
$$;

revoke all on function public.pricing_percent(timestamptz, timestamptz) from public;
grant execute on function public.pricing_percent(timestamptz, timestamptz) to anon, authenticated, service_role;

create or replace function public.rental_total(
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
stable
as $$
declare
  minutes integer;
  billable_days integer;
  daily_kurus integer;
  rental_kurus integer;
  discount_kurus integer;
  insurance_kurus integer;
  extras_kurus integer := 0;
  adjusted numeric;
begin
  minutes := round(extract(epoch from (ends_at - starts_at)) / 60.0);
  if minutes <= 0 then
    raise exception 'booking_window_invalid' using errcode = '22023';
  end if;
  adjusted := round(daily_price * (100 + public.pricing_percent(starts_at, ends_at)) / 100.0, 2);
  billable_days := ceil(minutes / 1440.0);
  daily_kurus := round(adjusted * 100);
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

create table if not exists public.app_error_logs (
  id uuid primary key default gen_random_uuid(),
  message text not null,
  stack text,
  route text,
  created_at timestamptz not null default now(),
  constraint app_error_logs_message_check check (char_length(message) between 1 and 500),
  constraint app_error_logs_stack_check check (stack is null or char_length(stack) <= 2000),
  constraint app_error_logs_route_check check (route is null or char_length(route) <= 120)
);

alter table public.app_error_logs enable row level security;
revoke all on table public.app_error_logs from public, anon, authenticated;
grant insert on table public.app_error_logs to anon, authenticated;
grant select on table public.app_error_logs to authenticated;
grant all on table public.app_error_logs to service_role;

drop policy if exists app_error_logs_insert on public.app_error_logs;
create policy app_error_logs_insert
on public.app_error_logs
for insert
to anon, authenticated
with check (true);

drop policy if exists app_error_logs_admin_select on public.app_error_logs;
create policy app_error_logs_admin_select
on public.app_error_logs
for select
to authenticated
using (public.is_super_admin());

create table if not exists public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  booking_id uuid references public.bookings (id) on delete cascade,
  kind text not null,
  channel text not null,
  title text not null,
  body text not null,
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  constraint notification_outbox_kind_check check (kind in ('booking_confirmed', 'pickup_reminder', 'return_due')),
  constraint notification_outbox_channel_check check (channel in ('email', 'push')),
  constraint notification_outbox_status_check check (status in ('draft', 'queued')),
  constraint notification_outbox_once unique (booking_id, kind, channel)
);

alter table public.notification_outbox enable row level security;
revoke all on table public.notification_outbox from public, anon, authenticated;
grant select on table public.notification_outbox to authenticated;
grant all on table public.notification_outbox to service_role;

drop policy if exists notification_outbox_own_or_staff on public.notification_outbox;
create policy notification_outbox_own_or_staff
on public.notification_outbox
for select
to authenticated
using (user_id = auth.uid() or public.is_staff());

create or replace function public.queue_notice(
  target_user uuid,
  target_booking uuid,
  target_kind text,
  target_title text,
  target_body text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notification_outbox (user_id, booking_id, kind, channel, title, body, status)
  values
    (target_user, target_booking, target_kind, 'email', target_title, target_body, 'draft'),
    (target_user, target_booking, target_kind, 'push', target_title, target_body, 'draft')
  on conflict (booking_id, kind, channel) do nothing;
end;
$$;

create or replace function public.queue_booking_confirmed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.queue_notice(
    new.user_id,
    new.id,
    'booking_confirmed',
    'Rezervasyonun onaylandı',
    'Rezervasyon kodun ' || coalesce(new.pnr, '') || '. Alış saatinden önce uygulamayı aç.'
  );
  return new;
end;
$$;

drop trigger if exists bookings_notice_confirmed on public.bookings;
create trigger bookings_notice_confirmed
after insert on public.bookings
for each row
execute function public.queue_booking_confirmed();

create or replace function public.queue_due_notices()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  item record;
  queued integer := 0;
begin
  for item in
    select id, user_id, pnr, starts_at, ends_at
    from public.bookings
    where status = 'active'
  loop
    if item.starts_at > now() and item.starts_at <= now() + interval '24 hours' then
      perform public.queue_notice(
        item.user_id,
        item.id,
        'pickup_reminder',
        'Teslim saatin yaklaşıyor',
        'Rezervasyon ' || coalesce(item.pnr, '') || ' için alış saati 24 saat içinde.'
      );
      queued := queued + 1;
    end if;
    if item.ends_at > now() and item.ends_at <= now() + interval '6 hours' then
      perform public.queue_notice(
        item.user_id,
        item.id,
        'return_due',
        'İade süresi yaklaşıyor',
        'Rezervasyon ' || coalesce(item.pnr, '') || ' için iade saati 6 saat içinde.'
      );
      queued := queued + 1;
    end if;
  end loop;
  return queued;
end;
$$;

revoke all on function public.queue_due_notices() from public, anon;
grant execute on function public.queue_due_notices() to authenticated, service_role;

notify pgrst, 'reload schema';
