import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useAdminAuthStore } from '@/features/auth/auth.store';
import { Dropdown } from '@/components/Dropdown';

interface FeaturedListing {
  id: string;
  business_id: string;
  type: 'paid' | 'free';
  amount: number | null;
  duration_days: number;
  start_at: string | null;
  end_at: string | null;
  admin_verified_at: string | null;
  admin_verified_by: string | null;
  status: 'pending' | 'active' | 'expired' | 'cancelled';
  created_at: string;
  org_name: string;
}

interface OrgOption { id: string; name: string }

const STATUS_STYLE: Record<string, { label: string; bg: string; text: string }> = {
  pending:   { label: 'Pending',   bg: 'bg-[#FEF3C7]', text: 'text-[#92400E]' },
  active:    { label: 'Active',    bg: 'bg-[#D1FAE5]', text: 'text-[#065F46]' },
  expired:   { label: 'Expired',   bg: 'bg-[#F3F4F6]', text: 'text-[#6B7280]' },
  cancelled: { label: 'Cancelled', bg: 'bg-[#FEE2E2]', text: 'text-[#991B1B]' },
};

function StatusBadge({ status }: { status: string }) {
  const s = STATUS_STYLE[status] ?? STATUS_STYLE['pending']!;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium ${s.bg} ${s.text}`}>
      {s.label}
    </span>
  );
}

function formatDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function CreateModal({ orgs, onClose, onCreated }: {
  orgs: OrgOption[]; onClose: () => void; onCreated: () => void;
}) {
  const [orgId,       setOrgId]       = useState('');
  const [type,        setType]        = useState<'paid' | 'free'>('free');
  const [amount,      setAmount]      = useState('');
  const [durationDays,setDurationDays] = useState('30');
  const [saving,      setSaving]      = useState(false);
  const [err,         setErr]         = useState('');

  const orgOptions = orgs.map(o => ({ value: o.id, label: o.name }));

  async function save() {
    if (!orgId) { setErr('Select a business.'); return; }
    const dur = parseInt(durationDays) || 30;
    if (dur < 1) { setErr('Duration must be at least 1 day.'); return; }

    setSaving(true); setErr('');
    const startAt = new Date();
    const endAt = new Date(startAt);
    endAt.setDate(endAt.getDate() + dur);

    const { error } = await supabase.from('featured_listings').insert({
      business_id: orgId,
      type,
      amount: type === 'paid' ? (parseFloat(amount) || null) : null,
      duration_days: dur,
      start_at: startAt.toISOString(),
      end_at: endAt.toISOString(),
      status: 'active',
    });

    setSaving(false);
    if (error) { setErr(error.message); return; }
    onCreated();
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
        <div className="px-5 py-4 border-b border-[#F3F4F6] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#111827]">Add Featured Listing</h2>
          <button onClick={onClose} className="text-[#9CA3AF] hover:text-[#374151] transition-colors">
            <svg className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">Business</label>
            <Dropdown
              value={orgId}
              onChange={setOrgId}
              options={[{ value: '', label: 'Select business...' }, ...orgOptions]}
              placeholder="Select business..."
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">Type</label>
            <div className="flex gap-3">
              {(['free', 'paid'] as const).map(t => (
                <label key={t} className="flex items-center gap-2 cursor-pointer">
                  <input type="radio" checked={type === t} onChange={() => setType(t)}
                    className="accent-[#6C55E8]" />
                  <span className="text-sm text-[#374151] capitalize">{t}</span>
                </label>
              ))}
            </div>
          </div>
          {type === 'paid' && (
            <div>
              <label className="block text-xs font-medium text-[#374151] mb-1.5">Amount (USD)</label>
              <input
                type="number" min="0" step="0.01"
                value={amount} onChange={e => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827]
                           focus:outline-none focus:ring-2 focus:ring-[#6C55E8]/30 focus:border-[#6C55E8]"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">Duration (days)</label>
            <input
              type="number" min="1"
              value={durationDays} onChange={e => setDurationDays(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827]
                         focus:outline-none focus:ring-2 focus:ring-[#6C55E8]/30 focus:border-[#6C55E8]"
            />
          </div>
          {err && <p className="text-xs text-[#EF4444]">{err}</p>}
        </div>
        <div className="px-5 py-4 border-t border-[#F3F4F6] flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm text-[#374151] hover:bg-[#F9FAFB] transition-colors">
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-50"
            style={{ backgroundColor: '#6C55E8' }}
          >
            {saving ? 'Adding...' : 'Add Listing'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function FeaturedListingsPage() {
  const { platformRole } = useAdminAuthStore();
  const canEdit = ['owner', 'super_admin', 'admin'].includes(platformRole ?? '');

  const [listings, setListings] = useState<FeaturedListing[]>([]);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const statusOptions = [
    { value: '', label: 'All statuses' },
    { value: 'pending', label: 'Pending' },
    { value: 'active', label: 'Active' },
    { value: 'expired', label: 'Expired' },
    { value: 'cancelled', label: 'Cancelled' },
  ];
  const [statusFilter, setStatusFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    const { data, error } = await supabase
      .from('featured_listings')
      .select('*, organizations(name)')
      .order('created_at', { ascending: false });

    if (error) { setErr(error.message); setLoading(false); return; }
    setListings((data ?? []).map((r: any) => ({
      ...r,
      org_name: r.organizations?.name ?? '—',
    })));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    supabase.from('organizations').select('id, name').eq('status', 'active')
      .then(({ data }) => setOrgs((data ?? []).map((o: any) => ({ id: o.id, name: o.name }))));
  }, [load]);

  async function setStatus(id: string, status: 'active' | 'cancelled') {
    setActionLoading(id);
    const update: Record<string, unknown> = { status };
    if (status === 'active') update.admin_verified_at = new Date().toISOString();
    await supabase.from('featured_listings').update(update).eq('id', id);
    await load();
    setActionLoading(null);
  }

  const filtered = statusFilter ? listings.filter(l => l.status === statusFilter) : listings;

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Header */}
      <div className="px-6 pt-6 pb-4 border-b border-[#F3F4F6] flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#111827]">Featured Listings</h1>
          <p className="text-sm text-[#6B7280] mt-0.5">Businesses pinned to the Discover tab in the consumer app.</p>
        </div>
        <div className="flex items-center gap-3">
          <Dropdown
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusOptions}
            placeholder="All statuses"
          />
          {canEdit && (
            <button
              onClick={() => setShowCreate(true)}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
              style={{ backgroundColor: '#6C55E8' }}
            >
              Add listing
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="p-6">
        {err && <p className="text-sm text-[#EF4444] mb-4">{err}</p>}
        {loading ? (
          <div className="animate-pulse space-y-2">
            {[1,2,3].map(i => <div key={i} className="h-14 bg-[#F3F4F6] rounded-lg" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-sm text-[#9CA3AF]">
              {statusFilter ? `No ${statusFilter} listings.` : 'No featured listings yet.'}
            </p>
            {canEdit && !statusFilter && (
              <button
                onClick={() => setShowCreate(true)}
                className="mt-3 text-sm font-medium hover:underline"
                style={{ color: '#6C55E8' }}
              >
                Add the first one
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#F3F4F6] bg-[#F9FAFB]">
                  <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wider">Business</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wider">Type</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wider">Start</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wider">End</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wider">Days</th>
                  {canEdit && <th className="px-4 py-3" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {filtered.map(l => (
                  <tr key={l.id} className="hover:bg-[#FAFAFA] transition-colors">
                    <td className="px-4 py-3 font-medium text-[#111827]">{l.org_name}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium
                                        ${l.type === 'paid' ? 'bg-[#EEF2FF] text-[#4338CA]' : 'bg-[#F3F4F6] text-[#374151]'}`}>
                        {l.type === 'paid' ? 'Paid' : 'Free'}
                        {l.type === 'paid' && l.amount ? ` · $${l.amount}` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={l.status} /></td>
                    <td className="px-4 py-3 text-[#374151]">{formatDate(l.start_at)}</td>
                    <td className="px-4 py-3 text-[#374151]">{formatDate(l.end_at)}</td>
                    <td className="px-4 py-3 text-[#374151] tabular-nums">{l.duration_days}</td>
                    {canEdit && (
                      <td className="px-4 py-3">
                        {actionLoading === l.id ? (
                          <span className="text-xs text-[#9CA3AF]">Saving...</span>
                        ) : l.status === 'pending' ? (
                          <button
                            onClick={() => setStatus(l.id, 'active')}
                            className="text-xs font-medium text-[#059669] hover:underline"
                          >
                            Activate
                          </button>
                        ) : l.status === 'active' ? (
                          <button
                            onClick={() => setStatus(l.id, 'cancelled')}
                            className="text-xs font-medium text-[#EF4444] hover:underline"
                          >
                            Cancel
                          </button>
                        ) : null}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreate && (
        <CreateModal
          orgs={orgs}
          onClose={() => setShowCreate(false)}
          onCreated={() => { setShowCreate(false); load(); }}
        />
      )}
    </div>
  );
}
