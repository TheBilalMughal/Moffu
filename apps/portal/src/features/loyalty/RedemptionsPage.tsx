import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { useOrgStore } from '@/features/onboarding/org.store';

interface Redemption {
  id: string;
  user_id: string;
  points_used: number;
  discount_pct: number;
  redeemed_at: string;
  staff_verified_at: string | null;
  staff_note: string | null;
  consumer_users: { display_name: string; email: string } | null;
}

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function CheckIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M5 13l4 4L19 7" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
    </svg>
  );
}

type Filter = 'pending' | 'verified' | 'all';

export function RedemptionsPage() {
  const orgId = useOrgStore((s) => s.orgId);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [filter,      setFilter]      = useState<Filter>('pending');
  const [verifying,   setVerifying]   = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    let q = supabase
      .from('redemptions')
      .select('id, user_id, points_used, discount_pct, redeemed_at, staff_verified_at, staff_note, consumer_users(display_name, email)')
      .eq('business_id', orgId)
      .order('redeemed_at', { ascending: false })
      .limit(50);

    if (filter === 'pending')  q = q.is('staff_verified_at', null);
    if (filter === 'verified') q = q.not('staff_verified_at', 'is', null);

    const { data } = await q;
    setRedemptions((data as unknown as Redemption[]) ?? []);
    setLoading(false);
  }, [orgId, filter]);

  useEffect(() => { load(); }, [load]);

  async function handleVerify(redemptionId: string) {
    setVerifying(redemptionId);
    await supabase
      .from('redemptions')
      .update({ staff_verified_at: new Date().toISOString() })
      .eq('id', redemptionId)
      .eq('business_id', orgId!);
    setVerifying(null);
    await load();
  }

  const pendingCount = redemptions.filter((r) => !r.staff_verified_at).length;

  return (
    <div className="px-6 py-8">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#111827]">Redemptions</h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Verify discount redemptions presented by customers at your counter.
          </p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E5E7EB] text-sm font-medium text-[#374151] hover:border-[#6C55E8] hover:text-[#6C55E8] transition-colors bg-white shrink-0"
        >
          <RefreshIcon />
          Refresh
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 mb-6 bg-[#F3F4F6] rounded-xl p-1 w-fit">
        {(['pending', 'verified', 'all'] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors capitalize ${
              filter === f
                ? 'bg-white text-[#111827] shadow-sm'
                : 'text-[#6B7280] hover:text-[#374151]'
            }`}
          >
            {f}
            {f === 'pending' && pendingCount > 0 && !loading && (
              <span className="ml-2 inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#6C55E8] text-white text-xs font-bold">
                {pendingCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-5 h-5 border-2 border-[#6C55E8] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : redemptions.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-[#9CA3AF] text-sm">
            {filter === 'pending' ? 'No pending redemptions.' : 'No redemptions found.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {redemptions.map((r) => {
            const isPending = !r.staff_verified_at;
            const code = r.id.replace(/-/g, '').substring(0, 8).toUpperCase();
            const userName = r.consumer_users?.display_name ?? r.consumer_users?.email ?? 'Unknown user';
            return (
              <div
                key={r.id}
                className="bg-white border border-[#E5E7EB] rounded-2xl p-4 flex items-center gap-4"
              >
                {/* Discount badge */}
                <div className="flex-shrink-0 w-14 h-14 rounded-xl bg-[#EDE9FE] flex items-center justify-center">
                  <span className="text-[#6C55E8] font-bold text-lg leading-none">{r.discount_pct}%</span>
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-[#111827] truncate">{userName}</span>
                    <span className="text-xs text-[#9CA3AF] font-mono bg-[#F3F4F6] px-2 py-0.5 rounded-lg">{code}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-3 flex-wrap">
                    <span className="text-xs text-[#6B7280]">{r.points_used} pts redeemed</span>
                    <span className="text-xs text-[#9CA3AF]">{relativeTime(r.redeemed_at)}</span>
                  </div>
                  {!isPending && r.staff_verified_at && (
                    <div className="mt-1 flex items-center gap-1 text-xs text-emerald-600">
                      <CheckIcon />
                      Verified {relativeTime(r.staff_verified_at)}
                    </div>
                  )}
                </div>

                {/* Action */}
                {isPending && (
                  <button
                    onClick={() => handleVerify(r.id)}
                    disabled={verifying === r.id}
                    className="flex-shrink-0 flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white transition-opacity disabled:opacity-50"
                    style={{ backgroundColor: '#6C55E8' }}
                  >
                    {verifying === r.id ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <CheckIcon />
                    )}
                    Verify
                  </button>
                )}
                {!isPending && (
                  <div className="flex-shrink-0 flex items-center gap-1.5 text-sm text-emerald-600 font-medium">
                    <CheckIcon />
                    Done
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
