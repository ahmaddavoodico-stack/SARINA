insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('marketplace-product-images','marketplace-product-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists marketplace_product_images_public_read on storage.objects;
create policy marketplace_product_images_public_read on storage.objects
for select to public using (bucket_id='marketplace-product-images');

drop policy if exists marketplace_product_images_owner_insert on storage.objects;
create policy marketplace_product_images_owner_insert on storage.objects
for insert to authenticated with check (
 bucket_id='marketplace-product-images'
 and ((storage.foldername(name))[1]=auth.uid()::text or (storage.foldername(name))[1] in (
  select s.id::text from public.marketplace_sellers s where s.owner_user_id=auth.uid()
 ))
);

drop policy if exists marketplace_product_images_owner_update on storage.objects;
create policy marketplace_product_images_owner_update on storage.objects
for update to authenticated using (
 bucket_id='marketplace-product-images'
 and ((storage.foldername(name))[1]=auth.uid()::text or (storage.foldername(name))[1] in (select s.id::text from public.marketplace_sellers s where s.owner_user_id=auth.uid()))
) with check (
 bucket_id='marketplace-product-images'
 and ((storage.foldername(name))[1]=auth.uid()::text or (storage.foldername(name))[1] in (select s.id::text from public.marketplace_sellers s where s.owner_user_id=auth.uid()))
);

drop policy if exists marketplace_product_images_owner_delete on storage.objects;
create policy marketplace_product_images_owner_delete on storage.objects
for delete to authenticated using (
 bucket_id='marketplace-product-images'
 and ((storage.foldername(name))[1]=auth.uid()::text or (storage.foldername(name))[1] in (select s.id::text from public.marketplace_sellers s where s.owner_user_id=auth.uid()))
);
