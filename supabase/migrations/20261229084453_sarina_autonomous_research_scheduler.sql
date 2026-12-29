-- Autonomous daily public research program for SARINA.
-- The scheduler token is generated inside Vault; it is never stored in source control.
begin;
create extension if not exists pg_net with schema extensions;
alter table public.sarina_manus_shared_research_topics
  add column if not exists research_domain text not null default 'market' check (research_domain in ('market','agronomy')),
  add column if not exists research_brief text,
  add column if not exists autonomous boolean not null default false;
alter table public.sci_external_missions
  add column if not exists shared_topic_key text references public.sarina_manus_shared_research_topics(topic_key) on delete set null;
create table if not exists public.sarina_autonomous_research_catalog (
  topic_code text primary key,
  research_domain text not null check (research_domain in ('market','agronomy')),
  product_name text not null,
  variety text,
  target_markets text[] not null default '{}',
  research_brief text not null,
  priority integer not null default 50 check (priority between 1 and 100),
  enabled boolean not null default true,
  last_selected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.sarina_autonomous_research_catalog enable row level security;
revoke all on public.sarina_autonomous_research_catalog from public, anon, authenticated;
grant select, insert, update, delete on public.sarina_autonomous_research_catalog to service_role;
insert into public.sarina_autonomous_research_catalog
(topic_code,research_domain,product_name,variety,target_markets,research_brief,priority) values
('barhi_global_trade','market','خرمای برحی','Barhi',array['China','Malaysia','India','Pakistan','Singapore','Russia','Tajikistan'],'تحلیل به‌روز تجارت جهانی خرمای برحی: کشورهای واردکننده با شواهد گمرکی، تقاضا و بخش‌های خریدار، قیمت خرده‌فروشی و عمده‌فروشی کاملاً تفکیک‌شده، استانداردها و الزامات واردات، رقبا، بسته‌بندی، فصل عرضه و لجستیک. قیمت‌ها باید تاریخ، واحد، نوع قیمت و منبع قابل بررسی داشته باشند.',95),
('date_market_access','market','خرما','Date varieties',array['United Arab Emirates','Saudi Arabia','Germany','United Kingdom','Turkey'],'بررسی تطبیقی دسترسی بازار خرما در بازارهای هدف: مقررات رسمی واردات و قرنطینه، استانداردهای کیفیت و باقیمانده، الزامات بسته‌بندی و برچسب، مسیرهای حمل، هزینه‌های قابل استناد و فرصت‌های ورود. ارقام مختلف خرما را با هم خلط نکن.',85),
('fresh_produce_trade','market','میوه و سبزی تازه','Fresh produce',array['Germany','Russia','United Arab Emirates','Malaysia'],'تحلیل روند تجارت محصولات تازه و فرصت‌های صادراتی: واردات رسمی، فصل‌های کمبود و وفور، استانداردهای بهداشتی و بسته‌بندی، زنجیره سرد، قیمت عمده و خرده به‌صورت جداگانه و شواهد معتبر.',70),
('agri_export_rules','market','محصولات کشاورزی صادراتی','Export compliance',array['European Union','China','Russia','Gulf Cooperation Council'],'پایش تغییرات مقررات رسمی واردات محصولات کشاورزی، گواهی‌های بهداشت نباتی، باقیمانده سموم، ردیابی، برچسب‌گذاری و الزامات گمرکی. فقط مقررات دارای منبع رسمی را قطعی اعلام کن و تاریخ اعتبار را ثبت کن.',90),
('date_palm_salinity','agronomy','نخل خرما','Salinity and drainage',array[]::text[],'مرور شواهد علمی و راهنمایی‌های دانشگاهی درباره اثر شوری آب و خاک بر نخل خرما، مدیریت زهکشی، آبشویی، کیفیت آب، شاخص‌های پایش و محدودیت‌های توصیه‌ها. مقادیر آستانه را با منبع و شرایط آزمایش گزارش کن؛ از تجویز نسخه عمومی بدون داده مزرعه خودداری کن.',98),
('date_palm_irrigation','agronomy','نخل خرما','Irrigation efficiency',array[]::text[],'تحقیق درباره نیاز آبی نخل خرما در مراحل رشد، روش‌های آبیاری کارآمد، زمان‌بندی بر پایه اقلیم و خاک، مدیریت آب شور و سنجش بهره‌وری آب. یافته‌های پژوهشی را از توصیه‌های محلی و داده‌های مزرعه تفکیک کن.',92),
('date_palm_ipm','agronomy','نخل خرما','Integrated pest management',array[]::text[],'پایش علمی آفات و بیماری‌های مهم نخل خرما، تشخیص افتراقی علائم، روش‌های پیشگیری و مدیریت تلفیقی، پایش و آستانه اقدام. سموم و دوزها را فقط با مجوز و برچسب رسمی کشور مربوطه ذکر کن.',88),
('orchard_soil_nutrition','agronomy','باغ‌های خرما و میوه','Soil and nutrition',array[]::text[],'مرور پژوهش‌های معتبر درباره تغذیه نخل خرما، آزمون خاک و برگ، نقش ماده آلی، شوری و تعادل عناصر. هر مقدار کود یا اصلاح‌کننده را فقط همراه با منبع، شرایط خاک، سن درخت و روش اندازه‌گیری بیان کن.',80)
on conflict (topic_code) do update set research_domain=excluded.research_domain,product_name=excluded.product_name,variety=excluded.variety,target_markets=excluded.target_markets,research_brief=excluded.research_brief,priority=excluded.priority,updated_at=now();
create or replace function public.sarina_prepare_autonomous_research_topics()
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare r record; v_topic_key text; v_created integer := 0; v_selected jsonb := '[]'::jsonb; v_today text := (now() at time zone 'UTC')::date::text;
begin
  for r in
    select c.* from public.sarina_autonomous_research_catalog c
    where c.enabled and (c.last_selected_at is null or c.last_selected_at < now() - interval '20 hours')
      and not exists (select 1 from public.sarina_manus_shared_research_topics t
        where t.autonomous and t.research_domain=c.research_domain and t.status in ('queued','dispatching','dispatched','report_received')
          and t.updated_at > now() - interval '45 days' and t.research_brief=c.research_brief)
    order by c.research_domain,c.last_selected_at nulls first,c.priority desc,c.topic_code
    limit 20
  loop
    if not exists (select 1 from jsonb_array_elements(v_selected) x where x->>'domain'=r.research_domain) then
      v_topic_key := encode(extensions.digest(r.topic_code || ':' || v_today,'sha256'),'hex');
      insert into public.sarina_manus_shared_research_topics(topic_key,product_name,variety,target_markets,status,request_count,priority_score,first_requested_at,last_requested_at,research_domain,research_brief,autonomous,priority_boost,priority_reason)
      values(v_topic_key,r.product_name,r.variety,r.target_markets,'queued',1,100+r.priority,now(),now(),r.research_domain,r.research_brief,true,0,'Autonomous daily knowledge program')
      on conflict(topic_key) do nothing;
      get diagnostics v_created = row_count;
      if v_created > 0 then
        v_selected := v_selected || jsonb_build_array(jsonb_build_object('topic_code',r.topic_code,'domain',r.research_domain,'topic_key',v_topic_key));
        update public.sarina_autonomous_research_catalog set last_selected_at=now(),updated_at=now() where topic_code=r.topic_code;
      end if;
    end if;
  end loop;
  return jsonb_build_object('ok',true,'created',jsonb_array_length(v_selected),'topics',v_selected);
end;
$function$;
create or replace function public.sarina_verify_autonomous_research_scheduler_token(p_token text)
returns boolean language sql security definer set search_path = '' as $function$
  select coalesce(auth.jwt()->>'role'='service_role' and p_token is not null and char_length(p_token)>=32
    and p_token=(select decrypted_secret from vault.decrypted_secrets where name='sarina_autonomous_research_scheduler_token' limit 1),false);
$function$;
revoke all on function public.sarina_prepare_autonomous_research_topics() from public,anon,authenticated;
revoke all on function public.sarina_verify_autonomous_research_scheduler_token(text) from public,anon,authenticated;
grant execute on function public.sarina_prepare_autonomous_research_topics() to service_role;
grant execute on function public.sarina_verify_autonomous_research_scheduler_token(text) to service_role;
do $vault$ begin
  if not exists(select 1 from vault.decrypted_secrets where name='sarina_autonomous_research_scheduler_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'sarina_autonomous_research_scheduler_token','Private token for scheduled SARINA autonomous Manus research worker');
  end if;
end; $vault$;
select cron.unschedule(jobid) from cron.job where jobname='sarina-autonomous-manus-research';
select cron.schedule('sarina-autonomous-manus-research','15 7 * * *',$cron$
  select public.sarina_prepare_autonomous_research_topics();
  select net.http_post(
    url:='https://wwgkiclcpgpdktneovrx.supabase.co/functions/v1/sarina-autonomous-research-worker',
    headers:=jsonb_build_object('Content-Type','application/json','x-sarina-scheduler-token',(select decrypted_secret from vault.decrypted_secrets where name='sarina_autonomous_research_scheduler_token')),
    body:=jsonb_build_object('trigger','daily_cron','requested_at',now()),
    timeout_milliseconds:=10000
  );
$cron$);
commit;