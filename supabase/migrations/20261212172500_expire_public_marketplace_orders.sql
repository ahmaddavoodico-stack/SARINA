create or replace function public.expire_public_marketplace_orders()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
  v_item record;
  v_expired integer := 0;
begin
  for v_order in
    select id, seller_id, order_number, status, stock_reserved_at
    from public.marketplace_orders
    where order_source = 'public_site'
      and status in ('pending_seller_confirmation', 'awaiting_payment')
      and reservation_expires_at <= now()
    order by reservation_expires_at
    for update skip locked
  loop
    if v_order.status = 'awaiting_payment' and v_order.stock_reserved_at is not null then
      select product_id, quantity into v_item
      from public.marketplace_order_items
      where order_id = v_order.id
      order by created_at
      limit 1;

      if found and v_item.product_id is not null then
        update public.marketplace_products
        set reserved_qty = greatest(0, coalesce(reserved_qty, 0) - v_item.quantity)
        where id = v_item.product_id and seller_id = v_order.seller_id;
      end if;
    end if;

    update public.marketplace_orders
    set status = 'cancelled',
        stock_reserved_at = null,
        fulfillment_status = 'not_arranged',
        seller_note = case
          when v_order.status = 'awaiting_payment'
            then 'مهلت پرداخت و رزرو موجودی پایان یافت؛ سفارش به‌صورت خودکار لغو شد.'
          else 'مهلت تأیید فروشنده پایان یافت؛ سفارش به‌صورت خودکار لغو شد.'
        end
    where id = v_order.id;

    update public.sarina_companion_notifications
    set title = 'مهلت سفارش پایان یافت',
        message_text = 'مهلت سفارش ' || v_order.order_number || ' پایان یافت و سفارش به‌صورت خودکار لغو شد.',
        payload = coalesce(payload, '{}'::jsonb) || jsonb_build_object(
          'order_id', v_order.id,
          'order_number', v_order.order_number,
          'status', 'cancelled',
          'expiration_reason', 'reservation_timeout'
        )
    where source_order_id = v_order.id;

    v_expired := v_expired + 1;
  end loop;

  return v_expired;
end;
$$;

revoke all on function public.expire_public_marketplace_orders() from public, anon, authenticated;
grant execute on function public.expire_public_marketplace_orders() to service_role;

do $$
declare
  v_job_id bigint;
begin
  select jobid into v_job_id
  from cron.job
  where jobname = 'sarina-expire-public-marketplace-orders'
  limit 1;
  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;
  perform cron.schedule(
    'sarina-expire-public-marketplace-orders',
    '*/5 * * * *',
    'select public.expire_public_marketplace_orders();'
  );
end $$;
