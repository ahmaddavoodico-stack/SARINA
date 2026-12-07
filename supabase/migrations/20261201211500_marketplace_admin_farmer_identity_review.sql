create or replace function public.admin_list_marketplace_review_queue()
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  v_sellers jsonb;
  v_products jsonb;
begin
  if auth.uid() is null or not private.is_sarina_admin() then
    raise exception 'Central administrator access required' using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'seller_type', s.seller_type,
        'owner_user_id', s.owner_user_id,
        'owner_name', u.full_name,
        'owner_email', u.email,
        'owner_phone', u.phone_e164,
        'organization_id', s.organization_id,
        'display_name', s.display_name,
        'legal_name', s.legal_name,
        'description', s.description,
        'country_code', s.country_code,
        'region', s.region,
        'city', s.city,
        'contact_email', s.contact_email,
        'contact_phone', s.contact_phone,
        'website_url', s.website_url,
        'verification_status', s.verification_status,
        'verification_notes', s.verification_notes,
        'created_at', s.created_at
      ) order by s.created_at
    ),
    '[]'::jsonb
  )
  into v_sellers
  from public.marketplace_sellers s
  left join public.users u on u.id = s.owner_user_id
  where s.verification_status = 'pending';

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'seller_id', p.seller_id,
        'seller_name', s.display_name,
        'seller_type', s.seller_type,
        'category_name', c.name_fa,
        'category_code', c.code,
        'name', p.name,
        'description', p.description,
        'specifications', p.specifications,
        'license_reference', p.license_reference,
        'regulatory_metadata', p.regulatory_metadata,
        'regulated', p.regulated,
        'regulatory_status', p.regulatory_status,
        'status', p.status,
        'created_at', p.created_at
      ) order by p.created_at
    ),
    '[]'::jsonb
  )
  into v_products
  from public.marketplace_products p
  join public.marketplace_sellers s on s.id = p.seller_id
  join public.marketplace_categories c on c.id = p.category_id
  where (p.regulated or c.code = 'crop_protection')
    and p.regulatory_status in ('not_reviewed', 'pending_review');

  return jsonb_build_object('pending_sellers', v_sellers, 'pending_products', v_products);
end;
$function$;
