import * as Crypto from 'expo-crypto';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

export type FeaturedEventType = 'impression' | 'click' | 'detail_view' | 'detail_dwell';

// Session-only random ID. It is not linked to an account and is never persisted.
const sessionId = Crypto.randomUUID();

export async function trackFeaturedEvent(placementId: string, eventType: FeaturedEventType, dwellMs?: number) {
  try {
    const { error } = await supabase.rpc('track_featured_placement_event', {
      p_event_id: Crypto.randomUUID(),
      p_placement_id: placementId,
      p_event_type: eventType,
      p_session_id: sessionId,
      p_device_platform: Platform.OS === 'ios' || Platform.OS === 'android' || Platform.OS === 'web' ? Platform.OS : 'other',
      p_device_model: Device.modelName ?? null,
      p_os_version: Device.osVersion ?? String(Platform.Version),
      p_app_version: Constants.expoConfig?.version ?? null,
      p_dwell_ms: eventType === 'detail_dwell' ? Math.min(1_800_000, Math.max(1_000, Math.round(dwellMs ?? 1_000))) : null,
    });
    if (error) console.warn('Featured analytics event was not recorded:', error.message);
  } catch (error) {
    console.warn('Featured analytics event was not recorded:', error);
  }
}
