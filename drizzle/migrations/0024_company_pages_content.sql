-- 0024: seed the company pages — About, How It Works and Contact — as data.
-- Same shape as migration 0023: published pages plus enabled sections, and both inserts
-- are DO NOTHING so re-running never overwrites an edit made in the admin editor.

INSERT INTO public.content_pages (slug, title, group_name, nav_label, nav_location, summary, sort, published) VALUES
  ('about', 'About', 'Company', 'About us', 'none',
   'Why the platform exists and how it treats your plan, your vendors and the AI suggestions.', 70, true),
  ('how-it-works', 'How It Works', 'Company', 'How It Works', 'none',
   'The four steps from creating an account to tracking the budget and booking vendors.', 80, true),
  ('contact', 'Contact', 'Company', 'Contact', 'none',
   'The official email, support hours, office and message form for the platform team.', 90, true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.content_sections (page_id, key, kind, eyebrow, heading, body, cta_label, cta_href, sort)
SELECT p.id, s.k, s.kind, s.eyebrow, s.heading, s.body, s.cta_label, s.cta_href, s.sort
FROM public.content_pages p
JOIN (VALUES
  -- About ---------------------------------------------------------------------------
  ('about', 'intro', 'hero', $q$About us$q$, $q$Built for Nigerian celebrations$q$,
   $q$Introductions, traditional rites, church or court ceremonies, receptions and aso ebi — Nigerian weddings have many moving parts.$q$,
   NULL, NULL, 10),
  ('about', 'story', 'text', NULL, NULL,
   $q$9Ja Wedding Planner brings your planning into one place. Each wedding plan keeps its own budget, checklist, guests, team, vendors and bookings, so nothing gets mixed up.
Our AI assistant uses the details you save to suggest a plan, estimated budget and timeline. Its costs are always estimates — never confirmed quotes.
Vendors are reviewed before they appear in search, and we only ever show genuine information that vendors provide themselves.$q$,
   NULL, NULL, 20),

  -- How it works --------------------------------------------------------------------
  ('how-it-works', 'intro', 'hero', $q$How it works$q$, $q$From engagement to 'I do'$q$, NULL,
   NULL, NULL, 10),
  ('how-it-works', 'steps', 'features', NULL, NULL,
   $q$Create your account | Register as a client with your email. Confirm it and you're in.
Start a wedding plan | Add couple names, hashtag, date, location, guest count and budget. You can run more than one plan.
Plan with AI | Get an estimated budget, vendor list, timeline and checklist tailored to traditional, white or combined weddings.
Track & book | Track every naira, manage guests and your team, save vendors and send booking requests.$q$,
   NULL, NULL, 20),
  ('how-it-works', 'cta', 'cta', NULL, NULL, NULL,
   $q$PLAN MY WEDDING$q$, $q$/register/couple$q$, 30),

  -- Contact -------------------------------------------------------------------------
  ('contact', 'intro', 'hero', $q$Contact$q$, $q$We'd love to hear from you$q$,
   $q$Real people, Nigerian wedding expertise. Reach the 9Ja Wedding Planner team directly.$q$,
   NULL, NULL, 10),
  ('contact', 'channels', 'cards', NULL, NULL,
   $q$Official email | 9jaweddingplanner@Gmail.com | Replies within one business day. | mailto:9jaweddingplanner@Gmail.com
Support hotline | +234 800 000 0000 (support line — coming soon) | Placeholder number until the support line goes live. |
Office | Lagos, Nigeria | Visits by appointment only. |
Support hours | Monday – Saturday, 8:00 AM – 6:00 PM WAT | Closed on Sundays and public holidays. |$q$,
   NULL, NULL, 20)
) AS s(slug, k, kind, eyebrow, heading, body, cta_label, cta_href, sort) ON s.slug = p.slug
ON CONFLICT (page_id, key) DO NOTHING;
