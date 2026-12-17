-- Deduplicate Paddle decline deliveries and move exhausted subscriptions to Free.
create table if not exists public.paddle_payment_failure_events (
  event_id text primary key,
  user_id uuid,
  decision text not null default 'processing',
  failure_count integer,
  received_at timestamptz not null default now()
);

alter table public.paddle_payment_failure_events enable row level security;
revoke all on public.paddle_payment_failure_events from public, anon, authenticated;
grant all on public.paddle_payment_failure_events to service_role;

create or replace function public.register_paddle_payment_failure(
  p_event_id text,
  p_user_id uuid
)
returns table(decision text, failure_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted integer;
  v_sub_id uuid;
  v_plan_slug text;
  v_failure_count integer;
  v_free_plan_id uuid;
  v_decision text;
begin
  insert into public.paddle_payment_failure_events(event_id, user_id)
  values (p_event_id, p_user_id)
  on conflict (event_id) do nothing;

  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return query select 'duplicate'::text, null::integer;
    return;
  end if;

  select s.id, s.payment_failure_count, p.slug
    into v_sub_id, v_failure_count, v_plan_slug
    from public.subscriptions s
    join public.plans p on p.id = s.plan_id
   where s.user_id = p_user_id
   for update of s;

  if v_sub_id is null then
    v_decision := 'no_subscription';
    update public.paddle_payment_failure_events e
       set decision = v_decision
     where e.event_id = p_event_id;
    return query select v_decision, null::integer;
    return;
  end if;

  if v_plan_slug = 'free' then
    v_decision := 'already_free';
    update public.paddle_payment_failure_events e
       set decision = v_decision
     where e.event_id = p_event_id;
    return query select v_decision, coalesce(v_failure_count, 0);
    return;
  end if;

  v_failure_count := coalesce(v_failure_count, 0) + 1;
  if v_failure_count >= 3 then
    select p.id into v_free_plan_id
      from public.plans p
     where p.slug = 'free'
     limit 1;
    if v_free_plan_id is null then
      raise exception 'Free plan is not configured';
    end if;

    update public.subscriptions s
       set plan_id = v_free_plan_id,
           status = 'active',
           billing_interval = null,
           cancel_at_period_end = false,
           current_period_start = now(),
           current_period_end = now() + interval '100 years',
           payment_failure_count = v_failure_count,
           trial_ends_at = null,
           updated_at = now()
     where s.id = v_sub_id;

    v_decision := 'downgraded_to_free';
  else
    update public.subscriptions s
       set payment_failure_count = v_failure_count,
           updated_at = now()
     where s.id = v_sub_id;
    v_decision := case when v_failure_count = 1 then 'notify_first_failure' else 'no_email' end;
  end if;

  update public.paddle_payment_failure_events e
     set decision = v_decision,
         failure_count = v_failure_count
   where e.event_id = p_event_id;

  return query select v_decision, v_failure_count;
end;
$$;

revoke all on function public.register_paddle_payment_failure(text, uuid) from public, anon, authenticated;
grant execute on function public.register_paddle_payment_failure(text, uuid) to service_role;

-- Repair accounts already auto-suspended by the old third-failure behavior.
do $$
declare
  v_free_plan_id uuid;
begin
  select p.id into v_free_plan_id from public.plans p where p.slug = 'free' limit 1;
  if v_free_plan_id is null then
    raise exception 'Free plan is not configured';
  end if;

  update public.subscriptions s
     set plan_id = v_free_plan_id,
         status = 'active',
         billing_interval = null,
         cancel_at_period_end = false,
         current_period_start = now(),
         current_period_end = now() + interval '100 years',
         updated_at = now()
   where s.payment_failure_count >= 3
     and exists (
       select 1
         from public.org_members om
         join public.organizations o on o.id = om.org_id
        where om.user_id = s.user_id
          and om.role = 'owner'
          and o.status = 'suspended'
     );

  update public.organizations o
     set status = 'active'
   where o.status = 'suspended'
     and exists (
       select 1
         from public.org_members om
         join public.subscriptions s on s.user_id = om.user_id
         join public.plans p on p.id = s.plan_id
        where om.org_id = o.id
          and om.role = 'owner'
          and s.payment_failure_count >= 3
          and p.slug = 'free'
     );
end;
$$;
