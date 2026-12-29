-- iyzico Checkout Form: tutar veritabanından okunur. Kart kolonu yoktur.

alter table public.bookings
  add column if not exists payment_status text not null default 'paid',
  add column if not exists iyzico_token text;

alter table public.bookings drop constraint if exists bookings_payment_status_check;
alter table public.bookings
  add constraint bookings_payment_status_check
  check (payment_status in ('pending', 'paid', 'failed'));

create unique index if not exists bookings_iyzico_token_uidx
  on public.bookings (iyzico_token)
  where iyzico_token is not null;

create table if not exists public.payment_logs (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null,
  payment_id text,
  status text not null,
  amount numeric(12, 2) not null,
  conversation_id text,
  created_at timestamptz not null default now(),
  constraint payment_logs_status_check check (status in ('success', 'failure')),
  constraint payment_logs_token_len check (char_length(token) between 8 and 200),
  constraint payment_logs_amount_check check (amount >= 0)
);

create index if not exists payment_logs_booking_idx on public.payment_logs (booking_id, created_at desc);

alter table public.payment_logs enable row level security;
revoke all on table public.payment_logs from public, anon, authenticated;
grant select on table public.payment_logs to authenticated;
grant all on table public.payment_logs to service_role;

drop policy if exists payment_logs_select_own on public.payment_logs;
create policy payment_logs_select_own
on public.payment_logs
for select
to authenticated
using (user_id = auth.uid() or public.is_staff());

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
  if auth.uid() is null then
    return new;
  end if;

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

create or replace function public.queue_booking_confirmed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.payment_status is distinct from 'paid' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.payment_status is not distinct from 'paid' then
    return new;
  end if;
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
after insert or update of payment_status on public.bookings
for each row
execute function public.queue_booking_confirmed();

notify pgrst, 'reload schema';
