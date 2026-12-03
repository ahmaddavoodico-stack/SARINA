-- Queue farmer-consented product catalog production for Manus.
-- Manus receives only the minimized snapshot the farmer explicitly shared.
create table if not exists public.sarina_manus_catalog_tasks (
  id uuid primary key default gen_random_uuid(),
  produce_offer_id uuid not null unique references public.marketplace_produce_offers(id) on delete cascade,
  seller_id uuid not null references public.marketplace_sellers(id) on delete cascade,
  farm_id uuid references public.farms(id) on delete set null,
  owner_user_id uuid not null references public.users(id) on delete cascade,
  consent_brief_id uuid not null references public.marketplace_manus_offer_briefs(id) on delete cascade,
  source_snapshot jsonb not null check (jsonb_typeof(source_snapshot) = 'object' and pg_column_size(source_snapshot) <= 30000),
  status text not null default 'queued'
    check (status in ('queued','in_progress','draft_ready','revision_requested','approved','rejected','failed')),
  catalog_title text,
  catalog_summary text,
  catalog_content jsonb not null default '{}'::jsonb check (jsonb_typeof(catalog_content) = 'object'),
  catalog_html text,
  quality_notes jsonb not null default '[]'::jsonb check (jsonb_typeof(quality_notes) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  check (catalog_html is null or char_length(catalog_html) <= 120000)
);
create index if not exists sarina_manus_catalog_tasks_queue_idx
  on public.sarina_manus_catalog_tasks(status, created_at)
  where status in ('queued','revision_requested');
alter table public.sarina_manus_catalog_tasks enable row level security;
revoke all on public.sarina_manus_catalog_tasks from public, anon, authenticated;
grant select, insert, update, delete on public.sarina_manus_catalog_tasks to service_role;

create or replace function public.enqueue_sarina_manus_catalog_task()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  offer_row public.marketplace_produce_offers%rowtype;
  seller_row public.marketplace_sellers%rowtype;
begin
  if new.status <> 'shared' then return new; end if;
  select * into offer_row from public.marketplace_produce_offers where id = new.offer_id;
  if not found then return new; end if;
  select * into seller_row from public.marketplace_sellers where id = new.seller_id;
  if not found or seller_row.owner_user_id is null then return new; end if;
  insert into public.sarina_manus_catalog_tasks
    (produce_offer_id, seller_id, farm_id, owner_user_id, consent_brief_id, source_snapshot, status)
  values
    (offer_row.id, seller_row.id, offer_row.farm_id, seller_row.owner_user_id, new.id, new.snapshot, 'queued')
  on conflict (produce_offer_id) do update
    set seller_id = excluded.seller_id,
        farm_id = excluded.farm_id,
        owner_user_id = excluded.owner_user_id,
        consent_brief_id = excluded.consent_brief_id,
        source_snapshot = excluded.source_snapshot,
        status = case
          when public.sarina_manus_catalog_tasks.status in ('queued','failed','revision_requested')
            then 'queued'
          else public.sarina_manus_catalog_tasks.status
        end,
        updated_at = now();
  return new;
end;
$$;
drop trigger if exists marketplace_manus_brief_enqueue_catalog on public.marketplace_manus_offer_briefs;
create trigger marketplace_manus_brief_enqueue_catalog
after insert or update of status, snapshot on public.marketplace_manus_offer_briefs
for each row execute function public.enqueue_sarina_manus_catalog_task();
revoke all on function public.enqueue_sarina_manus_catalog_task() from public, anon, authenticated;

insert into public.sarina_manus_catalog_tasks
  (produce_offer_id, seller_id, farm_id, owner_user_id, consent_brief_id, source_snapshot, status)
select o.id, s.id, o.farm_id, s.owner_user_id, b.id, b.snapshot, 'queued'
from public.marketplace_manus_offer_briefs b
join public.marketplace_produce_offers o on o.id = b.offer_id
join public.marketplace_sellers s on s.id = b.seller_id
where b.status = 'shared' and s.owner_user_id is not null
on conflict (produce_offer_id) do nothing;

comment on table public.sarina_manus_catalog_tasks is
  'Private queue of Manus catalog-production jobs created only from farmer-consented produce offer briefs. Manus can save drafts but cannot publish them.';
