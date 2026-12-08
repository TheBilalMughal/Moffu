-- Record whether the user has made an explicit first-run automation choice.
-- Auto Draft is a private AI operation; Google publishing remains user-triggered.
ALTER TABLE public.google_connections
  ADD COLUMN IF NOT EXISTS review_automation_setup_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS auto_draft_timezone text NOT NULL DEFAULT 'UTC';

-- Hourly worker retries eligible Auto Draft reviews. When a weekly/monthly
-- quota is exhausted, the review remains NEW and is picked up after reset.
CREATE OR REPLACE FUNCTION public.cron_run_review_automation()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_secret text;
BEGIN
  SELECT value INTO v_secret
  FROM public.platform_settings
  WHERE key = 'sync_reviews_secret';

  IF v_secret IS NULL OR v_secret = '' THEN
    RAISE LOG 'cron_run_review_automation: no sync_reviews_secret set, skipping';
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := 'https://kgttncfkzdrgswfkkdji.supabase.co/functions/v1/review-automation-runner',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-secret', v_secret
    ),
    body := '{}'::jsonb
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cron_run_review_automation() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule(jobname)
FROM cron.job
WHERE jobname = 'review-automation-hourly';

SELECT cron.schedule(
  'review-automation-hourly',
  '15 * * * *',
  'SELECT public.cron_run_review_automation()'
);

-- Keep usage windows aligned with the product promise: free plans use a
-- rolling seven-day window; every paid plan uses a calendar-month window,
-- including annual subscriptions.
CREATE OR REPLACE FUNCTION public.reserve_plan_usage(
  p_user_id uuid,
  p_event_type text,
  p_review_id uuid DEFAULT NULL
) RETURNS TABLE(allowed boolean, used bigint, limit_value bigint, org_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_plan_id uuid;
  v_org_id uuid;
  v_ent_key text;
  v_override bigint;
  v_limit bigint;
  v_value_type text;
  v_reset text;
  v_period_start timestamptz;
  v_period_end timestamptz;
  v_used bigint;
BEGIN
  IF p_user_id IS NULL OR p_event_type NOT IN ('ai_draft', 'published_reply') THEN
    RAISE EXCEPTION 'INVALID_USAGE_RESERVATION' USING errcode = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_user_id::text || ':' || p_event_type, 0)
  );

  v_ent_key := CASE p_event_type WHEN 'ai_draft' THEN 'ai_drafts' ELSE 'published_replies' END;
  SELECT om.org_id INTO v_org_id
  FROM public.org_members om
  WHERE om.user_id = p_user_id AND om.status::text = 'active'
  ORDER BY (om.role::text = 'owner') DESC
  LIMIT 1;

  SELECT s.plan_id INTO v_plan_id
  FROM public.subscriptions s
  WHERE s.user_id = p_user_id AND s.status IN ('active', 'trialing')
  ORDER BY s.created_at DESC
  LIMIT 1;
  IF v_plan_id IS NULL THEN
    RETURN QUERY SELECT false, 0::bigint, 0::bigint, v_org_id;
    RETURN;
  END IF;

  IF v_org_id IS NOT NULL THEN
    SELECT CASE p_event_type
      WHEN 'ai_draft' THEN opo.ai_drafts_per_month::bigint
      ELSE opo.published_replies_per_month::bigint
    END INTO v_override
    FROM public.org_plan_overrides opo
    WHERE opo.org_id = v_org_id
      AND (opo.contract_start IS NULL OR opo.contract_start <= current_date)
      AND (opo.contract_end IS NULL OR opo.contract_end >= current_date)
    LIMIT 1;
  END IF;

  IF v_override = -1 THEN
    v_limit := NULL;
    v_period_start := '-infinity'::timestamptz;
    v_period_end := 'infinity'::timestamptz;
  ELSIF v_override IS NOT NULL THEN
    v_limit := v_override;
    v_period_start := date_trunc('month', now());
    v_period_end := date_trunc('month', now()) + interval '1 month';
  ELSE
    SELECT pe.value_type, pe.limit_value, coalesce(pe.usage_reset, 'monthly')
    INTO v_value_type, v_limit, v_reset
    FROM public.plan_entitlements pe
    WHERE pe.plan_id = v_plan_id AND pe.key = v_ent_key;
    IF NOT FOUND OR v_value_type = 'UNLIMITED' THEN
      v_limit := NULL;
      v_period_start := '-infinity'::timestamptz;
      v_period_end := 'infinity'::timestamptz;
    ELSIF v_reset = 'weekly' THEN
      v_period_start := now() - interval '7 days';
      v_period_end := now();
    ELSIF v_reset = 'monthly' THEN
      v_period_start := date_trunc('month', now());
      v_period_end := date_trunc('month', now()) + interval '1 month';
    ELSE
      v_period_start := '-infinity'::timestamptz;
      v_period_end := 'infinity'::timestamptz;
    END IF;
  END IF;

  SELECT count(*) INTO v_used
  FROM public.usage_events ue
  WHERE ue.user_id = p_user_id AND ue.event_type = p_event_type
    AND ue.created_at >= v_period_start AND ue.created_at < v_period_end;

  IF v_limit IS NOT NULL AND v_used >= v_limit THEN
    RETURN QUERY SELECT false, v_used, v_limit, v_org_id;
    RETURN;
  END IF;
  INSERT INTO public.usage_events(user_id, event_type, review_id)
  VALUES (p_user_id, p_event_type, p_review_id);
  RETURN QUERY SELECT true, v_used + 1, v_limit, v_org_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_plan_usage(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_plan_usage(uuid, text, uuid) TO service_role;
