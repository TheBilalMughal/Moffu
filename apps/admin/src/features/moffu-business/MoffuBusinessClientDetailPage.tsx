import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { formatDate, formatId, refToSlug } from '@/lib/format';
import { useAdminPageTitle } from '@/features/admin/AdminPageTitleContext';

interface BizOrg {
  id: string;
  ref_id: string | null;
  name: string;
  logo_url: string | null;
  cover_url: string | null;
  category: string | null;
  gbp_name: string | null;
  gbp_address: string | null;
  phone: string | null;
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

interface BusinessReview {
  id: string;
  reviewer_name: string | null;
  rating: number | null;
  body: string | null;
  published_at: string | null;
  reply_text: string | null;
  reply_published_at: string | null;
}

type ReviewFilter = 'all' | 'replied' | 'unreplied';

function getReviewPageItems(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  if (currentPage <= 4) return [1, 2, 3, 4, 5, 'ellipsis', totalPages];
  if (currentPage >= totalPages - 3) {
    return [1, 'ellipsis', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, 'ellipsis', currentPage - 1, currentPage, currentPage + 1, 'ellipsis', totalPages];
}

export function MoffuBusinessClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [org, setOrg] = useState<BizOrg | null>(null);
  useAdminPageTitle(org?.name ?? null);
  const [request, setRequest] = useState<JoinRequest | null>(null);
  const [client, setClient] = useState<ClientOrg | null>(null);
  const [featured, setFeatured] = useState<FeaturedListing | null>(null);
  const [reviews, setReviews] = useState<BusinessReview[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState('');
  const [reviewCount, setReviewCount] = useState(0);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [reviewPage, setReviewPage] = useState(0);
  const [reviewPageSize, setReviewPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [phoneDraft, setPhoneDraft] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);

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

  useEffect(() => {
    if (!org?.google_location_id) {
      setReviews([]);
      setReviewCount(0);
      return;
    }
    let cancelled = false;
    async function loadReviews() {
      setReviewsLoading(true);
      setReviewsError('');
      const from = reviewPage * reviewPageSize;
      let query = supabase
        .from('reviews')
        .select('id, reviewer_name, rating, body, published_at, reply_text, reply_published_at', { count: 'exact' })
        .eq('location_id', org!.google_location_id!)
        .order('published_at', { ascending: false })
        .range(from, from + reviewPageSize - 1);
      if (reviewFilter === 'replied') query = query.not('reply_text', 'is', null).neq('reply_text', '');
      if (reviewFilter === 'unreplied') query = query.or('reply_text.is.null,reply_text.eq.');
      const { data, count, error: queryError } = await query;
      if (cancelled) return;
      if (queryError) {
        setReviewsError(queryError.message);
        setReviews([]);
        setReviewCount(0);
      } else {
        setReviews((data ?? []) as BusinessReview[]);
        setReviewCount(count ?? 0);
      }
      setReviewsLoading(false);
    }
    void loadReviews();
    return () => { cancelled = true; };
  }, [org?.google_location_id, reviewFilter, reviewPage, reviewPageSize]);

  async function load(orgId: string) {
    setLoading(true);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orgId);
    const businessRef = `ORG-${String(parseInt(orgId, 10)).padStart(5, '0')}`;
    const { data: orgRow } = await supabase
      .from('organizations')
      .select('id, ref_id, name, logo_url, cover_url, category, gbp_name, gbp_address, phone, avg_rating, review_count, status, google_location_id')
      .eq(isUuid ? 'id' : 'ref_id', isUuid ? orgId : businessRef)
      .maybeSingle();

    const orgData = orgRow as BizOrg | null;
    if (!orgData) {
      setOrg(null);
      setRequest(null);
      setClient(null);
      setFeatured(null);
      setLoading(false);
      return;
    }
    const businessId = orgData.ref_id ? refToSlug(orgData.ref_id) : orgId;
    if (orgId !== businessId) navigate(`/moffu-business/clients/${businessId}`, { replace: true });

    const [reqRes, featRes] = await Promise.all([
      supabase
        .from('business_join_requests')
        .select('id, status, submitted_at, reviewed_at, note, client_org_id')
        .eq('org_id', orgData.id)
        .in('status', ['pending', 'approved'])
        .order('submitted_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('featured_listings')
        .select('id, type, amount, fee_discount, customer_offer, start_at, end_at, status')
        .eq('business_id', orgData.id)
        .eq('status', 'active')
        .maybeSingle(),
    ]);

    setOrg(orgData);
    setPhoneDraft(orgData.phone ?? '');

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

  async function savePhone() {
    if (!org) return;
    setSavingPhone(true);
    setError('');
    const phone = phoneDraft.trim() || null;
    const { error: updateError } = await supabase.from('organizations').update({ phone }).eq('id', org.id);
    if (updateError) {
      setError(`Phone number could not be saved: ${updateError.message}`);
      setSavingPhone(false);
      return;
    }
    setOrg(current => current ? { ...current, phone } : current);
    setSavingPhone(false);
  }

  // ── Status management ───────────────────────────────────────────────────────
  async function toggleStatus() {
    if (!org) return;
    setChangingStatus(true);
    setError('');
    const newStatus = org.status === 'active' ? 'suspended' : 'active';
    const { error: e } = await supabase
      .from('organizations')
      .update({ status: newStatus, is_moffu_business: true })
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
      <div className="flex flex-col h-full bg-[#F3F4F6]">
        <div className="flex items-center gap-3 px-8 py-4">
          <button onClick={() => navigate(-1)} className="p-1.5 rounded-lg hover:bg-[#F3F4F6] text-[#374151]">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
          </button>
          <span className="text-xs text-[#6B7280]">Business Clients</span>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <div className="animate-spin rounded-full border-2 border-[#6C55E8] border-t-transparent w-8 h-8" />
        </div>
      </div>
    );
  }

  if (!org) {
    return (
      <div className="flex flex-col h-full bg-[#F3F4F6]">
        <div className="flex items-center gap-3 px-8 py-4">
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
    <div className="flex flex-col h-full overflow-y-auto bg-[#F3F4F6]">
      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-8 py-4">
        <button onClick={() => navigate(-1)} className="p-1.5 rounded-lg hover:bg-[#F3F4F6] text-[#374151]">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
        </button>
      </div>

      <div className="w-full px-8 pb-8">
        {error && (
          <div className="text-sm text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start mt-2">
          <div className="min-w-0 flex flex-col gap-5">

        {/* ── Cover + Logo card ───────────────────────────────────────────── */}
        <div className="bg-white rounded-lg border border-[#E5E7EB] overflow-hidden">
          {/* Cover */}
          <div className="relative isolate h-44 bg-[#E5E7EB]">
            {org.cover_url && (
              <img src={org.cover_url} alt="Cover" className="absolute inset-0 z-0 w-full h-full object-cover" />
            )}
            <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
            <button
              onClick={() => coverInputRef.current?.click()}
              disabled={uploadingCover}
              className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5 bg-black/50 hover:bg-black/70 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" /></svg>
              {uploadingCover ? 'Uploading…' : 'Change Cover'}
            </button>
          </div>

          {/* Logo + name */}
          <div className="px-5 pb-5">
            <div className="flex items-center gap-4 mt-4 mb-4">
              <div className="relative shrink-0">
                <div className="w-16 h-16 rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] flex items-center justify-center overflow-hidden">
                  {org.logo_url ? (
                    <img src={org.logo_url} alt={org.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xl font-semibold text-[#6C55E8]">
                      {org.name.substring(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                <button
                  onClick={() => logoInputRef.current?.click()}
                  disabled={uploadingLogo}
                  className="absolute -bottom-1 -right-1 bg-white text-[#374151] border border-[#D1D5DB] rounded-md p-1 hover:bg-[#F9FAFB]"
                  title="Change logo"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                </button>
              </div>
              <div className="pb-1 flex-1 min-w-0">
                <p className="text-xs text-[#9CA3AF] font-medium">({formatId(org.ref_id)})</p>
                <h2 className="text-lg font-bold text-[#111827] leading-tight truncate">{org.name}</h2>
                <p className="text-xs text-[#6B7280] mt-1">{org.category ?? 'Uncategorized'} <span className="mx-1 text-[#D1D5DB]">·</span> <span className={isActive ? 'text-[#15803D]' : 'text-[#B91C1C]'}>{isActive ? 'Active' : 'Inactive'}</span>{isFeatured ? <><span className="mx-1 text-[#D1D5DB]">·</span><span className="text-[#6C55E8]">Featured</span></> : null}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-[#F3F4F6] pt-3">
              <Link to={`/clients/${org.ref_id ? refToSlug(org.ref_id) : ''}`} className="px-3 py-1.5 text-xs font-medium text-[#374151] border border-[#D1D5DB] rounded-md hover:bg-[#F9FAFB]">
                View Client Page
              </Link>
              <button
                onClick={toggleStatus}
                disabled={changingStatus}
                className={`px-3 py-1.5 text-xs font-medium border rounded-md disabled:opacity-50 ${isActive ? 'text-[#B91C1C] border-[#FECACA] hover:bg-[#FEF2F2]' : 'text-[#15803D] border-[#BBF7D0] hover:bg-[#F0FDF4]'}`}
              >
                {changingStatus ? 'Updating…' : isActive ? 'Set inactive' : 'Set active'}
              </button>
            </div>
          </div>
        </div>

        {/* ── Business info card ──────────────────────────────────────────── */}
        <div className="bg-white rounded-lg border border-[#E5E7EB] divide-y divide-[#F3F4F6]">
          <div className="px-5 py-3.5 flex items-center justify-between">
            <span className="text-sm font-semibold text-[#111827]">Business Info</span>
          </div>
          <div className="px-5 py-3 flex items-center gap-3">
            <label htmlFor="business-phone" className="text-xs text-[#9CA3AF] w-24 shrink-0">Phone</label>
            <input id="business-phone" type="tel" value={phoneDraft} onChange={e => setPhoneDraft(e.target.value)} placeholder="Add business phone" className="min-w-0 flex-1 border border-[#E5E7EB] rounded-md px-2.5 py-1.5 text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#6C55E8]" />
            <button type="button" onClick={() => void savePhone()} disabled={savingPhone || phoneDraft.trim() === (org.phone ?? '')} className="shrink-0 px-3 py-1.5 border border-[#D1D5DB] rounded-md text-xs font-medium text-[#374151] hover:bg-[#F9FAFB] disabled:opacity-50">{savingPhone ? 'Saving…' : 'Save'}</button>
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
                <span className="text-xs font-medium text-[#374151]">{request.status}</span>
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
        <div className="bg-white rounded-lg border border-[#E5E7EB] overflow-hidden">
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
                <span className="text-xs font-medium text-[#374151]">{featured.type === 'paid' ? 'Paid' : 'Free'} placement</span>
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

          </div>

          <section className="min-w-0 flex flex-col max-h-[calc(100vh-180px)] min-h-[360px] bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#111827]">Google reviews</h2>
                <p className="text-xs text-[#6B7280] mt-1">{reviewCount} total · {reviewFilter === 'all' ? 'All replies included' : reviewFilter === 'replied' ? 'Replied only' : 'Awaiting a reply'}</p>
              </div>
              {org.google_location_id && <span className="text-xs text-[#6B7280]">{org.gbp_name ?? org.name}</span>}
            </div>
            <div className="px-5 pt-3 border-b border-[#E5E7EB] flex items-center gap-5">
              {([
                ['all', 'All'], ['replied', 'Replied'], ['unreplied', 'Unreplied'],
              ] as const).map(([key, label]) => (
                <button key={key} type="button" onClick={() => { setReviewFilter(key); setReviewPage(0); }}
                  className={`pb-2.5 text-xs font-medium border-b-2 ${reviewFilter === key ? 'text-[#6C55E8] border-[#6C55E8]' : 'text-[#6B7280] border-transparent hover:text-[#111827]'}`}>
                  {label}
                </button>
              ))}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
              {!org.google_location_id ? (
                <div className="px-5 py-12 text-center text-sm text-[#6B7280]">This business is not linked to a Google location.</div>
              ) : reviewsError ? (
                <div className="px-5 py-10 text-sm text-[#B91C1C]">Could not load reviews: {reviewsError}</div>
              ) : reviewsLoading ? (
                <div className="px-5 py-12 text-sm text-[#6B7280]">Loading reviews…</div>
              ) : reviews.length === 0 ? (
                <div className="px-5 py-12 text-center text-sm text-[#6B7280]">No reviews in this view.</div>
              ) : (
                <div className="divide-y divide-[#F3F4F6]">
                  {reviews.map(review => {
                    const hasReply = !!review.reply_text?.trim();
                    return (
                      <article key={review.id} className="px-5 py-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#111827] truncate">{review.reviewer_name || 'Google customer'}</p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="inline-flex items-center gap-1 text-xs text-[#374151]">
                                <svg className="w-3.5 h-3.5 text-[#D99000]" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 1.8l2.45 4.97 5.48.8-3.97 3.87.94 5.46L10 14.32l-4.9 2.58.94-5.46L2.07 7.57l5.48-.8L10 1.8z"/></svg>
                                {review.rating ?? '—'}
                              </span>
                              <span className="text-xs text-[#9CA3AF]">{review.published_at ? formatDate(review.published_at) : 'Date unavailable'}</span>
                              <span className={`text-xs ${hasReply ? 'text-[#15803D]' : 'text-[#9CA3AF]'}`}>{hasReply ? 'Replied' : 'Unreplied'}</span>
                            </div>
                          </div>
                        </div>
                        <p className="text-sm text-[#374151] whitespace-pre-wrap break-words mt-3">{review.body || 'No written review.'}</p>
                        {hasReply && (
                          <div className="mt-3 pl-3 border-l-2 border-[#D1D5DB]">
                            <p className="text-[11px] font-medium text-[#6B7280] mb-1">Business reply{review.reply_published_at ? ` · ${formatDate(review.reply_published_at)}` : ''}</p>
                            <p className="text-sm text-[#4B5563] whitespace-pre-wrap break-words">{review.reply_text}</p>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-x-5 gap-y-3 text-xs text-[#6B7280]">
              <div className="flex items-center gap-4">
                <span>
                  {reviewCount === 0
                    ? '0 reviews'
                    : `${reviewPage * reviewPageSize + 1}–${Math.min((reviewPage + 1) * reviewPageSize, reviewCount)} of ${reviewCount} reviews`}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[#9CA3AF]">Rows</span>
                  {[10, 25, 50].map(size => (
                    <button
                      key={size}
                      type="button"
                      aria-label={`Show ${size} reviews per page`}
                      aria-pressed={reviewPageSize === size}
                      disabled={reviewsLoading}
                      onClick={() => { setReviewPageSize(size); setReviewPage(0); }}
                      className={`min-w-7 px-2 py-1 border rounded-md transition-colors disabled:opacity-50 ${reviewPageSize === size ? 'border-[#6C55E8] text-[#6C55E8] bg-[#F7F5FF]' : 'border-[#E5E7EB] text-[#6B7280] hover:border-[#C7C2E8] hover:text-[#374151]'}`}
                    >
                      {size}
                    </button>
                  ))}
                  <span className="text-[#9CA3AF]">per page</span>
                </div>
              </div>
              {reviewCount > 0 && (() => {
                const totalPages = Math.ceil(reviewCount / reviewPageSize);
                const currentPage = reviewPage + 1;
                const moveTo = (page: number) => setReviewPage(Math.max(0, Math.min(totalPages - 1, page - 1)));
                const navClass = 'h-7 min-w-7 px-2 border border-[#E5E7EB] rounded-md text-[#4B5563] hover:border-[#C7C2E8] hover:text-[#6C55E8] disabled:opacity-40 disabled:hover:border-[#E5E7EB] disabled:hover:text-[#4B5563]';
                return (
                  <nav aria-label="Google reviews pagination" className="flex items-center gap-1">
                    <button type="button" aria-label="First page" disabled={currentPage === 1 || reviewsLoading} onClick={() => moveTo(1)} className={navClass}>«</button>
                    <button type="button" aria-label="Previous page" disabled={currentPage === 1 || reviewsLoading} onClick={() => moveTo(currentPage - 1)} className={navClass}>‹</button>
                    {getReviewPageItems(currentPage, totalPages).map((item, index) => item === 'ellipsis' ? (
                      <span key={`ellipsis-${index}`} className="px-1 text-[#9CA3AF]" aria-hidden="true">…</span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        aria-label={`Page ${item}`}
                        aria-current={currentPage === item ? 'page' : undefined}
                        disabled={reviewsLoading}
                        onClick={() => moveTo(item)}
                        className={`h-7 min-w-7 px-2 border rounded-md transition-colors disabled:opacity-50 ${currentPage === item ? 'border-[#6C55E8] bg-[#F7F5FF] text-[#6C55E8] font-semibold' : 'border-[#E5E7EB] text-[#4B5563] hover:border-[#C7C2E8] hover:text-[#6C55E8]'}`}
                      >
                        {item}
                      </button>
                    ))}
                    <button type="button" aria-label="Next page" disabled={currentPage === totalPages || reviewsLoading} onClick={() => moveTo(currentPage + 1)} className={navClass}>›</button>
                    <button type="button" aria-label="Last page" disabled={currentPage === totalPages || reviewsLoading} onClick={() => moveTo(totalPages)} className={navClass}>»</button>
                  </nav>
                );
              })()}
            </div>
          </section>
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
