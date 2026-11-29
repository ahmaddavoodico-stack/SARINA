-- SARINA: independent user interface, conversation, and voice locales.
-- Existing preferred_language remains as a backward-compatible base-language field.
BEGIN;
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS ui_locale text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS conversation_locale text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS voice_locale text NOT NULL DEFAULT 'en';
UPDATE public.users
SET
  conversation_locale = CASE lower(coalesce(nullif(preferred_language, ''), 'en'))
    WHEN 'fa' THEN 'fa-IR' WHEN 'ar' THEN 'ar' WHEN 'az' THEN 'az-Latn-AZ' WHEN 'en' THEN 'en' ELSE 'en' END,
  ui_locale = CASE lower(coalesce(nullif(preferred_language, ''), 'en'))
    WHEN 'fa' THEN 'fa-IR' WHEN 'ar' THEN 'ar' WHEN 'az' THEN 'az-Latn-AZ' WHEN 'en' THEN 'en' ELSE 'en' END,
  voice_locale = CASE lower(coalesce(nullif(preferred_language, ''), 'en'))
    WHEN 'fa' THEN 'fa-IR' WHEN 'ar' THEN 'ar' WHEN 'az' THEN 'az-Latn-AZ' WHEN 'en' THEN 'en' ELSE 'en' END;
ALTER TABLE public.users
  ADD CONSTRAINT users_ui_locale_bcp47_check CHECK (ui_locale ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$'),
  ADD CONSTRAINT users_conversation_locale_bcp47_check CHECK (conversation_locale ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$'),
  ADD CONSTRAINT users_voice_locale_bcp47_check CHECK (voice_locale ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$');
CREATE OR REPLACE FUNCTION private.handle_new_auth_user_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  submitted_phone text;
  submitted_username text;
  submitted_livestock text[];
  submitted_shop boolean;
  submitted_conversation_locale text;
  submitted_ui_locale text;
  submitted_voice_locale text;
BEGIN
  submitted_phone := coalesce(nullif(btrim(new.phone), ''), nullif(btrim(new.raw_user_meta_data ->> 'phone_e164'), ''));
  submitted_username := nullif(lower(btrim(new.raw_user_meta_data ->> 'username')), '');
  submitted_livestock := CASE WHEN jsonb_typeof(new.raw_user_meta_data -> 'livestock_types') = 'array'
    THEN ARRAY(SELECT jsonb_array_elements_text(new.raw_user_meta_data -> 'livestock_types')) ELSE '{}'::text[] END;
  submitted_shop := CASE WHEN jsonb_typeof(new.raw_user_meta_data -> 'has_shop') = 'boolean'
    THEN (new.raw_user_meta_data ->> 'has_shop')::boolean ELSE NULL END;
  submitted_conversation_locale := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'conversation_locale'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'preferred_language'), ''), 'en');
  IF submitted_conversation_locale !~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$' THEN submitted_conversation_locale := 'en'; END IF;
  submitted_ui_locale := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'ui_locale'), ''), submitted_conversation_locale);
  IF submitted_ui_locale !~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$' THEN submitted_ui_locale := submitted_conversation_locale; END IF;
  submitted_voice_locale := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'voice_locale'), ''), submitted_conversation_locale);
  IF submitted_voice_locale !~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$' THEN submitted_voice_locale := submitted_conversation_locale; END IF;
  IF nullif(new.email, '') IS NULL AND submitted_phone IS NULL THEN RETURN new; END IF;
  INSERT INTO public.users (
    auth_user_id, email, phone_e164, full_name, username, registration_track, livestock_types, has_shop,
    organization_region, organization_region_scope, preferred_language, ui_locale, conversation_locale, voice_locale
  ) VALUES (
    new.id, nullif(new.email, ''), submitted_phone,
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(lower(btrim(new.raw_user_meta_data ->> 'username')), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'registration_track'), ''),
    submitted_livestock, submitted_shop,
    nullif(btrim(new.raw_user_meta_data ->> 'organization_region'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'organization_region_scope'), ''),
    split_part(submitted_conversation_locale, '-', 1),
    submitted_ui_locale, submitted_conversation_locale, submitted_voice_locale
  )
  ON CONFLICT (auth_user_id) DO UPDATE SET
    email = excluded.email,
    phone_e164 = coalesce(excluded.phone_e164, public.users.phone_e164),
    full_name = coalesce(excluded.full_name, public.users.full_name),
    username = coalesce(excluded.username, public.users.username),
    registration_track = coalesce(excluded.registration_track, public.users.registration_track),
    livestock_types = CASE WHEN cardinality(excluded.livestock_types) > 0 THEN excluded.livestock_types ELSE public.users.livestock_types END,
    has_shop = coalesce(excluded.has_shop, public.users.has_shop),
    organization_region = coalesce(excluded.organization_region, public.users.organization_region),
    organization_region_scope = coalesce(excluded.organization_region_scope, public.users.organization_region_scope),
    preferred_language = excluded.preferred_language,
    ui_locale = excluded.ui_locale,
    conversation_locale = excluded.conversation_locale,
    voice_locale = excluded.voice_locale;
  RETURN new;
END;
$function$;
COMMIT;
