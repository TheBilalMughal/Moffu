import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';

interface AppUser {
  id: string;
  display_name: string | null;
  email: string;
  avatar_url: string | null;
  total_points: number;
  tier: string | null;
  created_at: string;
  last_scan_at: string | null;
}

const TIER_STYLE: Record<string, { label: string; bg: string; text: string }> = {
  bronze:   { label: 'Bronze',   bg: 'bg-[#F1EFE8]', text: 'text-[#5F5E5A]' },
  silver:   { label: 'Silver',   bg: 'bg-[#E6F1FB]', text: 'text-[#185FA5]' },
  gold:     { label: 'Gold',     bg: 'bg-[#FAEEDA]', text: 'text-[#854F0B]' },
  platinum: { label: 'Platinum', bg: 'bg-[#EEEDFE]', text: 'text-[#3C3489]' },
};

function tierOf(points: number): string {
  if (points >= 5000) return 'platinum';
  if (points >= 2000) return 'gold';
  if (points >= 500)  return 'silver';
  return 'bronze';
}

function timeAgo(iso: string | null) {
  if (!iso) return 'Never';
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function Avatar({ name, url, size = 8 }: { name: string; url: string | null; size?: number }) {
  const initials = (name || '?').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  const dim = `w-${size} h-${size}`;
  if (url) return <img src={url} alt={name} className={`${dim} rounded-full object-cover flex-shrink-0`} />;
  return (
    <div className={`${dim} rounded-full bg-[#D8CCFF] text-[#111111] flex items-center justify-center text-xs font-semibold flex-shrink-0`}>
      {initials}
    </div>
  );
}

export function AppUsersPage() {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [filtered, setFiltered] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [tierOpen, setTierOpen] = useState(false);
  const tierRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fn = (e: MouseEvent) => { if (tierRef.current && !tierRef.current.contains(e.target as Node)) setTierOpen(false); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('consumer_users')
      .select('id, display_name, email, avatar_url, total_points, tier, created_at, last_scan_at')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('AppUsersPage load error:', error.message);
      setUsers([]);
    } else {
      setUsers((data as AppUser[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    let list = users;
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(u =>
        (u.display_name ?? '').toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q),
      );
    }
    if (tierFilter !== 'all') {
      list = list.filter(u => (u.tier ?? tierOf(u.total_points)) === tierFilter);
    }
    setFiltered(list);
  }, [users, search, tierFilter]);

  const stats = {
    total: users.length,
    bronze:   users.filter(u => (u.tier ?? tierOf(u.total_points)) === 'bronze').length,
    silver:   users.filter(u => (u.tier ?? tierOf(u.total_points)) === 'silver').length,
    gold:     users.filter(u => (u.tier ?? tierOf(u.total_points)) === 'gold').length,
    platinum: users.filter(u => (u.tier ?? tierOf(u.total_points)) === 'platinum').length,
  };

  const tierOptions = [
    { value: 'all',      label: 'All tiers' },
    { value: 'bronze',   label: 'Bronze' },
    { value: 'silver',   label: 'Silver' },
    { value: 'gold',     label: 'Gold' },
    { value: 'platinum', label: 'Platinum' },
  ];

  return (
    <div className="h-full overflow-y-auto bg-[#F3F4F6]">
      <div className="max-w-full px-6 py-6">

        {/* Header */}
        <div className="mb-6">
          <h1 className="text-xl font-semibold text-[#111827]">App Users</h1>
          <p className="text-sm text-[#6B7280] mt-0.5">Consumer app users who signed in with Google</p>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-5 gap-3 mb-6">
          {[
            { label: 'Total Users', value: stats.total, color: 'text-[#111827]' },
            { label: 'Bronze',   value: stats.bronze,   color: 'text-[#5F5E5A]' },
            { label: 'Silver',   value: stats.silver,   color: 'text-[#185FA5]' },
            { label: 'Gold',     value: stats.gold,     color: 'text-[#854F0B]' },
            { label: 'Platinum', value: stats.platinum, color: 'text-[#3C3489]' },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-xl border border-[#E5E7EB] px-4 py-3">
              <p className="text-xs text-[#9CA3AF] mb-1">{s.label}</p>
              <p className={`text-2xl font-semibold ${s.color}`}>{loading ? '...' : s.value}</p>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3 mb-4">
          {/* Search */}
          <div className="flex-1 relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#9CA3AF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0" />
            </svg>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name or email..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-[#E5E7EB] rounded-xl text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#6C55E8] transition-colors"
            />
          </div>

          {/* Tier filter */}
          <div ref={tierRef} className="relative">
            <button
              onClick={() => setTierOpen(o => !o)}
              className="flex items-center gap-2 px-3 py-2 text-sm bg-white border border-[#E5E7EB] rounded-xl text-[#374151] hover:border-[#6C55E8] transition-colors whitespace-nowrap"
            >
              <svg className="w-3.5 h-3.5 text-[#9CA3AF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2a1 1 0 01-.293.707L13 13.414V19a1 1 0 01-.553.894l-4 2A1 1 0 017 21v-7.586L3.293 6.707A1 1 0 013 6V4z" />
              </svg>
              {tierOptions.find(t => t.value === tierFilter)?.label}
              <svg className="w-3 h-3 text-[#9CA3AF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {tierOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-40 bg-white rounded-xl shadow-lg border border-[#E5E7EB] z-50 overflow-hidden">
                {tierOptions.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => { setTierFilter(opt.value); setTierOpen(false); }}
                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors hover:bg-[#FAFAF7] ${tierFilter === opt.value ? 'text-[#6C55E8] font-medium bg-[#F3F0FF]' : 'text-[#374151]'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[#F3F4F6]">
                <th className="text-left px-4 py-3 text-xs font-semibold text-[#9CA3AF] uppercase tracking-wide">User</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-[#9CA3AF] uppercase tracking-wide">Tier</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-[#9CA3AF] uppercase tracking-wide">Points</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-[#9CA3AF] uppercase tracking-wide">Last Scan</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-[#9CA3AF] uppercase tracking-wide">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F9FAFB]">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 5 }).map((_, j) => (
                      <td key={j} className="px-4 py-3">
                        <div className="h-4 bg-[#F3F4F6] rounded animate-pulse" style={{ width: j === 0 ? '160px' : '80px' }} />
                      </td>
                    ))}
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-16 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <svg className="w-10 h-10 text-[#E5E7EB]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                      </svg>
                      <p className="text-sm font-medium text-[#9CA3AF]">
                        {search || tierFilter !== 'all' ? 'No users match this filter' : 'No app users yet'}
                      </p>
                      {!search && tierFilter === 'all' && (
                        <p className="text-xs text-[#D1D5DB]">Users will appear here once they sign in to the consumer app</p>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map(u => {
                  const tier = u.tier ?? tierOf(u.total_points);
                  const ts = TIER_STYLE[tier] ?? TIER_STYLE['bronze']!;
                  return (
                    <tr key={u.id} className="hover:bg-[#FAFAF7] transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={u.display_name ?? u.email} url={u.avatar_url} />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#111827] truncate">{u.display_name ?? 'Unknown'}</p>
                            <p className="text-xs text-[#9CA3AF] truncate">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded ${ts.bg} ${ts.text}`}>
                          {ts.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-sm font-semibold text-[#111827]">{u.total_points.toLocaleString()}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-sm text-[#6B7280]">{timeAgo(u.last_scan_at)}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-sm text-[#6B7280]">
                          {new Date(u.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && filtered.length > 0 && (
          <p className="text-xs text-[#9CA3AF] mt-3 text-right">
            Showing {filtered.length} of {users.length} users
          </p>
        )}
      </div>
    </div>
  );
}
