-- İkinci sertleştirme: filo RPC, bildirim, PII kolonları, oturum iptali, ehliyet onayı.

alter table auth.users
  add column if not exists sessions_invalid_before timestamptz;

create or replace function public.check_session_fresh()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  claims jsonb;
  uid uuid;
  issued_at timestamptz;
  invalid_before timestamptz;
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
end;
$$;

revoke all on function public.check_session_fresh() from public;
grant execute on function public.check_session_fresh() to anon, authenticated, authenticator, service_role;

create or replace function public.refresh_fleet_compliance()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  if current_user is distinct from 'service_role' and not public.is_staff() then
    raise exception 'fleet_forbidden' using errcode = '42501';
  end if;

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

revoke all on function public.refresh_fleet_compliance() from public, anon, authenticated;
grant execute on function public.refresh_fleet_compliance() to authenticated, service_role;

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

revoke all on function public.queue_notice(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.queue_notice(uuid, uuid, text, text, text) to service_role;

revoke execute on function public.pricing_percent(timestamptz, timestamptz) from public, anon;
grant execute on function public.pricing_percent(timestamptz, timestamptz) to authenticated, service_role;

revoke execute on function public.consume_otp_ticket(uuid, text) from public, anon, authenticated;
grant execute on function public.consume_otp_ticket(uuid, text) to service_role;

revoke insert on table public.app_error_logs from anon, authenticated;
drop policy if exists app_error_logs_insert on public.app_error_logs;

revoke select (kps_raw_response) on table public.profiles from authenticated;
revoke select (iyzico_token) on table public.bookings from authenticated;

revoke select on table public.payment_logs from authenticated;
grant select (id, booking_id, user_id, payment_id, status, amount, conversation_id, created_at)
  on table public.payment_logs to authenticated;

drop policy if exists profiles_admin_select on public.profiles;

create or replace function public.read_identity_document(target_user uuid, target_kind text)
returns table (kind text, mime_type text, image_base64 text)
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_role text;
  target_status text;
begin
  if auth.uid() is null then
    raise exception 'identity_auth_required' using errcode = '42501';
  end if;
  if target_kind not in ('license_front', 'license_back', 'id_photo') then
    raise exception 'identity_kind_invalid' using errcode = '22023';
  end if;

  if target_user <> auth.uid() then
    select role into actor_role from public.profiles where id = auth.uid();
    if actor_role is null or actor_role not in ('staff', 'admin', 'super_admin') then
      raise exception 'identity_forbidden' using errcode = '42501';
    end if;
    if actor_role = 'staff' then
      select license_status into target_status from public.profiles where id = target_user;
      if target_status is null or target_status not in ('pending', 'expired') then
        raise exception 'identity_forbidden' using errcode = '42501';
      end if;
    end if;
  end if;

  return query
  select d.kind, d.mime_type, d.image_base64
  from public.identity_documents d
  where d.user_id = target_user
    and d.kind = target_kind;
end;
$$;

create or replace function public.guard_profile_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_is_admin boolean := public.is_admin();
  identity_changed boolean := false;
  has_photo boolean := false;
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

  if current_setting('drivepulse.kps_sync', true) = '1' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    new.kps_verification_status := old.kps_verification_status;
    new.kps_verified_at := old.kps_verified_at;
    new.kps_reference_id := old.kps_reference_id;
    new.kps_raw_response := old.kps_raw_response;
    new.kps_fail_count := old.kps_fail_count;
    new.kps_locked_until := old.kps_locked_until;
    identity_changed :=
      new.tc_kimlik_no is distinct from old.tc_kimlik_no
      or new.license_serial is distinct from old.license_serial
      or new.license_expires_on is distinct from old.license_expires_on;
  else
    new.kps_verification_status := 'PENDING';
    new.kps_verified_at := null;
    new.kps_reference_id := null;
    new.kps_raw_response := null;
    new.kps_fail_count := 0;
    new.kps_locked_until := null;
  end if;

  if identity_changed then
    new.kps_verification_status := 'PENDING';
    new.kps_verified_at := null;
    new.kps_reference_id := null;
    new.kps_raw_response := null;
  end if;

  if current_setting('drivepulse.license_document_sync', true) = '1' then
    return new;
  end if;

  if actor_is_admin then
    if tg_op = 'UPDATE'
       and new.license_status = 'valid'
       and old.license_status is distinct from 'valid' then
      select exists (
        select 1 from public.identity_documents d
        where d.user_id = new.id and d.kind = 'license_front'
      ) or exists (
        select 1 from public.license_documents d
        where d.user_id = new.id
      ) into has_photo;
      if not has_photo then
        raise exception 'license_photo_required' using errcode = '42501';
      end if;
      if new.kps_verification_status is distinct from 'VERIFIED' then
        raise exception 'license_kps_required' using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    new.license_document_updated_at := old.license_document_updated_at;
  else
    new.license_document_updated_at := null;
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
     and new.license_expires_on is not distinct from old.license_expires_on
     and new.tc_kimlik_no is not distinct from old.tc_kimlik_no
     and new.license_document_updated_at is not distinct from old.license_document_updated_at then
    new.license_status := 'valid';
    return new;
  end if;

  new.license_status := 'pending';
  return new;
end;
$$;

notify pgrst, 'reload schema';
