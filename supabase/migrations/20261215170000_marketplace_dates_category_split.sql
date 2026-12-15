-- Separate fresh dates from processed date products in marketplace classification.
-- Fresh dates belong with fruits/orchard produce; processed date goods retain their own category.
update public.marketplace_categories
set name_fa = 'فرآورده‌های خرما',
    name_en = 'Date products',
    updated_at = now()
where market_section = 'farmer_products'
  and code = 'dates';

-- Correct the Nasehi farm's published Barhi offering and classify it as fresh orchard produce.
update public.marketplace_products p
set name = 'نخل خرما برحی',
    category_id = fruits.id,
    updated_at = now()
from public.marketplace_produce_offers o
join public.marketplace_categories fruits
  on fruits.market_section = 'farmer_products'
 and fruits.code = 'fruits'
join public.marketplace_categories date_products
  on date_products.market_section = 'farmer_products'
 and date_products.code = 'dates'
where o.product_id = p.id
  and o.public_farm_name = 'مزرعه سبز ناصحی'
  and p.category_id = date_products.id
  and p.name in ('نخل خرما · برحی', 'خرمای برحی', 'خرما برحی', 'نخل خرما برحی');

-- Keep the six buyer-facing groups aligned with the farmer product taxonomy.
update public.marketplace_buyer_categories
set name_fa = 'میوه و محصولات باغی',
    source_category_codes = array['fruits', 'dates']::text[]
where code = 'fresh_produce';

update public.marketplace_buyer_categories
set source_category_codes = array['nuts_dried']::text[]
where code = 'dried_goods';
