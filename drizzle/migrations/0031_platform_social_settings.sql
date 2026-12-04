-- Social channels, edited by an administrator instead of hard-coded in the header and footer.
--
-- One key per network (`social.eloity`, `social.instagram`, …) under `group_name = 'Social'`,
-- plus a `social.<network>.enabled` boolean so a channel can be hidden without losing the URL
-- an admin typed. Blank URLs are omitted by the UI; `ON CONFLICT DO NOTHING` keeps admin edits
-- when this file is replayed.
--
-- Eloity is a recognised Nigerian social host for vendors (see `src/lib/vendor-verification.ts`)
-- and the platform's own profile is seeded alongside Instagram, TikTok and Facebook.

INSERT INTO public.platform_settings (key, value, label, group_name) VALUES
  ('social.eloity', to_jsonb('https://eloity.com/9jaweddingplanner'::text), 'Eloity profile', 'Social'),
  ('social.instagram', to_jsonb('https://instagram.com/9jaweddingplanner'::text), 'Instagram profile', 'Social'),
  ('social.tiktok', to_jsonb('https://tiktok.com/@9jaweddingplanner'::text), 'TikTok handle', 'Social'),
  ('social.facebook', to_jsonb('https://facebook.com/9jaweddingplanner'::text), 'Facebook page', 'Social'),
  ('social.x', to_jsonb(''::text), 'X / Twitter profile', 'Social'),
  ('social.youtube', to_jsonb(''::text), 'YouTube channel', 'Social'),
  ('social.eloity.enabled', to_jsonb(true), 'Eloity shown', 'Social'),
  ('social.instagram.enabled', to_jsonb(true), 'Instagram shown', 'Social'),
  ('social.tiktok.enabled', to_jsonb(true), 'TikTok shown', 'Social'),
  ('social.facebook.enabled', to_jsonb(true), 'Facebook shown', 'Social'),
  ('social.x.enabled', to_jsonb(true), 'X / Twitter shown', 'Social'),
  ('social.youtube.enabled', to_jsonb(true), 'YouTube shown', 'Social')
ON CONFLICT (key) DO NOTHING;
