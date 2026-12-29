-- Satır bazlı güvenlik. cars herkese okunur; diğer tablolar auth.uid() ile kilitlenir.
-- Kart verisi bu şemada yoktur.

revoke all on table public.profiles from public, anon, authenticated;
revoke all on table public.cars from public, anon, authenticated;
revoke all on table public.bookings from public, anon, authenticated;
revoke all on table public.favorites from public, anon, authenticated;
revoke all on table public.ai_diagnostics from public, anon, authenticated;

grant select on table public.cars to anon, authenticated;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update on table public.bookings to authenticated;
grant select, insert, update, delete on table public.favorites to authenticated;
grant select, insert on table public.ai_diagnostics to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on table public.profiles to service_role;
    grant all on table public.cars to service_role;
    grant all on table public.bookings to service_role;
    grant all on table public.favorites to service_role;
    grant all on table public.ai_diagnostics to service_role;
  end if;
end $$;

alter table public.profiles enable row level security;
alter table public.cars enable row level security;
alter table public.bookings enable row level security;
alter table public.favorites enable row level security;
alter table public.ai_diagnostics enable row level security;

create policy profiles_select_own
on public.profiles
for select
to authenticated
using (id = auth.uid());

create policy profiles_insert_own
on public.profiles
for insert
to authenticated
with check (id = auth.uid());

create policy profiles_update_own
on public.profiles
for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy cars_public_read
on public.cars
for select
to anon, authenticated
using (true);

create policy bookings_select_own
on public.bookings
for select
to authenticated
using (user_id = auth.uid());

create policy bookings_insert_own
on public.bookings
for insert
to authenticated
with check (user_id = auth.uid());

create policy bookings_update_own
on public.bookings
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy favorites_select_own
on public.favorites
for select
to authenticated
using (user_id = auth.uid());

create policy favorites_insert_own
on public.favorites
for insert
to authenticated
with check (user_id = auth.uid());

create policy favorites_update_own
on public.favorites
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy favorites_delete_own
on public.favorites
for delete
to authenticated
using (user_id = auth.uid());

create policy ai_diagnostics_select_own
on public.ai_diagnostics
for select
to authenticated
using (user_id = auth.uid());

create policy ai_diagnostics_insert_own
on public.ai_diagnostics
for insert
to authenticated
with check (user_id = auth.uid());
