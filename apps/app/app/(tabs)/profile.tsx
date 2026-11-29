import { View, Text, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import { signOut } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { useThemeToggle } from '@/lib/theme';
import { useState, useEffect } from 'react';

type Profile = {
  display_name: string | null;
  email: string;
  tier: string | null;
  total_points: number;
  referral_code: string | null;
};

const MENU_ITEMS = [
  { label: 'Edit Profile',          icon: 'edit-2'         as const },
  { label: 'Notification Settings', icon: 'bell'           as const },
  { label: 'Privacy Policy',        icon: 'lock'           as const },
  { label: 'Help & Support',        icon: 'message-circle' as const },
];

export default function ProfilePage() {
  const insets    = useSafeAreaInsets();
  const router    = useRouter();
  const { colorScheme } = useColorScheme();
  const isDark    = colorScheme !== 'light';
  const { toggle } = useThemeToggle();
  const [profile, setProfile] = useState<Profile | null>(null);

  const menuIconColor   = isDark ? 'rgba(255,255,255,0.5)' : '#6B7280';
  const chevronColor    = isDark ? 'rgba(255,255,255,0.3)' : '#D1D5DB';
  const themeIconColor  = isDark ? '#9CA3AF' : '#6B7280';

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
    Alert.alert('Sign Out?', 'You can always come back.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/(auth)/login');
        },
      },
    ]);
  }

  const displayName = profile?.display_name ?? null;
  const initials    = displayName
    ? displayName.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()
    : '?';

  return (
    <View className="flex-1 bg-surface dark:bg-[#111111]" style={{ paddingTop: insets.top }}>
      {/* Header with theme toggle */}
      <View className="px-5 pt-4 pb-3 flex-row items-end justify-between">
        <View>
          <Text className="text-[#6B7280] dark:text-white/50 text-sm">Your Account</Text>
          <Text className="text-[#111827] dark:text-white text-2xl font-bold">Profile</Text>
        </View>
        <TouchableOpacity
          onPress={toggle}
          className="bg-surface-raised dark:bg-[#222222] border border-surface-border dark:border-[#2A2A2A] rounded-xl w-10 h-10 items-center justify-center mb-0.5"
          activeOpacity={0.7}
        >
          <Feather name={isDark ? 'sun' : 'moon'} size={18} color={themeIconColor} />
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Avatar + name */}
        <View className="items-center px-5 py-6">
          <View className="w-24 h-24 rounded-2xl bg-brand-500 items-center justify-center mb-3">
            <Text className="text-white text-3xl font-bold">{initials}</Text>
          </View>
          <Text className="text-[#111827] dark:text-white text-xl font-bold">{displayName ?? '...'}</Text>
          <Text className="text-[#9CA3AF] dark:text-white/40 text-sm">{profile?.email ?? '...'}</Text>
        </View>

        {/* Stats row */}
        <View className="mx-5 mb-5 flex-row gap-3">
          {[
            { label: 'points', value: profile?.total_points ?? 0 },
            { label: 'tier',   value: profile?.tier ?? '...' },
          ].map((stat) => (
            <View key={stat.label} className="flex-1 bg-surface-card dark:bg-[#1A1A1A] border border-surface-border dark:border-[#2A2A2A] rounded-2xl p-4 items-center">
              <Text className="text-[#111827] dark:text-white text-2xl font-bold">{stat.value}</Text>
              <Text className="text-[#9CA3AF] dark:text-white/40 text-xs uppercase tracking-wider">{stat.label}</Text>
            </View>
          ))}
        </View>

        {/* Referral code */}
        {profile?.referral_code && (
          <View className="mx-5 mb-5 bg-brand-500/10 border border-brand-500/30 rounded-2xl p-4">
            <Text className="text-[#6B7280] dark:text-white/60 text-xs uppercase tracking-wider mb-1">Your Referral Code</Text>
            <Text className="text-[#111827] dark:text-white text-xl font-bold tracking-widest">{profile.referral_code}</Text>
            <Text className="text-[#9CA3AF] dark:text-white/40 text-xs mt-1">share it and earn 25 pts per signup</Text>
          </View>
        )}

        {/* Menu items */}
        <View className="px-5 gap-2 mb-5">
          {MENU_ITEMS.map((item) => (
            <TouchableOpacity
              key={item.label}
              className="bg-surface-card dark:bg-[#1A1A1A] border border-surface-border dark:border-[#2A2A2A] rounded-xl px-4 py-3.5 flex-row items-center gap-3"
              activeOpacity={0.8}
            >
              <Feather name={item.icon} size={16} color={menuIconColor} />
              <Text className="text-[#111827] dark:text-white flex-1">{item.label}</Text>
              <Feather name="chevron-right" size={16} color={chevronColor} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Sign out */}
        <View className="px-5 pb-10">
          <TouchableOpacity
            onPress={handleSignOut}
            className="bg-surface-card dark:bg-[#1A1A1A] border border-surface-border dark:border-[#2A2A2A] rounded-xl px-4 py-3.5 flex-row items-center gap-3"
            activeOpacity={0.8}
          >
            <Feather name="log-out" size={16} color="#EF4444" />
            <Text className="text-red-500 dark:text-red-400 flex-1 font-medium">Sign Out</Text>
            <Feather name="chevron-right" size={16} color={chevronColor} />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}
