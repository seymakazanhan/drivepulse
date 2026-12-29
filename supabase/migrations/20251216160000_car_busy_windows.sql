-- Faz 6: takvim yalnızca aktif rezervasyonun başlangıç ve bitişini görür.
-- Kullanıcı, tutar ve PNR bu fonksiyondan dönmez. İptal ve tamamlanan kayıtlar günü kilitlemez.

create or replace function public.car_busy_windows(target_car uuid)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select b.starts_at, b.ends_at
  from public.bookings b
  where b.car_id = target_car
    and b.status = 'active'
    and b.ends_at > pg_catalog.now() - interval '36 hours'
  order by b.starts_at;
$$;

comment on function public.car_busy_windows(uuid) is
  'Aktif rezervasyonun yalnızca başlangıç ve bitişini döndürür. Kimlik, tutar ve PNR görünmez.';

revoke all on function public.car_busy_windows(uuid) from public, anon, authenticated;

grant execute on function public.car_busy_windows(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.car_busy_windows(uuid) to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';
