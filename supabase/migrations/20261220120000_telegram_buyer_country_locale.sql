-- Telegram buyer locale metadata. Existing Bale identities remain unchanged.
alter table public.marketplace_channel_identities
  add column if not exists country_code text,
  add column if not exists locale text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'marketplace_channel_identities_country_code_format'
      and conrelid = 'public.marketplace_channel_identities'::regclass
  ) then
    alter table public.marketplace_channel_identities
      add constraint marketplace_channel_identities_country_code_format
      check (country_code is null or country_code ~ '^[A-Z]{2}$');
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'marketplace_channel_identities_locale_format'
      and conrelid = 'public.marketplace_channel_identities'::regclass
  ) then
    alter table public.marketplace_channel_identities
      add constraint marketplace_channel_identities_locale_format
      check (locale is null or locale ~ '^[a-z]{2}(-[A-Z]{2})?$');
  end if;
end
$$;

create index if not exists marketplace_channel_identities_telegram_country_idx
  on public.marketplace_channel_identities(country_code, locale)
  where channel = 'telegram';

comment on column public.marketplace_channel_identities.country_code is
  'ISO 3166-1 alpha-2 country selected by the messaging user; independent from locale.';
comment on column public.marketplace_channel_identities.locale is
  'Active interface locale for the messaging user; may be changed independently from country.';
