import { useEffect, useState } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useColorScheme } from 'nativewind';
import { supabase } from '@/lib/supabase';

const CATEGORIES = ['food', 'cafes', 'hotels', 'spa', 'fun', 'shops'];

interface Business {
  id: string;
  name: string;
  logo_url: string | null;
  featured: boolean;
}

function BusinessCard({ biz }: { biz: Business }) {
  const initials = biz.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <TouchableOpacity
      className="bg-surface-card dark:bg-[#1A1A1A] border border-surface-border dark:border-[#2A2A2A] rounded-2xl p-4"
      activeOpacity={0.8}
    >
      {biz.featured && (
        <View className="bg-brand-500 rounded-lg px-2.5 py-0.5 self-start mb-2">
          <Text className="text-white text-xs font-bold">featured</Text>
        </View>
      )}

      <View className="flex-row items-center gap-3 mb-2">
        <View className="w-12 h-12 rounded-xl bg-surface-raised dark:bg-[#222222] items-center justify-center">
          <Text className="text-[#111827] dark:text-white font-bold text-sm">{initials}</Text>
        </View>
        <View className="flex-1">
          <Text className="text-[#111827] dark:text-white font-semibold text-base">{biz.name}</Text>
        </View>
        <View className="bg-brand-500/20 rounded-lg px-2 py-1">
          <Text className="text-brand-500 dark:text-brand-300 text-xs font-bold">+10 pts</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function DiscoverPage() {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme !== 'light';
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const [orgsRes, featuredRes] = await Promise.all([
        supabase.from('organizations').select('id, name, logo_url').eq('status', 'active').order('name').limit(50),
        supabase.from('featured_listings').select('business_id').eq('status', 'active'),
      ]);
      const featuredIds = new Set((featuredRes.data ?? []).map((f: any) => f.business_id));
      const orgs: Business[] = (orgsRes.data ?? []).map((o: any) => ({
        id: o.id, name: o.name, logo_url: o.logo_url, featured: featuredIds.has(o.id),
      }));
      orgs.sort((a, b) => {
        if (a.featured && !b.featured) return -1;
        if (!a.featured && b.featured) return 1;
        return a.name.localeCompare(b.name);
      });
      setBusinesses(orgs);
      setLoading(false);
    }
    load();
  }, []);

  const filtered = search.trim()
    ? businesses.filter(b => b.name.toLowerCase().includes(search.toLowerCase()))
    : businesses;
  const featured = filtered.filter(b => b.featured);
  const all = filtered;

  const phColor = isDark ? '#ffffff30' : '#9CA3AF';
  const searchIconColor = isDark ? 'rgba(255,255,255,0.3)' : '#9CA3AF';

  return (
    <View className="flex-1 bg-surface dark:bg-[#111111]" style={{ paddingTop: insets.top }}>
      <View className="px-5 pt-4 pb-3">
        <Text className="text-[#6B7280] dark:text-white/50 text-sm">find your next spot</Text>
        <Text className="text-[#111827] dark:text-white text-2xl font-bold">discover</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Search */}
        <View className="px-5 mb-4">
          <View className="bg-surface-raised dark:bg-[#222222] border border-surface-border dark:border-[#2A2A2A] rounded-xl flex-row items-center px-4 py-3 gap-3">
            <Feather name="search" size={16} color={searchIconColor} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="restaurants, cafes, hotels..."
              placeholderTextColor={phColor}
              className="flex-1 text-[#111827] dark:text-white text-base"
            />
          </View>
        </View>

        {/* Categories */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-5" contentContainerClassName="px-5 gap-2">
          {CATEGORIES.map((cat) => (
            <TouchableOpacity key={cat} className="bg-surface-raised dark:bg-[#222222] border border-surface-border dark:border-[#2A2A2A] rounded-xl px-4 py-2">
              <Text className="text-[#374151] dark:text-white text-sm font-medium">{cat}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {loading ? (
          <View className="py-16 items-center">
            <ActivityIndicator color="#6C55E8" />
          </View>
        ) : all.length === 0 ? (
          <View className="py-16 items-center px-6">
            <Text className="text-[#9CA3AF] dark:text-white/40 text-base text-center">
              {search ? 'no businesses found for that search.' : 'no businesses yet. check back soon!'}
            </Text>
          </View>
        ) : (
          <View className="px-5 gap-3 pb-6">
            {featured.length > 0 && !search && (
              <>
                <View className="flex-row items-center justify-between mb-1">
                  <Text className="text-[#111827] dark:text-white font-bold text-lg">featured</Text>
                </View>
                {featured.map(biz => <BusinessCard key={biz.id} biz={biz} />)}
                <View className="h-px bg-surface-border dark:bg-[#2A2A2A] my-2" />
              </>
            )}
            {!search && (
              <Text className="text-[#111827] dark:text-white font-bold text-lg mb-1">all businesses</Text>
            )}
            {all.filter(b => search || !b.featured).map(biz => (
              <BusinessCard key={biz.id} biz={biz} />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
