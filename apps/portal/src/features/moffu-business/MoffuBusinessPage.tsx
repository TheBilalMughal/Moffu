import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { googleService, type GoogleLocation } from '@/features/google/google.service';

interface BusinessRequest {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  submitted_at: string;
  reviewed_at: string | null;
  note: string | null;
  org: {
    id: string;
    name: string;
    google_location?: {
      display_name: string | null;
      address: string | null;
    } | null;
  } | null;
}

interface FeaturedPlacementRequest {
  id: string;
  status: 'pending' | 'quoted' | 'accepted' | 'declined' | 'rejected' | 'converted';
  requested_days: number;
  campaign_label: string | null;
  cover_image_url: string | null;
  quote_type: 'paid' | 'free' | null;
  list_amount: number | null;
  discount_type: 'percent' | 'fixed' | null;
  discount_value: number | null;
  quoted_amount: number | null;
  quoted_days: number | null;
  quote_expires_at: string | null;
  admin_note: string | null;
}

interface OwnedBusinessOption { id: string; name: string; address: string | null }

type ModalStep = 'choose' | 'existing-locations' | 'existing-submit' | 'new-form' | 'submitted';

const BUSINESS_CATEGORIES = ['Food', 'Cafes', 'Hotels', 'Spa', 'Fun', 'Shops', 'Health', 'Travel'] as const;
type PageView = 'loading' | 'join' | 'pending' | 'approved';

