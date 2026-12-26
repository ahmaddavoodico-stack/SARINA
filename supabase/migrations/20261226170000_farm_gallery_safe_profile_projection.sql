drop view if exists public.farm_gallery_profiles_public;

create table public.farm_gallery_profiles_public (
  seller_id uuid not null references public.marketplace_sellers(id) on delete cascade,
  farm_id uuid not null references public.farms(id) on delete cascade,
  display_name text not null,
  region text,
  city text,
  farm_name text not null,
  updated_at timestamptz not null default now(),
  primary key (seller_id, farm_id)
);
alter table public.farm_gallery_profiles_public enable row level security;
revoke all on public.farm_gallery_profiles_public from public, anon, authenticated;
grant select on public.farm_gallery_profiles_public to anon, authenticated;
create policy farm_gallery_profiles_public_read
  on public.farm_gallery_profiles_public for select to anon, authenticated using (true);

create or replace function private.sync_farm_gallery_profile_projection()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if tg_table_name = 'marketplace_sellers' then
    delete from public.farm_gallery_profiles_public where seller_id = new.id;
    if new.seller_type = 'farmer' and new.verification_status = 'verified' then
      insert into public.farm_gallery_profiles_public
        (seller_id, farm_id, display_name, region, city, farm_name, updated_at)
      select new.id, f.id, new.display_name, new.region, new.city, f.farm_name, now()
      from public.farms f
      where f.owner_user_id = new.owner_user_id and f.status = 'active'
      on conflict (seller_id, farm_id) do update set
        display_name = excluded.display_name,
        region = excluded.region,
        city = excluded.city,
        farm_name = excluded.farm_name,
        updated_at = now();
    end if;
  elsif tg_table_name = 'farms' then
    delete from public.farm_gallery_profiles_public where farm_id = new.id;
    if new.status = 'active' then
      insert into public.farm_gallery_profiles_public
        (seller_id, farm_id, display_name, region, city, farm_name, updated_at)
      select s.id, new.id, s.display_name, s.region, s.city, new.farm_name, now()
      from public.marketplace_sellers s
      where s.owner_user_id = new.owner_user_id
        and s.seller_type = 'farmer'
        and s.verification_status = 'verified'
      on conflict (seller_id, farm_id) do update set
        display_name = excluded.display_name,
        region = excluded.region,
        city = excluded.city,
        farm_name = excluded.farm_name,
        updated_at = now();
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.sync_farm_gallery_profile_projection() from public, anon, authenticated;

drop trigger if exists sync_farm_gallery_profile_from_seller on public.marketplace_sellers;
create trigger sync_farm_gallery_profile_from_seller
after insert or update on public.marketplace_sellers
for each row execute function private.sync_farm_gallery_profile_projection();

drop trigger if exists sync_farm_gallery_profile_from_farm on public.farms;
create trigger sync_farm_gallery_profile_from_farm
after insert or update on public.farms
for each row execute function private.sync_farm_gallery_profile_projection();

insert into public.farm_gallery_profiles_public
  (seller_id, farm_id, display_name, region, city, farm_name, updated_at)
select s.id, f.id, s.display_name, s.region, s.city, f.farm_name, now()
from public.marketplace_sellers s
join public.farms f on f.owner_user_id = s.owner_user_id
where s.seller_type = 'farmer'
  and s.verification_status = 'verified'
  and f.status = 'active'
on conflict (seller_id, farm_id) do update set
  display_name = excluded.display_name,
  region = excluded.region,
  city = excluded.city,
  farm_name = excluded.farm_name,
  updated_at = now();