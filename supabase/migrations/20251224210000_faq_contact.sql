-- Kullanıcı iletişimi, yayınlanan SSS ve AI/kiralama soru kutusu.

create table if not exists public.faq_items (
  id uuid primary key default gen_random_uuid(),
  topic text not null,
  question text not null,
  answer text not null,
  published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint faq_items_topic_check check (topic in ('rental', 'insurance', 'translator')),
  constraint faq_items_question_len check (char_length(btrim(question)) between 8 and 180),
  constraint faq_items_answer_len check (char_length(btrim(answer)) between 24 and 800)
);

create table if not exists public.faq_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  source text not null,
  car_id uuid references public.cars (id) on delete set null,
  body text not null,
  status text not null default 'open',
  faq_item_id uuid references public.faq_items (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint faq_questions_source_check check (source in ('ai', 'rental', 'support')),
  constraint faq_questions_status_check check (status in ('open', 'answered', 'added_to_faq', 'dismissed')),
  constraint faq_questions_body_len check (char_length(btrim(body)) between 8 and 500)
);

create index if not exists faq_items_published_idx on public.faq_items (published, topic, sort_order);
create index if not exists faq_questions_status_idx on public.faq_questions (status, created_at desc);
create index if not exists faq_questions_user_idx on public.faq_questions (user_id, created_at desc);

drop trigger if exists faq_items_set_updated_at on public.faq_items;
create trigger faq_items_set_updated_at
before update on public.faq_items
for each row execute function public.set_updated_at();

create or replace function public.guard_faq_question_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.status := 'open';
    new.faq_item_id := null;
    new.body := btrim(new.body);
    return new;
  end if;

  if not public.is_admin() then
    raise exception 'faq_question_locked' using errcode = '42501';
  end if;

  new.user_id := old.user_id;
  new.source := old.source;
  new.car_id := old.car_id;
  new.body := old.body;
  new.created_at := old.created_at;
  return new;
end;
$$;

revoke all on function public.guard_faq_question_write() from public, anon;
grant execute on function public.guard_faq_question_write() to authenticated, service_role;

drop trigger if exists faq_questions_guard_write on public.faq_questions;
create trigger faq_questions_guard_write
before insert or update on public.faq_questions
for each row execute function public.guard_faq_question_write();

alter table public.faq_items enable row level security;
alter table public.faq_questions enable row level security;

revoke all on table public.faq_items from public, anon, authenticated;
revoke all on table public.faq_questions from public, anon, authenticated;
grant select on table public.faq_items to anon, authenticated;
grant insert, update, delete on table public.faq_items to authenticated;
grant select, insert, update on table public.faq_questions to authenticated;
grant all on table public.faq_items to service_role;
grant all on table public.faq_questions to service_role;

drop policy if exists faq_items_published_read on public.faq_items;
create policy faq_items_published_read
on public.faq_items
for select
to anon, authenticated
using (published = true);

drop policy if exists faq_items_admin_select on public.faq_items;
create policy faq_items_admin_select
on public.faq_items
for select
to authenticated
using (public.is_admin());

drop policy if exists faq_items_admin_insert on public.faq_items;
create policy faq_items_admin_insert
on public.faq_items
for insert
to authenticated
with check (public.is_admin());

drop policy if exists faq_items_admin_update on public.faq_items;
create policy faq_items_admin_update
on public.faq_items
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists faq_items_admin_delete on public.faq_items;
create policy faq_items_admin_delete
on public.faq_items
for delete
to authenticated
using (public.is_admin());

drop policy if exists faq_questions_select_own on public.faq_questions;
create policy faq_questions_select_own
on public.faq_questions
for select
to authenticated
using (user_id = auth.uid() or public.is_admin());

drop policy if exists faq_questions_insert_own on public.faq_questions;
create policy faq_questions_insert_own
on public.faq_questions
for insert
to authenticated
with check (
  user_id = auth.uid()
  and status = 'open'
  and char_length(btrim(body)) between 8 and 500
);

drop policy if exists faq_questions_admin_update on public.faq_questions;
create policy faq_questions_admin_update
on public.faq_questions
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

insert into public.faq_items (id, topic, question, answer, published, sort_order) values
(
  '30000000-0000-4000-8000-000000000001',
  'rental',
  'Aracı nasıl kiralarım?',
  'Filodan aracı seç, tarih ve saati belirle, ödeme adımını onayla. Onay ekranında PNR kodun görünür. Bu kod rezervasyonu takip eder.',
  true,
  10
),
(
  '30000000-0000-4000-8000-000000000002',
  'rental',
  'Neden bazı günler seçilmiyor?',
  'O gün araç başka bir kiralamada ya da tarih geçmiş. Takvimde nedeni yazar. Dolu ve geçmiş günler seçilemez.',
  true,
  20
),
(
  '30000000-0000-4000-8000-000000000003',
  'rental',
  'Kiralamayı nasıl iptal ederim?',
  'Henüz başlamamış aktif kiralamayı Rezervasyonlarım ekranından iptal edebilirsin. Başlamış bir kiralama bu ekrandan kapanmaz.',
  true,
  30
),
(
  '30000000-0000-4000-8000-000000000004',
  'insurance',
  'Tam kasko ne işe yarar?',
  'Hasar muafiyeti o kiralama için kalkar. Paketi ödeme adımında, kiraladığın gün sayısına göre eklersin. Zorunlu değildir.',
  true,
  40
),
(
  '30000000-0000-4000-8000-000000000005',
  'insurance',
  'Ek sürücü ve bebek koltuğu nasıl eklenir?',
  'İkisini de ödeme adımında seçersin. Ek sürücü sözleşmeye yazılır. Bebek koltuğu alışta verilir, teslimde geri alınır.',
  true,
  50
),
(
  '30000000-0000-4000-8000-000000000006',
  'insurance',
  'Kaskosuz kiralarsam ne olur?',
  'Paketi seçmezsen kiralama yine tamamlanır. Hasar muafiyeti kalkmaz. Kararsızsan yol yardım hattı paketi anlatır.',
  true,
  60
),
(
  '30000000-0000-4000-8000-000000000007',
  'translator',
  'AI Arıza Tercümanını nasıl açarım?',
  'Ana sayfadaki AI Arıza Tercümanı düğmesine bir kez bas. Aktif kiralamandaki araç, marka, model ve lastik basıncı kendiliğinden gider.',
  true,
  70
),
(
  '30000000-0000-4000-8000-000000000008',
  'translator',
  'Fotoğraf ve ses ne işe yarar?',
  'Gösterge ışığını çekebilir ya da motor sesini kaydedebilirsin. Sonuç üç karttır: aciliyet, ne anlama geldiği ve hemen ne yapman gerektiği. Fotoğraf gönderilmeden küçültülür. Yanıtı beklerken isteği iptal edebilirsin.',
  true,
  80
),
(
  '30000000-0000-4000-8000-000000000009',
  'translator',
  'En yakın çözümü nasıl bulurum?',
  'Teşhisten sonra En Yakın Çözüm Noktasını Bul dendiğinde harita açılır. Mesafe ve açık olan yerler listelenir. Yol Tarifi Başlat, telefonunun harita uygulamasına rotayı verir.',
  true,
  90
)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
