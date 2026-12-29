-- Dördüncü sertleştirme: teşhis yazması, hız sınırı kalıcılığı, ödeme kilidi.

create table if not exists public.rate_limit_buckets (
  bucket_key text primary key,
  hit_count integer not null,
  reset_at timestamptz not null
);

alter table public.rate_limit_buckets enable row level security;
revoke all on table public.rate_limit_buckets from public, anon, authenticated;
grant all on table public.rate_limit_buckets to service_role;

create or replace function public.save_own_diagnostic(
  p_car_id uuid,
  p_booking_id uuid,
  p_media_kind text,
  p_media_url text,
  p_light_name text,
  p_urgency text,
  p_explanation text,
  p_immediate_action text,
  p_needed_service_type text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  saved uuid;
  booking_ok boolean;
begin
  if auth.uid() is null then
    raise exception 'diagnostic_auth_required' using errcode = '42501';
  end if;
  if p_media_kind not in ('image', 'audio') then
    raise exception 'diagnostic_kind_invalid' using errcode = '22023';
  end if;
  if p_urgency not in ('low', 'medium', 'critical') then
    raise exception 'diagnostic_urgency_invalid' using errcode = '22023';
  end if;
  if p_needed_service_type not in ('gas_station', 'tire_shop', 'mechanic', 'tow_truck') then
    raise exception 'diagnostic_service_invalid' using errcode = '22023';
  end if;
  if p_media_url is null or char_length(p_media_url) < 1 or char_length(p_media_url) > 2000 then
    raise exception 'diagnostic_media_invalid' using errcode = '22023';
  end if;
  if p_light_name is null or char_length(btrim(p_light_name)) < 1 or char_length(p_light_name) > 120 then
    raise exception 'diagnostic_text_invalid' using errcode = '22023';
  end if;
  if p_explanation is null or char_length(btrim(p_explanation)) < 1 or char_length(p_explanation) > 4000 then
    raise exception 'diagnostic_text_invalid' using errcode = '22023';
  end if;
  if p_immediate_action is null or char_length(btrim(p_immediate_action)) < 1 or char_length(p_immediate_action) > 500 then
    raise exception 'diagnostic_text_invalid' using errcode = '22023';
  end if;

  select exists (
    select 1
    from public.bookings b
    where b.id = p_booking_id
      and b.user_id = auth.uid()
      and b.car_id = p_car_id
      and b.status = 'active'
      and b.payment_status = 'paid'
      and b.starts_at <= now()
      and b.ends_at > now()
  ) into booking_ok;
  if not booking_ok then
    raise exception 'diagnostic_booking_required' using errcode = '42501';
  end if;

  insert into public.ai_diagnostics (
    user_id, car_id, booking_id, media_kind, media_url, light_name, urgency,
    explanation, immediate_action, needed_service_type
  ) values (
    auth.uid(), p_car_id, p_booking_id, p_media_kind, p_media_url, btrim(p_light_name), p_urgency,
    btrim(p_explanation), btrim(p_immediate_action), p_needed_service_type
  )
  returning id into saved;
  return saved;
end;
$$;

revoke all on function public.save_own_diagnostic(uuid, uuid, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.save_own_diagnostic(uuid, uuid, text, text, text, text, text, text, text) to authenticated, service_role;

revoke insert on table public.ai_diagnostics from authenticated;
drop policy if exists ai_diagnostics_insert_own on public.ai_diagnostics;

alter table public.bookings drop constraint if exists bookings_no_active_overlap;
alter table public.bookings
  add constraint bookings_no_active_overlap exclude using gist (
    car_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status = 'active' and payment_status in ('pending', 'paid'));

notify pgrst, 'reload schema';
