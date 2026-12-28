-- Keep the six buyer-facing categories aligned with legacy product classifications.
-- No legacy category or product record is removed.
update public.marketplace_buyer_categories
set source_category_codes = case code
  when 'fresh_produce' then array['fruits']::text[]
  when 'vegetables' then array['vegetables']::text[]
  when 'local_tomato_paste' then array['local_tomato_paste','local_preserves','dates']::text[]
  when 'local_eggs' then array['local_eggs']::text[]
  when 'dairy' then array['dairy']::text[]
  when 'dried_goods' then array['nuts_dried','grains']::text[]
  else source_category_codes
end,
is_active = true
where code in ('fresh_produce','vegetables','local_tomato_paste','local_eggs','dairy','dried_goods');
