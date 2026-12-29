-- Avoid selecting two extra autonomous topics on each scheduled run.
-- The Edge Function owns the single planner invocation.
select cron.schedule(
  'sarina-autonomous-manus-research',
  '15 7 * * *',
  $cron$
    select net.http_post(
      url := 'https://wwgkiclcpgpdktneovrx.supabase.co/functions/v1/sarina-autonomous-research-worker',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'x-sarina-scheduler-token',
        (select decrypted_secret from vault.decrypted_secrets where name='sarina_autonomous_research_scheduler_token')
      ),
      body := jsonb_build_object('trigger','daily_cron','requested_at',now()),
      timeout_milliseconds := 10000
    );
  $cron$
);