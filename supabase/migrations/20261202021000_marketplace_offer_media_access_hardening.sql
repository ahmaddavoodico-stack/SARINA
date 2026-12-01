revoke all on table public.marketplace_offer_media from public, anon, authenticated;
grant select, insert, update on table public.marketplace_offer_media to authenticated;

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
    join public.farms f on f.id = o.farm_id
    join public.farm_documents d on d.farm_id = o.farm_id
    where o.id = offer_id
      and o.seller_id = seller_id
      and f.owner_user_id = public.current_sarina_user_id()
      and d.id = farm_document_id
      and d.document_type = 'farm_photo'
  )
);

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
         join public.farms f on f.id = o.farm_id
         join public.farm_documents d on d.farm_id = o.farm_id
         where o.id = new.offer_id
           and o.seller_id = new.seller_id
           and f.owner_user_id = public.current_sarina_user_id()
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
