-- Aggregate featured placement performance without storing visitor identity or IP.
CREATE TABLE IF NOT EXISTS public.featured_placement_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL UNIQUE,
  placement_id uuid NOT NULL REFERENCES public.featured_listings(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('impression','click','detail_view','detail_dwell')),
  session_id uuid NOT NULL,
  device_platform text NOT NULL DEFAULT 'other' CHECK (device_platform IN ('ios','android','web','other')),
  device_model text CHECK (device_model IS NULL OR length(device_model) <= 120),
  os_version text CHECK (os_version IS NULL OR length(os_version) <= 60),
  app_version text CHECK (app_version IS NULL OR length(app_version) <= 40),
  dwell_ms integer CHECK (dwell_ms IS NULL OR dwell_ms BETWEEN 1000 AND 1800000),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT featured_event_dwell_shape CHECK (
    (event_type = 'detail_dwell' AND dwell_ms IS NOT NULL)
    OR (event_type <> 'detail_dwell' AND dwell_ms IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS featured_events_placement_time_idx
  ON public.featured_placement_events (placement_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS featured_events_session_idx
  ON public.featured_placement_events (placement_id, session_id, event_type);
CREATE UNIQUE INDEX IF NOT EXISTS featured_events_once_per_session_idx
  ON public.featured_placement_events (placement_id, session_id, event_type)
  WHERE event_type IN ('impression','click','detail_view');

ALTER TABLE public.featured_placement_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.featured_placement_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.featured_placement_events TO authenticated;

DROP POLICY IF EXISTS featured_events_read_platform ON public.featured_placement_events;
CREATE POLICY featured_events_read_platform
  ON public.featured_placement_events FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.platform_members pm
    WHERE pm.user_id = (SELECT auth.uid()) AND pm.is_active = true
  ));

CREATE OR REPLACE FUNCTION public.track_featured_placement_event(
  p_event_id uuid,
  p_placement_id uuid,
  p_event_type text,
  p_session_id uuid,
  p_device_platform text,
  p_device_model text DEFAULT NULL,
  p_os_version text DEFAULT NULL,
  p_app_version text DEFAULT NULL,
  p_dwell_ms integer DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF p_event_type NOT IN ('impression','click','detail_view','detail_dwell') THEN
    RAISE EXCEPTION 'Invalid featured event type.' USING ERRCODE = '22023';
  END IF;
  IF p_device_platform NOT IN ('ios','android','web','other') THEN
    RAISE EXCEPTION 'Invalid device platform.' USING ERRCODE = '22023';
  END IF;
  IF p_event_type = 'detail_dwell' AND (p_dwell_ms IS NULL OR p_dwell_ms NOT BETWEEN 1000 AND 1800000) THEN
    RAISE EXCEPTION 'Invalid detail dwell duration.' USING ERRCODE = '22023';
  END IF;
  IF p_event_type <> 'detail_dwell' AND p_dwell_ms IS NOT NULL THEN
    RAISE EXCEPTION 'Dwell duration is only valid for detail dwell events.' USING ERRCODE = '22023';
  END IF;
  IF length(coalesce(p_device_model, '')) > 120
     OR length(coalesce(p_os_version, '')) > 60
     OR length(coalesce(p_app_version, '')) > 40 THEN
    RAISE EXCEPTION 'Device metadata is too long.' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.featured_listings fl
    WHERE fl.id = p_placement_id AND fl.status = 'active'
      AND (fl.start_at IS NULL OR fl.start_at <= now())
      AND (fl.end_at IS NULL OR fl.end_at > now())
  ) THEN
    RETURN false;
  END IF;

  INSERT INTO public.featured_placement_events (
    event_id, placement_id, event_type, session_id, device_platform,
    device_model, os_version, app_version, dwell_ms
  ) VALUES (
    p_event_id, p_placement_id, p_event_type, p_session_id, p_device_platform,
    nullif(p_device_model, ''), nullif(p_os_version, ''), nullif(p_app_version, ''), p_dwell_ms
  ) ON CONFLICT DO NOTHING;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.track_featured_placement_event(uuid,uuid,text,uuid,text,text,text,text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_featured_placement_event(uuid,uuid,text,uuid,text,text,text,text,integer) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_featured_placement_analytics(
  p_placement_id uuid,
  p_from date,
  p_to date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = pg_catalog, public
AS $$
DECLARE result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.platform_members pm
    WHERE pm.user_id = auth.uid() AND pm.is_active = true
  ) THEN
    RAISE EXCEPTION 'Platform admin access required.' USING ERRCODE = '42501';
  END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 365 THEN
    RAISE EXCEPTION 'Choose a valid date range up to 366 days.' USING ERRCODE = '22023';
  END IF;

  WITH events AS (
    SELECT * FROM public.featured_placement_events e
    WHERE e.placement_id = p_placement_id
      AND e.occurred_at >= (p_from::timestamp AT TIME ZONE 'UTC')
      AND e.occurred_at < ((p_to + 1)::timestamp AT TIME ZONE 'UTC')
  ), daily AS (
    SELECT (occurred_at AT TIME ZONE 'UTC')::date AS day,
      count(*) FILTER (WHERE event_type = 'impression') AS impressions,
      count(*) FILTER (WHERE event_type = 'click') AS clicks,
      count(*) FILTER (WHERE event_type = 'detail_view') AS detail_views,
      coalesce(sum(dwell_ms) FILTER (WHERE event_type = 'detail_dwell'), 0) AS dwell_ms
    FROM events GROUP BY 1
  ), devices AS (
    SELECT device_platform, coalesce(device_model, 'Model unavailable') AS device_model,
      coalesce(os_version, '—') AS os_version,
      count(DISTINCT session_id) FILTER (WHERE event_type = 'impression') AS viewers,
      count(*) FILTER (WHERE event_type = 'click') AS clicks,
      count(*) FILTER (WHERE event_type = 'detail_view') AS detail_views
    FROM events GROUP BY 1,2,3
  ), summary AS (
    SELECT count(*) FILTER (WHERE event_type = 'impression') AS impressions,
      count(DISTINCT session_id) FILTER (WHERE event_type = 'impression') AS unique_viewers,
      count(*) FILTER (WHERE event_type = 'click') AS clicks,
      count(DISTINCT session_id) FILTER (WHERE event_type = 'click') AS unique_clickers,
      count(*) FILTER (WHERE event_type = 'detail_view') AS detail_views,
      coalesce(avg(dwell_ms) FILTER (WHERE event_type = 'detail_dwell'), 0) AS avg_dwell_ms,
      coalesce(sum(dwell_ms) FILTER (WHERE event_type = 'detail_dwell'), 0) AS total_dwell_ms
    FROM events
  )
  SELECT jsonb_build_object(
    'summary', jsonb_build_object(
      'impressions', s.impressions, 'unique_viewers', s.unique_viewers,
      'clicks', s.clicks, 'unique_clickers', s.unique_clickers,
      'ctr', CASE WHEN s.unique_viewers = 0 THEN 0 ELSE round((s.unique_clickers::numeric * 100 / s.unique_viewers), 2) END,
      'detail_views', s.detail_views, 'avg_dwell_ms', round(s.avg_dwell_ms), 'total_dwell_ms', s.total_dwell_ms
    ),
    'daily', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'date', d.day, 'impressions', d.impressions, 'clicks', d.clicks,
      'detail_views', d.detail_views, 'dwell_ms', d.dwell_ms
    ) ORDER BY d.day) FROM daily d), '[]'::jsonb),
    'devices', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'platform', d.device_platform, 'model', d.device_model, 'os_version', d.os_version,
      'viewers', d.viewers, 'clicks', d.clicks, 'detail_views', d.detail_views
    ) ORDER BY d.viewers DESC) FROM devices d), '[]'::jsonb)
  ) INTO result FROM summary s;
  RETURN coalesce(result, '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.get_featured_placement_analytics(uuid,date,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_featured_placement_analytics(uuid,date,date) TO authenticated;

NOTIFY pgrst, 'reload schema';
