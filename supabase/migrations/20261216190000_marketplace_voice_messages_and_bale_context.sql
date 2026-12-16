-- Shared seller conversation state and unprocessed voice-message attachments.
alter table public.marketplace_channel_identities
  add column if not exists active_buyer_inbox_thread_id uuid
  references public.marketplace_buyer_inbox_threads(id) on delete set null;

create index if not exists marketplace_channel_identities_active_thread_idx
  on public.marketplace_channel_identities(active_buyer_inbox_thread_id)
  where active_buyer_inbox_thread_id is not null;

alter table public.marketplace_buyer_inbox_messages
  add column if not exists message_type text not null default 'text',
  add column if not exists media_storage_path text,
  add column if not exists media_mime_type text,
  add column if not exists media_file_name text;

alter table public.marketplace_buyer_inbox_messages
  add constraint marketplace_buyer_inbox_messages_message_type_check
  check (message_type in ('text','voice'));

alter table public.marketplace_buyer_inbox_messages
  add constraint marketplace_buyer_inbox_messages_voice_media_check
  check (message_type <> 'voice' or media_storage_path is not null);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values (
  'marketplace-message-media',
  'marketplace-message-media',
  false,
  20971520,
  array['audio/webm','audio/ogg','audio/opus','audio/mpeg','audio/mp4','audio/aac','audio/wav','audio/x-wav']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- The bucket is intentionally private. Uploads and signed URLs are issued only
-- by authenticated Edge Functions using the service role.
