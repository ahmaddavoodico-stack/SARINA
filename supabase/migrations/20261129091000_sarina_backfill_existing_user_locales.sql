-- Restore the language choice previously stored in Supabase Auth metadata.
-- The older profile trigger did not copy preferred_language into public.users.
BEGIN;
UPDATE public.users AS u
SET
  preferred_language = lower(split_part(a.raw_user_meta_data ->> 'preferred_language', '-', 1)),
  conversation_locale = CASE lower(split_part(a.raw_user_meta_data ->> 'preferred_language', '-', 1))
    WHEN 'fa' THEN 'fa-IR' WHEN 'ar' THEN 'ar' WHEN 'az' THEN 'az-Latn-AZ'
    WHEN 'en' THEN 'en' ELSE u.conversation_locale END,
  ui_locale = CASE lower(split_part(a.raw_user_meta_data ->> 'preferred_language', '-', 1))
    WHEN 'fa' THEN 'fa-IR' WHEN 'ar' THEN 'ar' WHEN 'az' THEN 'az-Latn-AZ'
    WHEN 'en' THEN 'en' ELSE u.ui_locale END,
  voice_locale = CASE lower(split_part(a.raw_user_meta_data ->> 'preferred_language', '-', 1))
    WHEN 'fa' THEN 'fa-IR' WHEN 'ar' THEN 'ar' WHEN 'az' THEN 'az-Latn-AZ'
    WHEN 'en' THEN 'en' ELSE u.voice_locale END
FROM auth.users AS a
WHERE a.id = u.auth_user_id
  AND lower(split_part(a.raw_user_meta_data ->> 'preferred_language', '-', 1)) IN ('fa','ar','az','en')
  AND (
    u.preferred_language <> lower(split_part(a.raw_user_meta_data ->> 'preferred_language', '-', 1))
    OR (u.conversation_locale = 'en' AND lower(split_part(a.raw_user_meta_data ->> 'preferred_language', '-', 1)) <> 'en')
  );
COMMIT;
