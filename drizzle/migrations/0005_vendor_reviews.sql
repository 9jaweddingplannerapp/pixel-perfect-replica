CREATE TABLE public.vendor_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  vendor_id uuid NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  reviewer_name text,
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text CHECK (char_length(comment) <= 2000),
  vendor_reply text CHECK (char_length(vendor_reply) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.vendor_reviews TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendor_reviews TO authenticated;
GRANT ALL ON public.vendor_reviews TO service_role;
ALTER TABLE public.vendor_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "reviews public" ON public.vendor_reviews FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "client writes review" ON public.vendor_reviews FOR INSERT TO authenticated WITH CHECK (client_id = auth.uid());
CREATE POLICY "client or vendor updates review" ON public.vendor_reviews FOR UPDATE TO authenticated USING (client_id = auth.uid() OR public.is_vendor_owner(vendor_id));
CREATE POLICY "client deletes review" ON public.vendor_reviews FOR DELETE TO authenticated USING (client_id = auth.uid());

CREATE OR REPLACE FUNCTION public.vendor_reviews_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b record;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT * INTO b FROM public.bookings WHERE id = NEW.booking_id;
    IF NOT FOUND OR b.client_id <> auth.uid() THEN RAISE EXCEPTION 'You can only review your own bookings'; END IF;
    IF b.status <> 'COMPLETED' THEN RAISE EXCEPTION 'You can review a vendor once the booking is completed'; END IF;
    NEW.vendor_id := b.vendor_id; NEW.client_id := b.client_id; NEW.vendor_reply := NULL;
    NEW.reviewer_name := COALESCE(NULLIF(NEW.reviewer_name,''), b.couple_names);
    RETURN NEW;
  END IF;
  NEW.booking_id := OLD.booking_id; NEW.vendor_id := OLD.vendor_id; NEW.client_id := OLD.client_id; NEW.created_at := OLD.created_at;
  IF public.is_vendor_owner(OLD.vendor_id) AND auth.uid() <> OLD.client_id THEN
    NEW.rating := OLD.rating; NEW.comment := OLD.comment; NEW.reviewer_name := OLD.reviewer_name;
  ELSE
    NEW.vendor_reply := OLD.vendor_reply;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER vendor_reviews_guard BEFORE INSERT OR UPDATE ON public.vendor_reviews FOR EACH ROW EXECUTE FUNCTION public.vendor_reviews_guard();

CREATE OR REPLACE FUNCTION public.vendor_reviews_notify() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.notify_booking_party(NEW.booking_id, 'review', 'New ' || NEW.rating || '-star review', left(coalesce(NEW.comment,''),140), 'review:' || NEW.id);
  ELSIF NEW.vendor_reply IS DISTINCT FROM OLD.vendor_reply AND NEW.vendor_reply IS NOT NULL THEN
    PERFORM public.notify_booking_party(NEW.booking_id, 'review', 'The vendor replied to your review', left(NEW.vendor_reply,140), 'review-reply:' || NEW.id || ':' || extract(epoch from now())::bigint);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER vendor_reviews_notify AFTER INSERT OR UPDATE ON public.vendor_reviews FOR EACH ROW EXECUTE FUNCTION public.vendor_reviews_notify();