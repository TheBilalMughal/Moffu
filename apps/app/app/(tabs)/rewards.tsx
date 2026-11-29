import { useEffect, useState, useRef, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import { supabase } from '@/lib/supabase';
import { SafeRewardedAd, getRewardedAdEventType } from '@/lib/ads-safe';
import { AD_UNIT_IDS } from '@/lib/ads';

const SUPABASE_URL      = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

const TIER_CONFIG = {
  bronze:   { color: '#CD7F32', bg: '#CD7F3220', next: 'silver',   needed: 500  },
  silver:   { color: '#A8A9AD', bg: '#A8A9AD20', next: 'gold',     needed: 2000 },
  gold:     { color: '#FFD700', bg: '#FFD70020', next: 'platinum', needed: 5000 },
  platinum: { color: '#E5E4E2', bg: '#E5E4E220', next: null,       needed: 0    },
};

type Tier = keyof typeof TIER_CONFIG;

interface Transaction {
  id: string;
  action_type: string;
  points: number;
  note: string | null;
  created_at: string;
}

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'yesterday';
  if (days < 7)  return `${days} days ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function actionLabel(type: string): string {
  switch (type) {
    case 'qr_scan':         return 'Scanned a QR code';
    case 'verified_review': return 'Left a verified review';
    case 'review_photo':    return 'Review with photo';
    case 'referral':        return 'Referred a friend';
    case 'redemption':      return 'Redeemed reward';
    case 'ad_reward':       return 'Watched an ad';
    default:                return type.replace(/_/g, ' ');
  }
}

async function claimAdReward(): Promise<{ awarded?: number; total_points?: number; tier?: string; error?: string; already_claimed?: boolean }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { error: 'Not signed in' };
  const res = await fetch(`${SUPABASE_URL}/functions/v1/app-reward-ad`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session.access_token}`,
      'apikey': SUPABASE_ANON_KEY,
    },
  });
  return res.json();
}

const QUICK_ACTIONS = [
  { label: 'Scan QR',      icon: 'maximize' as const, pts: '+10' },
  { label: 'Write Review', icon: 'edit-3'   as const, pts: '+50' },
  { label: 'Refer Friend', icon: 'users'    as const, pts: '+25' },
];

