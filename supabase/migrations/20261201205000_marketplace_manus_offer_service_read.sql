grant select on public.marketplace_manus_offer_briefs to service_role;
comment on column public.sarina_manus_market_research_drafts.produce_offer_id is
  'Optional link to a farmer-owned produce offer; Manus may set it only when an active farmer-consented brief exists.';
