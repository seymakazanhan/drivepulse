-- Teşhis kaydı yazılamasa da destek notu bırakılabilsin.
-- Kullanıcı kendi kaydını görür; yanıtı yalnız yönetici yazar.
-- Postgres fikstürleri JWT olmadan ehliyet durumunu yazabilsin.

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

drop policy if exists support_requests_insert_own on public.support_requests;
create policy support_requests_insert_own
on public.support_requests
for insert
to authenticated
with check (
  user_id = auth.uid()
  and char_length(body) between 24 and 2000
  and (
    diagnostic_id is null
    or exists (
      select 1
      from public.ai_diagnostics
      where ai_diagnostics.id = support_requests.diagnostic_id
        and ai_diagnostics.user_id = auth.uid()
    )
  )
);

notify pgrst, 'reload schema';
