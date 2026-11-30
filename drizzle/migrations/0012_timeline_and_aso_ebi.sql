-- Day-of programme builder and aso-ebi fabric tracker. Both are plan-scoped and
-- guarded by owns_plan(plan_id), the same helper every other planning table uses.

CREATE TABLE public.plan_timeline (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.wedding_plans(id) ON DELETE CASCADE,
  ceremony text NOT NULL DEFAULT 'Traditional' CHECK (ceremony IN ('Traditional','White Wedding','Reception','Other')),
  title text NOT NULL,
  start_time text,
  duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
  owner text,
  notes text,
  done boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX plan_timeline_plan_idx ON public.plan_timeline(plan_id, ceremony, start_time);

REVOKE ALL ON public.plan_timeline FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plan_timeline TO authenticated;
GRANT ALL ON public.plan_timeline TO service_role;
ALTER TABLE public.plan_timeline ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owners read timeline" ON public.plan_timeline FOR SELECT TO authenticated USING (public.owns_plan(plan_id));
CREATE POLICY "owners add timeline" ON public.plan_timeline FOR INSERT TO authenticated WITH CHECK (public.owns_plan(plan_id));
CREATE POLICY "owners update timeline" ON public.plan_timeline FOR UPDATE TO authenticated USING (public.owns_plan(plan_id)) WITH CHECK (public.owns_plan(plan_id));
CREATE POLICY "owners delete timeline" ON public.plan_timeline FOR DELETE TO authenticated USING (public.owns_plan(plan_id));

CREATE TABLE public.aso_ebi_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.wedding_plans(id) ON DELETE CASCADE,
  name text NOT NULL,
  family_group text NOT NULL DEFAULT 'Bride''s family' CHECK (family_group IN ('Bride''s family','Groom''s family','Bridesmaids & groomsmen','Friends','Other')),
  fabric text,
  price numeric NOT NULL DEFAULT 0 CHECK (price >= 0),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  amount_paid numeric NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  distribution_status text NOT NULL DEFAULT 'Pending' CHECK (distribution_status IN ('Pending','Delivered','Picked up')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX aso_ebi_packages_plan_idx ON public.aso_ebi_packages(plan_id, family_group);

REVOKE ALL ON public.aso_ebi_packages FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.aso_ebi_packages TO authenticated;
GRANT ALL ON public.aso_ebi_packages TO service_role;
ALTER TABLE public.aso_ebi_packages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owners read aso ebi" ON public.aso_ebi_packages FOR SELECT TO authenticated USING (public.owns_plan(plan_id));
CREATE POLICY "owners add aso ebi" ON public.aso_ebi_packages FOR INSERT TO authenticated WITH CHECK (public.owns_plan(plan_id));
CREATE POLICY "owners update aso ebi" ON public.aso_ebi_packages FOR UPDATE TO authenticated USING (public.owns_plan(plan_id)) WITH CHECK (public.owns_plan(plan_id));
CREATE POLICY "owners delete aso ebi" ON public.aso_ebi_packages FOR DELETE TO authenticated USING (public.owns_plan(plan_id));
