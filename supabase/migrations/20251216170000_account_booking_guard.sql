-- Faz 8: profil alanlarının biçimi ve henüz başlamamış rezervasyonun güvenli iptali.
-- İstemci tarihi, tutarı, aracı ve PNR'yi değiştiremez.
-- Başlamış veya kapanmış bir kiralama bu yolla iptal edilemez.

alter table public.profiles drop constraint if exists profiles_license_serial_shape;
alter table public.profiles drop constraint if exists profiles_emergency_name_len;
alter table public.profiles drop constraint if exists profiles_emergency_phone_shape;

alter table public.profiles
  add constraint profiles_license_serial_shape
    check (license_serial is null or license_serial ~ '^[A-ZÇĞİÖŞÜ]{1,3}[0-9]{6}$'),
  add constraint profiles_emergency_name_len
    check (emergency_contact_name is null or char_length(emergency_contact_name) between 2 and 120),
  add constraint profiles_emergency_phone_shape
    check (emergency_contact_phone is null or emergency_contact_phone ~ '^5[0-9]{9}$');

create or replace function public.guard_booking_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.car_id is distinct from old.car_id
     or new.starts_at is distinct from old.starts_at
     or new.ends_at is distinct from old.ends_at
     or new.total_amount is distinct from old.total_amount
     or new.pnr is distinct from old.pnr
     or new.created_at is distinct from old.created_at then
    raise exception 'booking_fields_locked' using errcode = '42501';
  end if;

  if new.status is not distinct from old.status then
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

drop trigger if exists bookings_guard_update on public.bookings;
create trigger bookings_guard_update
before update on public.bookings
for each row execute function public.guard_booking_update();
