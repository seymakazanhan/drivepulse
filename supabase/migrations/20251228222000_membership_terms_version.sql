-- Üyelik ve kullanım sözleşmesi güncellendi. Onay kaydı yeni sürümü yazar.

update public.legal_documents
set version = '2026-12-28.4',
    published_at = now()
where id in ('kvkk_notice', 'explicit_consent', 'membership', 'rental_terms');
