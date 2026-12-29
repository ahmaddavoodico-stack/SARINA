create table if not exists public.farm_gallery_caption_translations (
  post_id uuid not null references public.farm_gallery_posts(id) on delete cascade,
  locale text not null check (locale ~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$'),
  source_hash text not null check (length(source_hash) = 64),
  translated_caption text not null,
  provider text not null,
  model text not null,
  created_at timestamptz not null default now(),
  primary key (post_id, locale, source_hash)
);

alter table public.farm_gallery_caption_translations enable row level security;
revoke all on table public.farm_gallery_caption_translations from public, anon, authenticated;
grant all on table public.farm_gallery_caption_translations to service_role;

create table if not exists public.farm_gallery_caption_translation_rate_limits (
  requester_hash text primary key check (length(requester_hash) = 64),
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count >= 0)
);

alter table public.farm_gallery_caption_translation_rate_limits enable row level security;
revoke all on table public.farm_gallery_caption_translation_rate_limits from public, anon, authenticated;
grant all on table public.farm_gallery_caption_translation_rate_limits to service_role;

create or replace function public.sarina_gallery_caption_translation_allow(
  p_requester_hash text,
  p_limit integer default 60
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  if p_requester_hash is null or length(p_requester_hash) <> 64
     or p_limit < 1 or p_limit > 120 then
    return false;
  end if;

  insert into public.farm_gallery_caption_translation_rate_limits (
    requester_hash, window_started_at, request_count
  ) values (p_requester_hash, now(), 1)
  on conflict (requester_hash) do update
    set window_started_at = case
          when public.farm_gallery_caption_translation_rate_limits.window_started_at <= now() - interval '1 hour'
          then now()
          else public.farm_gallery_caption_translation_rate_limits.window_started_at
        end,
        request_count = case
          when public.farm_gallery_caption_translation_rate_limits.window_started_at <= now() - interval '1 hour'
          then 1
          else public.farm_gallery_caption_translation_rate_limits.request_count + 1
        end
  returning request_count into v_count;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.sarina_gallery_caption_translation_allow(text, integer) from public, anon, authenticated;
grant execute on function public.sarina_gallery_caption_translation_allow(text, integer) to service_role;
