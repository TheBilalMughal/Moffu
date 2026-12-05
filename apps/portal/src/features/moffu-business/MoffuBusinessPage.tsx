import { useEffect, useState } from 'react';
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

type ModalStep = 'choose' | 'existing-locations' | 'existing-submit' | 'new-form' | 'submitted';

export function MoffuBusinessPage() {
  const [requests, setRequests] = useState<BusinessRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [step, setStep] = useState<ModalStep>('choose');

  // existing-locations step
  const [locations, setLocations] = useState<GoogleLocation[]>([]);
  const [locLoading, setLocLoading] = useState(false);
  const [selectedLocId, setSelectedLocId] = useState('');
  const [prefillName, setPrefillName] = useState('');
  const [prefillAddress, setPrefillAddress] = useState('');
  const [prefillCategory, setPrefillCategory] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // new-form step
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newAddress, setNewAddress] = useState('');

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const { data: member } = await supabase
      .from('platform_members')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!member) { setLoading(false); return; }

    const { data } = await supabase
      .from('business_join_requests')
      .select(`
        id, status, submitted_at, reviewed_at, note,
        org:org_id (
          id, name,
          google_location:google_location_id (display_name, address)
        )
      `)
      .eq('member_id', member.id)
      .order('submitted_at', { ascending: false });

    setRequests((data as unknown as BusinessRequest[]) ?? []);
    setLoading(false);
  }

  function openModal() {
    setStep('choose');
    setSelectedLocId('');
    setPrefillName('');
    setPrefillAddress('');
    setPrefillCategory('');
    setNewName('');
    setNewCategory('');
    setNewAddress('');
    setSubmitError('');
    setModalOpen(true);
  }

  async function handleChooseExisting() {
    setLocLoading(true);
    setStep('existing-locations');
    // Check if google connection exists
    const { data: conn } = await googleService.getConnection();
    if (conn && conn.state === 'CONNECTED') {
      const { data: locs } = await googleService.getLocations();
      setLocations(locs ?? []);
    } else {
      // Need to trigger OAuth
      setLocations([]);
    }
    setLocLoading(false);
  }

  function handleSelectLocation(loc: GoogleLocation) {
    setSelectedLocId(loc.id);
    setPrefillName(loc.display_name ?? loc.google_location_name ?? '');
    setPrefillAddress(loc.address ?? '');
    setPrefillCategory('');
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

    const { data: member } = await supabase
      .from('platform_members')
      .select('id, org_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!member) { setSubmitError('Could not find your account'); setSubmitting(false); return; }

    // Update org with the google_location_id and submitted_by, set status to pending
    const { error: orgErr } = await supabase
      .from('organizations')
      .update({
        google_location_id: selectedLocId || null,
        submitted_by: user.id,
        status: 'pending',
      })
      .eq('id', member.org_id);

    if (orgErr) { setSubmitError(orgErr.message); setSubmitting(false); return; }

    // Create join request
    const { error: reqErr } = await supabase
      .from('business_join_requests')
      .upsert({
        org_id: member.org_id,
        member_id: member.id,
        status: 'pending',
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

    const { data: member } = await supabase
      .from('platform_members')
      .select('id, org_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!member) { setSubmitError('Could not find your account'); setSubmitting(false); return; }

    const { error: orgErr } = await supabase
      .from('organizations')
      .update({ submitted_by: user.id, status: 'pending' })
      .eq('id', member.org_id);

    if (orgErr) { setSubmitError(orgErr.message); setSubmitting(false); return; }

    const { error: reqErr } = await supabase
      .from('business_join_requests')
      .upsert({
        org_id: member.org_id,
        member_id: member.id,
        status: 'pending',
        note: `New business: ${newName.trim()}${newCategory ? `, Category: ${newCategory}` : ''}${newAddress ? `, Address: ${newAddress}` : ''}`,
      }, { onConflict: 'org_id' });

    if (reqErr) { setSubmitError(reqErr.message); setSubmitting(false); return; }

    setSubmitting(false);
    setStep('submitted');
    await load();
  }

  function statusBadge(status: string) {
    if (status === 'pending') return <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">Pending review</span>;
    if (status === 'approved') return <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium bg-green-50 text-green-700 border border-green-200">Approved</span>;
    return <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium bg-red-50 text-red-700 border border-red-200">Rejected</span>;
  }

  const hasPendingOrApproved = requests.some(r => r.status === 'pending' || r.status === 'approved');

  return (
    <div className="p-6 md:p-8 max-w-4xl">
      <h1 className="text-2xl font-semibold text-[#111827] mb-1">Moffu Business</h1>
      <p className="text-sm text-[#6B7280] mb-6">Join the Moffu platform as a listed business to reach customers on the app.</p>

      {/* Request a join */}
      {!hasPendingOrApproved && (
        <button
          onClick={openModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#6C55E8] text-white text-sm font-medium rounded-lg hover:bg-[#5A42D1] transition-colors mb-6"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 4v16m8-8H4" />
          </svg>
          Join Moffu Business
        </button>
      )}

      {/* Existing requests */}
      {loading ? (
        <div className="text-sm text-[#9CA3AF]">Loading...</div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-8 text-center">
          <svg className="w-10 h-10 mx-auto text-[#D1D5DB] mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
          <p className="text-sm font-medium text-[#374151]">No requests yet</p>
          <p className="text-xs text-[#9CA3AF] mt-1">Submit a request to list your business on Moffu.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map(r => (
            <div key={r.id} className="flex items-start justify-between rounded-xl border border-[#E5E7EB] bg-white px-5 py-4 gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#111827] truncate">{r.org?.name ?? 'Your business'}</p>
                {r.org?.google_location?.display_name && (
                  <p className="text-xs text-[#6B7280] mt-0.5">{r.org.google_location.display_name}</p>
                )}
                {r.org?.google_location?.address && (
                  <p className="text-xs text-[#9CA3AF]">{r.org.google_location.address}</p>
                )}
                {r.note && r.status === 'rejected' && (
                  <p className="text-xs text-[#EF4444] mt-1">Note: {r.note}</p>
                )}
                <p className="text-xs text-[#9CA3AF] mt-1">Submitted {new Date(r.submitted_at).toLocaleDateString()}</p>
              </div>
              <div className="flex-shrink-0">{statusBadge(r.status)}</div>
            </div>
          ))}
        </div>
      )}

      {/* Re-apply after rejection */}
      {requests.some(r => r.status === 'rejected') && !hasPendingOrApproved && (
        <button
          onClick={openModal}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-white text-[#374151] text-sm font-medium rounded-lg border border-[#E5E7EB] hover:bg-[#F9FAFB] transition-colors"
        >
          Resubmit request
        </button>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6">
            {/* Header */}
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

            {/* Step: choose */}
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

            {/* Step: existing-locations */}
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

            {/* Step: existing-submit */}
            {step === 'existing-submit' && (
              <div>
                <p className="text-sm text-[#6B7280] mb-4">Review and confirm the details for this listing request:</p>
                <div className="space-y-3 mb-4">
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">Business name</label>
                    <input
                      value={prefillName}
                      onChange={e => setPrefillName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#6C55E8] focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">Category (optional)</label>
                    <input
                      value={prefillCategory}
                      onChange={e => setPrefillCategory(e.target.value)}
                      placeholder="e.g. Restaurant, Cafe, Hotel"
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6C55E8] focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374151] mb-1">Address</label>
                    <input
                      value={prefillAddress}
                      onChange={e => setPrefillAddress(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#6C55E8] focus:border-transparent"
                    />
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

            {/* Step: new-form */}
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
                    <input
                      value={newCategory}
                      onChange={e => setNewCategory(e.target.value)}
                      placeholder="e.g. Restaurant, Cafe, Hotel"
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#6C55E8] focus:border-transparent"
                    />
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

            {/* Step: submitted */}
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
      )}
    </div>
  );
}
