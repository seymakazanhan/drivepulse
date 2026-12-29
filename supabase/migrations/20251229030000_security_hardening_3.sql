-- Üçüncü sertleştirme: ödenmemiş kilit, belge yazması, oturum kimliği.

create or replace function public.expire_unpaid_bookings()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  update public.bookings
     set status = 'cancelled',
         payment_status = 'failed',
         updated_at = now()
   where status = 'active'
     and payment_status = 'pending'
     and created_at < now() - interval '20 minutes';
  get diagnostics changed = row_count;
  return changed;
end;
$$;

revoke all on function public.expire_unpaid_bookings() from public, anon, authenticated;
grant execute on function public.expire_unpaid_bookings() to service_role;

create or replace function public.booking_holds_car(p_status text, p_payment text, p_created timestamptz)
returns boolean
language sql
stable
as $$
  select p_status = 'active'
    and (
      p_payment = 'paid'
      or (p_payment = 'pending' and p_created > now() - interval '20 minutes')
    );
$$;

revoke all on function public.booking_holds_car(text, text, timestamptz) from public, anon;
grant execute on function public.booking_holds_car(text, text, timestamptz) to authenticated, service_role;

create or replace function public.car_busy_windows(target_car uuid)
returns table (starts_at timestamptz, ends_at timestamptz)
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  perform public.expire_unpaid_bookings();
  return query
  select b.starts_at, b.ends_at
  from public.bookings b
  where b.car_id = target_car
    and public.booking_holds_car(b.status, b.payment_status, b.created_at)
    and b.ends_at > now() - interval '36 hours'
  order by b.starts_at;
end;
$$;

create or replace function public.busy_car_ids(p_starts timestamptz, p_ends timestamptz)
returns table (car_id uuid)
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  perform public.expire_unpaid_bookings();
  return query
  select distinct b.car_id
  from public.bookings b
  where public.booking_holds_car(b.status, b.payment_status, b.created_at)
    and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(p_starts, p_ends, '[)');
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
  perform public.expire_unpaid_bookings();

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
  open_holds integer;
begin
  if auth.uid() is null then
    raise exception 'booking_auth_required' using errcode = '42501';
  end if;

  if coalesce(p_rental_terms_accepted, false) is not true then
    raise exception 'booking_rental_consent_required' using errcode = 'P0001';
  end if;

  perform public.expire_unpaid_bookings();

  select count(*)::int into open_holds
  from public.bookings
  where user_id = auth.uid()
    and status = 'active'
    and payment_status = 'pending';
  if open_holds > 0 then
    raise exception 'booking_payment_pending' using errcode = 'P0001';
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

revoke all on function public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text, boolean, uuid, boolean, boolean, text) from public, anon;
grant execute on function public.create_booking(uuid, timestamptz, timestamptz, boolean, boolean, boolean, text, text, boolean, uuid, boolean, boolean, text) to authenticated, service_role;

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
  paid text;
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
  select user_id, payment_status into owner, paid from public.bookings where id = target_booking;
  if owner is null or owner is distinct from auth.uid() then
    raise exception 'handover_forbidden' using errcode = '42501';
  end if;
  if paid is distinct from 'paid' then
    raise exception 'handover_unpaid' using errcode = '42501';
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

revoke insert, update, delete on table public.identity_documents from authenticated;
revoke insert, update, delete on table public.license_documents from authenticated;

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
  if current_user is distinct from 'service_role' and not public.is_staff() then
    raise exception 'notice_forbidden' using errcode = '42501';
  end if;

  perform public.expire_unpaid_bookings();

  for item in
    select id, user_id, pnr, starts_at, ends_at
    from public.bookings
    where status = 'active'
      and payment_status = 'paid'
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

create or replace function public.check_session_fresh()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  claims jsonb;
  uid uuid;
  issued_at timestamptz;
  invalid_before timestamptz;
  session_id uuid;
  session_ok boolean;
begin
  claims := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  if claims is null or claims ->> 'role' is distinct from 'authenticated' then
    return;
  end if;
  uid := nullif(claims ->> 'sub', '')::uuid;
  if uid is null then
    return;
  end if;
  issued_at := to_timestamp(coalesce((claims ->> 'iat')::double precision, 0));
  select u.sessions_invalid_before into invalid_before
  from auth.users u
  where u.id = uid;
  if invalid_before is not null and issued_at < invalid_before then
    raise exception 'session_revoked' using errcode = '42501';
  end if;

  session_id := nullif(claims ->> 'sid', '')::uuid;
  if session_id is not null then
    select exists (
      select 1
      from auth.refresh_tokens t
      where t.id = session_id
        and t.user_id = uid
        and t.revoked = false
        and t.expires_at > now()
    ) into session_ok;
    if not session_ok then
      raise exception 'session_revoked' using errcode = '42501';
    end if;
  end if;
end;
$$;

notify pgrst, 'reload schema';
