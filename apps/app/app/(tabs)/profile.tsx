import {
  View, Text, TouchableOpacity, ScrollView, Alert,
  Image, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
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
  avatar_url: string | null;
};

const TIER_COLOR: Record<string, string> = {
  bronze:   '#CD7F32',
  silver:   '#A8A9AD',
  gold:     '#FFD700',
  platinum: '#E5E4E2',
};

const MENU_ITEMS = [
  { label: 'Edit Profile',          icon: 'edit-2'         as const },
  { label: 'Notification Settings', icon: 'bell'           as const },
  { label: 'Privacy Policy',        icon: 'lock'           as const },
  { label: 'Help & Support',        icon: 'message-circle' as const },
];

export default function ProfilePage() {
  const insets  = useSafeAreaInsets();
  const router  = useRouter();
  const { colorScheme } = useColorScheme();
  const isDark  = colorScheme !== 'light';
  const { toggle } = useThemeToggle();

  const [profile,       setProfile]       = useState<Profile | null>(null);
  const [avatarUri,     setAvatarUri]     = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const fg      = isDark ? '#FFFFFF' : '#111827';
  const fgMuted = isDark ? 'rgba(255,255,255,0.4)' : '#9CA3AF';
  const sep     = isDark ? 'rgba(255,255,255,0.07)' : '#F3F4F6';

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      supabase
        .from('consumer_users')
        .select('display_name, email, tier, total_points, referral_code, avatar_url')
        .eq('id', user.id)
        .single()
        .then(({ data }) => {
          if (data) {
            setProfile(data as Profile);
            if (data.avatar_url) setAvatarUri(data.avatar_url);
          }
        });
    });
  }, []);

  async function pickAvatar() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Allow photo access to change your avatar.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled) return;

    const uri  = result.assets[0].uri;
    const ext  = uri.split('.').pop() ?? 'jpg';
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    setUploadingAvatar(true);
    try {
      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      const bytes  = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
      const path   = `avatars/${user.id}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('avatars')
        .upload(path, bytes, { upsert: true, contentType: ext === 'jpg' ? 'image/jpeg' : `image/${ext}` });
      if (upErr) throw upErr;

      const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path);
      const publicUrl = urlData.publicUrl + `?t=${Date.now()}`;

      await supabase.from('consumer_users').update({ avatar_url: publicUrl }).eq('id', user.id);
      setAvatarUri(publicUrl);
    } catch (e: any) {
      Alert.alert('Upload Failed', e.message ?? 'Could not upload photo.');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSignOut() {
    Alert.alert('Sign Out?', 'You can always come back.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => { await signOut(); router.replace('/(auth)/login'); },
      },
    ]);
  }

  const displayName = profile?.display_name ?? null;
  const initials    = displayName
    ? displayName.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()
    : '?';
  const tierColor   = TIER_COLOR[profile?.tier ?? ''] ?? '#6C55E8';

  return (
    <View style={{ flex: 1, backgroundColor: isDark ? '#111111' : '#FFFFFF', paddingTop: insets.top }}>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 16, paddingBottom: 12 }}>
        <Text style={{ fontSize: 26, fontWeight: '700', color: fg }}>Profile</Text>
        <TouchableOpacity onPress={toggle} activeOpacity={0.7} style={{ padding: 4 }}>
          <Feather name={isDark ? 'sun' : 'moon'} size={20} color={fgMuted} />
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>

        {/* Avatar section */}
        <View style={{ alignItems: 'center', paddingTop: 20, paddingBottom: 24 }}>
          <TouchableOpacity onPress={pickAvatar} activeOpacity={0.85} style={{ position: 'relative' }}>
            <View style={{
              width: 96, height: 96, borderRadius: 48,
              backgroundColor: '#6C55E8',
              alignItems: 'center', justifyContent: 'center',
              overflow: 'hidden',
            }}>
              {uploadingAvatar ? (
                <ActivityIndicator color="#fff" />
              ) : avatarUri ? (
                <Image source={{ uri: avatarUri }} style={{ width: 96, height: 96 }} />
              ) : (
                <Text style={{ color: '#fff', fontSize: 32, fontWeight: '700' }}>{initials}</Text>
              )}
            </View>
            {/* Camera badge */}
            <View style={{
              position: 'absolute', bottom: 0, right: 0,
              width: 28, height: 28, borderRadius: 14,
              backgroundColor: '#6C55E8',
              alignItems: 'center', justifyContent: 'center',
              borderWidth: 2, borderColor: isDark ? '#111111' : '#FFFFFF',
            }}>
              <Feather name="camera" size={13} color="#fff" />
            </View>
          </TouchableOpacity>

          <Text style={{ marginTop: 14, fontSize: 20, fontWeight: '700', color: fg }}>{displayName ?? '...'}</Text>
          <Text style={{ marginTop: 2, fontSize: 13, color: fgMuted }}>{profile?.email ?? '...'}</Text>

          {/* Tier badge */}
          {profile?.tier && (
            <View style={{
              marginTop: 8, paddingHorizontal: 10, paddingVertical: 3,
              borderRadius: 8, backgroundColor: tierColor + '20',
            }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: tierColor, textTransform: 'uppercase', letterSpacing: 0.8 }}>
                {profile.tier}
              </Text>
            </View>
          )}
        </View>

        {/* Stats row — flat, no border */}
        <View style={{ flexDirection: 'row', paddingHorizontal: 24, marginBottom: 28, gap: 0 }}>
          {[
            { label: 'Points', value: String(profile?.total_points ?? 0) },
            { label: 'Tier',   value: profile?.tier ? profile.tier.charAt(0).toUpperCase() + profile.tier.slice(1) : '...' },
          ].map((stat, i) => (
            <View key={stat.label} style={{ flex: 1, alignItems: 'center', borderRightWidth: i === 0 ? 1 : 0, borderColor: sep }}>
              <Text style={{ fontSize: 22, fontWeight: '700', color: fg }}>{stat.value}</Text>
              <Text style={{ fontSize: 11, color: fgMuted, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.6 }}>{stat.label}</Text>
            </View>
          ))}
        </View>

        {/* Referral code — flat */}
        {profile?.referral_code && (
          <View style={{ paddingHorizontal: 24, marginBottom: 28 }}>
            <Text style={{ fontSize: 11, color: fgMuted, textTransform: 'uppercase', letterSpacing: 0.7, marginBottom: 6 }}>Referral Code</Text>
            <Text style={{ fontSize: 22, fontWeight: '700', color: '#6C55E8', letterSpacing: 3 }}>{profile.referral_code}</Text>
            <Text style={{ fontSize: 12, color: fgMuted, marginTop: 4 }}>Share and earn 25 pts per signup</Text>
          </View>
        )}

        {/* Divider */}
        <View style={{ height: 1, backgroundColor: sep, marginBottom: 8 }} />

        {/* Menu items — flat list */}
        <View style={{ paddingHorizontal: 24 }}>
          {MENU_ITEMS.map((item, i) => (
            <TouchableOpacity
              key={item.label}
              activeOpacity={0.6}
              style={{
                flexDirection: 'row', alignItems: 'center',
                paddingVertical: 16,
                borderBottomWidth: i < MENU_ITEMS.length - 1 ? 1 : 0,
                borderColor: sep,
                gap: 14,
              }}
            >
              <Feather name={item.icon} size={18} color={fgMuted} strokeWidth={1.75} />
              <Text style={{ flex: 1, fontSize: 15, color: fg }}>{item.label}</Text>
              <Feather name="chevron-right" size={16} color={fgMuted} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Divider */}
        <View style={{ height: 1, backgroundColor: sep, marginVertical: 8 }} />

        {/* Sign out — flat */}
        <View style={{ paddingHorizontal: 24 }}>
          <TouchableOpacity
            onPress={handleSignOut}
            activeOpacity={0.6}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 16, gap: 14 }}
          >
            <Feather name="log-out" size={18} color="#EF4444" />
            <Text style={{ flex: 1, fontSize: 15, color: '#EF4444', fontWeight: '500' }}>Sign Out</Text>
          </TouchableOpacity>
        </View>

      </ScrollView>
    </View>
  );
}
