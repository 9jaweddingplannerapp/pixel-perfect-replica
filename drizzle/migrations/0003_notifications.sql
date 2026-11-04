CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL,
  title text NOT NULL,
  body text,
  link text,
  dedupe_key text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, dedupe_key)
);
CREATE INDEX notifications_user_idx ON public.notifications(user_id, created_at DESC);
GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own notifications read" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "own notifications update" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "own notifications delete" ON public.notifications FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.notifications_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.user_id <> OLD.user_id OR NEW.kind <> OLD.kind OR NEW.title <> OLD.title OR NEW.body IS DISTINCT FROM OLD.body OR NEW.link IS DISTINCT FROM OLD.link OR NEW.dedupe_key <> OLD.dedupe_key THEN
    RAISE EXCEPTION 'Only read status can change';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER notifications_guard BEFORE UPDATE ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.notifications_guard();

CREATE OR REPLACE FUNCTION public.notify(_user uuid, _kind text, _title text, _body text, _link text, _key text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _user IS NULL OR _user = auth.uid() THEN RETURN; END IF;
  INSERT INTO public.notifications(user_id, kind, title, body, link, dedupe_key)
  VALUES (_user, _kind, _title, _body, _link, _key) ON CONFLICT (user_id, dedupe_key) DO NOTHING;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify(uuid,text,text,text,text,text) FROM PUBLIC, anon, authenticated;

-- Notify the other party of a booking (client <-> vendor owner)
CREATE OR REPLACE FUNCTION public.notify_booking_party(_booking uuid, _kind text, _title text, _body text, _key text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b record; vuser uuid;
BEGIN
  SELECT bk.client_id, bk.plan_id, v.user_id AS vu INTO b FROM public.bookings bk JOIN public.vendors v ON v.id = bk.vendor_id WHERE bk.id = _booking;
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM public.notify(b.client_id, _kind, _title, _body, '/plans/' || b.plan_id || '/bookings', _key);
  PERFORM public.notify(b.vu, _kind, _title, _body, '/vendor', _key);
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_booking_party(uuid,text,text,text,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_notify_booking() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.notify_booking_party(NEW.id, 'booking', 'New booking request', NEW.couple_names || ' requested ' || NEW.service, 'booking-new-' || NEW.id);
  ELSIF NEW.status <> OLD.status THEN
    PERFORM public.notify_booking_party(NEW.id, CASE WHEN NEW.status = 'CANCELLED' THEN 'cancellation' ELSE 'booking' END,
      'Booking ' || lower(replace(NEW.status, '_', ' ')), NEW.service || COALESCE(' — ' || NEW.vendor_note, ''),
      'booking-' || NEW.id || '-' || NEW.status || '-' || extract(epoch from now())::bigint);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER notify_booking AFTER INSERT OR UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.trg_notify_booking();

CREATE OR REPLACE FUNCTION public.trg_notify_message() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_booking_party(NEW.booking_id, 'message', 'New message',
    CASE WHEN NEW.body = '' AND NEW.image_path IS NOT NULL THEN 'Sent a photo' ELSE left(NEW.body, 120) END, 'msg-' || NEW.id);
  RETURN NEW;
END $$;
CREATE TRIGGER notify_message AFTER INSERT ON public.booking_messages FOR EACH ROW EXECUTE FUNCTION public.trg_notify_message();

CREATE OR REPLACE FUNCTION public.trg_notify_appointment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t text;
BEGIN
  IF TG_OP = 'INSERT' THEN t := 'New appointment';
  ELSIF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN t := 'Appointment cancelled';
  ELSIF NEW.starts_at <> OLD.starts_at THEN t := 'Appointment rescheduled';
  ELSIF NEW.status = 'completed' AND OLD.status <> 'completed' THEN t := 'Appointment completed';
  ELSIF NEW.location IS DISTINCT FROM OLD.location OR NEW.type <> OLD.type OR NEW.notes IS DISTINCT FROM OLD.notes THEN t := 'Appointment updated';
  ELSE RETURN NEW; END IF;
  PERFORM public.notify_booking_party(NEW.booking_id, CASE WHEN NEW.status = 'cancelled' THEN 'cancellation' ELSE 'appointment' END, t,
    NEW.type || ' · ' || to_char(NEW.starts_at AT TIME ZONE 'Africa/Lagos', 'DD Mon YYYY HH24:MI'),
    'appt-' || NEW.id || '-' || NEW.status || '-' || extract(epoch from NEW.updated_at)::bigint);
  RETURN NEW;
END $$;
CREATE TRIGGER notify_appointment AFTER INSERT OR UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.trg_notify_appointment();

CREATE OR REPLACE FUNCTION public.trg_notify_vendor_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status <> OLD.status AND NEW.status IN ('approved','declined') THEN
    PERFORM public.notify(NEW.user_id, 'vendor', 'Vendor profile ' || NEW.status, COALESCE(NEW.decline_reason, NEW.business_name), '/vendor', 'vendor-' || NEW.id || '-' || NEW.status || '-' || extract(epoch from now())::bigint);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER notify_vendor_status AFTER UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION public.trg_notify_vendor_status();

ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;