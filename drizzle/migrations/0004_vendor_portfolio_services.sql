CREATE TABLE public.portfolio_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  caption text NOT NULL DEFAULT '',
  category text,
  images text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (cardinality(images) BETWEEN 1 AND 10)
);
CREATE INDEX portfolio_posts_vendor_idx ON public.portfolio_posts(vendor_id, created_at DESC);
GRANT SELECT ON public.portfolio_posts TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portfolio_posts TO authenticated;
GRANT ALL ON public.portfolio_posts TO service_role;
ALTER TABLE public.portfolio_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "portfolio public for approved" ON public.portfolio_posts FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.status = 'approved') OR EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid()));
CREATE POLICY "owner insert portfolio" ON public.portfolio_posts FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid()));
CREATE POLICY "owner update portfolio" ON public.portfolio_posts FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid())) WITH CHECK (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid()));
CREATE POLICY "owner delete portfolio" ON public.portfolio_posts FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid()));

CREATE TABLE public.vendor_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  category text NOT NULL,
  name text NOT NULL,
  price text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vendor_services_vendor_idx ON public.vendor_services(vendor_id);
GRANT SELECT ON public.vendor_services TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendor_services TO authenticated;
GRANT ALL ON public.vendor_services TO service_role;
ALTER TABLE public.vendor_services ENABLE ROW LEVEL SECURITY;
CREATE POLICY "services public for approved" ON public.vendor_services FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND (v.status = 'approved' OR v.user_id = auth.uid())));
CREATE POLICY "owner write services" ON public.vendor_services FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.vendors v WHERE v.id = vendor_id AND v.user_id = auth.uid()));

CREATE POLICY "portfolio images public read" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'portfolio');
CREATE POLICY "portfolio owner upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'portfolio' AND EXISTS (SELECT 1 FROM public.vendors v WHERE v.id::text = (storage.foldername(name))[1] AND v.user_id = auth.uid()));
CREATE POLICY "portfolio owner delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'portfolio' AND EXISTS (SELECT 1 FROM public.vendors v WHERE v.id::text = (storage.foldername(name))[1] AND v.user_id = auth.uid()));