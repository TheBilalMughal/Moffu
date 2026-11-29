import { View, Text, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { signOut } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { useState, useEffect } from 'react';

type Profile = {
  display_name: string | null;
  email: string;
  tier: string | null;
  total_points: number;
  referral_code: string | null;
};

export default function ProfilePage() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      supabase
        .from('consumer_users')
        .select('display_name, email, tier, total_points, referral_code')
        .eq('id', user.id)
        .single()
        .then(({ data }) => { if (data) setProfile(data as Profile); });
    });
  }, []);

  async function handleSignOut() {
    Alert.alert('sign out?', 'you can always come back 👋', [
      { text: 'cancel', style: 'cancel' },
      {
        text: 'sign out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/(auth)/login');
        },
      },
    ]);
  }

  const displayName = profile?.display_name ?? null;
  const initials = displayName
    ? displayName.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()
    : '?';

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <View className="px-5 pt-4 pb-3">
        <Text className="text-white/50 text-sm">your account</Text>
        <Text className="text-white text-2xl font-bold">profile ⊚</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Avatar + name */}
        <View className="items-center px-5 py-6">
          <View className="w-24 h-24 rounded-2xl bg-brand-500 items-center justify-center mb-3">
            <Text className="text-white text-3xl font-bold">{initials}</Text>
          </View>
          <Text className="text-white text-xl font-bold">{displayName ?? '...'}</Text>
          <Text className="text-white/40 text-sm">{profile?.email ?? '...'}</Text>
        </View>

        {/* Stats row */}
        <View className="mx-5 mb-5 flex-row gap-3">
          {[
            { label: 'points', value: profile?.total_points ?? 0 },
            { label: 'tier',   value: profile?.tier ?? '...' },
          ].map((stat) => (
            <View key={stat.label} className="flex-1 bg-surface-card border border-surface-border rounded-2xl p-4 items-center">
              <Text className="text-white text-2xl font-bold">{stat.value}</Text>
              <Text className="text-white/40 text-xs uppercase tracking-wider">{stat.label}</Text>
            </View>
          ))}
        </View>

        {/* Referral code */}
        {profile?.referral_code && (
          <View className="mx-5 mb-5 bg-brand-500/10 border border-brand-500/30 rounded-2xl p-4">
            <Text className="text-white/60 text-xs uppercase tracking-wider mb-1">your referral code</Text>
            <Text className="text-white text-xl font-bold tracking-widest">{profile.referral_code}</Text>
            <Text className="text-white/40 text-xs mt-1">share it and earn 25 pts per signup</Text>
          </View>
        )}

        {/* Menu items */}
        <View className="px-5 gap-2 mb-5">
          {[
            { label: 'edit profile',          emoji: '✏️' },
            { label: 'notification settings', emoji: '🔔' },
            { label: 'privacy policy',        emoji: '🔒' },
            { label: 'help & support',        emoji: '💬' },
          ].map((item) => (
            <TouchableOpacity
              key={item.label}
              className="bg-surface-card border border-surface-border rounded-xl px-4 py-3.5 flex-row items-center gap-3"
              activeOpacity={0.8}
            >
              <Text className="text-xl">{item.emoji}</Text>
              <Text className="text-white flex-1">{item.label}</Text>
              <Text className="text-white/30">›</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Sign out */}
        <View className="px-5 pb-10">
          <TouchableOpacity
            onPress={handleSignOut}
            className="bg-surface-card border border-surface-border rounded-xl px-4 py-3.5 flex-row items-center gap-3"
            activeOpacity={0.8}
          >
            <Text className="text-xl">🚪</Text>
            <Text className="text-red-400 flex-1 font-medium">sign out</Text>
            <Text className="text-white/30">›</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}
