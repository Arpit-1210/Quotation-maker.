-- Product photos: one private storage bucket for the Quotation maker.
-- Run once in Supabase > SQL Editor, after setup.sql. Safe to run again.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('qm-photos', 'qm-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists qm_photos_read on storage.objects;
create policy qm_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'qm-photos' and (select public.qm_role()) is not null);
drop policy if exists qm_photos_add on storage.objects;
create policy qm_photos_add on storage.objects for insert to authenticated
  with check (bucket_id = 'qm-photos' and (select public.qm_role()) is not null);
