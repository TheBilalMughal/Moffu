const CONSENT_KEY = 'moffu_cookie_consent';
const PIXEL_ID = '1161577489720496';
const PIXEL_SCRIPT_ID = 'moffu-meta-pixel-script';
const SIGNUP_INTENT_KEY = 'moffu_google_signup_intent';
const REGISTRATION_SENT_PREFIX = 'moffu_meta_registration_sent:';

type PixelFunction = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[][];
  push?: (...args: unknown[]) => void;
  loaded?: boolean;
  version?: string;
};

declare global {
  interface Window {
    fbq?: PixelFunction;
    _fbq?: PixelFunction;
    __moffuMetaPixelInitialized?: boolean;
    __moffuMetaPageViewSent?: boolean;
  }
}

export function hasOptionalTrackingConsent(): boolean {
  try {
    const shared = document.cookie.split('; ').find((entry) => entry.startsWith(`${CONSENT_KEY}=`))?.split('=').slice(1).join('=');
    if (shared === 'all' || shared === 'essential') return shared === 'all';
    return window.localStorage.getItem(CONSENT_KEY) === 'all';
  } catch {
    return false;
  }
}

export function saveOptionalTrackingConsent(accepted: boolean): void {
  try {
    window.localStorage.setItem(CONSENT_KEY, accepted ? 'all' : 'essential');
  } catch {
    // Tracking stays disabled when browser storage is unavailable.
  }
  if (location.protocol === 'https:' && location.hostname.endsWith('moffu.pro')) {
    document.cookie = `${CONSENT_KEY}=${accepted ? 'all' : 'essential'}; Domain=.moffu.pro; Path=/; SameSite=Lax; Secure`;
  }
}

export function loadMetaPixel(): void {
  if (typeof window === 'undefined' || !hasOptionalTrackingConsent()) return;

  if (!window.fbq) {
    const pixel: PixelFunction = (...args: unknown[]) => {
      if (pixel.callMethod) pixel.callMethod(...args);
      else (pixel.queue ??= []).push(args);
    };
    pixel.push = pixel;
    pixel.loaded = true;
    pixel.version = '2.0';
    pixel.queue = [];
    window.fbq = pixel;
    window._fbq = pixel;
  }

  if (!window.__moffuMetaPixelInitialized) {
    window.fbq('init', PIXEL_ID);
    window.__moffuMetaPixelInitialized = true;
  }
  window.fbq('consent', 'grant');

  if (!document.getElementById(PIXEL_SCRIPT_ID)) {
    const script = document.createElement('script');
    script.id = PIXEL_SCRIPT_ID;
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
  }

  let pageViewSent = window.__moffuMetaPageViewSent === true;
  try {
    pageViewSent ||= window.sessionStorage.getItem('moffu_meta_page_view_sent') === '1';
  } catch {
    // Keep an in-memory guard when storage is unavailable.
  }
  if (!pageViewSent) {
    window.fbq('track', 'PageView');
    window.__moffuMetaPageViewSent = true;
    try {
      window.sessionStorage.setItem('moffu_meta_page_view_sent', '1');
    } catch {
      // The in-memory guard prevents duplicates for this page load.
    }
  }
}

export function markGoogleSignupIntent(): void {
  try {
    // OAuth may leave this tab and return through a provider redirect. Keep the
    // short-lived intent across that round trip, including a new tab opened by
    // the provider, while still expiring abandoned attempts below.
    window.localStorage.setItem(SIGNUP_INTENT_KEY, String(Date.now()));
  } catch {
    // Signup can continue if storage is unavailable, but attribution is skipped.
  }
}

export function clearGoogleSignupIntent(): void {
  try {
    window.localStorage.removeItem(SIGNUP_INTENT_KEY);
  } catch {
    // Ignore unavailable storage.
  }
}

export function trackNewGoogleSignup(user: { id?: string; created_at?: string; app_metadata?: { provider?: string } }): void {
  let startedAt = 0;
  try {
    startedAt = Number(window.localStorage.getItem(SIGNUP_INTENT_KEY));
  } catch {
    return;
  }

  if (!startedAt) return;

  const createdAt = Date.parse(user.created_at ?? '');
  const now = Date.now();
  const signupIntentIsFresh = now - startedAt <= 30 * 60 * 1000 && startedAt <= now + 2 * 60 * 1000;
  const accountWasJustCreated = createdAt >= startedAt - 2 * 60 * 1000 && createdAt <= now + 2 * 60 * 1000;
  if (!signupIntentIsFresh || user.app_metadata?.provider !== 'google' || !accountWasJustCreated) {
    clearGoogleSignupIntent();
    return;
  }

  // Keep the intent pending when optional tracking has not been accepted yet.
  // The consent banner can retry after the user makes their choice.
  if (!hasOptionalTrackingConsent()) return;

  const registrationKey = user.id ? `${REGISTRATION_SENT_PREFIX}${user.id}` : null;
  try {
    if (registrationKey && window.localStorage.getItem(registrationKey) === '1') {
      clearGoogleSignupIntent();
      return;
    }
  } catch {
    // Continue with an in-memory attempt when storage is unavailable.
  }

  loadMetaPixel();
  if (!window.fbq) return;
  window.fbq('track', 'CompleteRegistration');
  try {
    if (registrationKey) window.localStorage.setItem(registrationKey, '1');
  } catch {
    // The signup intent is still cleared after the event is queued.
  }
  clearGoogleSignupIntent();
}
