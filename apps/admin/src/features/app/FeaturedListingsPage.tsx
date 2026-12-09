import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { useAdminAuthStore } from '@/features/auth/auth.store';
import { Dropdown } from '@/components/Dropdown';

type PlacementType = 'paid' | 'free';
type DiscountType = 'percent' | 'fixed';
type RequestStatus = 'pending' | 'quoted' | 'accepted' | 'declined' | 'rejected' | 'converted';

interface FeaturedListing {
  id: string;
  business_id: string;
  type: PlacementType;
  amount: number | null;
  list_amount: number | null;
  discount_type: DiscountType | null;
  discount_value: number | null;
  payment_status: 'pending' | 'paid' | 'comped';
  payment_reference: string | null;
  cover_image_url: string | null;
  campaign_label: string | null;
  duration_days: number;
  start_at: string | null;
  end_at: string | null;
  status: 'pending' | 'active' | 'expired' | 'cancelled';
  created_at: string;
  org_name: string;
  org_location: string | null;
}

interface PlacementRequest {
  id: string;
  business_id: string;
  requested_by: string;
  requested_days: number;
  campaign_label: string | null;
  cover_image_url: string | null;
  client_note: string | null;
  status: RequestStatus;
  quote_type: PlacementType | null;
  list_amount: number | null;
  discount_type: DiscountType | null;
  discount_value: number | null;
  quoted_amount: number | null;
  quoted_days: number | null;
  quote_expires_at: string | null;
  admin_note: string | null;
  created_at: string;
  org_name: string;
}

interface OrgOption { id: string; name: string }

interface FeaturedAnalytics {
  summary: { impressions: number; unique_viewers: number; clicks: number; unique_clickers: number; ctr: number; detail_views: number; avg_dwell_ms: number; total_dwell_ms: number };
  daily: { date: string; impressions: number; clicks: number; detail_views: number; dwell_ms: number }[];
  devices: { platform: string; model: string; os_version: string; viewers: number; clicks: number; detail_views: number }[];
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending', quoted: 'Quote sent', accepted: 'Accepted', declined: 'Declined',
  rejected: 'Rejected', converted: 'Converted', active: 'Active', expired: 'Expired', cancelled: 'Cancelled',
};

function StatusText({ status }: { status: string }) {
  const color = status === 'active' || status === 'accepted' || status === 'converted'
    ? '#15803D'
    : status === 'pending' || status === 'quoted'
      ? '#B45309'
      : status === 'cancelled' || status === 'rejected' || status === 'declined' || status === 'expired'
        ? '#6B7280' : '#374151';
  return <span className="inline-flex items-center gap-2 text-xs font-medium" style={{ color }}><span className="w-1.5 h-1.5 rounded-full bg-current" />{STATUS_LABEL[status] ?? status}</span>;
}

function dateLabel(value: string | null) {
  if (!value) return 'Not scheduled';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
}

function money(value: number | null | undefined) {
  return value == null ? '—' : `$${Number(value).toFixed(2)}`;
}

function durationOptions() {
  return [
    { value: '7', label: '1 week' }, { value: '14', label: '2 weeks' },
    { value: '21', label: '3 weeks' }, { value: '60', label: '2 months' },
    { value: 'custom', label: 'Custom' },
  ];
}

function dateInputValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatDuration(ms: number) {
  if (!ms) return '0 sec';
  const seconds = Math.round(ms / 1000);
  return seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`;
}

function exportAnalyticsCsv(listing: FeaturedListing, report: FeaturedAnalytics, from: string, to: string) {
  const safe = (value: unknown) => {
    const text = String(value ?? '');
    const protectedText = /^[=+@\-\t\r]/.test(text) ? `'${text}` : text;
    return `"${protectedText.replace(/"/g, '""')}"`;
  };
  const rows: unknown[][] = [
    ['Featured placement report', listing.org_name],
    ['Business location', listing.org_location ?? ''],
    ['Period', `${from} to ${to}`],
    ['Metric', 'Value'],
    ['Impressions', report.summary.impressions],
    ['Unique viewers', report.summary.unique_viewers],
    ['Clicks', report.summary.clicks],
    ['Unique clickers', report.summary.unique_clickers],
    ['Click-through rate (%)', report.summary.ctr],
    ['Business detail opens', report.summary.detail_views],
    ['Average foreground time on detail', formatDuration(report.summary.avg_dwell_ms)],
    [],
    ['Daily breakdown'],
    ['Date', 'Impressions', 'Clicks', 'Detail opens', 'Foreground time (ms)'],
    ...report.daily.map(day => [day.date, day.impressions, day.clicks, day.detail_views, day.dwell_ms]),
    [],
    ['Device breakdown'],
    ['Platform', 'Model', 'OS version', 'Viewers', 'Clicks', 'Detail opens'],
    ...report.devices.map(device => [device.platform, device.model, device.os_version, device.viewers, device.clicks, device.detail_views]),
  ];
  const csv = rows.map(row => row.map(safe).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `featured-${listing.org_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${from}-${to}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function FeaturedAnalyticsModal({ listing, onClose }: { listing: FeaturedListing; onClose: () => void }) {
  const [period, setPeriod] = useState('30');
  const [report, setReport] = useState<FeaturedAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const to = dateInputValue(new Date());
  const fromDate = new Date();
  fromDate.setDate(fromDate.getDate() - Number(period) + 1);
  const from = dateInputValue(fromDate);

  useEffect(() => {
    let alive = true;
    setLoading(true); setError('');
    supabase.rpc('get_featured_placement_analytics', {
      p_placement_id: listing.id, p_from: from, p_to: to,
    }).then(({ data, error: queryError }) => {
      if (!alive) return;
      if (queryError) setError(queryError.message);
      else setReport(data as unknown as FeaturedAnalytics);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [listing.id, from, to]);

  const maxImpressions = Math.max(1, ...(report?.daily.map(day => Number(day.impressions)) ?? [0]));
  return (
    <div className="fixed inset-0 z-50 bg-black/40 p-4 flex items-center justify-center" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto bg-white rounded-xl shadow-xl">
        <header className="sticky top-0 z-10 bg-white px-6 py-4 border-b border-[#E5E7EB] flex items-start justify-between gap-4">
          <div><h2 className="text-lg font-semibold text-[#111827]">Featured performance</h2><p className="text-sm text-[#6B7280] mt-1">{listing.org_name}{listing.org_location ? ` · ${listing.org_location}` : ''}</p></div>
          <div className="flex items-center gap-3"><Dropdown value={period} onChange={setPeriod} options={[{ value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }]} /><button type="button" onClick={onClose} className="text-[#6B7280] hover:text-[#111827]" aria-label="Close">×</button></div>
        </header>
        <div className="p-6 space-y-6">
          {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
          {loading ? <p className="py-12 text-center text-sm text-[#9CA3AF]">Loading analytics…</p> : report && <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                ['Impressions', report.summary.impressions.toLocaleString(), `${report.summary.unique_viewers.toLocaleString()} unique devices`],
                ['Clicks', report.summary.clicks.toLocaleString(), `${report.summary.unique_clickers.toLocaleString()} unique clickers`],
                ['Click-through rate', `${Number(report.summary.ctr).toFixed(1)}%`, 'Unique clickers ÷ unique viewers'],
                ['Avg. detail time', formatDuration(Number(report.summary.avg_dwell_ms)), `${report.summary.detail_views.toLocaleString()} detail opens`],
              ].map(([label, value, hint]) => <div key={label} className="border border-[#E5E7EB] rounded-xl px-4 py-3"><p className="text-xs text-[#6B7280]">{label}</p><p className="mt-1 text-2xl font-semibold text-[#111827] tabular-nums">{value}</p><p className="mt-1 text-xs text-[#9CA3AF]">{hint}</p></div>)}
            </div>

            <section className="border border-[#E5E7EB] rounded-xl p-4">
              <div className="flex items-center justify-between gap-3 mb-4"><h3 className="text-sm font-semibold text-[#111827]">Daily activity</h3><div className="flex items-center gap-4 text-xs text-[#6B7280]"><span className="inline-flex items-center gap-1.5"><i className="w-2 h-2 rounded-sm bg-[#6C55E8]"/>Impressions</span><span className="inline-flex items-center gap-1.5"><i className="w-2 h-2 rounded-sm bg-[#16A34A]"/>Clicks</span></div></div>
              {report.daily.length === 0 ? <p className="py-12 text-center text-sm text-[#9CA3AF]">No featured activity in this period.</p> : <div className="h-36 flex items-end gap-1 overflow-x-auto border-b border-[#E5E7EB]">{report.daily.map(day => <div key={day.date} title={`${day.date}: ${day.impressions} impressions, ${day.clicks} clicks`} className="h-full min-w-[12px] flex-1 flex items-end justify-center gap-0.5"><div className="w-2/5 min-w-[4px] bg-[#6C55E8] rounded-t-sm" style={{ height: `${Math.max(3, Number(day.impressions) / maxImpressions * 100)}%` }}/><div className="w-2/5 min-w-[4px] bg-[#16A34A] rounded-t-sm" style={{ height: `${Math.max(Number(day.clicks) ? 3 : 0, Number(day.clicks) / maxImpressions * 100)}%` }}/></div>)}</div>}
              {report.daily.length > 0 && <div className="flex justify-between pt-2 text-[10px] text-[#9CA3AF]"><span>{report.daily[0]?.date}</span><span>{report.daily.at(-1)?.date}</span></div>}
            </section>

            <section className="border border-[#E5E7EB] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E5E7EB]"><h3 className="text-sm font-semibold text-[#111827]">Device breakdown</h3><p className="text-xs text-[#9CA3AF] mt-0.5">Model and OS are collected from the app runtime; no phone number or account identity is stored.</p></div>
              <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead className="bg-[#F8F9FB]"><tr>{['Platform','Device model','OS version','Viewers','Clicks','Detail opens'].map(h => <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-[#6B7280]">{h}</th>)}</tr></thead><tbody className="divide-y divide-[#F1F2F4]">{report.devices.length === 0 ? <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-[#9CA3AF]">No device data yet.</td></tr> : report.devices.map((device, index) => <tr key={`${device.platform}-${device.model}-${device.os_version}-${index}`}><td className="px-4 py-2.5 capitalize text-[#374151]">{device.platform}</td><td className="px-4 py-2.5 text-[#374151]">{device.model}</td><td className="px-4 py-2.5 text-[#6B7280]">{device.os_version}</td><td className="px-4 py-2.5 tabular-nums">{device.viewers}</td><td className="px-4 py-2.5 tabular-nums">{device.clicks}</td><td className="px-4 py-2.5 tabular-nums">{device.detail_views}</td></tr>)}</tbody></table></div>
            </section>
            <div className="flex justify-end"><button type="button" disabled={!report} onClick={() => report && exportAnalyticsCsv(listing, report, from, to)} className="px-4 py-2 text-sm font-semibold text-white bg-[#6C55E8] hover:bg-[#5A42D1] disabled:opacity-50 rounded-lg">Export CSV report</button></div>
          </>}
        </div>
      </div>
    </div>
  );
}

function CreatePlacementModal({ orgs, onClose, onCreated }: { orgs: OrgOption[]; onClose: () => void; onCreated: () => void }) {
  const [businessId, setBusinessId] = useState('');
  const [type, setType] = useState<PlacementType>('free');
  const [listAmount, setListAmount] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('percent');
  const [discountValue, setDiscountValue] = useState('');
  const [duration, setDuration] = useState('7');
  const [customDays, setCustomDays] = useState('');
  const [label, setLabel] = useState('');
  const [image, setImage] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const days = duration === 'custom' ? Number(customDays) : Number(duration);
  const gross = Math.max(0, Number(listAmount) || 0);
  const discount = type === 'paid' ? Math.max(0, Number(discountValue) || 0) : 0;
  const discountAmount = discountType === 'percent' ? gross * Math.min(discount, 100) / 100 : Math.min(discount, gross);
  const net = Math.max(0, gross - discountAmount);

  async function save() {
    if (!businessId) { setError('Select a business.'); return; }
    if (!Number.isInteger(days) || days < 1 || days > 365) { setError('Duration must be between 1 and 365 days.'); return; }
    if (type === 'paid' && gross <= 0) { setError('Add the placement price.'); return; }
    if (type === 'paid' && net <= 0) { setError('A paid placement must have a positive amount after discount. Use complimentary for a zero-price placement.'); return; }
    setSaving(true); setError('');
    const now = new Date();
    const complimentary = type === 'free';
    const { error: insertError } = await supabase.from('featured_listings').insert({
      business_id: businessId,
      type,
      amount: complimentary ? 0 : Number(net.toFixed(2)),
      list_amount: complimentary ? 0 : Number(gross.toFixed(2)),
      discount_type: complimentary || discount === 0 ? null : discountType,
      discount_value: complimentary || discount === 0 ? null : Number(discount.toFixed(2)),
      payment_status: complimentary ? 'comped' : 'pending',
      payment_reference: complimentary ? null : paymentReference.trim() || null,
      cover_image_url: image.trim() || null,
      campaign_label: label.trim() || null,
      duration_days: days,
      start_at: complimentary ? now.toISOString() : null,
      end_at: complimentary ? new Date(now.getTime() + days * 86400000).toISOString() : null,
      status: complimentary ? 'active' : 'pending',
    });
    setSaving(false);
    if (insertError) { setError(insertError.message); return; }
    onCreated();
  }

  return (
    <Modal title="Create featured placement" onClose={onClose}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
        <Field label="Business"><Dropdown value={businessId} onChange={setBusinessId} options={[{ value: '', label: 'Select business…' }, ...orgs.map(o => ({ value: o.id, label: o.name }))]} placeholder="Select business…" /></Field>
        <Field label="Placement type">
          <div className="flex gap-2">
            {(['free','paid'] as const).map(value => <button type="button" key={value} onClick={() => setType(value)} className={`px-3 py-2 text-sm border rounded-lg ${type === value ? 'border-[#6C55E8] bg-[#F5F3FF] text-[#6C55E8]' : 'border-[#D1D5DB] text-[#4B5563]'}`}>{value === 'free' ? 'Complimentary' : 'Paid'}</button>)}
          </div>
        </Field>
        <Field label="Campaign label"><input value={label} onChange={e => setLabel(e.target.value)} maxLength={60} placeholder="Optional headline" className={inputClass} /></Field>
        <Field label="Cover image URL"><input value={image} onChange={e => setImage(e.target.value)} type="url" placeholder="https://…" className={inputClass} /></Field>
        {type === 'paid' && <>
          <Field label="List price (USD)"><input type="number" min="0.01" step="0.01" value={listAmount} onChange={e => setListAmount(e.target.value)} placeholder="0.00" className={inputClass} /></Field>
          <Field label="Discount">
            <div className="flex gap-2">
              <Dropdown value={discountType} onChange={v => setDiscountType(v as DiscountType)} options={[{ value: 'percent', label: 'Percent (%)' }, { value: 'fixed', label: 'Fixed ($)' }]} />
              <input type="number" min="0" step="0.01" value={discountValue} onChange={e => setDiscountValue(e.target.value)} placeholder="0" className={`${inputClass} w-28`} />
            </div>
          </Field>
          <Field label="Payment confirmation reference"><input value={paymentReference} onChange={e => setPaymentReference(e.target.value)} placeholder="Receipt / transfer reference (optional)" className={inputClass} /></Field>
        </>}
        <Field label="Duration">
          <Dropdown value={duration} onChange={setDuration} options={durationOptions()} />
          {duration === 'custom' && <input type="number" min="1" max="365" value={customDays} onChange={e => setCustomDays(e.target.value)} placeholder="Days (1–365)" className={`${inputClass} mt-2`} />}
        </Field>
        {type === 'paid' && <div className="md:col-span-2 border-t border-[#E5E7EB] pt-3 flex justify-between text-sm"><span className="text-[#6B7280]">Net placement price</span><strong className="text-[#111827]">{money(net)}</strong></div>}
        {type === 'paid' && <p className="md:col-span-2 text-xs text-[#9CA3AF]">Paid placements stay unpublished until staff records payment confirmation. This screen records manual payment; it does not charge a card.</p>}
        {error && <p className="md:col-span-2 text-sm text-red-600" role="alert">{error}</p>}
      </div>
      <ModalFooter onClose={onClose} onSave={save} saving={saving} saveLabel={type === 'free' ? 'Publish complimentary placement' : 'Save as awaiting payment'} />
    </Modal>
  );
}

function QuoteRequestModal({ request, onClose, onQuoted }: { request: PlacementRequest; onClose: () => void; onQuoted: () => void }) {
  const [type, setType] = useState<PlacementType>('paid');
  const [listAmount, setListAmount] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('percent');
  const [discountValue, setDiscountValue] = useState('');
  const [duration, setDuration] = useState(String(request.requested_days));
  const [customDays, setCustomDays] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const days = duration === 'custom' ? Number(customDays) : Number(duration);
  const gross = Math.max(0, Number(listAmount) || 0);
  const discount = Math.max(0, Number(discountValue) || 0);
  const off = discountType === 'percent' ? gross * Math.min(discount, 100) / 100 : Math.min(discount, gross);
  const net = Math.max(0, gross - off);

  async function saveQuote() {
    if (!Number.isInteger(days) || days < 1 || days > 365) { setError('Duration must be between 1 and 365 days.'); return; }
    if (type === 'paid' && gross <= 0) { setError('Set a valid list price.'); return; }
    if (type === 'paid' && net <= 0) { setError('A paid quote must have a positive amount after discount. Use complimentary for a zero-price quote.'); return; }
    setSaving(true); setError('');
    const { data: { user } } = await supabase.auth.getUser();
    const { error: saveError } = await supabase.from('featured_placement_requests').update({
      status: 'quoted',
      quote_type: type,
      list_amount: type === 'free' ? 0 : Number(gross.toFixed(2)),
      discount_type: type === 'free' || discount === 0 ? null : discountType,
      discount_value: type === 'free' || discount === 0 ? null : Number(discount.toFixed(2)),
      quoted_amount: type === 'free' ? 0 : Number(net.toFixed(2)),
      quoted_days: days,
      quote_expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      admin_note: note.trim() || null,
      reviewed_by: user?.id ?? null,
      reviewed_at: new Date().toISOString(),
    }).eq('id', request.id).in('status', ['pending','quoted']);
    setSaving(false);
    if (saveError) { setError(saveError.message); return; }
    onQuoted();
  }

  return (
    <Modal title={`Quote · ${request.org_name}`} onClose={onClose}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
        <Field label="Placement"><div className="text-sm text-[#374151]">Requested {request.requested_days} days{request.campaign_label ? ` · ${request.campaign_label}` : ''}</div></Field>
        <Field label="Commercial type"><div className="flex gap-2">{(['paid','free'] as const).map(v => <button key={v} type="button" onClick={() => setType(v)} className={`px-3 py-2 text-sm border rounded-lg ${type === v ? 'border-[#6C55E8] bg-[#F5F3FF] text-[#6C55E8]' : 'border-[#D1D5DB] text-[#4B5563]'}`}>{v === 'free' ? 'Complimentary' : 'Paid'}</button>)}</div></Field>
        {type === 'paid' && <>
          <Field label="List price (USD)"><input type="number" min="0.01" step="0.01" value={listAmount} onChange={e => setListAmount(e.target.value)} className={inputClass} /></Field>
          <Field label="Discount"><div className="flex gap-2"><Dropdown value={discountType} onChange={v => setDiscountType(v as DiscountType)} options={[{ value: 'percent', label: 'Percent (%)' }, { value: 'fixed', label: 'Fixed ($)' }]} /><input type="number" min="0" step="0.01" value={discountValue} onChange={e => setDiscountValue(e.target.value)} placeholder="0" className={`${inputClass} w-28`} /></div></Field>
          <div className="md:col-span-2 flex justify-between border-t border-[#E5E7EB] pt-3 text-sm"><span className="text-[#6B7280]">Price after discount</span><strong>${net.toFixed(2)}</strong></div>
        </>}
        <Field label="Quoted duration"><Dropdown value={duration} onChange={setDuration} options={durationOptions().filter(o => o.value !== 'custom').concat([{ value: 'custom', label: 'Custom' }])} /></Field>
        {duration === 'custom' && <Field label="Custom days"><input type="number" min="1" max="365" value={customDays} onChange={e => setCustomDays(e.target.value)} className={inputClass} /></Field>}
        <Field label="Note to client"><textarea rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="Availability, schedule or creative changes" className={`${inputClass} resize-y`} /></Field>
        <p className="md:col-span-2 text-xs text-[#9CA3AF]">Quote expires in 7 days. Paid placement remains unpublished until payment is recorded.</p>
        {error && <p className="md:col-span-2 text-sm text-red-600" role="alert">{error}</p>}
      </div>
      <ModalFooter onClose={onClose} onSave={saveQuote} saving={saving} saveLabel="Send quote" />
    </Modal>
  );
}

function PaymentModal({ listing, onClose, onConfirm }: { listing: FeaturedListing; onClose: () => void; onConfirm: (reference: string) => void }) {
  const [reference, setReference] = useState(listing.payment_reference ?? '');
  return <Modal title={`Confirm payment · ${listing.org_name}`} onClose={onClose}>
    <div className="p-5 space-y-3">
      <p className="text-sm text-[#4B5563]">Record the external payment receipt for {money(listing.amount)}. No payment is collected in this admin screen.</p>
      <Field label="Receipt / transfer reference"><input value={reference} onChange={e => setReference(e.target.value)} placeholder="Optional reference" className={inputClass} /></Field>
    </div>
    <ModalFooter onClose={onClose} onSave={() => onConfirm(reference)} saving={false} saveLabel="Record paid and publish" />
  </Modal>;
}

const inputClass = 'w-full px-3 py-2.5 text-sm text-[#111827] border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#6C55E8]';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block min-w-0"><span className="block text-xs font-semibold text-[#374151] mb-1.5">{label}</span>{children}</label>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="fixed inset-0 z-50 bg-black/40 p-4 flex items-center justify-center" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white rounded-xl shadow-xl">
      <header className="sticky top-0 z-10 bg-white px-5 py-4 border-b border-[#E5E7EB] flex justify-between items-center"><h2 className="font-semibold text-[#111827]">{title}</h2><button type="button" onClick={onClose} className="text-[#6B7280] hover:text-[#111827]" aria-label="Close">×</button></header>
      {children}
    </div>
  </div>;
}

function ModalFooter({ onClose, onSave, saving, saveLabel }: { onClose: () => void; onSave: () => void; saving: boolean; saveLabel: string }) {
  return <footer className="px-5 py-4 border-t border-[#E5E7EB] flex justify-end gap-2"><button type="button" onClick={onClose} className="px-4 py-2 text-sm text-[#374151] border border-[#D1D5DB] rounded-lg">Cancel</button><button type="button" onClick={onSave} disabled={saving} className="px-4 py-2 text-sm font-semibold text-white bg-[#6C55E8] hover:bg-[#5A42D1] disabled:opacity-50 rounded-lg">{saving ? 'Saving…' : saveLabel}</button></footer>;
}

export function FeaturedListingsPage() {
  const { platformRole } = useAdminAuthStore();
  const canEdit = ['owner', 'super_admin', 'admin'].includes(platformRole ?? '');
  const [listings, setListings] = useState<FeaturedListing[]>([]);
  const [requests, setRequests] = useState<PlacementRequest[]>([]);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'requests' | 'placements'>('requests');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [quoteTarget, setQuoteTarget] = useState<PlacementRequest | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<FeaturedListing | null>(null);
  const [analyticsTarget, setAnalyticsTarget] = useState<FeaturedListing | null>(null);
  const [acting, setActing] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const [listingRes, requestRes, orgRes] = await Promise.all([
      supabase.from('featured_listings').select('*, organizations(name, gbp_name, gbp_address)').order('created_at', { ascending: false }),
      supabase.from('featured_placement_requests').select('*, organizations(name)').order('created_at', { ascending: false }),
      supabase.from('organizations').select('id, name').eq('is_moffu_business', true).eq('status', 'active').order('name'),
    ]);
    if (listingRes.error) setError(listingRes.error.message);
    else setListings((listingRes.data ?? []).map((r: any) => ({ ...r, org_name: r.organizations?.gbp_name ?? r.organizations?.name ?? '—', org_location: r.organizations?.gbp_address ?? null })));
    if (requestRes.error) setError(prev => prev ? `${prev} · ${requestRes.error!.message}` : requestRes.error!.message);
    else setRequests((requestRes.data ?? []).map((r: any) => ({ ...r, org_name: r.organizations?.name ?? '—' })));
    if (orgRes.error) setError(prev => prev ? `${prev} · ${orgRes.error!.message}` : orgRes.error!.message);
    setOrgs((orgRes.data ?? []).map((o: any) => ({ id: o.id, name: o.name })));
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function sendQuote() {
    setQuoteTarget(null);
    await load();
  }

  async function convertAcceptedRequest(request: PlacementRequest) {
    if (!canEdit || request.status !== 'accepted' || !request.quote_type || !request.quoted_days) return;
    setActing(request.id); setError('');
    const complimentary = request.quote_type === 'free';
    const { data: { user } } = await supabase.auth.getUser();
    const now = new Date();
    const { data: created, error: insertError } = await supabase.from('featured_listings').insert({
      business_id: request.business_id,
      type: request.quote_type,
      amount: Number(request.quoted_amount ?? 0),
      list_amount: Number(request.list_amount ?? 0),
      discount_type: request.discount_type,
      discount_value: request.discount_value,
      payment_status: complimentary ? 'comped' : 'pending',
      cover_image_url: request.cover_image_url,
      campaign_label: request.campaign_label,
      duration_days: request.quoted_days,
      start_at: complimentary ? now.toISOString() : null,
      end_at: complimentary ? new Date(now.getTime() + request.quoted_days * 86400000).toISOString() : null,
      status: complimentary ? 'active' : 'pending',
      admin_verified_at: complimentary ? now.toISOString() : null,
      admin_verified_by: complimentary ? user?.id ?? null : null,
    }).select('id').single();
    if (insertError) { setError(insertError.message); setActing(null); return; }
    const { error: updateError } = await supabase.from('featured_placement_requests')
      .update({ status: 'converted', converted_listing_id: created.id })
      .eq('id', request.id).eq('status', 'accepted');
    if (updateError) setError(updateError.message);
    setActing(null);
    setTab('placements');
    await load();
  }

  async function confirmPayment(listing: FeaturedListing, reference: string) {
    setActing(listing.id); setError('');
    const { data: { user } } = await supabase.auth.getUser();
    const start = new Date();
    const end = new Date(start.getTime() + listing.duration_days * 86400000);
    const { error: updateError } = await supabase.from('featured_listings').update({
      payment_status: 'paid',
      payment_reference: reference.trim() || null,
      status: 'active',
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      admin_verified_at: start.toISOString(),
      admin_verified_by: user?.id ?? null,
    }).eq('id', listing.id).eq('payment_status', 'pending');
    setActing(null);
    if (updateError) setError(updateError.message);
    setPaymentTarget(null);
    await load();
  }

  async function cancelPlacement(listing: FeaturedListing) {
    setActing(listing.id);
    const { error: updateError } = await supabase.from('featured_listings').update({ status: 'cancelled' }).eq('id', listing.id);
    setActing(null);
    if (updateError) setError(updateError.message);
    await load();
  }

  const filteredRequests = useMemo(() => requests.filter(r => {
    if (statusFilter && r.status !== statusFilter) return false;
    const query = search.trim().toLowerCase();
    return !query || r.org_name.toLowerCase().includes(query) || (r.campaign_label ?? '').toLowerCase().includes(query);
  }), [requests, statusFilter, search]);
  const filteredListings = useMemo(() => listings.filter(l => {
    if (statusFilter && l.status !== statusFilter) return false;
    const query = search.trim().toLowerCase();
    return !query || l.org_name.toLowerCase().includes(query) || (l.campaign_label ?? '').toLowerCase().includes(query);
  }), [listings, statusFilter, search]);
  const filterOptions = tab === 'requests'
    ? ['pending','quoted','accepted','declined','rejected','converted']
    : ['pending','active','expired','cancelled'];

  return (
    <div className="h-full flex flex-col min-w-0">
      <header className="flex-shrink-0 px-8 pt-6 pb-4 border-b border-[#E5E7EB] flex items-start justify-between gap-4">
        <div><h1 className="text-2xl font-semibold text-[#111827]">Featured placements</h1><p className="text-sm text-[#6B7280] mt-1">Review client requests, quote terms, record payment and schedule Discover placements.</p></div>
        {canEdit && <button type="button" onClick={() => setShowCreate(true)} className="px-4 py-2 text-sm font-semibold text-white bg-[#6C55E8] hover:bg-[#5A42D1] rounded-lg">Create placement</button>}
      </header>

      <div className="flex-shrink-0 px-8 py-3 border-b border-[#E5E7EB] flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-4">
          {(['requests','placements'] as const).map(key => <button key={key} type="button" onClick={() => { setTab(key); setStatusFilter(''); }} className={`pb-2 -mb-3 text-sm font-medium border-b-2 ${tab === key ? 'text-[#111827] border-[#6C55E8]' : 'text-[#6B7280] border-transparent'}`}>{key === 'requests' ? `Client requests (${requests.length})` : `Placements (${listings.length})`}</button>)}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search business or campaign" className="h-9 w-64 px-3 py-0 text-sm bg-white border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#6C55E8]" />
          <Dropdown value={statusFilter} onChange={setStatusFilter} options={filterOptions.map(v => ({ value: v, label: STATUS_LABEL[v] ?? v }))} placeholder={tab === 'requests' ? 'All request statuses' : 'All placement statuses'} clearable />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-auto px-8 py-5">
        {error && <p className="text-sm text-red-600 mb-4" role="alert">{error}</p>}
        {tab === 'requests' ? (
          <div className="overflow-x-auto border border-[#E5E7EB] rounded-xl bg-white">
            <table className="w-full min-w-[1020px] text-sm">
              <thead className="sticky top-0 z-10 bg-[#F8F9FB] border-b border-[#E5E7EB]"><tr>{['Business','Campaign request','Duration','Status','Submitted','Actions'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-[#6B7280]">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[#F1F2F4]">
                {loading ? <tr><td colSpan={6} className="px-4 py-12 text-center text-[#9CA3AF]">Loading requests…</td></tr> : filteredRequests.length === 0 ? <tr><td colSpan={6} className="px-4 py-12 text-center text-[#9CA3AF]">No placement requests found.</td></tr> : filteredRequests.map(r => (
                  <tr key={r.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-4 py-3 font-medium text-[#111827]">{r.org_name}</td>
                    <td className="px-4 py-3"><p className="text-[#374151]">{r.campaign_label || 'Featured listing'}</p>{r.client_note && <p className="max-w-sm truncate text-xs text-[#9CA3AF] mt-1">{r.client_note}</p>}</td>
                    <td className="px-4 py-3 text-[#374151]">{r.quoted_days ?? r.requested_days} days</td>
                    <td className="px-4 py-3"><StatusText status={r.status} />{r.status === 'quoted' && <p className="text-xs text-[#6B7280] mt-1">{r.quote_type === 'free' ? 'Complimentary' : money(r.quoted_amount)}</p>}</td>
                    <td className="px-4 py-3 text-[#6B7280]">{dateLabel(r.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {canEdit && (r.status === 'pending' || (r.status === 'quoted' && !!r.quote_expires_at && new Date(r.quote_expires_at).getTime() <= Date.now())) && <button type="button" onClick={() => setQuoteTarget(r)} className="text-xs font-semibold text-[#6C55E8] hover:underline">{r.status === 'pending' ? 'Review & quote' : 'Renew quote'}</button>}
                        {canEdit && r.status === 'accepted' && <button type="button" disabled={acting === r.id} onClick={() => void convertAcceptedRequest(r)} className="text-xs font-semibold text-[#15803D] hover:underline disabled:opacity-50">{acting === r.id ? 'Saving…' : 'Create placement'}</button>}
                        {r.status === 'quoted' && <span className="text-xs text-[#6B7280]">Waiting for client</span>}
                        {r.status === 'converted' && <span className="text-xs text-[#6B7280]">In placements</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#E5E7EB] rounded-xl bg-white">
            <table className="w-full min-w-[1180px] text-sm">
              <thead className="sticky top-0 z-10 bg-[#F8F9FB] border-b border-[#E5E7EB]"><tr>{['Business','Campaign','Type','Price','Discount','Payment','Duration','Display window','Status','Actions'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-[#6B7280]">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[#F1F2F4]">
                {loading ? <tr><td colSpan={10} className="px-4 py-12 text-center text-[#9CA3AF]">Loading placements…</td></tr> : filteredListings.length === 0 ? <tr><td colSpan={10} className="px-4 py-12 text-center text-[#9CA3AF]">No placements found.</td></tr> : filteredListings.map(l => (
                  <tr key={l.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-4 py-3 font-medium text-[#111827]">{l.org_name}</td>
                    <td className="px-4 py-3 text-[#374151]">{l.campaign_label || '—'}</td>
                    <td className="px-4 py-3 text-[#374151]">{l.type === 'free' ? 'Complimentary' : 'Paid'}</td>
                    <td className="px-4 py-3 tabular-nums text-[#374151]">{money(l.amount)}</td>
                    <td className="px-4 py-3 text-[#374151]">{l.discount_value ? l.discount_type === 'percent' ? `${l.discount_value}%` : money(l.discount_value) : '—'}</td>
                    <td className="px-4 py-3"><StatusText status={l.payment_status === 'comped' ? 'active' : l.payment_status} />{l.payment_reference && <p className="text-xs text-[#9CA3AF] mt-1">{l.payment_reference}</p>}</td>
                    <td className="px-4 py-3 text-[#374151]">{l.duration_days} days</td>
                    <td className="px-4 py-3 text-xs text-[#6B7280]">{dateLabel(l.start_at)}<span className="mx-1">→</span>{dateLabel(l.end_at)}</td>
                    <td className="px-4 py-3"><StatusText status={l.status} /></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <button type="button" onClick={() => setAnalyticsTarget(l)} className="text-xs font-semibold text-[#6C55E8] hover:underline">View report</button>
                        {canEdit && l.type === 'paid' && l.payment_status === 'pending' && <button type="button" onClick={() => setPaymentTarget(l)} className="text-xs font-semibold text-[#15803D] hover:underline">Confirm payment</button>}
                        {canEdit && (l.status === 'active' || l.status === 'pending') && <button type="button" disabled={acting === l.id} onClick={() => void cancelPlacement(l)} className="text-xs text-[#B91C1C] hover:underline disabled:opacity-50">Cancel</button>}
                        {acting === l.id && <span className="text-xs text-[#9CA3AF]">Saving…</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {tab === 'placements' && <p className="text-xs text-[#9CA3AF] mt-3">Paid promotion checkout is not connected yet. “Confirm payment” records an externally received payment; complimentary placements can publish immediately.</p>}
      </div>

      {showCreate && <CreatePlacementModal orgs={orgs} onClose={() => setShowCreate(false)} onCreated={() => { setShowCreate(false); void load(); }} />}
      {quoteTarget && <QuoteRequestModal request={quoteTarget} onClose={() => setQuoteTarget(null)} onQuoted={() => void sendQuote()} />}
      {paymentTarget && <PaymentModal listing={paymentTarget} onClose={() => setPaymentTarget(null)} onConfirm={ref => void confirmPayment(paymentTarget, ref)} />}
      {analyticsTarget && <FeaturedAnalyticsModal listing={analyticsTarget} onClose={() => setAnalyticsTarget(null)} />}
    </div>
  );
}
