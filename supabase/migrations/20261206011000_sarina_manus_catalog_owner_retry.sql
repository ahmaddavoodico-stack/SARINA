drop policy if exists sarina_manus_catalog_tasks_owner_retry on public.sarina_manus_catalog_tasks;
create policy sarina_manus_catalog_tasks_owner_retry
  on public.sarina_manus_catalog_tasks
  for update
  to authenticated
  using (
    status = 'failed'
    and exists (
      select 1 from public.marketplace_sellers s
      join public.users u on u.id = s.owner_user_id
      where s.id = sarina_manus_catalog_tasks.seller_id
        and u.auth_user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.marketplace_manus_offer_briefs b
      where b.id = sarina_manus_catalog_tasks.consent_brief_id
        and b.status = 'shared'
    )
  )
  with check (
    status = 'queued'
    and exists (
      select 1 from public.marketplace_sellers s
      join public.users u on u.id = s.owner_user_id
      where s.id = sarina_manus_catalog_tasks.seller_id
        and u.auth_user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.marketplace_manus_offer_briefs b
      where b.id = sarina_manus_catalog_tasks.consent_brief_id
        and b.status = 'shared'
    )
  );

grant update (status, error_code, error_message, updated_at, claimed_at, last_activity_at, external_task_id, external_task_url, completed_at)
  on public.sarina_manus_catalog_tasks to authenticated;
