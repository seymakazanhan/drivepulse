-- KPS / NVİ ehliyet doğrulama alanları.
-- Kullanıcı durumu kendi yazamaz; sonuç yalnız sunucu fonksiyonundan gelir.

alter table public.profiles
  add column if not exists tc_kimlik_no text,
  add column if not exists kps_verification_status text not null default 'PENDING',
  add column if not exists kps_verified_at timestamptz,
  add column if not exists kps_reference_id text,
  add column if not exists kps_raw_response jsonb,
  add column if not exists kps_fail_count integer not null default 0,
  add column if not exists kps_locked_until timestamptz;

alter table public.profiles drop constraint if exists profiles_tc_kimlik_shape;
alter table public.profiles
  add constraint profiles_tc_kimlik_shape
  check (tc_kimlik_no is null or tc_kimlik_no ~ '^[1-9][0-9]{10}$');

alter table public.profiles drop constraint if exists profiles_kps_status_check;
alter table public.profiles
  add constraint profiles_kps_status_check
  check (kps_verification_status in ('PENDING', 'VERIFIED', 'REJECTED', 'ERROR'));

alter table public.profiles drop constraint if exists profiles_kps_fail_count_check;
alter table public.profiles
  add constraint profiles_kps_fail_count_check
  check (kps_fail_count >= 0 and kps_fail_count <= 20);

create or replace function public.apply_kps_verification(
  target_user uuid,
  next_status text,
  reference_id text,
  raw_response jsonb,
  failed boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fails integer;
begin
  if next_status not in ('PENDING', 'VERIFIED', 'REJECTED', 'ERROR') then
    raise exception 'kps_status_invalid' using errcode = '22023';
  end if;

  select kps_fail_count into fails from public.profiles where id = target_user;
  if fails is null then
    raise exception 'kps_profile_missing' using errcode = 'P0002';
  end if;

  if failed then
    fails := least(fails + 1, 20);
  elsif next_status = 'VERIFIED' then
    fails := 0;
  end if;

  update public.profiles
    set kps_verification_status = next_status,
        kps_verified_at = case when next_status = 'VERIFIED' then now() else kps_verified_at end,
        kps_reference_id = reference_id,
        kps_raw_response = raw_response,
        kps_fail_count = fails,
        kps_locked_until = case when fails >= 5 then now() + interval '15 minutes' else null end
  where id = target_user;
end;
$$;

revoke all on function public.apply_kps_verification(uuid, text, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.apply_kps_verification(uuid, text, text, jsonb, boolean) to service_role;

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

  if current_setting('drivepulse.license_document_sync', true) = '1' then
    return new;
  end if;

  if current_setting('drivepulse.kps_sync', true) = '1' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    new.license_document_updated_at := old.license_document_updated_at;
    new.kps_verification_status := old.kps_verification_status;
    new.kps_verified_at := old.kps_verified_at;
    new.kps_reference_id := old.kps_reference_id;
    new.kps_raw_response := old.kps_raw_response;
    new.kps_fail_count := old.kps_fail_count;
    new.kps_locked_until := old.kps_locked_until;
  else
    new.license_document_updated_at := null;
    new.kps_verification_status := 'PENDING';
    new.kps_verified_at := null;
    new.kps_reference_id := null;
    new.kps_raw_response := null;
    new.kps_fail_count := 0;
    new.kps_locked_until := null;
  end if;

  if tg_op = 'UPDATE'
     and (
       new.tc_kimlik_no is distinct from old.tc_kimlik_no
       or new.license_serial is distinct from old.license_serial
       or new.license_expires_on is distinct from old.license_expires_on
     ) then
    new.kps_verification_status := 'PENDING';
    new.kps_verified_at := null;
    new.kps_reference_id := null;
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

create or replace function public.apply_kps_verification(
  target_user uuid,
  next_status text,
  reference_id text,
  raw_response jsonb,
  failed boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fails integer;
begin
  if next_status not in ('PENDING', 'VERIFIED', 'REJECTED', 'ERROR') then
    raise exception 'kps_status_invalid' using errcode = '22023';
  end if;

  perform set_config('drivepulse.kps_sync', '1', true);

  select kps_fail_count into fails from public.profiles where id = target_user;
  if fails is null then
    raise exception 'kps_profile_missing' using errcode = 'P0002';
  end if;

  if failed then
    fails := least(fails + 1, 20);
  elsif next_status = 'VERIFIED' then
    fails := 0;
  end if;

  update public.profiles
    set kps_verification_status = next_status,
        kps_verified_at = case when next_status = 'VERIFIED' then now() else null end,
        kps_reference_id = reference_id,
        kps_raw_response = raw_response,
        kps_fail_count = fails,
        kps_locked_until = case when fails >= 5 then now() + interval '15 minutes' else null end
  where id = target_user;
end;
$$;

notify pgrst, 'reload schema';
