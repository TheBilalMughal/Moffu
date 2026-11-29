import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAdminAuthStore } from '@/features/auth/auth.store';

interface PointsConfig {
  id: string;
  bronze_min: number;
  silver_min: number;
  gold_min: number;
  platinum_min: number;
  bronze_discount_pct: number;
  silver_discount_pct: number;
  gold_discount_pct: number;
  platinum_discount_pct: number;
  qr_scan_enabled: boolean;
  qr_scan_points: number;
  verified_review_enabled: boolean;
  verified_review_points: number;
  review_photo_enabled: boolean;
  review_photo_points: number;
  referral_enabled: boolean;
  referral_points: number;
  updated_at: string;
}

function NumberInput({ value, onChange, min = 0, disabled = false }: {
  value: number; onChange: (v: number) => void; min?: number; disabled?: boolean;
}) {
  return (
    <input
      type="number"
      min={min}
      value={value}
      disabled={disabled}
      onChange={e => onChange(Math.max(min, parseInt(e.target.value) || 0))}
      className="w-24 px-3 py-1.5 rounded-lg border border-[#E5E7EB] text-sm text-[#111827] text-right
                 focus:outline-none focus:ring-2 focus:ring-[#6C55E8]/30 focus:border-[#6C55E8]
                 disabled:bg-[#F9FAFB] disabled:text-[#9CA3AF]"
    />
  );
}

function Toggle({ enabled, onChange, disabled = false }: {
  enabled: boolean; onChange: (v: boolean) => void; disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!enabled)}
      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors
                  ${enabled ? 'bg-[#6C55E8]' : 'bg-[#D1D5DB]'}
                  ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform
                    ${enabled ? 'translate-x-4.5' : 'translate-x-0.5'}`}
      />
    </button>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#F3F4F6]">
        <h3 className="text-sm font-semibold text-[#111827]">{title}</h3>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function ConfigRow({ label, description, children }: {
  label: string; description?: string | undefined; children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-[#F3F4F6] last:border-0">
      <div className="flex-1 min-w-0 mr-4">
        <div className="text-sm font-medium text-[#111827]">{label}</div>
        {description && <div className="text-xs text-[#6B7280] mt-0.5">{description}</div>}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  );
}

function ActionRow({ label, description, enabled, points, onEnabled, onPoints, disabled }: {
  label: string; description?: string;
  enabled: boolean; points: number;
  onEnabled: (v: boolean) => void; onPoints: (v: number) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex items-center gap-4 py-3 border-b border-[#F3F4F6] last:border-0">
      <Toggle enabled={enabled} onChange={onEnabled} disabled={disabled} />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-[#111827]">{label}</div>
        {description && <div className="text-xs text-[#6B7280] mt-0.5">{description}</div>}
      </div>
      <div className="flex items-center gap-1.5">
        <NumberInput value={points} onChange={onPoints} min={1} disabled={disabled || !enabled} />
        <span className="text-xs text-[#6B7280] whitespace-nowrap">pts</span>
      </div>
    </div>
  );
}

export function PointsConfigPage() {
  const { platformRole } = useAdminAuthStore();
  const canEdit = ['owner', 'super_admin', 'admin'].includes(platformRole ?? '');

  const [cfg, setCfg] = useState<PointsConfig | null>(null);
  const [draft, setDraft] = useState<PointsConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    supabase.from('points_config').select('*').single()
      .then(({ data, error }) => {
        if (error) { setErr(error.message); }
        else { setCfg(data as PointsConfig); setDraft(data as PointsConfig); }
        setLoading(false);
      });
  }, []);

  function update<K extends keyof PointsConfig>(key: K, value: PointsConfig[K]) {
    if (!draft) return;
    setDraft({ ...draft, [key]: value });
    setSaved(false);
  }

  async function save() {
    if (!draft || !canEdit) return;
    setSaving(true); setErr(''); setSaved(false);
    const { error } = await supabase.from('points_config').update({
      bronze_min: draft.bronze_min,
      silver_min: draft.silver_min,
      gold_min: draft.gold_min,
      platinum_min: draft.platinum_min,
      bronze_discount_pct: draft.bronze_discount_pct,
      silver_discount_pct: draft.silver_discount_pct,
      gold_discount_pct: draft.gold_discount_pct,
      platinum_discount_pct: draft.platinum_discount_pct,
      qr_scan_enabled: draft.qr_scan_enabled,
      qr_scan_points: draft.qr_scan_points,
      verified_review_enabled: draft.verified_review_enabled,
      verified_review_points: draft.verified_review_points,
      review_photo_enabled: draft.review_photo_enabled,
      review_photo_points: draft.review_photo_points,
      referral_enabled: draft.referral_enabled,
      referral_points: draft.referral_points,
    }).eq('id', draft.id);
    setSaving(false);
    if (error) setErr(error.message);
    else { setCfg(draft); setSaved(true); setTimeout(() => setSaved(false), 2500); }
  }

  const dirty = JSON.stringify(cfg) !== JSON.stringify(draft);

  if (loading) {
    return (
      <div className="flex-1 p-6">
        <div className="animate-pulse space-y-3">
          {[1,2,3].map(i => <div key={i} className="h-24 bg-[#F3F4F6] rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (!draft) {
    return <div className="flex-1 p-6 text-sm text-[#EF4444]">{err || 'Config not found.'}</div>;
  }

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Header */}
      <div className="px-6 pt-6 pb-4 border-b border-[#F3F4F6] flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#111827]">Points Config</h1>
          <p className="text-sm text-[#6B7280] mt-0.5">Configure how consumers earn and progress through tiers.</p>
        </div>
        <div className="flex items-center gap-3">
          {saved && <span className="text-sm text-[#059669]">Saved.</span>}
          {err && <span className="text-sm text-[#EF4444]">{err}</span>}
          {canEdit && (
            <button
              onClick={save}
              disabled={!dirty || saving}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors
                         disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ backgroundColor: dirty && !saving ? '#6C55E8' : '#9CA3AF' }}
            >
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          )}
        </div>
      </div>

      <div className="p-6 space-y-5 max-w-2xl">
        {/* Earning actions */}
        <SectionCard title="Earning Actions">
          <ActionRow
            label="QR Code Scan"
            description="Points awarded when a consumer scans a business QR code"
            enabled={draft.qr_scan_enabled}
            points={draft.qr_scan_points}
            onEnabled={v => update('qr_scan_enabled', v)}
            onPoints={v => update('qr_scan_points', v)}
            disabled={!canEdit}
          />
          <ActionRow
            label="Verified Review"
            description="Points awarded when a verified Google review is linked"
            enabled={draft.verified_review_enabled}
            points={draft.verified_review_points}
            onEnabled={v => update('verified_review_enabled', v)}
            onPoints={v => update('verified_review_points', v)}
            disabled={!canEdit}
          />
          <ActionRow
            label="Review with Photo"
            description="Bonus points for a review that includes a photo"
            enabled={draft.review_photo_enabled}
            points={draft.review_photo_points}
            onEnabled={v => update('review_photo_enabled', v)}
            onPoints={v => update('review_photo_points', v)}
            disabled={!canEdit}
          />
          <ActionRow
            label="Referral"
            description="Points awarded to the referrer when their friend signs up"
            enabled={draft.referral_enabled}
            points={draft.referral_points}
            onEnabled={v => update('referral_enabled', v)}
            onPoints={v => update('referral_points', v)}
            disabled={!canEdit}
          />
        </SectionCard>

        {/* Tier thresholds */}
        <SectionCard title="Tier Thresholds">
          <p className="text-xs text-[#6B7280] mb-4">Minimum lifetime points required to reach each tier.</p>
          {([
            ['bronze_min',   '🥉 Bronze',   'Starting tier'] as const,
            ['silver_min',   '🥈 Silver',   undefined       ] as const,
            ['gold_min',     '🥇 Gold',     undefined       ] as const,
            ['platinum_min', '💎 Platinum', 'Top tier'      ] as const,
          ]).map(([key, label, hint]) => (
            <ConfigRow key={key} label={label} description={hint}>
              <div className="flex items-center gap-1.5">
                <NumberInput
                  value={draft[key] as number}
                  onChange={v => update(key, v)}
                  disabled={!canEdit || key === 'bronze_min'}
                />
                <span className="text-xs text-[#6B7280]">pts</span>
              </div>
            </ConfigRow>
          ))}
        </SectionCard>

        {/* Tier discounts */}
        <SectionCard title="Tier Discounts">
          <p className="text-xs text-[#6B7280] mb-4">Discount percentage at participating businesses per tier.</p>
          {([
            ['bronze_discount_pct', '🥉 Bronze'],
            ['silver_discount_pct', '🥈 Silver'],
            ['gold_discount_pct',   '🥇 Gold'],
            ['platinum_discount_pct', '💎 Platinum'],
          ] as const).map(([key, label]) => (
            <ConfigRow key={key} label={label}>
              <div className="flex items-center gap-1.5">
                <NumberInput
                  value={draft[key] as number}
                  onChange={v => update(key, v)}
                  disabled={!canEdit}
                />
                <span className="text-xs text-[#6B7280]">%</span>
              </div>
            </ConfigRow>
          ))}
        </SectionCard>

        {!canEdit && (
          <p className="text-xs text-[#9CA3AF]">You need admin or higher to edit these settings.</p>
        )}
      </div>
    </div>
  );
}