export function MoffuBusinessPage() {
  const [view, setView] = useState<PageView>('loading');
  const [request, setRequest] = useState<BusinessRequest | null>(null);
  const [featuredRequest, setFeaturedRequest] = useState<FeaturedPlacementRequest | null>(null);
  const [ownedBusinesses, setOwnedBusinesses] = useState<OwnedBusinessOption[]>([]);
  const [selectedFeaturedBusinessId, setSelectedFeaturedBusinessId] = useState('');
  const [placementDays, setPlacementDays] = useState(7);
  const [customPlacementDays, setCustomPlacementDays] = useState('');
  const [placementLabel, setPlacementLabel] = useState('');
  const [placementImage, setPlacementImage] = useState('');
  const [placementNote, setPlacementNote] = useState('');
  const [placementSaving, setPlacementSaving] = useState(false);
  const [placementMessage, setPlacementMessage] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [step, setStep] = useState<ModalStep>('choose');

  // existing-locations step
  const [locations, setLocations] = useState<GoogleLocation[]>([]);
  const [locLoading, setLocLoading] = useState(false);
  const [selectedLocId, setSelectedLocId] = useState('');
  const [prefillName, setPrefillName] = useState('');
  const [prefillAddress, setPrefillAddress] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // new-form step
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newAddress, setNewAddress] = useState('');

  useEffect(() => { load(); }, []);

  const featuredQuoteExpired = Boolean(featuredRequest?.quote_expires_at && new Date(featuredRequest.quote_expires_at).getTime() <= Date.now());

  async function load() {
    setView('loading');
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setView('join'); return; }

    const { data } = await supabase
      .from('business_join_requests')
      .select(`
        id, status, submitted_at, reviewed_at, note,
        org:org_id (
          id, name,
          google_location:google_location_id (display_name, address)
        )
      `)
      .eq('member_id', user.id)
      .order('submitted_at', { ascending: false })
      .limit(100);

    const allRequests = (data ?? []) as unknown as BusinessRequest[];
    const req = allRequests.find(r => r.status === 'approved') ?? allRequests.find(r => r.status === 'pending') ?? allRequests[0] ?? null;
    setRequest(req);

    const { data: memberRows } = await supabase.from('org_members').select('org_id')
      .eq('user_id', user.id).eq('role', 'owner').eq('status', 'active');
    const ownedOrgIds = (memberRows ?? []).map(row => row.org_id);
    const { data: ownedRows } = ownedOrgIds.length > 0
      ? await supabase.from('organizations').select('id, name, gbp_name, gbp_address')
        .in('id', ownedOrgIds).eq('is_moffu_business', true).eq('status', 'active').order('name')
      : { data: [] };
    const businesses: OwnedBusinessOption[] = (ownedRows ?? []).map((row: { id: string; name: string; gbp_name?: string | null; gbp_address?: string | null }) => ({
      id: row.id, name: row.gbp_name || row.name, address: row.gbp_address ?? null,
    }));
    setOwnedBusinesses(businesses);

    const selectedBusinessId = businesses.some(b => b.id === selectedFeaturedBusinessId)
      ? selectedFeaturedBusinessId
      : businesses.find(b => b.id === req?.org?.id)?.id ?? businesses[0]?.id ?? '';
    setSelectedFeaturedBusinessId(selectedBusinessId);

    if (selectedBusinessId) {
      const { data: placement } = await supabase
        .from('featured_placement_requests')
        .select('id, status, requested_days, campaign_label, cover_image_url, quote_type, list_amount, discount_type, discount_value, quoted_amount, quoted_days, quote_expires_at, admin_note')
        .eq('business_id', selectedBusinessId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      setFeaturedRequest(placement as FeaturedPlacementRequest | null);
    } else {
      setFeaturedRequest(null);
    }

    if (!req || req.status === 'rejected') {
      setView('join');
    } else if (req.status === 'pending') {
      setView('pending');
    } else {
      setView('approved');
    }
  }

  async function submitFeaturedRequest() {
    if (!selectedFeaturedBusinessId) return;
    const days = placementDays === 0 ? Number(customPlacementDays) : placementDays;
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      setPlacementMessage('Choose a duration from 1 to 365 days.');
      return;
    }
    setPlacementSaving(true);
    setPlacementMessage('');
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setPlacementMessage('Sign in to submit a placement request.'); setPlacementSaving(false); return; }
    const { error } = await supabase.from('featured_placement_requests').insert({
      business_id: selectedFeaturedBusinessId,
      requested_by: user.id,
      requested_days: days,
      campaign_label: placementLabel.trim() || null,
      cover_image_url: placementImage.trim() || null,
      client_note: placementNote.trim() || null,
    });
    setPlacementSaving(false);
    if (error) { setPlacementMessage(error.message); return; }
    setPlacementDays(7);
    setCustomPlacementDays('');
    setPlacementLabel('');
    setPlacementImage('');
    setPlacementNote('');
    setPlacementMessage('Request sent. Moffu will review the placement and send you a quote.');
    await load();
  }

  async function respondToFeaturedQuote(status: 'accepted' | 'declined') {
    if (!featuredRequest) return;
    setPlacementSaving(true);
    setPlacementMessage('');
    const { error } = await supabase.from('featured_placement_requests')
      .update({ status, client_responded_at: new Date().toISOString() })
      .eq('id', featuredRequest.id)
      .eq('status', 'quoted');
    setPlacementSaving(false);
    if (error) { setPlacementMessage(error.message); return; }
    setPlacementMessage(status === 'accepted' ? 'Quote accepted. The Moffu team will confirm payment and schedule your placement.' : 'Quote declined.');
    await load();
  }

  async function selectFeaturedBusiness(businessId: string) {
    setSelectedFeaturedBusinessId(businessId);
    setFeaturedRequest(null);
    setPlacementMessage('');
    const { data } = await supabase.from('featured_placement_requests')
      .select('id, status, requested_days, campaign_label, cover_image_url, quote_type, list_amount, discount_type, discount_value, quoted_amount, quoted_days, quote_expires_at, admin_note')
      .eq('business_id', businessId).order('created_at', { ascending: false }).limit(1).maybeSingle();
    setFeaturedRequest(data as FeaturedPlacementRequest | null);
  }

  function openModal() {
    setStep('choose');
    setSelectedLocId('');
    setPrefillName('');
    setPrefillAddress('');
    setSelectedCategory('');
    setNewName('');
    setNewCategory('');
    setNewAddress('');
    setSubmitError('');
    setModalOpen(true);
  }

  async function handleChooseExisting() {
    setLocLoading(true);
    setStep('existing-locations');
    const { data: conn } = await googleService.getConnection();
    if (conn && conn.state === 'CONNECTED') {
      const { data: locs } = await googleService.getLocations();
      setLocations(locs ?? []);
    } else {
      setLocations([]);
    }
    setLocLoading(false);
  }

  function handleSelectLocation(loc: GoogleLocation) {
    setSelectedLocId(loc.id);
    setPrefillName(loc.display_name ?? loc.google_location_name ?? '');
    setPrefillAddress(loc.address ?? '');
    setStep('existing-submit');
  }

  async function handleConnectGoogle() {
    const { auth_url, error } = await googleService.startOAuth();
    if (error || !auth_url) { setSubmitError(error ?? 'Could not start Google login'); return; }
    window.location.href = auth_url;
  }

  async function handleSubmitExisting() {
    setSubmitting(true);
    setSubmitError('');
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSubmitError('Not authenticated'); setSubmitting(false); return; }

    const { data: orgMember } = await supabase
      .from('org_members')
      .select('org_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!orgMember) { setSubmitError('Could not find your account'); setSubmitting(false); return; }

    const { error: reqErr } = await supabase
      .from('business_join_requests')
      .upsert({
        org_id: orgMember.org_id,
        member_id: user.id,
        google_location_id: selectedLocId || null,
        status: 'pending',
        category: selectedCategory || null,
      }, { onConflict: 'org_id' });

    if (reqErr) { setSubmitError(reqErr.message); setSubmitting(false); return; }

    setSubmitting(false);
    setStep('submitted');
    await load();
  }

  async function handleSubmitNew() {
    if (!newName.trim()) { setSubmitError('Business name is required'); return; }
    setSubmitting(true);
    setSubmitError('');
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSubmitError('Not authenticated'); setSubmitting(false); return; }

    const { data: orgMember } = await supabase
      .from('org_members')
      .select('org_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!orgMember) { setSubmitError('Could not find your account'); setSubmitting(false); return; }

    const { error: reqErr } = await supabase
      .from('business_join_requests')
      .upsert({
        org_id: orgMember.org_id,
        member_id: user.id,
        status: 'pending',
        category: newCategory || null,
        note: `New business: ${newName.trim()}${newAddress ? `, Address: ${newAddress}` : ''}`,
      }, { onConflict: 'org_id' });

    if (reqErr) { setSubmitError(reqErr.message); setSubmitting(false); return; }

    setSubmitting(false);
    setStep('submitted');
    await load();
  }

  // ── Loading ───────────────────────────────────────────────────────────────────
  if (view === 'loading') {
    return (
      <div className="p-6 md:p-8">
        <div className="animate-pulse space-y-4 max-w-xl">
          <div className="h-7 bg-[#F3F4F6] rounded-lg w-48" />
          <div className="h-4 bg-[#F3F4F6] rounded w-80" />
          <div className="h-32 bg-[#F3F4F6] rounded-xl" />
        </div>
      </div>
    );
  }

  // ── Join CTA ──────────────────────────────────────────────────────────────────
  if (view === 'join') {
    return (
      <div className="p-6 md:p-8">
        <p className="text-xs font-medium text-[#9CA3AF] uppercase tracking-wide mb-1">Moffu Business</p>
        <h1 className="text-2xl font-semibold text-[#111827] mb-1">Overview</h1>
        <p className="text-sm text-[#6B7280] mb-8">Join the Moffu platform to reach customers and manage your loyalty program.</p>

        {/* Rejected notice */}
        {request?.status === 'rejected' && (
          <div className="mb-6 flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200">
            <svg className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div>
              <p className="text-sm font-medium text-red-700">Your previous request was not approved.</p>
              {request.note && <p className="text-xs text-red-600 mt-0.5">{request.note}</p>}
              <p className="text-xs text-red-500 mt-1">You can resubmit a new request below.</p>
            </div>
          </div>
        )}

        {/* Hero card */}
        <div className="max-w-xl rounded-2xl border border-[#E5E7EB] bg-white overflow-hidden mb-6">
          <div className="bg-[#111827] px-6 py-8">
            <div className="w-12 h-12 rounded-xl bg-[#6C55E8] flex items-center justify-center mb-4">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-white mb-1">Join Moffu Business</h2>
            <p className="text-sm text-white/60">Get listed on the Moffu app and start building customer loyalty.</p>
          </div>
          <div className="px-6 py-5">
            <ul className="space-y-3 mb-6">
              {[
                { icon: 'M12 4v1m0 14v1M4 12H3m18 0h-1M6.343 6.343l-.707-.707m12.728 12.728l-.707-.707M6.343 17.657l-.707.707M17.657 6.343l-.707.707M12 8a4 4 0 110 8 4 4 0 010-8z', text: 'Loyalty QR code for your customers' },
                { icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z', text: 'Track redemptions and rewards' },
                { icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z', text: 'Appear in the Moffu customer app' },
              ].map(({ icon, text }) => (
                <li key={text} className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-lg bg-[#EDE9FE] flex items-center justify-center flex-shrink-0">
                    <svg className="w-3.5 h-3.5 text-[#6C55E8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={icon} />
                    </svg>
                  </div>
                  <span className="text-sm text-[#374151]">{text}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={openModal}
              className="w-full py-3 bg-[#6C55E8] text-white text-sm font-semibold rounded-lg hover:bg-[#5A42D1] transition-colors"
            >
              {request?.status === 'rejected' ? 'Resubmit request' : 'Apply to join'}
            </button>
          </div>
        </div>

        {/* Modal */}
        {renderModal()}
      </div>
    );
  }

  // ── Pending ───────────────────────────────────────────────────────────────────
  if (view === 'pending') {
    return (
      <div className="p-6 md:p-8">
        <p className="text-xs font-medium text-[#9CA3AF] uppercase tracking-wide mb-1">Moffu Business</p>
        <h1 className="text-2xl font-semibold text-[#111827] mb-1">Overview</h1>
        <p className="text-sm text-[#6B7280] mb-8">Your application is being reviewed by the Moffu team.</p>

        <div className="max-w-xl rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-6">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-[#EDE9FE] flex items-center justify-center flex-shrink-0">
              <svg className="w-5 h-5 text-[#6C55E8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#4C1D95]">Application under review</p>
              <p className="text-xs text-[#6D28D9] mt-1">
                Our team is reviewing your request to join Moffu Business. We'll notify you once a decision is made.
              </p>
              {request?.submitted_at && (
                <p className="text-xs text-[#7C3AED] mt-2">
                  Submitted {new Date(request.submitted_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-')}
                </p>
              )}
            </div>
          </div>
        </div>

        {request?.org && (
          <div className="mt-4 max-w-xl rounded-xl border border-[#E5E7EB] bg-white px-5 py-4">
            <p className="text-xs font-medium text-[#9CA3AF] uppercase tracking-wide mb-2">Your business</p>
            <p className="text-sm font-semibold text-[#111827]">{request.org.name}</p>
            {request.org.google_location?.display_name && (
              <p className="text-xs text-[#6B7280] mt-0.5">{request.org.google_location.display_name}</p>
            )}
            {request.org.google_location?.address && (
              <p className="text-xs text-[#9CA3AF]">{request.org.google_location.address}</p>
            )}
          </div>
        )}

        <p className="mt-5 text-xs text-[#9CA3AF] max-w-xl">
          Once approved, you'll get access to the Loyalty QR Code and Redemptions features.
        </p>
      </div>
    );
  }

  // ── Approved Dashboard ────────────────────────────────────────────────────────
  return (
    <div className="p-6 md:p-8">
      <div className="flex items-start justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-medium text-[#9CA3AF] uppercase tracking-wide mb-1">Moffu Business</p>
          <h1 className="text-2xl font-semibold text-[#111827] mb-1">Overview</h1>
          <p className="text-sm text-[#6B7280]">Your business is live on the Moffu platform.</p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-green-50 text-green-700 border border-green-200 flex-shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
          Approved
        </span>
      </div>

      {/* Business info card */}
      {request?.org && (
        <div className="rounded-xl border border-[#E5E7EB] bg-white px-5 py-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#EDE9FE] flex items-center justify-center flex-shrink-0">
              <svg className="w-5 h-5 text-[#6C55E8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#111827] truncate">{request.org.name}</p>
              {request.org.google_location?.display_name && (
                <p className="text-xs text-[#6B7280] truncate">{request.org.google_location.display_name}</p>
              )}
              {request.org.google_location?.address && (
                <p className="text-xs text-[#9CA3AF] truncate">{request.org.google_location.address}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Featured placement request — client requests, Moffu reviews and quotes */}
      {request?.org && (
        <section className="mb-6 rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB]">
            <h2 className="text-base font-semibold text-[#111827]">Featured placement</h2>
            <p className="text-sm text-[#6B7280] mt-1">Request a promoted spot in Discover. Your listing only goes live after review and payment confirmation, or an admin marks it complimentary.</p>
          </div>
          <div className="p-5">
            {ownedBusinesses.length > 1 && (
              <div className="mb-5">
                <p className="text-xs font-semibold text-[#374151] mb-2">Choose a business</p>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                  {ownedBusinesses.map(business => (
                    <button key={business.id} type="button" onClick={() => void selectFeaturedBusiness(business.id)} className={`text-left px-3.5 py-3 border rounded-lg transition-colors ${selectedFeaturedBusinessId === business.id ? 'border-[#6C55E8] bg-[#F5F3FF]' : 'border-[#E5E7EB] hover:border-[#A78BFA]'}`}>
                      <span className={`block text-sm font-semibold truncate ${selectedFeaturedBusinessId === business.id ? 'text-[#6C55E8]' : 'text-[#111827]'}`}>{business.name}</span>
                      {business.address && <span className="block text-xs text-[#9CA3AF] truncate mt-1">{business.address}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {featuredRequest?.status === 'pending' && (
              <div className="max-w-2xl">
                <p className="text-sm font-medium text-[#111827]">Request under review</p>
                <p className="text-sm text-[#6B7280] mt-1">Requested for {featuredRequest.requested_days} days{featuredRequest.campaign_label ? ` · ${featuredRequest.campaign_label}` : ''}. Moffu will send a quote after checking availability.</p>
              </div>
            )}

            {featuredRequest?.status === 'quoted' && (
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
                <div>
                  <p className="text-sm font-semibold text-[#111827]">Your placement quote is ready</p>
                  <p className="text-sm text-[#6B7280] mt-1">{featuredRequest.quoted_days ?? featuredRequest.requested_days} days{featuredRequest.campaign_label ? ` · ${featuredRequest.campaign_label}` : ''}</p>
                  {featuredRequest.admin_note && <p className="text-sm text-[#4B5563] mt-3">{featuredRequest.admin_note}</p>}
                  {featuredRequest.quote_expires_at && <p className="text-xs text-[#9CA3AF] mt-3">Quote expires {new Date(featuredRequest.quote_expires_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</p>}
                </div>
                <div className="border-l border-[#E5E7EB] pl-5">
                  {featuredRequest.quote_type === 'free' ? (
                    <p className="text-lg font-semibold text-[#111827]">Complimentary</p>
                  ) : (
                    <>
                      <p className="text-xs text-[#6B7280]">Final quote</p>
                      <p className="text-2xl font-semibold text-[#111827]">${Number(featuredRequest.quoted_amount ?? 0).toFixed(2)}</p>
                      {featuredRequest.discount_value ? <p className="text-xs text-[#6B7280] mt-1">Discount: {featuredRequest.discount_type === 'percent' ? `${featuredRequest.discount_value}%` : `$${Number(featuredRequest.discount_value).toFixed(2)}`}</p> : null}
                    </>
                  )}
                  <div className="flex gap-2 mt-4">
                    <button type="button" disabled={placementSaving || featuredQuoteExpired} onClick={() => respondToFeaturedQuote('accepted')} className="px-4 py-2 text-sm font-semibold text-white bg-[#6C55E8] hover:bg-[#5A42D1] disabled:opacity-50 rounded-lg">{featuredQuoteExpired ? 'Quote expired' : 'Accept quote'}</button>
                    <button type="button" disabled={placementSaving} onClick={() => respondToFeaturedQuote('declined')} className="px-4 py-2 text-sm font-medium text-[#374151] border border-[#D1D5DB] hover:bg-[#F9FAFB] disabled:opacity-50 rounded-lg">Decline</button>
                  </div>
                  {featuredQuoteExpired && <p className="text-xs text-[#B45309] mt-2">This quote expired. Decline it and submit a new request, or contact Moffu for a refreshed quote.</p>}
                </div>
              </div>
            )}

            {featuredRequest?.status === 'accepted' && (
              <p className="text-sm text-[#374151]">Quote accepted. The placement is waiting for payment confirmation and scheduling by Moffu.</p>
            )}
            {featuredRequest?.status === 'converted' && (
              <p className="text-sm text-[#374151]">Your request has been converted into a placement. Its display window is managed by Moffu.</p>
            )}

            {(!featuredRequest || ['declined','rejected'].includes(featuredRequest.status)) && (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-[#374151] mb-2">Preferred duration</p>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { days: 7, label: '1 week' }, { days: 14, label: '2 weeks' },
                        { days: 21, label: '3 weeks' }, { days: 60, label: '2 months' },
                        { days: 0, label: 'Custom' },
                      ].map(option => (
                        <button key={option.days} type="button" onClick={() => setPlacementDays(option.days)} className={`px-3 py-2 text-sm border rounded-lg transition-colors ${placementDays === option.days ? 'border-[#6C55E8] text-[#6C55E8] bg-[#F5F3FF]' : 'border-[#D1D5DB] text-[#4B5563] hover:border-[#9CA3AF]'}`}>
                          {option.label}
                        </button>
                      ))}
                    </div>
                    {placementDays === 0 && <input type="number" min="1" max="365" value={customPlacementDays} onChange={e => setCustomPlacementDays(e.target.value)} placeholder="Number of days" className="mt-2 w-40 px-3 py-2 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#6C55E8]" />}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1.5" htmlFor="featured-campaign-label">Campaign label <span className="font-normal text-[#9CA3AF]">(optional)</span></label>
                    <input id="featured-campaign-label" maxLength={60} value={placementLabel} onChange={e => setPlacementLabel(e.target.value)} placeholder="Example: Weekend brunch" className="w-full px-3 py-2.5 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#6C55E8]" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1.5" htmlFor="featured-cover-image">Cover image URL <span className="font-normal text-[#9CA3AF]">(optional)</span></label>
                    <input id="featured-cover-image" type="url" value={placementImage} onChange={e => setPlacementImage(e.target.value)} placeholder="https://…" className="w-full px-3 py-2.5 text-sm border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#6C55E8]" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1.5" htmlFor="featured-placement-note">Note for Moffu <span className="font-normal text-[#9CA3AF]">(optional)</span></label>
                    <textarea id="featured-placement-note" rows={3} maxLength={500} value={placementNote} onChange={e => setPlacementNote(e.target.value)} placeholder="Tell us what you want to promote or any timing preference." className="w-full px-3 py-2.5 text-sm border border-[#D1D5DB] rounded-lg resize-y focus:outline-none focus:border-[#6C55E8]" />
                  </div>
                </div>
                <div className="flex flex-col justify-between border-l border-[#E5E7EB] pl-6">
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">What happens next</p>
                    <ol className="mt-3 space-y-2 text-sm text-[#6B7280]">
                      <li>1. Moffu checks placement availability and your creative.</li>
                      <li>2. You receive a quote with any discount and final price.</li>
                      <li>3. Accept the quote; paid placements go live after payment is confirmed.</li>
                    </ol>
                    <p className="text-xs text-[#9CA3AF] mt-4">Submitting a request does not charge you or publish the listing.</p>
                  </div>
                  <div className="mt-5">
                    {placementMessage && <p className="text-sm text-[#6B7280] mb-3" role="status">{placementMessage}</p>}
                    <button type="button" disabled={placementSaving} onClick={submitFeaturedRequest} className="px-4 py-2.5 text-sm font-semibold text-white bg-[#6C55E8] hover:bg-[#5A42D1] disabled:opacity-50 rounded-lg">
                      {placementSaving ? 'Sending…' : 'Request a featured spot'}
                    </button>
                  </div>
                </div>
              </div>
            )}
            {placementMessage && !['quoted', 'declined', 'rejected'].includes(featuredRequest?.status ?? '') && <p className="text-sm text-[#6B7280] mt-3" role="status">{placementMessage}</p>}
          </div>
        </section>
      )}

      {/* Quick access cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link
          to="/loyalty/qrcode"
          className="group flex items-start gap-4 p-5 rounded-xl border border-[#E5E7EB] bg-white hover:border-[#6C55E8] hover:shadow-sm transition-all"
        >
          <div className="w-10 h-10 rounded-lg bg-[#EDE9FE] flex items-center justify-center flex-shrink-0 group-hover:bg-[#6C55E8] transition-colors">
            <svg className="w-5 h-5 text-[#6C55E8] group-hover:text-white transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 4v1m0 14v1M4 12H3m18 0h-1M6.343 6.343l-.707-.707m12.728 12.728l-.707-.707M6.343 17.657l-.707.707M17.657 6.343l-.707.707M12 8a4 4 0 110 8 4 4 0 010-8z" />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#111827] mb-0.5">Loyalty QR Code</p>
            <p className="text-xs text-[#6B7280]">Share your QR code with customers to earn loyalty points.</p>
          </div>
          <svg className="w-4 h-4 text-[#D1D5DB] flex-shrink-0 self-center group-hover:text-[#6C55E8] transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </Link>

        <Link
          to="/loyalty/redemptions"
          className="group flex items-start gap-4 p-5 rounded-xl border border-[#E5E7EB] bg-white hover:border-[#6C55E8] hover:shadow-sm transition-all"
        >
          <div className="w-10 h-10 rounded-lg bg-[#EDE9FE] flex items-center justify-center flex-shrink-0 group-hover:bg-[#6C55E8] transition-colors">
            <svg className="w-5 h-5 text-[#6C55E8] group-hover:text-white transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#111827] mb-0.5">Redemptions</p>
            <p className="text-xs text-[#6B7280]">Track and manage loyalty point redemptions by customers.</p>
          </div>
          <svg className="w-4 h-4 text-[#D1D5DB] flex-shrink-0 self-center group-hover:text-[#6C55E8] transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </Link>
      </div>
    </div>
  );

  // ── Modal ─────────────────────────────────────────────────────────────────────
  function renderModal() {
    if (!modalOpen) return null;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
        <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-base font-semibold text-[#111827]">
              {step === 'choose' && 'Join Moffu Business'}
              {step === 'existing-locations' && 'Select your business'}
              {step === 'existing-submit' && 'Confirm your business'}
              {step === 'new-form' && 'Add a new business'}
              {step === 'submitted' && 'Request submitted'}
            </h2>
            <button onClick={() => setModalOpen(false)} className="text-[#9CA3AF] hover:text-[#374151] transition-colors">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {step === 'choose' && (
            <div className="space-y-3">
              <p className="text-sm text-[#6B7280] mb-4">How would you like to join?</p>
              <button
                onClick={handleChooseExisting}
                className="w-full flex items-center gap-3 p-4 rounded-xl border border-[#E5E7EB] hover:border-[#6C55E8] hover:bg-[#F5F3FF] transition-colors text-left"
              >
                <div className="w-9 h-9 rounded-lg bg-[#EDE9FE] flex items-center justify-center flex-shrink-0">
                  <svg className="w-5 h-5 text-[#6C55E8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-medium text-[#111827]">Existing Google Business</p>
                  <p className="text-xs text-[#6B7280]">Use a business already on your Google account</p>
                </div>
              </button>
              <button
                onClick={() => setStep('new-form')}
                className="w-full flex items-center gap-3 p-4 rounded-xl border border-[#E5E7EB] hover:border-[#6C55E8] hover:bg-[#F5F3FF] transition-colors text-left"
              >
                <div className="w-9 h-9 rounded-lg bg-[#EDE9FE] flex items-center justify-center flex-shrink-0">
                  <svg className="w-5 h-5 text-[#6C55E8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 4v16m8-8H4" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-medium text-[#111827]">Add a new business</p>
                  <p className="text-xs text-[#6B7280]">Enter your business details manually</p>
                </div>
              </button>
            </div>
          )}

          {step === 'existing-locations' && (
            <div>
              {locLoading ? (
                <p className="text-sm text-[#9CA3AF] py-4">Checking your Google connection...</p>
              ) : locations.length === 0 ? (
                <div className="py-2">
                  <p className="text-sm text-[#374151] mb-4">Your Google account is not connected yet. Connect it to fetch your business locations automatically.</p>
                  <button
                    onClick={handleConnectGoogle}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg border border-[#E5E7EB] hover:bg-[#F9FAFB] text-sm font-medium text-[#374151] transition-colors"
                  >
                    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 2.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                    Connect Google Account
                  </button>
                  <button onClick={() => setStep('choose')} className="mt-3 w-full text-sm text-[#6B7280] hover:text-[#374151] transition-colors">
                    Go back
                  </button>
                </div>
              ) : (
                <div>
                  <p className="text-sm text-[#6B7280] mb-3">Select the business to list on Moffu:</p>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {locations.map(loc => (
                      <button
                        key={loc.id}
                        onClick={() => handleSelectLocation(loc)}
                        className="w-full flex items-start gap-3 p-3 rounded-lg border border-[#E5E7EB] hover:border-[#6C55E8] hover:bg-[#F5F3FF] transition-colors text-left"
                      >
                        <div className="w-8 h-8 rounded-lg bg-[#F3F4F6] flex items-center justify-center flex-shrink-0">
                          <svg className="w-4 h-4 text-[#6B7280]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16" />
                          </svg>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#111827] truncate">{loc.display_name ?? loc.google_location_name}</p>
                          {loc.address && <p className="text-xs text-[#9CA3AF] truncate">{loc.address}</p>}
                        </div>
                      </button>
                    ))}
                  </div>
                  <button onClick={() => setStep('choose')} className="mt-3 text-sm text-[#6B7280] hover:text-[#374151] transition-colors">
                    Go back
                  </button>
                </div>
              )}
            </div>
          )}

          {step === 'existing-submit' && (
            <div>
              <p className="text-sm text-[#6B7280] mb-4">We'll link this Google Business to your Moffu account so customers can see your ratings.</p>
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-4 mb-5">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#EDE9FE] flex items-center justify-center flex-shrink-0 mt-0.5">
                    <svg className="w-4 h-4 text-[#6C55E8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111827] truncate">{prefillName}</p>
                    {prefillAddress && <p className="text-xs text-[#6B7280] mt-0.5 truncate">{prefillAddress}</p>}
                  </div>
                </div>
              </div>
              <div className="mb-4">
                <label className="block text-xs font-medium text-[#374151] mb-1">Category</label>
                <div className="relative">
                  <select
                    value={selectedCategory}
                    onChange={e => setSelectedCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827] bg-white focus:outline-none focus:ring-2 focus:ring-[#6C55E8] focus:border-transparent appearance-none"
                  >
                    <option value="">Select a category</option>
                    {BUSINESS_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF] pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
              {submitError && <p className="text-xs text-[#EF4444] mb-3">{submitError}</p>}
              <div className="flex gap-2">
                <button
                  onClick={() => setStep('existing-locations')}
                  className="flex-1 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#374151] hover:bg-[#F9FAFB] transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={handleSubmitExisting}
                  disabled={submitting}
                  className="flex-1 py-2 rounded-lg bg-[#6C55E8] text-white text-sm font-medium hover:bg-[#5A42D1] transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit request'}
                </button>
              </div>
            </div>
          )}

          {step === 'new-form' && (
            <div>
              <p className="text-sm text-[#6B7280] mb-4">Enter your business details. Our team will review and reach out.</p>
              <div className="space-y-3 mb-4">
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Business name <span className="text-[#EF4444]">*</span></label>
                  <input
                    value={newName}
                    onChange={e => setNewName(e.target.value)}
                    placeholder="e.g. The Brunch Club"
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6C55E8] focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Category</label>
                  <div className="relative">
                    <select
                      value={newCategory}
                      onChange={e => setNewCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827] bg-white focus:outline-none focus:ring-2 focus:ring-[#6C55E8] focus:border-transparent appearance-none"
                    >
                      <option value="">Select a category</option>
                      {BUSINESS_CATEGORIES.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                    <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF] pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374151] mb-1">Address</label>
                  <input
                    value={newAddress}
                    onChange={e => setNewAddress(e.target.value)}
                    placeholder="e.g. 12 Main Street, Lahore"
                    className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6C55E8] focus:border-transparent"
                  />
                </div>
              </div>
              {submitError && <p className="text-xs text-[#EF4444] mb-3">{submitError}</p>}
              <div className="flex gap-2">
                <button
                  onClick={() => setStep('choose')}
                  className="flex-1 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#374151] hover:bg-[#F9FAFB] transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={handleSubmitNew}
                  disabled={submitting || !newName.trim()}
                  className="flex-1 py-2 rounded-lg bg-[#6C55E8] text-white text-sm font-medium hover:bg-[#5A42D1] transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit request'}
                </button>
              </div>
            </div>
          )}

          {step === 'submitted' && (
            <div className="text-center py-2">
              <div className="w-12 h-12 rounded-full bg-[#EDE9FE] flex items-center justify-center mx-auto mb-4">
                <svg className="w-6 h-6 text-[#6C55E8]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <p className="text-sm font-medium text-[#111827] mb-1">Request submitted</p>
              <p className="text-xs text-[#6B7280]">Our team will review your request and get back to you.</p>
              <button
                onClick={() => setModalOpen(false)}
                className="mt-5 w-full py-2.5 rounded-lg bg-[#6C55E8] text-white text-sm font-medium hover:bg-[#5A42D1] transition-colors"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }
}
