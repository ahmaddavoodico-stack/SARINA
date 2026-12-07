create unique index if not exists sarina_manus_research_one_report_per_mission_uidx
on public.sarina_manus_market_research_drafts (external_mission_id)
where external_mission_id is not null;

comment on index public.sarina_manus_research_one_report_per_mission_uidx
is 'Prevents duplicate Manus research reports for the same external mission; retries update the private pending draft.';