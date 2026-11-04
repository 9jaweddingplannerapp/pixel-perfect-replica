CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  plan_id uuid REFERENCES public.wedding_plans(id) ON DELETE CASCADE,
  vendor_id uuid REFERENCES public.vendors(id) ON DELETE CASCADE,
  client_id uuid,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  starts_at timestamptz NOT NULL,
  location text,
  type text NOT NULL DEFAULT 'Consultation',
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','rescheduled','cancelled','completed')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX appointments_booking_idx ON public.appointments(booking_id);
CREATE INDEX appointments_vendor_idx ON public.appointments(vendor_id, starts_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.appointments TO authenticated;
GRANT ALL ON public.appointments TO service_role;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.appointments_fill()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b record;
BEGIN
  SELECT plan_id, vendor_id, client_id INTO b FROM public.bookings WHERE id = NEW.booking_id;
  NEW.plan_id := b.plan_id; NEW.vendor_id := b.vendor_id; NEW.client_id := b.client_id;
  IF TG_OP = 'INSERT' THEN NEW.created_by := auth.uid(); NEW.status := 'scheduled';
  ELSE
    NEW.created_by := OLD.created_by; NEW.booking_id := OLD.booking_id;
    IF OLD.status IN ('cancelled','completed') AND NEW.status <> OLD.status THEN
      RAISE EXCEPTION 'This appointment is already %', OLD.status;
    END IF;
    IF NEW.starts_at <> OLD.starts_at AND NEW.status = OLD.status AND OLD.status IN ('scheduled','rescheduled') THEN
      NEW.status := 'rescheduled';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER appointments_fill BEFORE INSERT OR UPDATE ON public.appointments
FOR EACH ROW EXECUTE FUNCTION public.appointments_fill();

CREATE POLICY "participants read appointments" ON public.appointments FOR SELECT TO authenticated USING (public.is_booking_participant(booking_id));
CREATE POLICY "participants add appointments" ON public.appointments FOR INSERT TO authenticated WITH CHECK (public.is_booking_participant(booking_id));
CREATE POLICY "participants update appointments" ON public.appointments FOR UPDATE TO authenticated USING (public.is_booking_participant(booking_id)) WITH CHECK (public.is_booking_participant(booking_id));
ALTER PUBLICATION supabase_realtime ADD TABLE public.appointments;