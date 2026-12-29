-- DrivePulse faz 2: ilişkisel şema.
-- auth.users ve auth.uid() Supabase tarafından sağlanır.

create extension if not exists btree_gist;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text,
  license_status text not null default 'missing'
    check (license_status in ('missing', 'pending', 'valid', 'expired')),
  license_serial text,
  license_expires_on date,
  emergency_contact_name text,
  emergency_contact_phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_full_name_len check (full_name is null or char_length(full_name) between 1 and 120),
  constraint profiles_phone_len check (phone is null or char_length(phone) between 7 and 20)
);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create table public.cars (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  model text not null,
  year integer not null check (year between 2015 and 2030),
  category text not null check (category in ('economic', 'suv', 'luxury', 'electric')),
  daily_price numeric(10, 2) not null check (daily_price > 0),
  currency char(3) not null default 'TRY' check (currency = 'TRY'),
  fuel_type text not null check (fuel_type in ('gasoline', 'diesel', 'hybrid', 'electric')),
  transmission text not null check (transmission in ('automatic', 'manual')),
  recommended_tire_pressure_psi numeric(4, 1) not null check (recommended_tire_pressure_psi between 28 and 50),
  engine_type text not null,
  image_urls text[] not null,
  power_hp integer not null check (power_hp between 40 and 1200),
  fuel_consumption_l_per_100km numeric(4, 1) check (fuel_consumption_l_per_100km is null or fuel_consumption_l_per_100km > 0),
  electric_range_km integer check (electric_range_km is null or electric_range_km > 0),
  seats integer not null check (seats between 2 and 9),
  trunk_liters integer not null check (trunk_liters between 50 and 3000),
  created_at timestamptz not null default now(),
  constraint cars_brand_len check (char_length(brand) between 1 and 40),
  constraint cars_model_len check (char_length(model) between 1 and 40),
  constraint cars_engine_len check (char_length(engine_type) between 1 and 80),
  constraint cars_image_urls_present check (cardinality(image_urls) >= 1),
  constraint cars_electric_shape check (
    (category = 'electric' and fuel_type = 'electric' and electric_range_km is not null and fuel_consumption_l_per_100km is null)
    or (category <> 'electric' and fuel_type <> 'electric' and electric_range_km is null and fuel_consumption_l_per_100km is not null)
  )
);

comment on column public.cars.recommended_tire_pressure_psi is
  'AI Arıza Tercümanı için tavsiye edilen soğuk lastik basıncı (PSI).';

create index cars_category_idx on public.cars (category);
create index cars_brand_model_idx on public.cars (brand, model);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  car_id uuid not null references public.cars (id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  status text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  pnr text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_time_order check (ends_at > starts_at),
  constraint bookings_no_active_overlap exclude using gist (
    car_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status = 'active')
);

comment on constraint bookings_no_active_overlap on public.bookings is
  'Aktif rezervasyonlar aynı araçta çakışamaz. Tamamlanan ve iptal edilen kayıtlar takvimi kilitlemez.';

create index bookings_user_status_idx on public.bookings (user_id, status);
create index bookings_car_window_idx on public.bookings (car_id, starts_at, ends_at);

create trigger bookings_set_updated_at
before update on public.bookings
for each row execute function public.set_updated_at();

create table public.favorites (
  user_id uuid not null references auth.users (id) on delete cascade,
  car_id uuid not null references public.cars (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, car_id)
);

create index favorites_user_idx on public.favorites (user_id);

create table public.ai_diagnostics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  car_id uuid references public.cars (id) on delete set null,
  booking_id uuid references public.bookings (id) on delete set null,
  media_kind text not null check (media_kind in ('image', 'audio')),
  media_url text not null,
  light_name text,
  urgency text not null check (urgency in ('low', 'medium', 'critical')),
  explanation text not null,
  immediate_action text,
  needed_service_type text check (
    needed_service_type is null
    or needed_service_type in ('gas_station', 'tire_shop', 'mechanic', 'tow_truck')
  ),
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  created_at timestamptz not null default now(),
  constraint ai_diagnostics_media_url_len check (char_length(media_url) between 1 and 2000),
  constraint ai_diagnostics_explanation_len check (char_length(explanation) between 1 and 4000),
  constraint ai_diagnostics_location_pair check (
    (latitude is null and longitude is null)
    or (latitude is not null and longitude is not null)
  ),
  constraint ai_diagnostics_latitude_range check (latitude is null or latitude between -90 and 90),
  constraint ai_diagnostics_longitude_range check (longitude is null or longitude between -180 and 180)
);

create index ai_diagnostics_user_created_idx on public.ai_diagnostics (user_id, created_at desc);
