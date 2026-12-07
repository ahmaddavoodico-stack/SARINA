begin;
-- Phase 1 stops at the cart. Prevent authenticated clients from creating
-- orders or inventory reservations through direct RPC calls until the
-- payment/transaction architecture is explicitly approved and implemented.
revoke all on function public.create_marketplace_order(uuid, jsonb, text) from public, anon, authenticated;
revoke all on function public.cancel_marketplace_order(uuid) from public, anon, authenticated;
commit;