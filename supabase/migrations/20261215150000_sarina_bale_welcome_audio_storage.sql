-- Shared, server-only welcome audio used by the Bale webhook.
-- No client policies are added; Edge Functions access this private bucket with service role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sarina-shared-audio',
  'sarina-shared-audio',
  false,
  10485760,
  array['audio/wav']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
