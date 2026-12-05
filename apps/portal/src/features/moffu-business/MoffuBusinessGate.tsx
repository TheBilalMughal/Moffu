import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';

type GateState = 'loading' | 'approved' | 'blocked';

export function MoffuBusinessGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<GateState>('loading');

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !active) { setState('blocked'); return; }

      const { data: member } = await supabase
        .from('platform_members')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!member || !active) { setState('blocked'); return; }

      const { data } = await supabase
        .from('business_join_requests')
        .select('status')
        .eq('member_id', member.id)
        .eq('status', 'approved')
        .maybeSingle();

      if (!active) return;
      setState(data ? 'approved' : 'blocked');
    })();
    return () => { active = false; };
  }, []);

  if (state === 'loading') {
    return (
      <div className="p-6 md:p-8">
        <div className="animate-pulse space-y-3 max-w-sm">
          <div className="h-6 bg-[#F3F4F6] rounded w-40" />
          <div className="h-4 bg-[#F3F4F6] rounded w-64" />
        </div>
      </div>
    );
  }

  if (state === 'blocked') {
    return (
      <div className="p-6 md:p-8 flex flex-col items-center justify-center min-h-[480px]">
        <div className="w-14 h-14 rounded-xl bg-[#F3F4F6] flex items-center justify-center mb-4">
          <svg className="w-7 h-7 text-[#9CA3AF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        <p className="text-base font-semibold text-[#111827] mb-1">Moffu Business required</p>
        <p className="text-sm text-[#6B7280] text-center max-w-xs mb-6">
          This feature is available once your Moffu Business application is approved.
        </p>
        <Link
          to="/moffu-business"
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#6C55E8] text-white text-sm font-semibold rounded-lg hover:bg-[#5A42D1] transition-colors"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
          Go to Moffu Business
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
