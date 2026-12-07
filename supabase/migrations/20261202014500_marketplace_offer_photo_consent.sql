insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('marketplace-offer-media','marketplace-offer-media',true,5242880,array['image/jpeg','image/png'])
on conflict (id) do update set
  name=excluded.name,
  public=true,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

create table if not exists public.marketplace_offer_media (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.marketplace_sellers(id) on delete restrict,
  offer_id uuid not null references public.marketplace_produce_offers(id) on delete restrict,
  farm_document_id uuid not null references public.farm_documents(id) on delete restrict,
  storage_path text not null unique,
  status text not null default 'consented'
    check (status in ('consented','published','revoked')),
  consented_by uuid not null references public.users(id) on delete restrict,
  consented_at timestamptz not null default now(),
  published_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint marketplace_offer_media_path_scope check (storage_path like offer_id::text || '/%')
);
create unique index if not exists marketplace_offer_media_one_active_photo
  on public.marketplace_offer_media(offer_id,farm_document_id)
  where status in ('consented','published');
create index if not exists marketplace_offer_media_offer_status_idx
  on public.marketplace_offer_media(offer_id,status,created_at desc);

alter table public.marketplace_offer_media enable row level security;

drop policy if exists marketplace_offer_media_owner_select on public.marketplace_offer_media;
create policy marketplace_offer_media_owner_select
on public.marketplace_offer_media for select to authenticated
using (private.marketplace_seller_is_owner(seller_id));

drop policy if exists marketplace_offer_media_owner_insert on public.marketplace_offer_media;
create policy marketplace_offer_media_owner_insert
on public.marketplace_offer_media for insert to authenticated
with check (
  private.marketplace_seller_is_owner(seller_id)
  and consented_by = public.current_sarina_user_id()
  and status = 'consented'
  and exists (
    select 1
    from public.marketplace_produce_offers o
    join public.farm_documents d on d.farm_id = o.farm_id
    where o.id = offer_id
      and o.seller_id = seller_id
      and d.id = farm_document_id
      and d.document_type = 'farm_photo'
  )
);

drop policy if exists marketplace_offer_media_owner_update on public.marketplace_offer_media;
create policy marketplace_offer_media_owner_update
on public.marketplace_offer_media for update to authenticated
using (private.marketplace_seller_is_owner(seller_id))
with check (private.marketplace_seller_is_owner(seller_id));

create or replace function public.guard_marketplace_offer_media()
returns trigger
language plpgsql
security definer
set search_path = public, private, storage, pg_temp
as $function$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'consented'
       or new.consented_by is distinct from public.current_sarina_user_id()
       or not private.marketplace_seller_is_owner(new.seller_id)
       or not exists (
         select 1 from public.marketplace_produce_offers o
         join public.farm_documents d on d.farm_id = o.farm_id
         where o.id = new.offer_id
           and o.seller_id = new.seller_id
           and d.id = new.farm_document_id
           and d.document_type = 'farm_photo'
       ) then
      raise exception 'Photo consent must be granted by the owner of the source farm and offer'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.seller_id is distinct from old.seller_id
     or new.offer_id is distinct from old.offer_id
     or new.farm_document_id is distinct from old.farm_document_id
     or new.storage_path is distinct from old.storage_path
     or new.consented_by is distinct from old.consented_by
     or new.consented_at is distinct from old.consented_at then
    raise exception 'Photo consent identity fields are immutable';
  end if;

  if old.status = 'consented' and new.status = 'published' then
    if not exists (
      select 1 from storage.objects so
      where so.bucket_id = 'marketplace-offer-media'
        and so.name = new.storage_path
    ) then
      raise exception 'A copied public media object is required before publication';
    end if;
    new.published_at = coalesce(new.published_at, now());
    new.revoked_at = null;
  elsif old.status in ('consented','published') and new.status = 'revoked' then
    new.revoked_at = coalesce(new.revoked_at, now());
  elsif new.status is distinct from old.status then
    raise exception 'Invalid photo consent state transition';
  end if;
  return new;
end;
$function$;
revoke all on function public.guard_marketplace_offer_media() from public, anon, authenticated;

drop trigger if exists marketplace_offer_media_guard on public.marketplace_offer_media;
create trigger marketplace_offer_media_guard
before insert or update on public.marketplace_offer_media
for each row execute function public.guard_marketplace_offer_media();

drop policy if exists marketplace_offer_media_storage_upload on storage.objects;
create policy marketplace_offer_media_storage_upload
on storage.objects for insert to authenticated
with check (
  bucket_id = 'marketplace-offer-media'
  and exists (
    select 1 from public.marketplace_offer_media m
    where m.storage_path = name
      and m.status = 'consented'
      and private.marketplace_seller_is_owner(m.seller_id)
  )
);

drop policy if exists marketplace_offer_media_storage_delete on storage.objects;
create policy marketplace_offer_media_storage_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'marketplace-offer-media'
  and exists (
    select 1 from public.marketplace_offer_media m
    where m.storage_path = name
      and private.marketplace_seller_is_owner(m.seller_id)
  )
);
