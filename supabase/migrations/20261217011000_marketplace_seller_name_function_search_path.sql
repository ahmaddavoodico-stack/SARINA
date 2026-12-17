-- Pin function search paths explicitly for Supabase security linting.
alter function public.marketplace_normalize_seller_name(text)
  set search_path = pg_catalog;

alter function public.marketplace_check_seller_name_available(text, uuid)
  set search_path = pg_catalog, public, pg_temp;