export default function RewardsPage() {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme !== 'light';
  const [points, setPoints]           = useState<number | null>(null);
  const [tier, setTier]               = useState<Tier>('bronze');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading]         = useState(true);
  const [adLoaded,   setAdLoaded]     = useState(false);
  const [adWatching, setAdWatching]   = useState(false);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rewardedRef = useRef<any>(null);

  const loadRewardedAd = useCallback(() => {
    const RewardedAdEventType = getRewardedAdEventType();
    const ad = SafeRewardedAd.createForAdRequest(AD_UNIT_IDS.rewarded, {
      requestNonPersonalizedAdsOnly: true,
    });
    const unsubLoaded = ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
      setAdLoaded(true);
    });
    const unsubEarned = ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
      // User finished watching — call backend to award points
      claimAdReward().then((result) => {
        setAdWatching(false);
        if (result.already_claimed) {
          Alert.alert('Already Claimed', 'You have already earned your ad bonus today.');
          return;
        }
        if (result.error) {
          Alert.alert('Error', result.error);
          return;
        }
        setPoints(result.total_points ?? 0);
        setTier((result.tier as Tier) ?? 'bronze');
        Alert.alert(`+${result.awarded} Points!`, 'Thanks for watching. Points added to your balance.');
        // Reload ad for next time
        setAdLoaded(false);
        loadRewardedAd();
      });
    });
    ad.load();
    rewardedRef.current = ad;
    return () => { unsubLoaded(); unsubEarned(); };
  }, []);

  useEffect(() => {
    const cleanup = loadRewardedAd();
    return cleanup;
  }, [loadRewardedAd]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }
      const [cuRes, txRes] = await Promise.all([
        supabase.from('consumer_users').select('total_points, tier').eq('id', user.id).single(),
        supabase.from('points_transactions').select('id, action_type, points, note, created_at')
          .eq('user_id', user.id).order('created_at', { ascending: false }).limit(20),
      ]);
      if (cuRes.data) {
        setPoints(cuRes.data.total_points ?? 0);
        setTier((cuRes.data.tier as Tier) || 'bronze');
      }
      if (txRes.data) setTransactions(txRes.data as Transaction[]);
      setLoading(false);
    }
    load();
  }, []);

  function handleWatchAd() {
    if (!adLoaded || !rewardedRef.current) {
      Alert.alert('Ad Not Ready', 'The ad is still loading. Please try again in a moment.');
      return;
    }
    setAdWatching(true);
    rewardedRef.current.show();
  }

  const cfg         = TIER_CONFIG[tier] ?? TIER_CONFIG.bronze;
  const totalPoints = points ?? 0;
  const progress    = cfg.needed > 0 ? Math.min(totalPoints / cfg.needed, 1) : 1;
  const actionIconColor = isDark ? 'rgba(255,255,255,0.6)' : '#6B7280';

  return (
    <View className="flex-1 bg-surface dark:bg-[#111111]" style={{ paddingTop: insets.top }}>
      <View className="px-5 pt-4 pb-3">
        <Text className="text-[#6B7280] dark:text-white/50 text-sm">Your Stack</Text>
        <Text className="text-[#111827] dark:text-white text-2xl font-bold">Rewards</Text>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#6C55E8" />
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Points card */}
          <View className="mx-5 mb-5 bg-surface-card dark:bg-[#1A1A1A] border border-surface-border dark:border-[#2A2A2A] rounded-2xl p-5">
            <View className="flex-row items-center justify-between mb-4">
              <View>
                <Text className="text-[#6B7280] dark:text-white/50 text-xs uppercase tracking-wider">Total Points</Text>
                <Text className="text-[#111827] dark:text-white text-5xl font-bold">{totalPoints}</Text>
              </View>
              <View className="w-16 h-16 rounded-2xl items-center justify-center" style={{ backgroundColor: cfg.bg }}>
                <Text className="text-sm font-bold uppercase" style={{ color: cfg.color }}>{tier}</Text>
              </View>
            </View>

            {/* Tier badge */}
            <View className="flex-row items-center gap-2 mb-4">
              <View className="rounded-lg px-3 py-1" style={{ backgroundColor: cfg.bg }}>
                <Text className="text-sm font-bold capitalize" style={{ color: cfg.color }}>{tier}</Text>
              </View>
              {cfg.next && (
                <Text className="text-[#9CA3AF] dark:text-white/40 text-xs">{cfg.needed - totalPoints} pts to {cfg.next}</Text>
              )}
            </View>

            {/* Progress bar */}
            {cfg.next && (
              <View className="h-2 bg-surface-raised dark:bg-[#222222] rounded-full overflow-hidden">
                <View className="h-full rounded-full" style={{ width: `${progress * 100}%`, backgroundColor: cfg.color }} />
              </View>
            )}
          </View>

          {/* Quick actions */}
          <View className="px-5 mb-5">
            <Text className="text-[#111827] dark:text-white font-bold text-lg mb-3">Earn More</Text>
            <View className="flex-row gap-3">
              {QUICK_ACTIONS.map((action) => (
                <TouchableOpacity
                  key={action.label}
                  className="flex-1 bg-surface-card dark:bg-[#1A1A1A] border border-surface-border dark:border-[#2A2A2A] rounded-2xl p-3 items-center"
                  activeOpacity={0.8}
                >
                  <View className="mb-2 w-9 h-9 rounded-xl bg-surface-raised dark:bg-[#222222] items-center justify-center">
                    <Feather name={action.icon} size={16} color={actionIconColor} />
                  </View>
                  <Text className="text-[#374151] dark:text-white/80 text-xs text-center">{action.label}</Text>
                  <Text className="text-brand-500 dark:text-brand-400 text-xs font-bold">{action.pts} pts</Text>
                </TouchableOpacity>
              ))}

              {/* Watch Ad card */}
              <TouchableOpacity
                onPress={handleWatchAd}
                disabled={adWatching}
                className="flex-1 bg-surface-card dark:bg-[#1A1A1A] border border-surface-border dark:border-[#2A2A2A] rounded-2xl p-3 items-center"
                activeOpacity={0.8}
              >
                <View className="mb-2 w-9 h-9 rounded-xl bg-surface-raised dark:bg-[#222222] items-center justify-center">
                  {adWatching ? (
                    <ActivityIndicator size="small" color="#6C55E8" />
                  ) : (
                    <Feather name="play-circle" size={16} color={adLoaded ? '#6C55E8' : actionIconColor} />
                  )}
                </View>
                <Text className="text-[#374151] dark:text-white/80 text-xs text-center">Watch Ad</Text>
                <Text className="text-brand-500 dark:text-brand-400 text-xs font-bold">+5 pts</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Transaction history */}
          <View className="px-5 pb-6">
            <Text className="text-[#111827] dark:text-white font-bold text-lg mb-3">History</Text>
            {transactions.length === 0 ? (
              <View className="bg-surface-card dark:bg-[#1A1A1A] border border-surface-border dark:border-[#2A2A2A] rounded-xl px-4 py-6 items-center">
                <Text className="text-[#9CA3AF] dark:text-white/40 text-sm">No activity yet. Scan a QR to start!</Text>
              </View>
            ) : (
              <View className="gap-2">
                {transactions.map((tx) => (
                  <View
                    key={tx.id}
                    className="bg-surface-card dark:bg-[#1A1A1A] border border-surface-border dark:border-[#2A2A2A] rounded-xl px-4 py-3 flex-row items-center"
                  >
                    <View className="flex-1">
                      <Text className="text-[#111827] dark:text-white text-sm font-medium">
                        {tx.note ?? actionLabel(tx.action_type)}
                      </Text>
                      <Text className="text-[#9CA3AF] dark:text-white/40 text-xs">{relativeTime(tx.created_at)}</Text>
                    </View>
                    <Text className="text-base font-bold" style={{ color: tx.points > 0 ? '#4ade80' : '#f87171' }}>
                      {tx.points > 0 ? '+' : ''}{tx.points}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}
