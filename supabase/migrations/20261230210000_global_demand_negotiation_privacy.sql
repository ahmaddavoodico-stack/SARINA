-- Keep buyer negotiation ceilings private while retaining server-side matching.
revoke select (target_unit_price, price_currency, max_shipping_cost, shipping_currency)
  on public.marketplace_buyer_requirements from authenticated;

comment on column public.marketplace_buyer_requirements.target_unit_price is
  'Private buyer negotiation ceiling; only the security-definer matcher may read it for scoring.';
comment on column public.marketplace_buyer_requirements.max_shipping_cost is
  'Private buyer freight budget; never expose it in public buyer-demand projections.';
