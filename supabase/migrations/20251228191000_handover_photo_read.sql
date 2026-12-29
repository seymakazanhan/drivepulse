grant select (image_base64) on table public.handover_photos to authenticated;

notify pgrst, 'reload schema';
