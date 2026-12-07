drop policy if exists marketplace_conversations_participant_read on public.marketplace_conversations;
create policy marketplace_conversations_participant_read on public.marketplace_conversations
for select to authenticated
using (
  buyer_user_id = public.current_sarina_user_id()
  or private.marketplace_seller_is_owner(seller_id)
  or (
    produce_offer_id is not null
    and exists (
      select 1
      from public.marketplace_buyer_requirements b
      join public.organization_members om on om.organization_id = b.organization_id
      join public.organizations org on org.id = om.organization_id
      where b.id = marketplace_conversations.buyer_requirement_id
        and om.user_id = public.current_sarina_user_id()
        and om.status = 'active'
        and org.status = 'active'
    )
  )
);

drop policy if exists marketplace_messages_participant_read on public.marketplace_messages;
create policy marketplace_messages_participant_read on public.marketplace_messages
for select to authenticated
using (
  exists (
    select 1 from public.marketplace_conversations c
    where c.id = marketplace_messages.conversation_id
      and (
        c.buyer_user_id = public.current_sarina_user_id()
        or private.marketplace_seller_is_owner(c.seller_id)
        or (
          c.produce_offer_id is not null
          and exists (
            select 1
            from public.marketplace_buyer_requirements b
            join public.organization_members om on om.organization_id = b.organization_id
            join public.organizations org on org.id = om.organization_id
            where b.id = c.buyer_requirement_id
              and om.user_id = public.current_sarina_user_id()
              and om.status = 'active'
              and org.status = 'active'
          )
        )
      )
  )
);

create or replace function public.create_marketplace_produce_conversation(
  p_offer_id uuid, p_buyer_requirement_id uuid
) returns uuid
language plpgsql security definer set search_path = public, private, pg_temp
as $function$
declare
  v_user_id uuid;
  v_offer public.marketplace_produce_offers%rowtype;
  v_buyer public.marketplace_buyer_requirements%rowtype;
  v_conversation_id uuid;
begin
  v_user_id := public.current_sarina_user_id();
  if auth.uid() is null or v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select o.* into v_offer
  from public.marketplace_produce_offers o
  join public.marketplace_products p on p.id = o.product_id and p.status = 'published'
  join public.marketplace_sellers s on s.id = o.seller_id and s.verification_status = 'verified'
  where o.id = p_offer_id and o.offer_status = 'published' and o.farmer_approved_at is not null;
  if not found then raise exception 'Produce offer is not available' using errcode = 'P0002'; end if;
  select b.* into v_buyer
  from public.marketplace_buyer_requirements b
  join public.organizations org on org.id = b.organization_id
  where b.id = p_buyer_requirement_id and b.status = 'open'
    and org.status = 'active' and org.organization_type in ('company','supplier','buyer');
  if not found then raise exception 'Buyer requirement is not available' using errcode = 'P0002'; end if;
  if private.marketplace_seller_is_owner(v_offer.seller_id)
     and exists (
       select 1 from public.organization_members om
       where om.organization_id = v_buyer.organization_id
         and om.user_id = v_user_id and om.status = 'active'
     ) then
    raise exception 'Buyer and farmer must be different accounts' using errcode = '22023';
  end if;
  if v_user_id <> v_buyer.buyer_user_id
     and not private.marketplace_seller_is_owner(v_offer.seller_id)
     and not exists (
       select 1 from public.organization_members om
       join public.organizations org on org.id = om.organization_id
       where om.organization_id = v_buyer.organization_id
         and om.user_id = v_user_id and om.status = 'active' and org.status = 'active'
     ) then
    raise exception 'Not a participant in this marketplace match' using errcode = '42501';
  end if;
  insert into public.marketplace_conversations
    (quote_request_id, buyer_user_id, seller_id, produce_offer_id, buyer_requirement_id)
  values (null, v_buyer.buyer_user_id, v_offer.seller_id, v_offer.id, v_buyer.id)
  on conflict (produce_offer_id, buyer_requirement_id)
    where produce_offer_id is not null and buyer_requirement_id is not null
    do nothing;
  select id into v_conversation_id from public.marketplace_conversations
  where produce_offer_id = v_offer.id and buyer_requirement_id = v_buyer.id;
  return v_conversation_id;
end;
$function$;
revoke all on function public.create_marketplace_produce_conversation(uuid, uuid) from public, anon;
grant execute on function public.create_marketplace_produce_conversation(uuid, uuid) to authenticated;

create or replace function public.send_marketplace_produce_message(
  p_conversation_id uuid, p_message text
) returns uuid
language plpgsql security definer set search_path = public, private, pg_temp
as $function$
declare
  v_user_id uuid;
  v_conversation public.marketplace_conversations%rowtype;
  v_message_id uuid;
begin
  v_user_id := public.current_sarina_user_id();
  if auth.uid() is null or v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_message is null or char_length(btrim(p_message)) not between 1 and 5000 then
    raise exception 'Message must contain 1 to 5000 characters' using errcode = '22023';
  end if;
  select * into v_conversation from public.marketplace_conversations
  where id = p_conversation_id and produce_offer_id is not null;
  if not found then raise exception 'Produce conversation not found' using errcode = 'P0002'; end if;
  if v_user_id <> v_conversation.buyer_user_id
     and not private.marketplace_seller_is_owner(v_conversation.seller_id)
     and not exists (
       select 1
       from public.marketplace_buyer_requirements b
       join public.organization_members om on om.organization_id = b.organization_id
       join public.organizations org on org.id = om.organization_id
       where b.id = v_conversation.buyer_requirement_id
         and om.user_id = v_user_id and om.status = 'active' and org.status = 'active'
     ) then
    raise exception 'Not a participant in this conversation' using errcode = '42501';
  end if;
  insert into public.marketplace_messages(conversation_id, sender_user_id, message_text)
  values (v_conversation.id, v_user_id, btrim(p_message))
  returning id into v_message_id;
  update public.marketplace_conversations set updated_at = now() where id = v_conversation.id;
  return v_message_id;
end;
$function$;
revoke all on function public.send_marketplace_produce_message(uuid, text) from public, anon;
grant execute on function public.send_marketplace_produce_message(uuid, text) to authenticated;

create or replace function public.mark_marketplace_messages_read(p_conversation_id uuid)
returns integer
language plpgsql security definer set search_path = public, private, pg_temp
as $function$
declare
  v_user_id uuid;
  v_updated integer;
begin
  v_user_id := public.current_sarina_user_id();
  if auth.uid() is null or v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.marketplace_conversations c
    where c.id = p_conversation_id
      and (
        c.buyer_user_id = v_user_id
        or private.marketplace_seller_is_owner(c.seller_id)
        or (
          c.produce_offer_id is not null
          and exists (
            select 1
            from public.marketplace_buyer_requirements b
            join public.organization_members om on om.organization_id = b.organization_id
            join public.organizations org on org.id = om.organization_id
            where b.id = c.buyer_requirement_id
              and om.user_id = v_user_id and om.status = 'active' and org.status = 'active'
          )
        )
      )
  ) then
    raise exception 'Not a participant in this conversation' using errcode = '42501';
  end if;
  update public.marketplace_messages set read_at = now()
  where conversation_id = p_conversation_id and sender_user_id <> v_user_id and read_at is null;
  get diagnostics v_updated = row_count;
  return v_updated;
end;
$function$;
revoke all on function public.mark_marketplace_messages_read(uuid) from public, anon;
grant execute on function public.mark_marketplace_messages_read(uuid) to authenticated;
