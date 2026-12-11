-- These RPCs do not need elevated privileges: service_role already has the required table grants.
alter function public.sarina_record_knowledge_gap(uuid,uuid,uuid,text,text,text,text,text,text,text,text) security invoker;
alter function public.sarina_list_knowledge_gap_inbox(integer) security invoker;
