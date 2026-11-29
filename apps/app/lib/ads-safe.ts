// Safe AdMob wrapper — guards against Expo Go / simulators where
// RNGoogleMobileAdsModule is absent from the native binary.
// TurboModuleRegistry.getEnforcing throws a plain JS error in that case,
// which we catch here so the rest of the app keeps running.

let _mod: typeof import('react-native-google-mobile-ads') | null = null;
let _tried = false;

function getAdsModule() {
  if (!_tried) {
    _tried = true;
    try {
      _mod = require('react-native-google-mobile-ads');
    } catch {}
  }
  return _mod;
}

export function initMobileAds(): void {
  const m = getAdsModule();
  if (!m) return;
  try { m.default().initialize().catch(() => {}); } catch {}
}

const stubAd = {
  addAdEventListener: (_: string, __: () => void) => () => {},
  load: () => {},
  show: () => {},
};

export const SafeRewardedAd = {
  createForAdRequest(unitId: string, opts?: object) {
    const m = getAdsModule();
    if (!m) return stubAd;
    return m.RewardedAd.createForAdRequest(unitId, opts as never);
  },
};

export function getRewardedAdEventType() {
  return getAdsModule()?.RewardedAdEventType ?? {
    LOADED: '__stub_loaded',
    EARNED_REWARD: '__stub_earned',
  };
}

export function getNativeBannerAd() {
  return getAdsModule()?.BannerAd ?? null;
}

export function getNativeBannerAdSize() {
  return getAdsModule()?.BannerAdSize ?? { BANNER: 'BANNER' };
}
