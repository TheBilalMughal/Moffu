import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { formatId } from '@/lib/format';

interface BusinessClient {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  submitted_at: string;
  reviewed_at: string | null;
  org: {
    id: string;
    name: string;
    ref_id: string | null;
    status: string | null;
    google_location?: {
      display_name: string | null;
      address: string | null;
    } | null;
  } | null;
}

export function MoffuBusinessClientsPage() {
  const [clients, setClients] = useState<BusinessClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from('business_join_requests')
      .select(`
        id, status, submitted_at, reviewed_at,
        org:org_id (id, name, ref_id, status, google_location:google_location_id (display_name, address))
      `)
      .eq('status', 'approved')
      .order('reviewed_at', { ascending: false });

    setClients((data as unknown as BusinessClient[]) ?? []);
    setLoading(false);
  }

  const filtered = clients.filter(c => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      (c.org?.name ?? '').toLowerCase().includes(s) ||
      (c.org?.ref_id ?? '').toLowerCase().includes(s)
    );
  });

  return (
    <div className="p-6 md:p-8">
      <h1 className="text-2xl font-semibold text-[#111827] mb-1">Business Clients</h1>
      <p className="text-sm text-[#6B7280] mb-6">Approved businesses listed on Moffu.</p>

      <div className="flex items-center gap-3 mb-5">
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by name..."
          className="w-64 px-3 py-2 rounded-xl border border-[#E5E7EB] text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6C55E8] focus:border-transparent"
        />
        <span className="text-sm text-[#6B7280]">{filtered.length} business{filtered.length !== 1 ? 'es' : ''}</span>
      </div>

      {loading ? (
        <p className="text-sm text-[#9CA3AF]">Loading...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-10 text-center">
          <p className="text-sm text-[#374151] font-medium">No business clients yet</p>
          <p className="text-xs text-[#9CA3AF] mt-1">Approve requests from the Requests page to list businesses here.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB]">
                <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wide">Business</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wide">Location</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wide">Account status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-[#6B7280] uppercase tracking-wide">Listed on</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-[#6B7280] uppercase tracking-wide">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] bg-white">
              {filtered.map(c => (
                <tr key={c.id} className="hover:bg-[#F9FAFB] transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#111827]">{c.org?.name ?? 'Unknown'}</p>
                    {c.org?.ref_id && (
                      <p className="text-xs text-[#9CA3AF]">{formatId(c.org.ref_id)}</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {c.org?.google_location?.display_name ? (
                      <>
                        <p className="text-[#374151]">{c.org.google_location.display_name}</p>
                        {c.org.google_location.address && (
                          <p className="text-xs text-[#9CA3AF]">{c.org.google_location.address}</p>
                        )}
                      </>
                    ) : (
                      <span className="text-[#9CA3AF]">No location linked</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium border ${
                      c.org?.status === 'active'
                        ? 'bg-green-50 text-green-700 border-green-200'
                        : 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]'
                    }`}>
                      {c.org?.status ?? 'unknown'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#6B7280]">
                    {c.reviewed_at
                      ? new Date(c.reviewed_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-')
                      : 'N/A'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {c.org?.id && (
                      <Link
                        to={`/clients/${c.org.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#6C55E8] hover:text-[#5A42D1] transition-colors"
                      >
                        View client
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
