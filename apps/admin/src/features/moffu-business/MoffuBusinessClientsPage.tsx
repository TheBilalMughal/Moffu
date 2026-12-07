import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Dropdown } from '@/components/Dropdown';
import { DateRangePicker } from '@/components/DateRangePicker';
import { formatDate, formatId, refToSlug } from '@/lib/format';

const CATEGORIES = ['Food', 'Cafes', 'Hotels', 'Spa', 'Fun', 'Shops', 'Health', 'Travel'];

interface OrgOption {
  id: string;
  ref_id: string | null;
  name: string;
}

interface GBPLocation {
  id: string;
  display_name: string;
  address: string | null;
  alreadyAdded: boolean;
}

interface SelectedClient {
  org: OrgOption;
  ownerUserId: string;
  ownerEmail: string | null;
}

function AddClientModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  // Step 1 — client search
  const [clientQuery, setClientQuery] = useState('');
  const [clientResults, setClientResults] = useState<OrgOption[]>([]);
  const [showClientDrop, setShowClientDrop] = useState(false);
  const [selectedClient, setSelectedClient] = useState<SelectedClient | null>(null);

  // Step 2 — GBP locations for that client's owner
  const [gbpLocations, setGbpLocations] = useState<GBPLocation[]>([]);
  const [loadingLoc, setLoadingLoc] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<GBPLocation | null>(null);

  // Step 3 — category
  const [category, setCategory] = useState('');

  // Step 4 — business identity images
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [coverPreview, setCoverPreview] = useState('');
  const logoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const clientSearchRef = useRef<HTMLDivElement>(null);

  const [allClients, setAllClients] = useState<OrgOption[]>([]);

  useEffect(() => {
    if (!logoFile) { setLogoPreview(''); return; }
    const url = URL.createObjectURL(logoFile);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  useEffect(() => {
    if (!coverFile) { setCoverPreview(''); return; }
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  // Pre-load all active non-business orgs (clients only)
  useEffect(() => {
    supabase
      .from('organizations')
      .select('id, ref_id, name')
      .eq('status', 'active')
      .neq('is_moffu_business', true)
      .order('name')
      .limit(1000)
      .then(({ data }) => setAllClients(data ?? []));
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (clientSearchRef.current && !clientSearchRef.current.contains(e.target as Node))
        setShowClientDrop(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Filter clients from pre-loaded list — name OR formatted/raw ID
  const filteredClients = clientQuery.trim()
    ? allClients.filter(o => {
        const q = clientQuery.toLowerCase();
        return (
          o.name.toLowerCase().includes(q) ||
          (o.ref_id ?? '').toLowerCase().includes(q) ||
          formatId(o.ref_id).includes(q)
        );
      })
    : allClients;

  // Keep clientResults in sync — no cap when searching, first 100 when idle
  useEffect(() => {
    if (selectedClient) return;
    setClientResults(clientQuery.trim() ? filteredClients : filteredClients.slice(0, 100));
  }, [filteredClients.length, clientQuery, selectedClient]);

  // When a client org is selected, fetch owner + their GBP locations
  async function pickClient(org: OrgOption) {
    setShowClientDrop(false);
    setSelectedLocation(null);
    setGbpLocations([]);
    setLoadingLoc(true);

    // Get owner user_id for this org
    const { data: memberRows } = await supabase
      .from('org_members')
      .select('user_id')
      .eq('org_id', org.id)
      .eq('role', 'owner')
      .limit(1);

    const ownerUserId = memberRows?.[0]?.user_id ?? null;
    let ownerEmail: string | null = null;

    if (ownerUserId) {
      const { data: emailRows } = await supabase.rpc('get_users_email', { user_ids: [ownerUserId] });
      ownerEmail = emailRows?.[0]?.email ?? null;
    }

    setSelectedClient({ org, ownerUserId: ownerUserId ?? '', ownerEmail });

    // Fetch GBP locations for this owner user
    if (ownerUserId) {
      const { data: locRows } = await supabase
        .from('google_locations')
        .select('id, display_name, address')
        .eq('user_id', ownerUserId)
        .order('display_name');

      const locList = locRows ?? [];

      // Check which location IDs already have an approved business_join_request
      if (locList.length > 0) {
        const locIds = locList.map((l: { id: string }) => l.id);
        const { data: addedReqs } = await supabase
          .from('business_join_requests')
          .select('google_location_id')
          .in('google_location_id', locIds)
          .eq('status', 'approved');

        const addedLocIds = new Set((addedReqs ?? []).map((r: { google_location_id: string }) => r.google_location_id));

        const locations: GBPLocation[] = locList.map((l: { id: string; display_name: string; address: string | null }) => ({
          id: l.id,
          display_name: l.display_name,
          address: l.address,
          alreadyAdded: addedLocIds.has(l.id),
        }));

        setGbpLocations(locations);
        // Auto-select if only 1 eligible location
        const eligible = locations.filter(l => !l.alreadyAdded);
        if (eligible.length === 1) setSelectedLocation(eligible[0] ?? null);
      }
    }

    setLoadingLoc(false);
  }

  function clearClient() {
    setSelectedClient(null);
    setClientQuery('');
    setGbpLocations([]);
    setSelectedLocation(null);
    setCategory('');
    setLogoFile(null);
    setCoverFile(null);
    setError('');
  }

  async function handleAdd() {
    if (!selectedClient || !selectedLocation || !category) return;
    setSaving(true);
    setError('');
    const { data: { user } } = await supabase.auth.getUser();
    const now = new Date().toISOString();

    // Each location gets its own org row (mobile app queries organizations WHERE is_moffu_business = true)
    const baseSlug = selectedLocation.display_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50);
    const slug = `${baseSlug}-${Date.now().toString(36).slice(-5)}`;
    const businessId = crypto.randomUUID();

    const uploadedPaths: string[] = [];
    async function uploadImage(file: File | null, kind: 'logo' | 'cover') {
      if (!file) return null;
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const path = `${businessId}/${kind}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('business-covers').upload(path, file, {
        contentType: file.type || 'image/jpeg',
        upsert: true,
      });
      if (uploadError) throw new Error(`${kind === 'logo' ? 'Logo' : 'Cover'} upload failed: ${uploadError.message}`);
      uploadedPaths.push(path);
      return supabase.storage.from('business-covers').getPublicUrl(path).data.publicUrl;
    }

    let logoUrl: string | null = null;
    let coverUrl: string | null = null;
    try {
      logoUrl = await uploadImage(logoFile, 'logo');
      coverUrl = await uploadImage(coverFile, 'cover');
    } catch (uploadError) {
      if (uploadedPaths.length) await supabase.storage.from('business-covers').remove(uploadedPaths);
      setError(uploadError instanceof Error ? uploadError.message : 'Image upload failed.');
      setSaving(false);
      return;
    }

    const { data: locRow } = await supabase
      .from('google_locations')
      .select('display_name, address, latitude, longitude')
      .eq('id', selectedLocation.id)
      .maybeSingle();

    const { data: newOrg, error: orgCreateErr } = await supabase
      .from('organizations')
      .insert({
        id: businessId,
        name: selectedLocation.display_name,
        slug,
        status: 'active',
        is_moffu_business: true,
        google_location_id: selectedLocation.id,
        category,
        logo_url: logoUrl,
        cover_url: coverUrl,
        gbp_name: locRow?.display_name ?? selectedLocation.display_name,
        gbp_address: locRow?.address ?? null,
        latitude: locRow?.latitude ?? null,
        longitude: locRow?.longitude ?? null,
      })
      .select('id')
      .single();
    if (orgCreateErr) {
      if (uploadedPaths.length) await supabase.storage.from('business-covers').remove(uploadedPaths);
      setError(orgCreateErr.message);
      setSaving(false);
      return;
    }

    if (selectedClient.ownerUserId) {
      await supabase.from('org_members').insert({
        org_id: newOrg.id,
        user_id: selectedClient.ownerUserId,
        role: 'owner',
      });
    }

    const { error: reqErr } = await supabase.from('business_join_requests').insert({
      org_id: newOrg.id,
      client_org_id: selectedClient.org.id,
      member_id: user?.id ?? null,
      status: 'approved',
      submitted_at: now,
      reviewed_at: now,
      reviewed_by: user?.id ?? null,
      category,
      google_location_id: selectedLocation.id,
      note: 'Added directly by admin',
    });
    if (reqErr) { setError(reqErr.message); setSaving(false); return; }

    setSaving(false);
    onAdded();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-xl w-full max-w-2xl mx-4 p-6 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <h2 className="text-lg font-semibold text-[#111827] mb-1">Add Business</h2>
        <p className="text-sm text-[#6B7280] mb-5">Choose a client and Google location, then add the business category and images.</p>

        {/* ── Step 1: Select Client ── */}
        <div className="mb-4">
          <label className="block text-xs font-medium text-[#374151] mb-1.5">
            <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#6C55E8] text-white text-[10px] font-bold mr-1.5">1</span>
            Client
          </label>
          <div className="relative" ref={clientSearchRef}>
            {selectedClient ? (
              <div className="flex items-center justify-between w-full border border-[#E5E7EB] rounded-lg px-3 py-2.5 bg-[#F9FAFB]">
                <div className="min-w-0">
                  <span className="text-sm font-medium text-[#111827]">{selectedClient.org.name}</span>
                  {selectedClient.ownerEmail && (
                    <span className="block text-xs text-[#9CA3AF] truncate">{selectedClient.ownerEmail}</span>
                  )}
                </div>
                <button onClick={clearClient} className="text-[#9CA3AF] hover:text-[#374151] ml-2 flex-shrink-0" aria-label="Clear">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ) : (
              <input
                type="text"
                placeholder="Search by name or ID…"
                value={clientQuery}
                onChange={e => { setClientQuery(e.target.value); setShowClientDrop(true); }}
                onFocus={() => setShowClientDrop(true)}
                className="w-full border border-[#E5E7EB] rounded-lg px-3 py-2.5 text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6C55E8]/30 focus:border-[#6C55E8]"
                autoFocus
              />
            )}
            {showClientDrop && !selectedClient && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#E5E7EB] rounded-xl shadow-lg z-10 max-h-52 overflow-y-auto">
                {clientResults.length === 0 ? (
                  <div className="px-3 py-3 text-sm text-[#9CA3AF]">
                    {allClients.length === 0 ? 'Loading…' : 'No clients found.'}
                  </div>
                ) : (
                  clientResults.map(o => (
                    <button key={o.id} onClick={() => pickClient(o)}
                      className="w-full text-left px-3 py-2.5 hover:bg-[#F9FAFB] flex items-center gap-3 border-b border-[#F3F4F6] last:border-0">
                      <span className="font-mono text-xs text-[#9CA3AF] w-12 flex-shrink-0">({formatId(o.ref_id)})</span>
                      <span className="text-sm font-medium text-[#111827]">{o.name}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Step 2: Select Location ── */}
        <div className={`mb-4 transition-opacity ${selectedClient ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
          <label className="block text-xs font-medium text-[#374151] mb-1.5">
            <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#6C55E8] text-white text-[10px] font-bold mr-1.5">2</span>
            Location
          </label>
          {loadingLoc ? (
            <div className="border border-[#E5E7EB] rounded-lg px-3 py-2.5 text-sm text-[#9CA3AF]">Loading locations…</div>
          ) : gbpLocations.length === 0 && selectedClient ? (
            <div className="border border-[#E5E7EB] rounded-lg px-3 py-2.5 text-sm text-[#9CA3AF]">No Google Business locations found for this client.</div>
          ) : (
            <div className="border border-[#E5E7EB] rounded-xl max-h-48 overflow-y-auto">
              {gbpLocations.map((loc, idx) => {
                const isSelected = selectedLocation?.id === loc.id;
                return (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => !loc.alreadyAdded && setSelectedLocation(loc)}
                    disabled={loc.alreadyAdded}
                    className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-3
                      border-b border-[#F3F4F6] last:border-0
                      ${loc.alreadyAdded ? 'opacity-60 cursor-default' : isSelected ? 'bg-[#F3F0FE]' : 'hover:bg-[#F9FAFB]'}
                      ${idx === 0 ? 'rounded-t-xl' : ''} ${idx === gbpLocations.length - 1 ? 'rounded-b-xl' : ''}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isSelected && !loc.alreadyAdded && (
                        <svg className="w-3.5 h-3.5 text-[#6C55E8] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                      <div className="min-w-0">
                        <span className={`text-sm font-medium block truncate ${isSelected && !loc.alreadyAdded ? 'text-[#6C55E8]' : 'text-[#111827]'}`}>
                          {loc.display_name}
                        </span>
                        {loc.address && (
                          <span className="text-xs text-[#9CA3AF] block truncate">{loc.address}</span>
                        )}
                      </div>
                    </div>
                    {loc.alreadyAdded && (
                      <span className="flex-shrink-0 text-[10px] font-semibold text-[#15803D] bg-[#DCFCE7] px-2 py-0.5 rounded-lg">
                        Already Added
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Step 3: Category ── */}
        <div className={`mb-5 transition-opacity ${selectedLocation ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
          <label className="block text-xs font-medium text-[#374151] mb-1.5">
            <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#6C55E8] text-white text-[10px] font-bold mr-1.5">3</span>
            Category
          </label>
          <Dropdown
            fullWidth
            placeholder="Select category…"
            value={category}
            onChange={setCategory}
            options={CATEGORIES.map(c => ({ value: c, label: c }))}
          />
        </div>

        {/* ── Step 4: Logo and cover ── */}
        <div className={`mb-5 transition-opacity ${category ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
          <label className="block text-xs font-medium text-[#374151] mb-2">
            <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#6C55E8] text-white text-[10px] font-bold mr-1.5">4</span>
            Business images <span className="font-normal text-[#9CA3AF]">(optional)</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={e => setLogoFile(e.target.files?.[0] ?? null)} />
            <button type="button" onClick={() => logoInputRef.current?.click()} className="text-left border border-[#E5E7EB] rounded-lg p-3 hover:border-[#C4B5FD]">
              <span className="block text-xs font-medium text-[#374151] mb-2">Display picture</span>
              <span className="flex items-center gap-3 min-h-16">
                {logoPreview ? <img src={logoPreview} alt="Display picture preview" className="w-14 h-14 rounded-md object-cover" /> : <span className="w-14 h-14 rounded-md bg-[#F3F4F6] flex items-center justify-center text-xs text-[#9CA3AF]">Logo</span>}
                <span className="text-xs text-[#6B7280]">{logoFile?.name ?? 'Choose image'}</span>
              </span>
            </button>
            <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={e => setCoverFile(e.target.files?.[0] ?? null)} />
            <button type="button" onClick={() => coverInputRef.current?.click()} className="text-left border border-[#E5E7EB] rounded-lg p-3 hover:border-[#C4B5FD]">
              <span className="block text-xs font-medium text-[#374151] mb-2">Cover photo</span>
              <span className="flex items-center gap-3 min-h-16">
                {coverPreview ? <img src={coverPreview} alt="Cover preview" className="w-24 h-14 rounded-md object-cover" /> : <span className="w-24 h-14 rounded-md bg-[#F3F4F6] flex items-center justify-center text-xs text-[#9CA3AF]">Cover</span>}
                <span className="text-xs text-[#6B7280]">{coverFile?.name ?? 'Choose image'}</span>
              </span>
            </button>
          </div>
        </div>

        {error && <p className="text-xs text-red-600 mb-3">{error}</p>}

        <div className="flex justify-end gap-2">
          <button onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#374151] border border-[#E5E7EB] rounded-lg hover:bg-[#F9FAFB] transition-colors">
            Cancel
          </button>
          <button onClick={handleAdd}
            disabled={!selectedLocation || selectedLocation.alreadyAdded || !category || saving}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#6C55E8] rounded-lg hover:bg-[#5A42D1] disabled:opacity-50 transition-colors">
            {saving ? 'Adding…' : 'Add Business'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface BusinessEntry {
  request_id: string;
  org_id: string;
  ref_id: string | null;
  name: string;
  client_name: string | null;
  client_ref_id: string | null;
  owner_email: string | null;
  plan: string;
  location_name: string | null;
  org_status: string | null;
  request_status: 'pending' | 'approved' | 'rejected';
  gbp_configured: boolean;
  submitted_at: string;
  approved_at: string | null;
  note: string | null;
  google_location_id: string | null;
  category: string | null;
  featured: boolean;
  featured_until: string | null;
}

const PLAN_COLOR: Record<string, string> = {
  free:       'text-[#374151]',
  starter:    'text-[#1D4ED8]',
  growth:     'text-[#15803D]',
  scale:      'text-[#C2410C]',
  pro:        'text-[#15803D]',
  enterprise: 'text-[#C2410C]',
};

export function MoffuBusinessClientsPage() {
  const [entries, setEntries] = useState<BusinessEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [gbpFilter, setGbpFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [acting, setActing] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<BusinessEntry | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<BusinessEntry | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);

    const { data: requestRows } = await supabase
      .from('business_join_requests')
      .select('id, status, submitted_at, reviewed_at, note, org_id, google_location_id, category, client_org_id')
      .in('status', ['pending', 'approved'])
      .order('submitted_at', { ascending: false });

    if (!requestRows || requestRows.length === 0) {
      setEntries([]);
      setLoading(false);
      return;
    }

    const orgIds = [...new Set(requestRows.map((r: { org_id: string }) => r.org_id))];

    const { data: orgRows } = await supabase
      .from('organizations')
      .select('id, ref_id, name, status, google_location_id')
      .in('id', orgIds);

    const orgMap = new Map<string, { ref_id: string | null; name: string; status: string | null; google_location_id: string | null }>(
      (orgRows ?? []).map((o: { id: string; ref_id: string | null; name: string; status: string | null; google_location_id: string | null }) => [o.id, o]),
    );

    const { data: memberRows } = await supabase
      .from('org_members')
      .select('org_id, user_id, role')
      .in('org_id', orgIds);

    const ownerByOrg = new Map<string, string>();
    (memberRows ?? []).forEach((m: { org_id: string; user_id: string; role: string }) => {
      if (m.role === 'owner') ownerByOrg.set(m.org_id, m.user_id);
    });

    const ownerIds = [...new Set(ownerByOrg.values())];

    const locationIds = [...new Set(
      requestRows
        .map((r: { google_location_id: string | null }) => r.google_location_id)
        .filter(Boolean) as string[],
    )];

    // Collect unique client org IDs directly from the join requests
    const clientOrgIds = [...new Set(
      requestRows
        .map((r: { client_org_id: string | null }) => r.client_org_id)
        .filter(Boolean) as string[],
    )];

    const [plansRes, subsRes, emailRes, locRes, clientOrgRes, featuredRes] = await Promise.all([
      supabase.from('plans').select('id, slug'),
      ownerIds.length > 0
        ? supabase.from('subscriptions').select('user_id, plan_id').in('user_id', ownerIds)
        : Promise.resolve({ data: [] }),
      ownerIds.length > 0
        ? supabase.rpc('get_users_email', { user_ids: ownerIds })
        : Promise.resolve({ data: [] }),
      locationIds.length > 0
        ? supabase.from('google_locations').select('id, display_name').in('id', locationIds)
        : Promise.resolve({ data: [] }),
      clientOrgIds.length > 0
        ? supabase.from('organizations').select('id, ref_id, name').in('id', clientOrgIds)
        : Promise.resolve({ data: [] }),
      supabase.from('featured_listings').select('business_id, end_at').in('business_id', orgIds).eq('status', 'active'),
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
    const locationNameById = new Map<string, string>(
      (locRes.data ?? []).map((l: { id: string; display_name: string }) => [l.id, l.display_name]),
    );
    const clientOrgById = new Map<string, { name: string; ref_id: string | null }>(
      (clientOrgRes.data ?? []).map((o: { id: string; ref_id: string | null; name: string }) => [o.id, { name: o.name, ref_id: o.ref_id }]),
    );
    const now = Date.now();
    const featuredUntilByOrg = new Map<string, string | null>();
    (featuredRes.data ?? []).forEach((row: { business_id: string; end_at: string | null }) => {
      if (!row.end_at || new Date(row.end_at).getTime() > now) featuredUntilByOrg.set(row.business_id, row.end_at);
    });

    const enriched: BusinessEntry[] = requestRows.map((r: {
      id: string; status: 'pending' | 'approved' | 'rejected'; submitted_at: string;
      reviewed_at: string | null; note: string | null; org_id: string;
      google_location_id: string | null; category: string | null; client_org_id: string | null;
    }) => {
      const org = orgMap.get(r.org_id);
      const ownerUserId = ownerByOrg.get(r.org_id);
      const plan = ownerUserId ? (subByOwner.get(ownerUserId) ?? 'free') : 'free';
      const locId = r.google_location_id ?? org?.google_location_id ?? null;
      const clientOrg = r.client_org_id ? clientOrgById.get(r.client_org_id) : null;
      return {
        request_id: r.id,
        org_id: r.org_id,
        ref_id: org?.ref_id ?? null,
        name: org?.name ?? 'Unknown',
        client_name: clientOrg?.name ?? null,
        client_ref_id: clientOrg?.ref_id ?? null,
        owner_email: ownerUserId ? (emailByUser.get(ownerUserId) ?? null) : null,
        plan,
        location_name: locId ? (locationNameById.get(locId) ?? null) : null,
        org_status: org?.status ?? null,
        request_status: r.status,
        gbp_configured: !!(r.status === 'approved' ? org?.google_location_id : r.google_location_id),
        submitted_at: r.submitted_at,
        approved_at: r.reviewed_at,
        note: r.note,
        google_location_id: r.google_location_id,
        category: r.category,
        featured: featuredUntilByOrg.has(r.org_id),
        featured_until: featuredUntilByOrg.get(r.org_id) ?? null,
      };
    });

    setEntries(enriched);
    setLoading(false);
  }

  async function approve(entry: BusinessEntry) {
    setActing(entry.request_id);
    const { data: { user } } = await supabase.auth.getUser();
    await supabase
      .from('business_join_requests')
      .update({ status: 'approved', reviewed_at: new Date().toISOString(), reviewed_by: user?.id ?? null })
      .eq('id', entry.request_id);

    // Fetch GBP display name + address if a google_location_id is set
    let gbpName: string | null = null;
    let gbpAddress: string | null = null;
    let latitude: number | null = null;
    let longitude: number | null = null;
    if (entry.google_location_id) {
      const { data: loc } = await supabase
        .from('google_locations')
        .select('display_name, address, latitude, longitude')
        .eq('id', entry.google_location_id)
        .maybeSingle();
      gbpName = loc?.display_name ?? null;
      gbpAddress = loc?.address ?? null;
      latitude = loc?.latitude ?? null;
      longitude = loc?.longitude ?? null;
    }

    await supabase
      .from('organizations')
      .update({
        status: 'active',
        is_moffu_business: true,
        ...(entry.google_location_id ? { google_location_id: entry.google_location_id } : {}),
        ...(entry.category ? { category: entry.category } : {}),
        ...(gbpName    ? { gbp_name: gbpName }       : {}),
        ...(gbpAddress ? { gbp_address: gbpAddress } : {}),
        ...(latitude != null && longitude != null ? { latitude, longitude } : {}),
      })
      .eq('id', entry.org_id);

    setActing(null);
    await load();
  }

  async function revoke(entry: BusinessEntry) {
    setActing(entry.request_id);
    const { data: { user } } = await supabase.auth.getUser();
    await supabase
      .from('business_join_requests')
      .update({ status: 'rejected', reviewed_at: new Date().toISOString(), reviewed_by: user?.id ?? null, note: 'Access revoked by admin' })
      .eq('id', entry.request_id);

    await supabase.from('organizations').update({ status: 'suspended', is_moffu_business: false }).eq('id', entry.org_id);
    setActing(null);
    setRevokeTarget(null);
    await load();
  }

  async function reject(entry: BusinessEntry, note: string) {
    setActing(entry.request_id);
    const { data: { user } } = await supabase.auth.getUser();
    await supabase
      .from('business_join_requests')
      .update({ status: 'rejected', reviewed_at: new Date().toISOString(), reviewed_by: user?.id ?? null, note: note || null })
      .eq('id', entry.request_id);

    await supabase.from('organizations').update({ status: 'onboarding' }).eq('id', entry.org_id);
    setActing(null);
    setRejectTarget(null);
    setRejectNote('');
    await load();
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

  const filtered = entries.filter((e) => {
    if (search.trim() !== '') {
      const q = search.toLowerCase();
      if (
        !(e.location_name ?? e.name).toLowerCase().includes(q) &&
        !(e.client_name ?? '').toLowerCase().includes(q) &&
        !(e.owner_email ?? '').toLowerCase().includes(q)
      ) return false;
    }
    if (planFilter !== '' && e.plan !== planFilter) return false;
    if (statusFilter !== '' && e.request_status !== statusFilter) return false;
    if (gbpFilter === 'configured' && !e.gbp_configured) return false;
    if (gbpFilter === 'not_set_up' && e.gbp_configured) return false;
    if (dateFrom !== '') {
      const sub = new Date(e.submitted_at);
      if (sub < new Date(dateFrom + 'T00:00:00')) return false;
    }
    if (dateTo !== '') {
      const sub = new Date(e.submitted_at);
      if (sub > new Date(dateTo + 'T23:59:59')) return false;
    }
    return true;
  });

  function fmtDateTime(iso: string | null) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    const date = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
    const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return `${date} ${time}`;
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex-shrink-0 px-8 pt-6 pb-4 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#111827]">Business Clients</h1>
          <p className="text-sm text-[#6B7280] mt-0.5">{entries.length} request{entries.length !== 1 ? 's' : ''}.</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex-shrink-0 flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#6C55E8] rounded-lg hover:bg-[#5A42D1] transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Add Business
        </button>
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
            { value: 'pending',  label: 'Pending'  },
            { value: 'approved', label: 'Approved' },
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
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Client</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Email</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Plan</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">GBP Status</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Status</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Featured</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Request Date</th>
                  <th className="px-5 py-2.5 text-left text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Approved Date</th>
                  <th className="px-5 py-2.5 text-right text-xs font-semibold text-[#6B7280] uppercase tracking-wide">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {loading ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i}>
                      {Array.from({ length: 11 }).map((_, j) => (
                        <td key={j} className="px-5 py-1.5">
                          <div className="h-3.5 bg-[#E5E7EB] rounded animate-pulse w-20" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-5 py-12 text-center text-sm text-[#9CA3AF]">
                      {hasFilters ? 'No clients match your filters.' : 'No business join requests yet.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((e) => (
                    <tr key={e.request_id} className="hover:bg-[#FAFAF7] transition-colors">
                      <td className="px-5 py-1.5">
                        <span className="font-mono text-xs text-[#6B7280]">{formatId(e.ref_id)}</span>
                      </td>
                      <td className="px-5 py-1.5">
                        <span className="font-medium text-[#111827]">{e.location_name ?? e.name}</span>
                      </td>
                      <td className="px-5 py-1.5">
                        {e.client_name != null && e.client_ref_id != null ? (
                          <Link
                            to={`/clients/${refToSlug(e.client_ref_id)}`}
                            className="text-sm text-[#374151] hover:text-[#6C55E8] hover:underline"
                          >
                            {e.client_name}
                          </Link>
                        ) : e.client_name != null ? (
                          <span className="text-sm text-[#374151]">{e.client_name}</span>
                        ) : (
                          <span className="text-sm text-[#9CA3AF]">—</span>
                        )}
                      </td>
                      <td className="px-5 py-1.5 text-[#374151] text-xs">{e.owner_email ?? '—'}</td>
                      <td className="px-5 py-1.5">
                        <span className={`text-xs font-semibold ${PLAN_COLOR[e.plan] ?? 'text-[#374151]'}`}>
                          {e.plan.charAt(0).toUpperCase() + e.plan.slice(1)}
                        </span>
                      </td>
                      <td className="px-5 py-1.5">
                        {e.gbp_configured ? (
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
                      <td className="px-5 py-1.5">
                        {e.request_status === 'approved' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] flex-shrink-0" />
                            Approved
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#374151]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#D1D5DB] flex-shrink-0" />
                            Pending
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-1.5 whitespace-nowrap">
                        {e.featured ? <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]"><span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />Featured{e.featured_until ? ` · until ${fmtDateTime(e.featured_until).split(' ')[0]}` : ''}</span> : <span className="text-xs text-[#9CA3AF]">No active placement</span>}
                      </td>
                      <td className="px-5 py-1.5 text-[#9CA3AF] text-xs whitespace-nowrap">{fmtDateTime(e.submitted_at)}</td>
                      <td className="px-5 py-1.5 text-[#9CA3AF] text-xs whitespace-nowrap">{fmtDateTime(e.approved_at)}</td>
                      <td className="px-5 py-1.5 text-right">
                        {e.request_status === 'pending' ? (
                          <div className="flex items-center justify-end gap-3">
                            <button
                              onClick={() => approve(e)}
                              disabled={acting === e.request_id}
                              className="text-xs font-medium text-[#6C55E8] hover:underline disabled:opacity-50"
                            >
                              {acting === e.request_id ? '…' : 'Approve'}
                            </button>
                            <span className="text-[#E5E7EB]">|</span>
                            <button
                              onClick={() => { setRejectTarget(e); setRejectNote(''); }}
                              disabled={acting === e.request_id}
                              className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-3">
                            {e.ref_id != null && (
                              <Link
                                to={`/moffu-business/clients/${refToSlug(e.ref_id)}`}
                                className="text-xs font-medium text-[#6C55E8] hover:underline"
                              >
                                View
                              </Link>
                            )}
                            {e.ref_id != null && <span className="text-[#E5E7EB]">|</span>}
                            <button
                              onClick={() => setRevokeTarget(e)}
                              disabled={acting === e.request_id}
                              className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                            >
                              Revoke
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

      {/* Add Client modal */}
      {showAddModal && (
        <AddClientModal
          onClose={() => setShowAddModal(false)}
          onAdded={() => { setShowAddModal(false); load(); }}
        />
      )}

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
                disabled={acting === rejectTarget.request_id}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {acting === rejectTarget.request_id ? 'Rejecting…' : 'Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Revoke modal */}
      {revokeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setRevokeTarget(null)}>
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6" onClick={e => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-[#111827] mb-1">Revoke access</h2>
            <p className="text-sm text-[#6B7280] mb-4">
              This will remove <span className="font-medium text-[#111827]">{revokeTarget.location_name ?? revokeTarget.name}</span> from Moffu Business. The business will no longer appear in the mobile app.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRevokeTarget(null)}
                className="px-4 py-2 text-sm font-medium text-[#374151] border border-[#E5E7EB] rounded-lg hover:bg-[#F9FAFB] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => revoke(revokeTarget)}
                disabled={acting === revokeTarget.request_id}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                {acting === revokeTarget.request_id ? 'Revoking…' : 'Revoke'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
