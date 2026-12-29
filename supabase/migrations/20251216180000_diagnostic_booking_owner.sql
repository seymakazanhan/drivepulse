-- Teşhis kaydı, varsa yalnızca sahibinin rezervasyonuna bağlanır.
-- Fotoğrafın kendisi bu tabloda durmaz; media_url kısa bir izdir.

drop policy if exists ai_diagnostics_insert_own on public.ai_diagnostics;

create policy ai_diagnostics_insert_own
on public.ai_diagnostics
for insert
to authenticated
with check (
  user_id = auth.uid()
  and (
    booking_id is null
    or exists (
      select 1
      from public.bookings
      where bookings.id = ai_diagnostics.booking_id
        and bookings.user_id = auth.uid()
        and (
          ai_diagnostics.car_id is null
          or bookings.car_id = ai_diagnostics.car_id
        )
    )
  )
);
