-- Faz 12: teşhis özetinin destek ekibine iletilmesi.
-- Satır yalnızca sahibine görünür ve yalnızca kendi teşhisine bağlanır.
-- Kart numarası ve medya dosyası bu tabloda durmaz.

create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  diagnostic_id uuid references public.ai_diagnostics (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint support_requests_body_len check (char_length(body) between 24 and 2000)
);

revoke all on table public.support_requests from public, anon, authenticated;

create index support_requests_user_created_idx on public.support_requests (user_id, created_at desc);

grant select, insert on table public.support_requests to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on table public.support_requests to service_role;
  end if;
end $$;

alter table public.support_requests enable row level security;

create policy support_requests_select_own
on public.support_requests
for select
to authenticated
using (user_id = auth.uid());

create policy support_requests_insert_own
on public.support_requests
for insert
to authenticated
with check (
  user_id = auth.uid()
  and diagnostic_id is not null
  and char_length(body) between 24 and 2000
  and exists (
    select 1
    from public.ai_diagnostics
    where ai_diagnostics.id = support_requests.diagnostic_id
      and ai_diagnostics.user_id = auth.uid()
  )
);

notify pgrst, 'reload schema';
