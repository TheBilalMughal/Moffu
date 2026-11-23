import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const TIER_CONFIG = {
  Bronze:   { emoji: '🥉', color: '#CD7F32', bg: '#CD7F3220', next: 'Silver',   needed: 500  },
  Silver:   { emoji: '🥈', color: '#A8A9AD', bg: '#A8A9AD20', next: 'Gold',     needed: 1500 },
  Gold:     { emoji: '🥇', color: '#FFD700', bg: '#FFD70020', next: 'Platinum', needed: 3000 },
  Platinum: { emoji: '💎', color: '#E5E4E2', bg: '#E5E4E220', next: null,       needed: 0    },
};

const HISTORY = [
  { id: '1', label: 'Reviewed The Burger Lab',  pts: +10, date: 'today'     },
  { id: '2', label: 'Scanned QR at Gloria Jeans', pts: +5, date: 'yesterday' },
  { id: '3', label: 'Referred a friend',         pts: +20, date: '3 days ago' },
  { id: '4', label: 'Redeemed free coffee',      pts: -50, date: '5 days ago' },
];

export default function RewardsPage() {
  const insets = useSafeAreaInsets();
  const tier = 'Bronze';
  const points = 85;
  const cfg = TIER_CONFIG[tier as keyof typeof TIER_CONFIG];
  const progress = Math.min(points / cfg.needed, 1);

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <View className="px-5 pt-4 pb-3">
        <Text className="text-white/50 text-sm">your stack</Text>
        <Text className="text-white text-2xl font-bold">rewards ✦</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Points card */}
        <View className="mx-5 mb-5 bg-surface-card border border-surface-border rounded-2xl p-5">
          <View className="flex-row items-center justify-between mb-4">
            <View>
              <Text className="text-white/50 text-xs uppercase tracking-wider">total points</Text>
              <Text className="text-white text-5xl font-bold">{points}</Text>
            </View>
            <View className="w-16 h-16 rounded-2xl items-center justify-center" style={{ backgroundColor: cfg.bg }}>
              <Text className="text-4xl">{cfg.emoji}</Text>
            </View>
          </View>

          {/* Tier badge */}
          <View className="flex-row items-center gap-2 mb-4">
            <View className="rounded-lg px-3 py-1" style={{ backgroundColor: cfg.bg }}>
              <Text className="text-sm font-bold" style={{ color: cfg.color }}>{tier}</Text>
            </View>
            {cfg.next && (
              <Text className="text-white/40 text-xs">{cfg.needed - points} pts to {cfg.next}</Text>
            )}
          </View>

          {/* Progress bar */}
          {cfg.next && (
            <View className="h-2 bg-surface-raised rounded-full overflow-hidden">
              <View
                className="h-full rounded-full"
                style={{ width: `${progress * 100}%`, backgroundColor: cfg.color }}
              />
            </View>
          )}
        </View>

        {/* Quick actions */}
        <View className="px-5 mb-5">
          <Text className="text-white font-bold text-lg mb-3">earn more 💰</Text>
          <View className="flex-row gap-3">
            {[
              { label: 'scan QR',    emoji: '⊕', pts: '+5' },
              { label: 'write review', emoji: '📝', pts: '+10' },
              { label: 'refer friend', emoji: '👥', pts: '+20' },
            ].map((action) => (
              <TouchableOpacity
                key={action.label}
                className="flex-1 bg-surface-card border border-surface-border rounded-2xl p-3 items-center"
                activeOpacity={0.8}
              >
                <Text className="text-2xl mb-1">{action.emoji}</Text>
                <Text className="text-white/80 text-xs text-center">{action.label}</Text>
                <Text className="text-brand-400 text-xs font-bold">{action.pts} pts</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Transaction history */}
        <View className="px-5 pb-6">
          <Text className="text-white font-bold text-lg mb-3">history 📋</Text>
          <View className="gap-2">
            {HISTORY.map((tx) => (
              <View
                key={tx.id}
                className="bg-surface-card border border-surface-border rounded-xl px-4 py-3 flex-row items-center"
              >
                <View className="flex-1">
                  <Text className="text-white text-sm font-medium">{tx.label}</Text>
                  <Text className="text-white/40 text-xs">{tx.date}</Text>
                </View>
                <Text
                  className="text-base font-bold"
                  style={{ color: tx.pts > 0 ? '#4ade80' : '#f87171' }}
                >
                  {tx.pts > 0 ? '+' : ''}{tx.pts}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
