import { useEffect, useState } from 'react';
import { useAuthStore } from '../auth.store';
import { loadMetaPixel, saveOptionalTrackingConsent, trackNewGoogleSignup } from '../meta-tracking';

export function MetaCookieConsent() {
  const user = useAuthStore((state) => state.user);
  const [choice, setChoice] = useState<'all' | 'essential' | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      const shared = document.cookie.split('; ').find((entry) => entry.startsWith('moffu_cookie_consent='))?.split('=').slice(1).join('=');
      const saved = (shared === 'all' || shared === 'essential') ? shared : window.localStorage.getItem('moffu_cookie_consent');
      if (saved === 'all' || saved === 'essential') {
        setChoice(saved);
        if (saved === 'all') loadMetaPixel();
      } else {
        setOpen(true);
      }
    } catch {
      setOpen(true);
    }
  }, []);

  useEffect(() => {
    const openPreferences = () => setOpen(true);
    window.addEventListener('moffu-cookie-settings', openPreferences);
    return () => window.removeEventListener('moffu-cookie-settings', openPreferences);
  }, []);

  useEffect(() => {
    if (choice === 'all' && user) trackNewGoogleSignup(user);
  }, [choice, user]);

  function accept(accepted: boolean) {
    saveOptionalTrackingConsent(accepted);
    setChoice(accepted ? 'all' : 'essential');
    setOpen(false);
    if (accepted) {
      loadMetaPixel();
      if (user) trackNewGoogleSignup(user);
    } else {
      window.fbq?.('consent', 'revoke');
    }
  }

  return (
    <>
      {open && (
        <div role="dialog" aria-label="Cookie consent" className="fixed bottom-0 inset-x-0 z-[200] px-4 pb-4 sm:px-6 sm:pb-6">
          <div className="max-w-2xl mx-auto bg-[#111827] border border-white/10 rounded-2xl shadow-2xl px-5 py-4 sm:px-6 sm:py-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] text-white font-semibold mb-0.5">Optional measurement</p>
                <p className="text-[12px] text-[#D1D5DB] leading-relaxed">
                  Moffu can use Meta Pixel to measure visits and account registrations after you accept optional tracking. See our{' '}
                  <a href="https://www.moffu.pro/cookies" target="_blank" rel="noopener noreferrer" className="text-[#A78BFA] hover:underline">Cookie Policy</a>.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button type="button" onClick={() => accept(false)} className="text-[12px] font-medium text-[#D1D5DB] hover:text-white px-3 py-2 rounded-lg hover:bg-white/10">Essential only</button>
                <button type="button" onClick={() => accept(true)} className="text-[12px] font-bold text-white bg-[#6C55E8] hover:bg-[#5A42D1] px-4 py-2 rounded-lg">Accept all</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
