import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';

type OrgStatus = 'onboarding' | 'active' | 'suspended';

interface OrgState {
  orgId: string | null;
  orgStatus: OrgStatus | null;
  suspensionReason: string | null;
  suspensionNote: string | null;
  checked: boolean;
  check: () => Promise<void>;
  ensureOrg: (user: User) => Promise<void>;
  setOrg: (orgId: string, status: OrgStatus) => void;
  clear: () => void;
}

function autoSlug(name: string): string {
  const base = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-business';
  const suffix = Math.random().toString(36).substring(2, 6);
  return `${base}-${suffix}`;
}

export const useOrgStore = create<OrgState>((set, get) => ({
  orgId: null,
  orgStatus: null,
  suspensionReason: null,
  suspensionNote: null,
  checked: false,

  async check() {
    const { data, error } = await supabase.rpc('get_current_org_access');
    if (error) {
      set({ checked: false });
      return;
    }

    if (data && typeof data === 'object') {
      const access = data as {
        org_id?: string;
        org_status?: string;
        membership_status?: string;
        suspension_reason?: string | null;
        suspension_note?: string | null;
      };
      const suspended = access.org_status === 'suspended' || access.membership_status === 'suspended';
      set({
        orgId: access.org_id ?? null,
        orgStatus: suspended ? 'suspended' : (access.org_status as OrgStatus) ?? null,
        suspensionReason: access.suspension_reason ?? null,
        suspensionNote: access.suspension_note ?? null,
        checked: true,
      });
    } else {
      set({ orgId: null, orgStatus: null, suspensionReason: null, suspensionNote: null, checked: true });
    }
  },

  async ensureOrg(user: User) {
    const state = get();
    // Already has an org — nothing to do
    if (state.checked && state.orgId) return;

    await get().check();

    if (!get().checked) return;

    // A suspended client must never be treated as a first-time user or receive
    // a fresh organization as a side effect of sign-in.
    if (get().orgStatus === 'suspended') return;

    // Still no org — silently create one
    if (!get().orgId) {
      const name =
        user.user_metadata?.display_name ||
        user.user_metadata?.full_name ||
        user.email?.split('@')[0] ||
        'My Business';

      const { data, error } = await supabase.rpc('create_organization', {
        p_name:       name,
        p_slug:       autoSlug(name),
        p_country_id: null,
        p_timezone:   null,
      });

      if (data) {
        set({ orgId: data as string, orgStatus: 'onboarding', checked: true });
      } else if (error) {
        // A concurrent call may have already created the org (race condition during
        // PKCE exchange re-renders). Re-check to pick it up instead of leaving state empty.
        await get().check();
      }
    }
  },

  setOrg(orgId, status) {
    set({ orgId, orgStatus: status, suspensionReason: null, suspensionNote: null, checked: true });
  },

  clear() {
    set({ orgId: null, orgStatus: null, suspensionReason: null, suspensionNote: null, checked: false });
  },
}));
