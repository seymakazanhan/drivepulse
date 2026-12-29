-- KPS alanları yönetici dahil istemciden yazılamaz.
-- Kimlik değişince önceki doğrulama kaydı da temizlenir.

create or replace function public.guard_profile_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_is_admin boolean := public.is_admin();
  identity_changed boolean := false;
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
