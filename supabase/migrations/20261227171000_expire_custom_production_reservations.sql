create or replace function public.expire_public_marketplace_orders()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
  v_expired integer := 0;
begin
  for v_order in
    select id, seller_id, order_number, status
    from public.marketplace_orders
    where (
        order_source = 'public_site'
        or (order_source = 'app' and production_reserved_at is not null)
      )
      and status in ('pending_seller_confirmation', 'awaiting_invoice_confirmation', 'awaiting_payment')
      and reservation_expires_at <= now()
    order by reservation_expires_at
    for update skip locked
  loop
    update public.marketplace_orders
    set status = 'cancelled',
        fulfillment_status = 'not_arranged',
        seller_note = case
          when v_order.status in ('awaiting_invoice_confirmation', 'awaiting_payment')
            then 'مهلت تأیید صورت سفارش و رزرو موجودی یا ظرفیت تولید پایان یافت؛ سفارش به‌صورت خودکار لغو شد.'
          else 'مهلت تأیید فروشنده پایان یافت؛ سفارش به‌صورت خودکار لغو شد.'
        end
    where id = v_order.id and status = v_order.status;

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
    update public.marketplace_invoices
    set status = 'void'
    where order_id = v_order.id and buyer_confirmed_at is null and status = 'issued';
    v_expired := v_expired + 1;
  end loop;
  return v_expired;
end;
$$;