-- Allow each farmer to read only crop activity records for their own farms.
-- This is required for the farmer-facing financial summary to show recorded input costs.
create policy "farmers_read_own_crop_activities"
on public.crop_activities
for select
to authenticated
using (
  exists (
    select 1
    from public.farms f
    join public.users u on u.id = f.owner_user_id
    where f.id = crop_activities.farm_id
      and u.auth_user_id = (select auth.uid())
  )
);
