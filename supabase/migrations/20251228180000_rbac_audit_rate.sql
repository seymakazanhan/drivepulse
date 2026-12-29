-- Rol ayrımı, işlem kayıtları ve personel okuma yetkisi.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('user', 'staff', 'admin', 'super_admin'));

create or replace function public.is_super_admin()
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
      and role in ('admin', 'super_admin')
  );
$$;

create or replace function public.is_staff()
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
      and role in ('staff', 'admin', 'super_admin')
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin();
$$;

revoke all on function public.is_super_admin() from public, anon;
revoke all on function public.is_staff() from public, anon;
grant execute on function public.is_super_admin() to authenticated, service_role;
grant execute on function public.is_staff() to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;

drop policy if exists profiles_admin_select on public.profiles;
create policy profiles_admin_select
on public.profiles
for select
to authenticated
using (public.is_staff());

drop policy if exists bookings_admin_select on public.bookings;
create policy bookings_admin_select
on public.bookings
for select
to authenticated
using (public.is_staff());

drop policy if exists license_documents_admin_select on public.license_documents;
create policy license_documents_admin_select
on public.license_documents
for select
to authenticated
using (public.is_staff());

drop policy if exists cars_admin_select on public.cars;
create policy cars_admin_select
on public.cars
for select
to authenticated
using (public.is_admin());

create or replace function public.read_identity_document(target_user uuid, target_kind text)
returns table (kind text, mime_type text, image_base64 text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'identity_auth_required' using errcode = '42501';
  end if;
  if target_user <> auth.uid() and not public.is_staff() then
    raise exception 'identity_forbidden' using errcode = '42501';
  end if;
  if target_kind not in ('license_front', 'license_back', 'id_photo') then
    raise exception 'identity_kind_invalid' using errcode = '22023';
  end if;

  return query
  select d.kind, d.mime_type, d.image_base64
  from public.identity_documents d
  where d.user_id = target_user
    and d.kind = target_kind;
end;
$$;

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  old_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);

alter table public.audit_logs enable row level security;
revoke all on table public.audit_logs from public, anon, authenticated;
grant select on table public.audit_logs to authenticated;
grant all on table public.audit_logs to service_role;

drop policy if exists audit_logs_admin_select on public.audit_logs;
create policy audit_logs_admin_select
on public.audit_logs
for select
to authenticated
using (public.is_super_admin());

create or replace function public.write_audit_log(
  target_action text,
  target_entity text,
  target_id text,
  before_value jsonb,
  after_value jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_logs (actor_id, action, entity, entity_id, old_value, new_value)
  values (auth.uid(), target_action, target_entity, target_id, before_value, after_value);
end;
$$;

revoke all on function public.write_audit_log(text, text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.write_audit_log(text, text, text, jsonb, jsonb) to service_role;

create or replace function public.audit_car_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit_log('car_insert', 'cars', new.id::text, null, to_jsonb(new));
    return new;
  end if;
  if tg_op = 'DELETE' then
    perform public.write_audit_log('car_delete', 'cars', old.id::text, to_jsonb(old), null);
    return old;
  end if;
  if new.daily_price is distinct from old.daily_price then
    perform public.write_audit_log(
      'car_price_update',
      'cars',
      new.id::text,
      jsonb_build_object('daily_price', old.daily_price),
      jsonb_build_object('daily_price', new.daily_price)
    );
  end if;
  if new.listing_status is distinct from old.listing_status then
    perform public.write_audit_log(
      'car_status_update',
      'cars',
      new.id::text,
      jsonb_build_object('listing_status', old.listing_status),
      jsonb_build_object('listing_status', new.listing_status)
    );
  end if;
  if new is distinct from old
     and new.daily_price is not distinct from old.daily_price
     and new.listing_status is not distinct from old.listing_status then
    perform public.write_audit_log('car_update', 'cars', new.id::text, to_jsonb(old), to_jsonb(new));
  elsif new.daily_price is distinct from old.daily_price
     or new.listing_status is distinct from old.listing_status then
    if (to_jsonb(new) - 'daily_price' - 'listing_status' - 'updated_at')
       is distinct from (to_jsonb(old) - 'daily_price' - 'listing_status' - 'updated_at') then
      perform public.write_audit_log('car_update', 'cars', new.id::text, to_jsonb(old), to_jsonb(new));
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists cars_audit_change on public.cars;
create trigger cars_audit_change
after insert or update or delete on public.cars
for each row execute function public.audit_car_change();

create or replace function public.audit_booking_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    perform public.write_audit_log(
      case when new.status = 'cancelled' then 'booking_cancel' else 'booking_status_update' end,
      'bookings',
      new.id::text,
      jsonb_build_object('status', old.status),
      jsonb_build_object('status', new.status)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists bookings_audit_change on public.bookings;
create trigger bookings_audit_change
after update on public.bookings
for each row execute function public.audit_booking_change();

create or replace function public.audit_license_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.license_status is distinct from old.license_status then
    perform public.write_audit_log(
      'license_review',
      'profiles',
      new.id::text,
      jsonb_build_object('license_status', old.license_status),
      jsonb_build_object('license_status', new.license_status)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_audit_license on public.profiles;
create trigger profiles_audit_license
after update on public.profiles
for each row execute function public.audit_license_change();

notify pgrst, 'reload schema';
