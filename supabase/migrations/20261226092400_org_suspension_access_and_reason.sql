-- Persist the selected suspension reason and make organization suspension an
-- immediate authorization boundary for policies that use the org helpers.
alter table public.organizations
  add column if not exists suspension_reason text,
  add column if not exists suspension_note text,
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_by uuid references auth.users(id) on delete set null;

create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.org_members m
    join public.organizations o on o.id = m.org_id
    where m.org_id = p_org_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and o.status <> 'suspended'
      and o.deleted_at is null
  );
$$;

create or replace function public.org_member_role(p_org_id uuid)
returns public.member_role
language sql
stable
security definer
set search_path = public
as $$
  select m.role
  from public.org_members m
  join public.organizations o on o.id = m.org_id
  where m.org_id = p_org_id
    and m.user_id = auth.uid()
    and m.status = 'active'
    and o.status <> 'suspended'
    and o.deleted_at is null
  limit 1;
$$;

-- Only the signed-in user can inspect their own access state. This remains
-- callable while the normal org RLS policies are denying suspended access.
create or replace function public.get_current_org_access()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'org_id', o.id,
    'org_status', o.status,
    'membership_status', m.status,
    'suspension_reason', o.suspension_reason,
    'suspension_note', o.suspension_note
  )
  from public.org_members m
  join public.organizations o on o.id = m.org_id
  where m.user_id = auth.uid()
    and m.status in ('active', 'suspended')
    and o.deleted_at is null
  order by m.created_at asc
  limit 1;
$$;

revoke all on function public.get_current_org_access() from public, anon;
grant execute on function public.get_current_org_access() to authenticated;
