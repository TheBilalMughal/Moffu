import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { formatDate, formatId, refToSlug } from '@/lib/format';

interface BizOrg {
  id: string;
  ref_id: string | null;
  name: string;
  logo_url: string | null;
  cover_url: string | null;
  category: string | null;
  gbp_name: string | null;
  gbp_address: string | null;
  avg_rating: number | null;
  review_count: number | null;
  status: string;
  google_location_id: string | null;
}

interface JoinRequest {
  id: string;
  status: string;
  submitted_at: string;
  reviewed_at: string | null;
  note: string | null;
  client_org_id: string | null;
}

interface ClientOrg {
  id: string;
  ref_id: string | null;
  name: string;
}

interface FeaturedListing {
  id: string;
  type: string;
  amount: number | null;
  fee_discount: number | null;
  customer_offer: string | null;
  start_at: string | null;
  end_at: string | null;
  status: string;
}

export function MoffuBusinessClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [org, setOrg] = useState<BizOrg | null>(null);
  const [request, setRequest] = useState<JoinRequest | null>(null);
  const [client, setClient] = useState<ClientOrg | null>(null);
  const [featured, setFeatured] = useState<FeaturedListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Cover / logo upload state
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  // Status management
  const [statusNote, setStatusNote] = useState('');
  const [changingStatus, setChangingStatus] = useState(false);

  // Featured modal
  const [showFeaturedModal, setShowFeaturedModal] = useState(false);
  const [featuredType, setFeaturedType] = useState<'free' | 'paid'>('free');
  const [featuredAmount, setFeaturedAmount] = useState('');
  const [featuredFeeDiscount, setFeaturedFeeDiscount] = useState('');
  const [featuredOffer, setFeaturedOffer] = useState('');
  const [featuredDays, setFeaturedDays] = useState('30');
  const [addingFeatured, setAddingFeatured] = useState(false);

  useEffect(() => { if (id) load(id); }, [id]);

  async function load(orgId: string) {
    setLoading(true);
    const [orgRes, reqRes, featRes] = await Promise.all([
      supabase
        .from('organizations')
        .select('id, ref_id, name, logo_url, cover_url, category, gbp_name, gbp_address, avg_rating, review_count, status, google_location_id')
        .eq('id', orgId)
        .single(),
      supabase
        .from('business_join_requests')
        .select('id, status, submitted_at, reviewed_at, note, client_org_id')
        .eq('org_id', orgId)
        .in('status', ['pending', 'approved'])
        .order('submitted_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('featured_listings')
        .select('id, type, amount, fee_discount, customer_offer, start_at, end_at, status')
        .eq('business_id', orgId)
        .eq('status', 'active')
        .maybeSingle(),
    ]);

    const orgData = orgRes.data as BizOrg | null;
    setOrg(orgData);

    const reqData = reqRes.data as JoinRequest | null;
    setRequest(reqData);

    setFeatured(featRes.data as FeaturedListing | null);

    if (reqData?.client_org_id) {
      const { data: clientData } = await supabase
        .from('organizations')
        .select('id, ref_id, name')
        .eq('id', reqData.client_org_id)
        .single();
      setClient(clientData as ClientOrg | null);
    }

    setLoading(false);
  }

  // ── Cover upload ────────────────────────────────────────────────────────────
  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !org) return;
    setUploadingCover(true);
    setError('');
    const ext = file.name.split('.').pop() ?? 'jpg';
    const path = `${org.id}/cover.${ext}`;
    const { error: upErr } = await supabase.storage.from('business-covers').upload(path, file, { upsert: true });
    if (upErr) { setError('Cover upload failed: ' + upErr.message); setUploadingCover(false); return; }
    const { data: { publicUrl } } = supabase.storage.from('business-covers').getPublicUrl(path);
    const url = `${publicUrl}?t=${Date.now()}`;
    await supabase.from('organizations').update({ cover_url: url }).eq('id', org.id);
    setOrg(o => o ? { ...o, cover_url: url } : o);
    setUploadingCover(false);
    if (coverInputRef.current) coverInputRef.current.value = '';
  }

  // ── Logo upload ─────────────────────────────────────────────────────────────
  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !org) return;
    setUploadingLogo(true);
    setError('');
    const ext = file.name.split('.').pop() ?? 'jpg';
    const path = `${org.id}/logo.${ext}`;
    const { error: upErr } = await supabase.storage.from('business-covers').upload(path, file, { upsert: true });
    if (upErr) { setError('Logo upload failed: ' + upErr.message); setUploadingLogo(false); return; }
    const { data: { publicUrl } } = supabase.storage.from('business-covers').getPublicUrl(path);
    const url = `${publicUrl}?t=${Date.now()}`;
    await supabase.from('organizations').update({ logo_url: url }).eq('id', org.id);
    setOrg(o => o ? { ...o, logo_url: url } : o);
    setUploadingLogo(false);
    if (logoInputRef.current) logoInputRef.current.value = '';
  }

  // ── Status management ───────────────────────────────────────────────────────
  async function toggleStatus() {
    if (!org) return;
    setChangingStatus(true);
    setError('');
    const newStatus = org.status === 'active' ? 'suspended' : 'active';
    const newIsMoffu = newStatus === 'active';
    const { error: e } = await supabase
      .from('organizations')
      .update({ status: newStatus, is_moffu_business: newIsMoffu })
      .eq('id', org.id);
    if (e) { setError(e.message); setChangingStatus(false); return; }
    setOrg(o => o ? { ...o, status: newStatus } : o);
    setChangingStatus(false);
  }

  // ── Featured management ─────────────────────────────────────────────────────
  async function addFeatured() {
    if (!org) return;
    setAddingFeatured(true);
    setError('');
    const days = parseInt(featuredDays) || 30;
    const start = new Date().toISOString();
    const end = new Date(Date.now() + days * 86400000).toISOString();
    const payload: Record<string, unknown> = {
      business_id: org.id,
      type: featuredType,
      duration_days: days,
      start_at: start,
      end_at: end,
      status: 'active',
      admin_verified_at: start,
    };
    if (featuredType === 'paid') {
      if (featuredAmount) payload.amount = parseFloat(featuredAmount);
      if (featuredFeeDiscount) payload.fee_discount = parseFloat(featuredFeeDiscount);
    }
    if (featuredOffer.trim()) payload.customer_offer = featuredOffer.trim();
    const { data: row, error: e } = await supabase.from('featured_listings').insert(payload).select().single();
    if (e) { setError(e.message); setAddingFeatured(false); return; }
    setFeatured(row as FeaturedListing);
    setShowFeaturedModal(false);
    setAddingFeatured(false);
  }

  async function endFeatured() {
    if (!featured) return;
    setSaving(true);
    await supabase.from('featured_listings').update({ status: 'cancelled' }).eq('id', featured.id);
    setFeatured(null);
    setSaving(false);
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex flex-col h-full bg-[#F9FAFB]">
        <div className="flex items-center gap-3 px-6 py-4 bg-white border-b border-[#E5E7EB]">
          <button onClick={() => navigate(-1)} className="p-1.5 rounded-lg hover:bg-[#F3F4F6] text-[#374151]">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
          </button>
          <span className="text-sm font-semibold text-[#111827]">Business Client</span>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <div className="animate-spin rounded-full border-2 border-[#6C55E8] border-t-transparent w-8 h-8" />
        </div>
      </div>
    );
  }

  if (!org) {
    return (
      <div className="flex flex-col h-full bg-[#F9FAFB]">
        <div className="flex items-center gap-3 px-6 py-4 bg-white border-b border-[#E5E7EB]">
          <button onClick={() => navigate(-1)} className="p-1.5 rounded-lg hover:bg-[#F3F4F6]">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
          </button>
        </div>
        <div className="flex-1 flex items-center justify-center text-[#6B7280] text-sm">Business not found.</div>
      </div>
    );
  }

  const isActive = org.status === 'active';
  const isFeatured = !!featured;

  return (
    <div className="flex flex-col min-h-full bg-[#F9FAFB]">
      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-6 py-4 bg-white border-b border-[#E5E7EB] sticky top-0 z-10">
        <button onClick={() => navigate(-1)} className="p-1.5 rounded-lg hover:bg-[#F3F4F6] text-[#374151]">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
        </button>
        <span className="text-sm font-semibold text-[#111827]">Business Client</span>
        <span className={`ml-auto text-xs font-semibold px-2.5 py-1 rounded-lg ${
          isActive ? 'bg-[#D1FAE5] text-[#065F46]' : 'bg-[#FEE2E2] text-[#991B1B]'
        }`}>
          {isActive ? 'Active' : org.status.charAt(0).toUpperCase() + org.status.slice(1)}
        </span>
        {isFeatured && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#EDE9FE] text-[#5B21B6]">
            Featured
          </span>
        )}
      </div>

      <div className="max-w-3xl w-full mx-auto px-6 py-6 flex flex-col gap-5">
        {error && (
          <div className="text-sm text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3">
            {error}
          </div>
        )}

        {/* ── Cover + Logo card ───────────────────────────────────────────── */}
        <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          {/* Cover */}
          <div className="relative h-44 bg-gradient-to-br from-[#6C55E8] to-[#9B8AF0]">
            {org.cover_url && (
              <img src={org.cover_url} alt="Cover" className="absolute inset-0 w-full h-full object-cover" />
            )}
            <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
            <button
              onClick={() => coverInputRef.current?.click()}
              disabled={uploadingCover}
              className="absolute bottom-3 right-3 flex items-center gap-1.5 bg-black/50 hover:bg-black/70 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" /></svg>
              {uploadingCover ? 'Uploading…' : 'Change Cover'}
            </button>
          </div>

          {/* Logo + name */}
          <div className="px-6 pb-5">
            <div className="flex items-end gap-4 -mt-8 mb-3">
              <div className="relative shrink-0">
                <div className="w-16 h-16 rounded-xl border-2 border-white bg-[#EDE9FE] flex items-center justify-center overflow-hidden shadow-sm">
                  {org.logo_url ? (
                    <img src={org.logo_url} alt={org.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xl font-bold text-[#6C55E8]">
                      {org.name.substring(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                <button
                  onClick={() => logoInputRef.current?.click()}
                  disabled={uploadingLogo}
                  className="absolute -bottom-1 -right-1 bg-[#6C55E8] text-white rounded-full p-1 hover:bg-[#5A42D1]"
                  title="Change logo"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                </button>
              </div>
              <div className="pb-1 flex-1 min-w-0">
                <p className="text-xs text-[#9CA3AF] font-medium">({formatId(org.ref_id)})</p>
                <h2 className="text-lg font-bold text-[#111827] leading-tight truncate">{org.name}</h2>
                {org.category && (
                  <span className="inline-block text-xs font-medium px-2 py-0.5 bg-[#EDE9FE] text-[#6C55E8] rounded-lg mt-1">
                    {org.category}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── Business info card ──────────────────────────────────────────── */}
        <div className="bg-white rounded-xl border border-[#E5E7EB] divide-y divide-[#F3F4F6]">
          <div className="px-5 py-3.5 flex items-center justify-between">
            <span className="text-sm font-semibold text-[#111827]">Business Info</span>
            <Link
              to={`/clients/${org.ref_id ? refToSlug(org.ref_id) : ''}`}
              className="text-xs text-[#6C55E8] hover:underline font-medium"
            >
              View Client Page
            </Link>
          </div>
          {[
            { label: 'GBP Name', value: org.gbp_name },
            { label: 'Address', value: org.gbp_address },
            { label: 'Category', value: org.category },
            {
              label: 'Rating',
              value: org.avg_rating
                ? `${org.avg_rating.toFixed(1)} stars${org.review_count ? ` (${org.review_count} reviews)` : ''}`
                : null,
            },
          ].map(({ label, value }) =>
            value ? (
              <div key={label} className="px-5 py-3 flex items-start gap-3">
                <span className="text-xs text-[#9CA3AF] w-24 shrink-0 pt-0.5">{label}</span>
                <span className="text-sm text-[#111827] leading-snug">{value}</span>
              </div>
            ) : null,
          )}
          {request && (
            <>
              <div className="px-5 py-3 flex items-start gap-3">
                <span className="text-xs text-[#9CA3AF] w-24 shrink-0 pt-0.5">Request</span>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-lg ${
                  request.status === 'approved' ? 'bg-[#D1FAE5] text-[#065F46]' : 'bg-[#FEF3C7] text-[#92400E]'
                }`}>{request.status}</span>
                <span className="text-xs text-[#9CA3AF] ml-auto">{formatDate(request.submitted_at)}</span>
              </div>
              {request.note && (
                <div className="px-5 py-3 flex items-start gap-3">
                  <span className="text-xs text-[#9CA3AF] w-24 shrink-0 pt-0.5">Note</span>
                  <span className="text-sm text-[#374151]">{request.note}</span>
                </div>
              )}
            </>
          )}
          {client && (
            <div className="px-5 py-3 flex items-center gap-3">
              <span className="text-xs text-[#9CA3AF] w-24 shrink-0">Client</span>
              <Link
                to={`/clients/${client.ref_id ? refToSlug(client.ref_id) : ''}`}
                className="text-sm text-[#6C55E8] hover:underline font-medium"
              >
                {client.name} ({formatId(client.ref_id)})
              </Link>
            </div>
          )}
        </div>

        {/* ── Featured listing card ───────────────────────────────────────── */}
        <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#F3F4F6] flex items-center justify-between">
            <span className="text-sm font-semibold text-[#111827]">Featured Listing</span>
            {!isFeatured && (
              <button
                onClick={() => setShowFeaturedModal(true)}
                className="text-xs font-medium text-white bg-[#6C55E8] hover:bg-[#5A42D1] px-3 py-1.5 rounded-lg"
              >
                Add to Featured
              </button>
            )}
          </div>

          {isFeatured ? (
            <div className="px-5 py-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#EDE9FE] text-[#5B21B6]">
                  {featured.type === 'paid' ? 'Paid' : 'Free'} Featuring
                </span>
                {featured.end_at && (
                  <span className="text-xs text-[#9CA3AF]">
                    until {new Date(featured.end_at).toLocaleDateString()}
                  </span>
                )}
              </div>
              {featured.type === 'paid' && (
                <div className="grid grid-cols-2 gap-3 text-sm">
                  {featured.amount != null && (
                    <div>
                      <p className="text-xs text-[#9CA3AF]">Fee</p>
                      <p className="font-medium text-[#111827]">${featured.amount}</p>
                    </div>
                  )}
                  {featured.fee_discount != null && (
                    <div>
                      <p className="text-xs text-[#9CA3AF]">Fee Discount</p>
                      <p className="font-medium text-[#111827]">{featured.fee_discount}%</p>
                    </div>
                  )}
                </div>
              )}
              {featured.customer_offer && (
                <div>
                  <p className="text-xs text-[#9CA3AF]">Customer Offer</p>
                  <p className="text-sm font-medium text-[#111827]">{featured.customer_offer}</p>
                </div>
              )}
              <button
                onClick={endFeatured}
                disabled={saving}
                className="self-start text-xs font-medium text-[#DC2626] hover:underline disabled:opacity-50"
              >
                {saving ? 'Ending…' : 'End Featuring'}
              </button>
            </div>
          ) : (
            <div className="px-5 py-4 text-sm text-[#9CA3AF]">
              Not currently featured. Click "Add to Featured" to feature this business on the app's Discover screen.
            </div>
          )}
        </div>

        {/* ── Status management card ──────────────────────────────────────── */}
        <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#F3F4F6]">
            <span className="text-sm font-semibold text-[#111827]">Status</span>
          </div>
          <div className="px-5 py-4 flex flex-col gap-3">
            <p className="text-sm text-[#374151]">
              Current status: <span className={`font-semibold ${isActive ? 'text-[#059669]' : 'text-[#DC2626]'}`}>{org.status}</span>.{' '}
              {isActive
                ? 'Suspending will remove this business from the app immediately.'
                : 'Activating will make this business visible in the app.'}
            </p>
            <div className="flex items-center gap-3">
              <button
                onClick={toggleStatus}
                disabled={changingStatus}
                className={`text-sm font-medium px-4 py-2 rounded-lg transition-colors disabled:opacity-50 ${
                  isActive
                    ? 'bg-[#FEE2E2] text-[#DC2626] hover:bg-[#FCA5A5]'
                    : 'bg-[#D1FAE5] text-[#059669] hover:bg-[#6EE7B7]'
                }`}
              >
                {changingStatus ? '…' : isActive ? 'Suspend Business' : 'Activate Business'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Add Featured modal ────────────────────────────────────────────── */}
      {showFeaturedModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-6 flex flex-col gap-5 shadow-xl">
            <h3 className="text-base font-bold text-[#111827]">Add to Featured</h3>

            {/* Type */}
            <div className="flex gap-2">
              {(['free', 'paid'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setFeaturedType(t)}
                  className={`flex-1 py-2 text-sm font-semibold rounded-lg border transition-colors ${
                    featuredType === t
                      ? 'bg-[#6C55E8] text-white border-[#6C55E8]'
                      : 'bg-white text-[#374151] border-[#E5E7EB] hover:border-[#6C55E8]'
                  }`}
                >
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>

            {/* Duration */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[#374151]">Duration (days)</label>
              <input
                type="number"
                min="1"
                value={featuredDays}
                onChange={e => setFeaturedDays(e.target.value)}
                className="border border-[#E5E7EB] rounded-lg px-3 py-2 text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#6C55E8]/30"
              />
            </div>

            {featuredType === 'paid' && (
              <>
                <div className="flex gap-3">
                  <div className="flex flex-col gap-1.5 flex-1">
                    <label className="text-xs font-medium text-[#374151]">Fee (optional)</label>
                    <input
                      type="number"
                      placeholder="e.g. 5000"
                      value={featuredAmount}
                      onChange={e => setFeaturedAmount(e.target.value)}
                      className="border border-[#E5E7EB] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#6C55E8]/30"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5 flex-1">
                    <label className="text-xs font-medium text-[#374151]">Fee Discount % (optional)</label>
                    <input
                      type="number"
                      placeholder="e.g. 10"
                      value={featuredFeeDiscount}
                      onChange={e => setFeaturedFeeDiscount(e.target.value)}
                      className="border border-[#E5E7EB] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#6C55E8]/30"
                    />
                  </div>
                </div>
              </>
            )}

            {/* Customer offer */}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-[#374151]">Customer Offer (optional)</label>
              <input
                type="text"
                placeholder="e.g. 10% off on your first order"
                value={featuredOffer}
                onChange={e => setFeaturedOffer(e.target.value)}
                className="border border-[#E5E7EB] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#6C55E8]/30"
              />
              <p className="text-xs text-[#9CA3AF]">Shown on the app card for customers</p>
            </div>

            {error && <p className="text-xs text-[#DC2626]">{error}</p>}

            <div className="flex gap-2">
              <button
                onClick={() => setShowFeaturedModal(false)}
                className="flex-1 py-2.5 border border-[#E5E7EB] rounded-lg text-sm font-medium text-[#374151] hover:bg-[#F9FAFB]"
              >
                Cancel
              </button>
              <button
                onClick={addFeatured}
                disabled={addingFeatured}
                className="flex-1 py-2.5 bg-[#6C55E8] hover:bg-[#5A42D1] text-white rounded-lg text-sm font-semibold disabled:opacity-50"
              >
                {addingFeatured ? 'Saving…' : 'Add to Featured'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
