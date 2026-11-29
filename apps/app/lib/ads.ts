import { Platform } from 'react-native';

// Test IDs — swap for real AdMob unit IDs before production release.
// Production IDs should be set via EXPO_PUBLIC_ADMOB_BANNER_ID and
// EXPO_PUBLIC_ADMOB_REWARDED_ID environment variables.

const TEST_BANNER = Platform.select({
  android: 'ca-app-pub-3940256099942544/6300978111',
  ios:     'ca-app-pub-3940256099942544/2934735716',
  default: 'ca-app-pub-3940256099942544/6300978111',
})!;

const TEST_REWARDED = Platform.select({
  android: 'ca-app-pub-3940256099942544/5224354917',
  ios:     'ca-app-pub-3940256099942544/1712485313',
  default: 'ca-app-pub-3940256099942544/5224354917',
})!;

export const AD_UNIT_IDS = {
  banner:   process.env.EXPO_PUBLIC_ADMOB_BANNER_ID   ?? TEST_BANNER,
  rewarded: process.env.EXPO_PUBLIC_ADMOB_REWARDED_ID ?? TEST_REWARDED,
};
