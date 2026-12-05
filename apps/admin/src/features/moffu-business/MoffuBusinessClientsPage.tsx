import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Dropdown } from '@/components/Dropdown';
import { DateRangePicker } from '@/components/DateRangePicker';
import { formatDate, formatId, refToSlug } from '@/lib/format';

interface BusinessClient {
  id: string;
  ref_id: string | null;
  name: string;
  owner_email: string | null;
  plan: string;
  status: string | null;
  gbp_configured: boolean;
  approved_at: string | null;
  request_id: string;
}

const PLAN_COLOR: Record<string, string> = {
  free:       'text-[#374151]',
  starter:    'text-[#1D4ED8]',
  growth:     'text-[#15803D]',
  scale:      'text-[#C2410C]',
  pro:        'text-[#15803D]',
  enterprise: 'text-[#C2410C]',
};

const PLAN_LIMIT: Record<string, number> = {
  free: 50, starter: 200, growth: 500, scale: 2000, pro: 500, enterprise: 2000,
};

export function MoffuBusinessClientsPage() {
  const [clients, setClients] = useState<BusinessClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [gbpFilter, setGbpFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);

    const { data: requestRows } = await supabase
      .from('business_join_requests')
      .select('id, reviewed_at, org_id')
      .eq('status', 'approved')
      .order('reviewed_at', { ascending: false });

    if (!requestRows || requestRows.length === 0) {
      setClients([]);
      setLoading(false);
      return;
    }

    const orgIds = requestRows.map((r: { org_id: string }) => r.org_id);
    const approvedAtByOrg = new Map<string, string>(
      requestRows.map((r: { org_id: string; reviewed_at: string | null; id: string }) => [r.org_id, r.reviewed_at ?? '']),
    );
    const requestIdByOrg = new Map<string, string>(
      requestRows.map((r: { org_id: string; id: string }) => [r.org_id, r.id]),
    );

    const { data: orgRows } = await supabase
      .from('organizations')
      .select('id, ref_id, name, status, google_location_id')
      .in('id', orgIds);

    if (!orgRows || orgRows.length === 0) {
      setClients([]);
      setLoading(false);
      return;
    }

    const { data: memberRows } = await supabase
      .from('org_members')
      .select('org_id, user_id, role')
      .in('org_id', orgIds);

    const ownerUserIdByOrg = new Map<string, string>();
    (memberRows ?? []).forEach((m: { org_id: string; user_id: string; role: string }) => {
      if (m.role === 'owner') ownerUserIdByOrg.set(m.org_id, m.user_id);
    });

    const ownerIds = [...new Set(ownerUserIdByOrg.values())];

    const [plansRes, subsRes, emailRes] = await Promise.all([
      supabase.from('plans').select('id, slug'),
      ownerIds.length > 0
        ? supabase.from('subscriptions').select('user_id, plan_id').in('user_id', ownerIds)
        : Promise.resolve({ data: [] }),
      ownerIds.length > 0
        ? supabase.rpc('get_users_email', { user_ids: ownerIds })
        : Promise.resolve({ data: [] }),
    ]);

    const planSlugById = new Map<string, string>(
      (plansRes.data ?? []).map((p: { id: string; slug: string }) => [p.id, p.slug]),
    );
    const subByOwner = new Map<string, string>();
    (subsRes.data ?? []).forEach((s: { user_id: string; plan_id: string }) => {
      subByOwner.set(s.user_id, planSlugById.get(s.plan_id) ?? 'free');
    });
    const emailByUser = new Map<string, string>(
      (emailRes.data ?? []).map((e: { user_id: string; email: string }) => [e.user_id, e.email]),
    );

    const enriched: BusinessClient[] = orgRows.map((o: {
      id: string; ref_id: string | null; name: string; status: string | null; google_location_id: string | null;
    }) => {
      const ownerUserId = ownerUserIdByOrg.get(o.id);
      const plan = ownerUserId ? (subByOwner.get(ownerUserId) ?? 'free') : 'free';
      return {
        id: o.id,
        ref_id: o.ref_id ?? null,
        name: o.name,
        owner_email: ownerUserId ? (emailByUser.get(ownerUserId) ?? null) : null,
        plan,
        status: o.status ?? null,
        gbp_configured: !!o.google_location_id,
        approved_at: approvedAtByOrg.get(o.id) ?? null,
        request_id: requestIdByOrg.get(o.id) ?? '',
      };
    });

    setClients(enriched);
    setLoading(false);
  }

  function clearFilters() {
    setSearch('');
    setPlanFilter('');
    setStatusFilter('');
    setGbpFilter('');
    setDateFrom('');
    setDateTo('');
  }

  const hasFilters = search.trim() !== '' || planFilter !== '' || statusFilter !== '' || gbpFilter !== '' || dateFrom !== '' || dateTo !== '';

  const filtered = clients.filter((c) => {
    if (search.trim() !== '') {
      const q = search.toLowerCase();
      if (!c.name.toLowerCase().includes(q) && !(c.owner_email ?? '').toLowerCase().includes(q)) return false;
    }
    if (planFilter !== '' && c.plan !== planFilter) return false;
    if (statusFilter === 'active' && c.status === 'suspended') return false;
    if (statusFilter === 'suspended' && c.status !== 'suspended') return false;
    if (gbpFilter === 'configured' && !c.gbp_configured) return false;
    if (gbpFilter === 'not_set_up' && c.gbp_configured) return false;
    if (dateFrom !== '') {
      const approved = new Date(c.approved_at ?? '');
      const from = new Date(dateFrom + 'T00:00:00');
      if (approved < from) return false;
    }
    if (dateTo !== '') {
      const approved = new Date(c.approved_at ?? '');
      const to = new Date(dateTo + 'T23:59:59');
      if (approved > to) return false;
    }
    return true;
  });

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex-shrink-0 px-8 pt-6 pb-4">
        <h1 className="text-2xl font-bold text-[#111827]">Business Clients</h1>
        <p className="text-sm text-[#6B7280] mt-0.5">{clients.length} approved business{clients.length !== 1 ? 'es' : ''} on Moffu.</p>
      </div>

      {/* Filter bar */}
      <div className="flex-shrink-0 px-8 pb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="search"
            placeholder="Search clients or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-56 pl-9 pr-3 py-2 text-sm shadow-sm rounded-xl bg-white text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#6C55E8]"
          />
        </div>

        <Dropdown
          clearable
          placeholder="All plans"
          value={planFilter}
          onChange={(v) => setPlanFilter(v)}
          options={[
            { value: 'free',    label: 'Free'    },
            { value: 'starter', label: 'Starter' },
            { value: 'growth',  label: 'Growth'  },
            { value: 'scale',   label: 'Scale'   },
          ]}
        />

        <Dropdown
          clearable
          placeholder="All statuses"
          value={statusFilter}
          onChange={(v) => setStatusFilter(v)}
          options={[
            { value: 'active',    label: 'Active'    },
            { value: 'suspended', label: 'Suspended' },
          ]}
        />

        <Dropdown
          clearable
          placeholder="GBP: All"
          value={gbpFilter}
          onChange={(v) => setGbpFilter(v)}
          options={[
            { value: 'configured', label: 'Configured' },
            { value: 'not_set_up', label: 'Not Set Up' },
          ]}
        />

        <DateRangePicker
          from={dateFrom}
          to={dateTo}
          onChange={(from, to) => { setDateFrom(from); setDateTo(to); }}
        />

        {hasFilters && (
          <button
            onClick={clearFilters}
            className="text-xs font-medium text-[#6B7280] hover:text-[#111827] px-2 py-2 transition-colors"
          >
            Clear filters
          </button>
        )}

        <span className="ml-auto text-xs text-[#9CA3AF]">{filtered.length} result{filtered.length !== 1 ? 's' : ''}</span>
      </div>

      {/* Scrollable table */}
      <div className="flex-1 min-h-0 px-8 py-4">
        <div className="h-full flex flex-col bg-white shadow-sm rounded-xl overflow-hidden">
          <div className="flex-1 overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAF7] border-b border-[#E5E7EB] sticky top-0 z-10">
                <tr>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">ID</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Business Name</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Email</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Plan</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">GBP Status</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Approved On</th>
                  <th className="px-5 py-2.5 text-right text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {loading ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i}>
                      {Array.from({ length: 7 }).map((_, j) => (
                        <td key={j} className="px-5 py-1.5">
                          <div className="h-3.5 bg-[#E5E7EB] rounded animate-pulse w-20" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-sm text-[#9CA3AF]">
                      {hasFilters ? 'No clients match your filters.' : 'No approved business clients yet.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((c) => (
                    <tr key={c.id} className="hover:bg-[#FAFAF7] transition-colors">
                      <td className="px-5 py-1.5">
                        <span className="font-mono text-xs text-[#6B7280]">{formatId(c.ref_id)}</span>
                      </td>
                      <td className="px-5 py-1.5">
                        {c.ref_id != null ? (
                          <Link
                            to={`/moffu-business/clients/${refToSlug(c.ref_id)}`}
                            className="font-medium text-[#111827] hover:text-[#6C55E8] hover:underline"
                          >
                            {c.name}
                          </Link>
                        ) : (
                          <p className="font-medium text-[#111827]">{c.name}</p>
                        )}
                      </td>
                      <td className="px-5 py-1.5 text-[#374151] text-xs">{c.owner_email ?? '—'}</td>
                      <td className="px-5 py-1.5">
                        <span className={`text-xs font-semibold ${PLAN_COLOR[c.plan] ?? 'text-[#374151]'}`}>
                          {c.plan.charAt(0).toUpperCase() + c.plan.slice(1)}
                        </span>
                      </td>
                      <td className="px-5 py-1.5">
                        {c.gbp_configured ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] flex-shrink-0" />
                            Configured
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9CA3AF]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#D1D5DB] flex-shrink-0" />
                            Not Set Up
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-1.5 text-[#9CA3AF] text-xs">{c.approved_at ? formatDate(c.approved_at) : '—'}</td>
                      <td className="px-5 py-1.5 text-right">
                        {c.ref_id != null ? (
                          <Link
                            to={`/moffu-business/clients/${refToSlug(c.ref_id)}`}
                            className="text-xs font-medium text-[#6C55E8] hover:underline"
                          >
                            View
                          </Link>
                        ) : (
                          <span className="text-xs text-[#9CA3AF]">View</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
