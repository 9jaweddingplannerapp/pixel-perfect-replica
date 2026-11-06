CREATE TABLE public.plan_edit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.wedding_plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plan_edit_log_plan_day ON public.plan_edit_log(plan_id, created_at);
GRANT SELECT ON public.plan_edit_log TO authenticated;
GRANT ALL ON public.plan_edit_log TO service_role;
ALTER TABLE public.plan_edit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner reads edit log" ON public.plan_edit_log FOR SELECT TO authenticated USING (public.owns_plan(plan_id));

CREATE OR REPLACE FUNCTION public.lagos_day_start() RETURNS timestamptz LANGUAGE sql STABLE AS $$
  SELECT (date_trunc('day', now() AT TIME ZONE 'Africa/Lagos')) AT TIME ZONE 'Africa/Lagos'
$$;

CREATE OR REPLACE FUNCTION public.plan_edit_limit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  -- status-only changes (mark complete / reopen) don't count
  IF (to_jsonb(NEW) - 'status' - 'updated_at') = (to_jsonb(OLD) - 'status' - 'updated_at') THEN RETURN NEW; END IF;
  SELECT count(*) INTO n FROM public.plan_edit_log WHERE plan_id = NEW.id AND created_at >= public.lagos_day_start();
  IF n >= 10 THEN RAISE EXCEPTION 'Daily edit limit reached: you can change this plan''s details 10 times a day. Try again tomorrow.'; END IF;
  INSERT INTO public.plan_edit_log(plan_id, user_id) VALUES (NEW.id, coalesce(auth.uid(), NEW.user_id));
  RETURN NEW;
END $$;
CREATE TRIGGER plan_edit_limit BEFORE UPDATE ON public.wedding_plans FOR EACH ROW EXECUTE FUNCTION public.plan_edit_limit();

CREATE OR REPLACE FUNCTION public.ai_message_limit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int; owner uuid;
BEGIN
  IF NEW.role <> 'user' THEN RETURN NEW; END IF;
  SELECT user_id INTO owner FROM public.wedding_plans WHERE id = NEW.plan_id;
  SELECT count(*) INTO n FROM public.ai_messages m JOIN public.wedding_plans p ON p.id = m.plan_id
    WHERE p.user_id = owner AND m.role = 'user' AND m.created_at >= public.lagos_day_start();
  IF n >= 30 THEN RAISE EXCEPTION 'Daily AI limit reached: you can ask the AI planner 30 questions a day. Try again tomorrow.'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ai_message_limit BEFORE INSERT ON public.ai_messages FOR EACH ROW EXECUTE FUNCTION public.ai_message_limit();

CREATE OR REPLACE FUNCTION public.my_usage_today(_plan uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN NOT public.owns_plan(_plan) THEN NULL ELSE jsonb_build_object(
    'edits', (SELECT count(*) FROM public.plan_edit_log WHERE plan_id = _plan AND created_at >= public.lagos_day_start()),
    'ai', (SELECT count(*) FROM public.ai_messages m JOIN public.wedding_plans p ON p.id = m.plan_id
           WHERE p.user_id = auth.uid() AND m.role = 'user' AND m.created_at >= public.lagos_day_start())) END
$$;
GRANT EXECUTE ON FUNCTION public.my_usage_today(uuid) TO authenticated;