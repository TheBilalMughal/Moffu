import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { useAdminAuthStore } from '@/features/auth/auth.store';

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

function CreateUserModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  async function save() {
    if (!displayName.trim()) { setErr('Display name is required.'); return; }
    if (!email.trim()) { setErr('Email is required.'); return; }
    if (password.length < 6) { setErr('Password must be at least 6 characters.'); return; }
    setSaving(true); setErr('');
    const { error } = await supabase.functions.invoke('app-create-consumer-user', {
      body: { display_name: displayName.trim(), email: email.trim(), password },
    });
    setSaving(false);
    if (error) {
      let msg = 'Failed to create user.';
      try {
        // supabase.functions.invoke wraps non-2xx in a generic error; extract the real message
        const body = await (error as any).context?.json?.();
        if (body?.error) msg = body.error;
      } catch {}
      setErr(msg);
      return;
    }
    onCreated();
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
        <div className="px-5 py-4 border-b border-[#F3F4F6] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#111827]">Create App User</h2>
          <button onClick={onClose} className="text-[#9CA3AF] hover:text-[#374151] transition-colors">
            <svg className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">Display Name</label>
            <input
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              placeholder="e.g. Ali Hassan"
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827]
                         focus:outline-none focus:ring-2 focus:ring-[#6C55E8]/30 focus:border-[#6C55E8]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="user@example.com"
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827]
                         focus:outline-none focus:ring-2 focus:ring-[#6C55E8]/30 focus:border-[#6C55E8]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">Password</label>
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Min. 6 characters"
                className="w-full px-3 py-2 pr-10 rounded-lg border border-[#E5E7EB] text-sm text-[#111827]
                           focus:outline-none focus:ring-2 focus:ring-[#6C55E8]/30 focus:border-[#6C55E8]"
              />
              <button
                type="button"
                onClick={() => setShowPw(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#6B7280] transition-colors"
              >
                {showPw ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Use a mix of letters, numbers and symbols. Min. 6 characters.
            </p>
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
            {saving ? 'Creating...' : 'Create user'}
          </button>
        </div>
      </div>
    </div>
  );
}

type SortCol = 'joined' | 'points' | 'last_scan';
type SortDir = 'asc' | 'desc';
type ActivityFilter = 'all' | 'active' | 'inactive';

function SortIcon({ col, sortBy, sortDir }: { col: SortCol; sortBy: SortCol; sortDir: SortDir }) {
  if (sortBy !== col) {
    return (
      <svg className="w-3 h-3 text-[#D1D5DB] ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4" />
      </svg>
    );
  }
  return sortDir === 'asc' ? (
    <svg className="w-3 h-3 text-[#6C55E8] ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
    </svg>
  ) : (
    <svg className="w-3 h-3 text-[#6C55E8] ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
    </svg>
  );
}

export function AppUsersPage() {
  const { platformRole } = useAdminAuthStore();
  const canCreate = ['owner', 'super_admin', 'admin'].includes(platformRole ?? '');

  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [tierOpen, setTierOpen] = useState(false);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [activityOpen, setActivityOpen] = useState(false);
  const [sortBy, setSortBy] = useState<SortCol>('joined');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [showCreate, setShowCreate] = useState(false);
  const tierRef = useRef<HTMLDivElement>(null);
  const activityRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fn = (e: MouseEvent) => {
      if (tierRef.current && !tierRef.current.contains(e.target as Node)) setTierOpen(false);
      if (activityRef.current && !activityRef.current.contains(e.target as Node)) setActivityOpen(false);
    };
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

  function toggleSort(col: SortCol) {
    if (sortBy === col) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
  }

  const filtered = useMemo(() => {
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
    if (activityFilter === 'active') {
      list = list.filter(u => u.last_scan_at !== null);
    } else if (activityFilter === 'inactive') {
      list = list.filter(u => u.last_scan_at === null);
    }
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'points') {
        cmp = a.total_points - b.total_points;
      } else if (sortBy === 'last_scan') {
        const aT = a.last_scan_at ? new Date(a.last_scan_at).getTime() : 0;
        const bT = b.last_scan_at ? new Date(b.last_scan_at).getTime() : 0;
        cmp = aT - bT;
      } else {
        cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [users, search, tierFilter, activityFilter, sortBy, sortDir]);

  const stats = {
    total:    users.length,
    bronze:   users.filter(u => (u.tier ?? tierOf(u.total_points)) === 'bronze').length,
    silver:   users.filter(u => (u.tier ?? tierOf(u.total_points)) === 'silver').length,
    gold:     users.filter(u => (u.tier ?? tierOf(u.total_points)) === 'gold').length,
    platinum: users.filter(u => (u.tier ?? tierOf(u.total_points)) === 'platinum').length,
    active:   users.filter(u => u.last_scan_at !== null).length,
  };

  const tierOptions = [
    { value: 'all',      label: 'All tiers' },
    { value: 'bronze',   label: 'Bronze' },
    { value: 'silver',   label: 'Silver' },
    { value: 'gold',     label: 'Gold' },
    { value: 'platinum', label: 'Platinum' },
  ];

  const activityOptions: { value: ActivityFilter; label: string }[] = [
    { value: 'all',      label: 'All activity' },
    { value: 'active',   label: 'Active (scanned)' },
    { value: 'inactive', label: 'Never scanned' },
  ];

  return (
    <div className="h-full overflow-y-auto bg-[#F3F4F6]">
      <div className="max-w-full px-6 py-6">

        {/* Header */}
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-[#111827]">App Users</h1>
            <p className="text-sm text-[#6B7280] mt-0.5">Consumer app users and their loyalty points</p>
          </div>
          {canCreate && (
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white flex-shrink-0 transition-colors"
              style={{ backgroundColor: '#6C55E8' }}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Create user
            </button>
          )}
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-6 gap-3 mb-6">
          {[
            { label: 'Total Users', value: stats.total,    color: 'text-[#111827]' },
            { label: 'Active',      value: stats.active,   color: 'text-[#059669]' },
            { label: 'Bronze',      value: stats.bronze,   color: 'text-[#5F5E5A]' },
            { label: 'Silver',      value: stats.silver,   color: 'text-[#185FA5]' },
            { label: 'Gold',        value: stats.gold,     color: 'text-[#854F0B]' },
            { label: 'Platinum',    value: stats.platinum, color: 'text-[#3C3489]' },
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

          {/* Activity filter */}
          <div ref={activityRef} className="relative">
            <button
              onClick={() => setActivityOpen(o => !o)}
              className={`flex items-center gap-2 px-3 py-2 text-sm bg-white border rounded-xl transition-colors whitespace-nowrap ${activityFilter !== 'all' ? 'border-[#6C55E8] text-[#6C55E8]' : 'border-[#E5E7EB] text-[#374151] hover:border-[#6C55E8]'}`}
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              {activityOptions.find(a => a.value === activityFilter)?.label}
              <svg className="w-3 h-3 text-[#9CA3AF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {activityOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-44 bg-white rounded-xl shadow-lg border border-[#E5E7EB] z-50">
                {activityOptions.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => { setActivityFilter(opt.value); setActivityOpen(false); }}
                    className={`w-full text-left px-4 py-2.5 text-sm transition-colors hover:bg-[#FAFAF7] ${activityFilter === opt.value ? 'text-[#6C55E8] font-medium bg-[#F3F0FF]' : 'text-[#374151]'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tier filter */}
          <div ref={tierRef} className="relative">
            <button
              onClick={() => setTierOpen(o => !o)}
              className={`flex items-center gap-2 px-3 py-2 text-sm bg-white border rounded-xl transition-colors whitespace-nowrap ${tierFilter !== 'all' ? 'border-[#6C55E8] text-[#6C55E8]' : 'border-[#E5E7EB] text-[#374151] hover:border-[#6C55E8]'}`}
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2a1 1 0 01-.293.707L13 13.414V19a1 1 0 01-.553.894l-4 2A1 1 0 017 21v-7.586L3.293 6.707A1 1 0 013 6V4z" />
              </svg>
              {tierOptions.find(t => t.value === tierFilter)?.label}
              <svg className="w-3 h-3 text-[#9CA3AF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {tierOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-40 bg-white rounded-xl shadow-lg border border-[#E5E7EB] z-50">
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
                <th className="text-left px-4 py-3 text-xs font-semibold text-[#9CA3AF] uppercase tracking-wide">
                  <button onClick={() => toggleSort('points')} className="flex items-center hover:text-[#6C55E8] transition-colors uppercase tracking-wide">
                    Points <SortIcon col="points" sortBy={sortBy} sortDir={sortDir} />
                  </button>
                </th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-[#9CA3AF] uppercase tracking-wide">
                  <button onClick={() => toggleSort('last_scan')} className="flex items-center hover:text-[#6C55E8] transition-colors uppercase tracking-wide">
                    Last Scan <SortIcon col="last_scan" sortBy={sortBy} sortDir={sortDir} />
                  </button>
                </th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-[#9CA3AF] uppercase tracking-wide">
                  <button onClick={() => toggleSort('joined')} className="flex items-center hover:text-[#6C55E8] transition-colors uppercase tracking-wide">
                    Joined <SortIcon col="joined" sortBy={sortBy} sortDir={sortDir} />
                  </button>
                </th>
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

        {!loading && (
          <p className="text-xs text-[#9CA3AF] mt-3 text-right">
            {filtered.length === users.length
              ? `${users.length} user${users.length !== 1 ? 's' : ''}`
              : `${filtered.length} of ${users.length} users`}
          </p>
        )}
      </div>

      {showCreate && (
        <CreateUserModal
          onClose={() => setShowCreate(false)}
          onCreated={() => { setShowCreate(false); load(); }}
        />
      )}
    </div>
  );
}
