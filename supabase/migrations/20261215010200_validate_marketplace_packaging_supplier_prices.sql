create or replace function private.validate_marketplace_packaging_option()
returns trigger language plpgsql security definer set search_path = public, private as $$
declare
  v_product public.marketplace_products%rowtype;
  v_material public.marketplace_products%rowtype;
  v_material_seller public.marketplace_sellers%rowtype;
begin
  select * into v_product from public.marketplace_products
  where id = new.product_id and seller_id = new.seller_id and market_section = 'farmer_products';
  if not found then raise exception 'PACKAGING_OPTION_PRODUCT_NOT_OWNED'; end if;
  if new.packaging_type <> 'bulk' then
    select * into v_material from public.marketplace_products
    where id = new.packaging_product_id and market_section = 'company_supplies'
      and status = 'published' and price is not null;
    if not found then raise exception 'PACKAGING_SUPPLY_NOT_AVAILABLE'; end if;
    select * into v_material_seller from public.marketplace_sellers
    where id = v_material.seller_id and verification_status = 'verified'
      and seller_type in ('company','specialist');
    if not found then raise exception 'PACKAGING_SUPPLIER_NOT_VERIFIED'; end if;
    if upper(trim(v_material.currency::text)) <> upper(trim(new.currency::text)) then
      raise exception 'PACKAGING_CURRENCY_MISMATCH';
    end if;
    new.packaging_unit_cost := v_material.price;
    new.cost_snapshot_at := now();
  else
    new.packaging_product_id := null;
    new.packaging_unit_cost := 0;
    new.cost_snapshot_at := null;
  end if;
  new.updated_at := now();
  return new;
end; $$;
revoke all on function private.validate_marketplace_packaging_option() from public, anon, authenticated;
drop trigger if exists marketplace_packaging_option_validate on public.marketplace_product_packaging_options;
create trigger marketplace_packaging_option_validate before insert or update
on public.marketplace_product_packaging_options for each row
execute function private.validate_marketplace_packaging_option();