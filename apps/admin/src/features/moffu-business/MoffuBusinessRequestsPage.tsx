import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Dropdown } from '@/components/Dropdown';
import { DateRangePicker } from '@/components/DateRangePicker';
import { formatDate, formatId } from '@/lib/format';

interface JoinRequest {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  submitted_at: string;
  reviewed_at: string | null;
  note: string | null;
  google_location_id: string | null;
  org: {
    id: string;
    name: string;
    ref_id: string | null;
    google_location?: {
      display_name: string | null;
      address: string | null;
    } | null;
  } | null;
  member_id: string;
}

export function MoffuBusinessRequestsPage() {
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('pending');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [acting, setActing] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<JoinRequest | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  useEffect(() => { load(); }, [statusFilter]);

  async function load() {
    setLoading(true);
    let q = supabase
      .from('business_join_requests')
      .select(`
        id, status, submitted_at, reviewed_at, note, member_id, google_location_id,
        org:org_id (id, name, ref_id, google_location:google_location_id (display_name, address))
      `)
      .order('submitted_at', { ascending: false });

    if (statusFilter) q = q.eq('status', statusFilter);
    const { data } = await q;
    setRequests((data as unknown as JoinRequest[]) ?? []);
    setLoading(false);
  }

  async function approve(req: JoinRequest) {
    setActing(req.id);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase
      .from('business_join_requests')
      .update({ status: 'approved', reviewed_at: new Date().toISOString(), reviewed_by: user?.id ?? null })
      .eq('id', req.id);

    if (!error && req.org?.id) {
      const location = req.google_location_id
        ? (await supabase
            .from('google_locations')
            .select('latitude, longitude')
            .eq('id', req.google_location_id)
            .maybeSingle()).data
        : null;
      await supabase
        .from('organizations')
        .update({
          status: 'active',
          ...(req.google_location_id ? { google_location_id: req.google_location_id } : {}),
          ...(location?.latitude != null && location.longitude != null
            ? { latitude: location.latitude, longitude: location.longitude }
            : {}),
        })
        .eq('id', req.org.id);
    }
    setActing(null);
    await load();
  }

  async function reject(req: JoinRequest, note: string) {
    setActing(req.id);
    const { data: { user } } = await supabase.auth.getUser();
    await supabase
      .from('business_join_requests')
      .update({ status: 'rejected', reviewed_at: new Date().toISOString(), reviewed_by: user?.id ?? null, note: note || null })
      .eq('id', req.id);

    if (req.org?.id) {
      await supabase.from('organizations').update({ status: 'onboarding' }).eq('id', req.org.id);
    }
    setActing(null);
    setRejectTarget(null);
    setRejectNote('');
    await load();
  }

  function clearFilters() {
    setSearch('');
    setStatusFilter('');
    setDateFrom('');
    setDateTo('');
  }

  const hasFilters = search.trim() !== '' || statusFilter !== '' || dateFrom !== '' || dateTo !== '';

  const filtered = requests.filter((r) => {
    if (search.trim() !== '') {
      const q = search.toLowerCase();
      if (!(r.org?.name ?? '').toLowerCase().includes(q)) return false;
    }
    if (dateFrom !== '') {
      const sub = new Date(r.submitted_at);
      const from = new Date(dateFrom + 'T00:00:00');
      if (sub < from) return false;
    }
    if (dateTo !== '') {
      const sub = new Date(r.submitted_at);
      const to = new Date(dateTo + 'T23:59:59');
      if (sub > to) return false;
    }
    return true;
  });

  function statusBadge(status: string) {
    if (status === 'pending')
      return <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#374151]"><span className="w-1.5 h-1.5 rounded-full bg-[#D1D5DB] flex-shrink-0" />Pending</span>;
    if (status === 'approved')
      return <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]"><span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] flex-shrink-0" />Approved</span>;
    return <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]"><span className="w-1.5 h-1.5 rounded-full bg-[#EF4444] flex-shrink-0" />Rejected</span>;
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex-shrink-0 px-8 pt-6 pb-4">
        <h1 className="text-2xl font-bold text-[#111827]">Business Requests</h1>
        <p className="text-sm text-[#6B7280] mt-0.5">{requests.length} request{requests.length !== 1 ? 's' : ''} found.</p>
      </div>

      {/* Filter bar */}
      <div className="flex-shrink-0 px-8 pb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="search"
            placeholder="Search by business…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-56 pl-9 pr-3 py-0 text-sm shadow-sm rounded-lg bg-white text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#6C55E8]"
          />
        </div>

        <Dropdown
          clearable
          placeholder="All statuses"
          value={statusFilter}
          onChange={(v) => setStatusFilter(v)}
          options={[
            { value: 'pending',  label: 'Pending'  },
            { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' },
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
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Business</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Google Location</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Status</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Submitted</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Reviewed</th>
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
                      {hasFilters ? 'No requests match your filters.' : 'No business join requests yet.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => (
                    <tr key={r.id} className="hover:bg-[#FAFAF7] transition-colors">
                      <td className="px-5 py-1.5">
                        <span className="font-mono text-xs text-[#6B7280]">{formatId(r.org?.ref_id)}</span>
                      </td>
                      <td className="px-5 py-1.5">
                        <p className="font-medium text-[#111827]">{r.org?.name ?? 'Unknown'}</p>
                        {r.note && <p className="text-xs text-[#9CA3AF] mt-0.5">{r.note}</p>}
                      </td>
                      <td className="px-5 py-1.5">
                        {r.org?.google_location?.display_name ? (
                          <>
                            <p className="text-[#374151] text-xs">{r.org.google_location.display_name}</p>
                            {r.org.google_location.address && (
                              <p className="text-xs text-[#9CA3AF]">{r.org.google_location.address}</p>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-[#9CA3AF]">—</span>
                        )}
                      </td>
                      <td className="px-5 py-1.5">{statusBadge(r.status)}</td>
                      <td className="px-5 py-1.5 text-[#9CA3AF] text-xs">{formatDate(r.submitted_at)}</td>
                      <td className="px-5 py-1.5 text-[#9CA3AF] text-xs">{r.reviewed_at ? formatDate(r.reviewed_at) : '—'}</td>
                      <td className="px-5 py-1.5 text-right">
                        {r.status === 'pending' && (
                          <div className="flex items-center justify-end gap-3">
                            <button
                              onClick={() => approve(r)}
                              disabled={acting === r.id}
                              className="text-xs font-medium text-[#6C55E8] hover:underline disabled:opacity-50"
                            >
                              {acting === r.id ? '…' : 'Approve'}
                            </button>
                            <span className="text-[#E5E7EB]">|</span>
                            <button
                              onClick={() => { setRejectTarget(r); setRejectNote(''); }}
                              disabled={acting === r.id}
                              className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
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

      {/* Reject modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setRejectTarget(null)}>
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6" onClick={e => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-[#111827] mb-1">Reject request</h2>
            <p className="text-sm text-[#6B7280] mb-4">Optionally add a note explaining why the request was rejected.</p>
            <textarea
              value={rejectNote}
              onChange={e => setRejectNote(e.target.value)}
              placeholder="Reason (optional)"
              rows={3}
              className="w-full border border-[#E5E7EB] rounded-lg px-3 py-2 text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6C55E8]/30 focus:border-[#6C55E8] resize-none mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 text-sm font-medium text-[#374151] border border-[#E5E7EB] rounded-lg hover:bg-[#F9FAFB] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => reject(rejectTarget, rejectNote)}
                disabled={acting === rejectTarget.id}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {acting === rejectTarget.id ? 'Rejecting…' : 'Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
