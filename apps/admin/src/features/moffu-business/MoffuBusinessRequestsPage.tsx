import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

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

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
};

export function MoffuBusinessRequestsPage() {
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [search, setSearch] = useState('');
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
      await supabase
        .from('organizations')
        .update({
          status: 'active',
          ...(req.google_location_id ? { google_location_id: req.google_location_id } : {}),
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
      await supabase
        .from('organizations')
        .update({ status: 'onboarding' })
        .eq('id', req.org.id);
    }
    setActing(null);
    setRejectTarget(null);
    setRejectNote('');
    await load();
  }

  function statusBadge(status: string) {
    if (status === 'pending') return <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]">Pending</span>;
    if (status === 'approved') return <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium bg-green-50 text-green-700 border border-green-200">Approved</span>;
    return <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium bg-red-50 text-red-700 border border-red-200">Rejected</span>;
  }

  function fmtDate(iso: string | null) {
    if (!iso) return 'N/A';
    return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
  }

  const filtered = requests.filter(r => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (r.org?.name ?? '').toLowerCase().includes(s);
  });

  return (
    <div className="p-6 md:p-8">
      <h1 className="text-2xl font-semibold text-[#111827] mb-1">Business Requests</h1>
      <p className="text-sm text-[#6B7280] mb-6">Vendors requesting to join Moffu Business.</p>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by business or email..."
          className="w-64 px-3 py-2 rounded-xl border border-[#E5E7EB] text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6C55E8] focus:border-transparent"
        />
        <div className="flex items-center gap-1 bg-[#F3F4F6] rounded-xl p-1">
          {['pending', 'approved', 'rejected', ''].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                statusFilter === s
                  ? 'bg-white text-[#111827] shadow-sm'
                  : 'text-[#6B7280] hover:text-[#374151]'
              }`}
            >
              {s === '' ? 'All' : STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <p className="text-sm text-[#9CA3AF]">Loading...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-10 text-center">
          <p className="text-sm text-[#374151] font-medium">No requests found</p>
          <p className="text-xs text-[#9CA3AF] mt-1">No business join requests match your filters.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB]">
                <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wide">Business</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wide">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wide">Submitted</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-[#6B7280] uppercase tracking-wide">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] bg-white">
              {filtered.map(r => (
                <tr key={r.id} className="hover:bg-[#F9FAFB] transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#111827]">{r.org?.name ?? 'Unknown'}</p>
                    {r.org?.google_location?.display_name && (
                      <p className="text-xs text-[#6B7280]">{r.org.google_location.display_name}</p>
                    )}
                    {r.org?.google_location?.address && (
                      <p className="text-xs text-[#9CA3AF]">{r.org.google_location.address}</p>
                    )}
                    {r.note && <p className="text-xs text-[#9CA3AF] mt-0.5">Note: {r.note}</p>}
                  </td>
                  <td className="px-4 py-3">{statusBadge(r.status)}</td>
                  <td className="px-4 py-3 text-[#6B7280]">{fmtDate(r.submitted_at)}</td>
                  <td className="px-4 py-3 text-right">
                    {r.status === 'pending' && (
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => approve(r)}
                          disabled={acting === r.id}
                          className="px-3 py-1.5 rounded-lg bg-[#6C55E8] text-white text-xs font-medium hover:bg-[#5A42D1] transition-colors disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => { setRejectTarget(r); setRejectNote(''); }}
                          disabled={acting === r.id}
                          className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-[#374151] text-xs font-medium hover:bg-[#F9FAFB] transition-colors disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Reject modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm mx-4 p-6">
            <h2 className="text-base font-semibold text-[#111827] mb-1">Reject request</h2>
            <p className="text-sm text-[#6B7280] mb-4">Optionally add a note for the vendor explaining why the request was rejected.</p>
            <textarea
              value={rejectNote}
              onChange={e => setRejectNote(e.target.value)}
              placeholder="Reason (optional)"
              rows={3}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6C55E8] focus:border-transparent resize-none mb-4"
            />
            <div className="flex gap-2">
              <button
                onClick={() => setRejectTarget(null)}
                className="flex-1 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#374151] hover:bg-[#F9FAFB] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => reject(rejectTarget, rejectNote)}
                disabled={acting === rejectTarget.id}
                className="flex-1 py-2 rounded-lg bg-[#EF4444] text-white text-sm font-medium hover:bg-[#DC2626] transition-colors disabled:opacity-50"
              >
                {acting === rejectTarget.id ? 'Rejecting...' : 'Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
