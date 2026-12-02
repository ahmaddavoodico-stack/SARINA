-- Restore the minimum INSERT grants required by existing owner-scoped RLS policies.
-- RLS remains the authorization boundary: owners may create only pending expert
-- profiles/credentials and specialist seller requests for their own accounts.

begin;

grant insert on table public.expert_profiles to authenticated;
grant insert on table public.expert_credentials to authenticated;
grant insert on table public.marketplace_sellers to authenticated;

commit;
