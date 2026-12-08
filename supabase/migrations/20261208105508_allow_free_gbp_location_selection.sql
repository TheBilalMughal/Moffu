-- GBP connection and selecting a location are core onboarding features for every plan.
-- Keep plan-specific Google Profile tools behind feature_google_profile elsewhere;
-- selecting a location is governed only by the locations entitlement below.
create or replace function public.enforce_selected_location_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan_id uuid;
  v_limit bigint;
  v_value_type text;
  v_override integer;
  v_selected bigint;
begin
  if new.is_selected is not true or (tg_op = 'UPDATE' and old.is_selected is true) then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.user_id::text || ':locations', 0)
  );

  select s.plan_id into v_plan_id
  from public.subscriptions s
  where s.user_id = new.user_id and s.status in ('active', 'trialing')
  order by s.created_at desc
  limit 1;
  if v_plan_id is null then
    raise exception 'ACTIVE_SUBSCRIPTION_REQUIRED' using errcode = 'P0001';
  end if;

  select pe.value_type, pe.limit_value into v_value_type, v_limit
  from public.plan_entitlements pe
  where pe.plan_id = v_plan_id and pe.key = 'locations';
  if v_value_type is null then
    raise exception 'ENTITLEMENT_NOT_CONFIGURED:locations' using errcode = 'P0001';
  end if;

  select opo.max_locations into v_override
  from public.org_members om
  join public.org_plan_overrides opo on opo.org_id = om.org_id
  where om.user_id = new.user_id and om.role::text = 'owner'
    and (opo.contract_end is null or opo.contract_end >= current_date)
  limit 1;
  if v_override = -1 or v_value_type = 'UNLIMITED' then
    return new;
  end if;
  if v_override is not null then v_limit := v_override; end if;

  select count(*) into v_selected
  from public.google_locations gl
  where gl.user_id = new.user_id
    and gl.is_selected is true
    and (tg_op <> 'UPDATE' or gl.id <> new.id);

  if v_selected >= coalesce(v_limit, 0) then
    raise exception 'PACKAGE_LIMIT_REACHED:locations' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
