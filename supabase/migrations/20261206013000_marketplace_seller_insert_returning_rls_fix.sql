-- Fix owner-scoped seller profile INSERT ... RETURNING.
-- The old SELECT policy called marketplace_seller_is_owner(id), which queries
-- marketplace_sellers again. During INSERT ... RETURNING the just-inserted row
-- is not reliably visible to that STABLE helper, so the pending owner row is
-- rejected by the SELECT policy. Resolve ownership directly through the
-- authenticated user's own SARINA profile instead; this preserves the same
-- owner-only visibility without weakening public access.
drop policy if exists marketplace_sellers_read on public.marketplace_sellers;

create policy marketplace_sellers_read
on public.marketplace_sellers
for select
to authenticated
using (
  verification_status = 'verified'
  or exists (
    select 1
    from public.users u
    where u.id = marketplace_sellers.owner_user_id
      and u.auth_user_id = (select auth.uid())
  )
);
