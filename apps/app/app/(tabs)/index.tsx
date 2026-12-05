import { useEffect, useState } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import { supabase } from '@/lib/supabase';
import { getNativeBannerAd, getNativeBannerAdSize } from '@/lib/ads-safe';
import { AD_UNIT_IDS } from '@/lib/ads';

const BannerAd = getNativeBannerAd();
const BannerAdSize = getNativeBannerAdSize();

interface Category {
  label: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  bg: string;
  iconColor: string;
}

const CATEGORIES: Category[] = [
  { label: 'Food',   icon: 'coffee',       bg: '#FFF3E0', iconColor: '#F57C00' },
  { label: 'Cafes',  icon: 'sun',          bg: '#FFF8E1', iconColor: '#F9A825' },
  { label: 'Hotels', icon: 'home',         bg: '#E8EAF6', iconColor: '#3949AB' },
  { label: 'Spa',    icon: 'heart',        bg: '#FCE4EC', iconColor: '#E91E63' },
  { label: 'Fun',    icon: 'zap',          bg: '#E8F5E9', iconColor: '#388E3C' },
  { label: 'Shops',  icon: 'shopping-bag', bg: '#EDE7F6', iconColor: '#6C55E8' },
  { label: 'Health', icon: 'activity',     bg: '#E0F2F1', iconColor: '#00897B' },
];

function CategoryCard({ cat, active, onPress }: { cat: Category; active: boolean; onPress: () => void }) {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const cardBg = isDark ? '#1E1E1E' : cat.bg;
  const borderColor = active ? cat.iconColor : (isDark ? '#2A2A2A' : '#E5E7EB');
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={{
        width: 80,
        alignItems: 'center',
        marginRight: 10,
      }}
    >
      <View style={{
        width: 72,
        height: 72,
        borderRadius: 20,
        backgroundColor: cardBg,
        borderWidth: active ? 2 : 1.5,
        borderColor,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 6,
      }}>
        <Feather name={cat.icon} size={28} color={active ? cat.iconColor : (isDark ? '#FFFFFF99' : cat.iconColor + 'CC')} strokeWidth={1.75} />
      </View>
      <Text style={{
        fontSize: 12,
        fontWeight: active ? '700' : '500',
        color: active ? cat.iconColor : (isDark ? 'rgba(255,255,255,0.6)' : '#6B7280'),
        textAlign: 'center',
      }}>{cat.label}</Text>
    </TouchableOpacity>
  );
}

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
          <Text className="text-white text-xs font-bold">Featured</Text>
        </View>
      )}
      <View className="flex-row items-center gap-3">
        <View className="w-12 h-12 rounded-xl bg-surface-raised dark:bg-[#222222] items-center justify-center">
          <Text className="text-[#111827] dark:text-white font-bold text-sm">{initials}</Text>
        </View>
        <View className="flex-1">
          <Text className="text-[#111827] dark:text-white font-semibold text-base">{biz.name}</Text>
        </View>
        <View className="bg-brand-500/20 rounded-lg px-2 py-1">
          <Text className="text-brand-600 dark:text-brand-300 text-xs font-bold">+10 pts</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function DiscoverPage() {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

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

  const filtered = businesses.filter(b => {
    const matchSearch = !search.trim() || b.name.toLowerCase().includes(search.toLowerCase());
    return matchSearch;
  });
  const featured = filtered.filter(b => b.featured);
  const all = filtered;

  const phColor     = isDark ? '#ffffff30' : '#9CA3AF';
  const iconColor   = isDark ? 'rgba(255,255,255,0.35)' : '#9CA3AF';

  return (
    <View className="flex-1 bg-surface dark:bg-[#111111]" style={{ paddingTop: insets.top }}>
      <View className="px-5 pt-4 pb-3">
        <Text className="text-[#6B7280] dark:text-white/50 text-sm">Find Your Next Spot</Text>
        <Text className="text-[#111827] dark:text-white text-2xl font-bold">Discover</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Search */}
        <View className="px-5 mb-4">
          <View className="bg-surface-raised dark:bg-[#222222] border border-surface-border dark:border-[#2A2A2A] rounded-xl flex-row items-center px-4 py-3 gap-3">
            <Feather name="search" size={16} color={iconColor} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Restaurants, cafes, hotels..."
              placeholderTextColor={phColor}
              className="flex-1 text-[#111827] dark:text-white text-base"
            />
          </View>
        </View>

        {/* Category Cards */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mb-5"
          contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 4 }}
        >
          {CATEGORIES.map((cat) => (
            <CategoryCard
              key={cat.label}
              cat={cat}
              active={activeCategory === cat.label}
              onPress={() => setActiveCategory(prev => prev === cat.label ? null : cat.label)}
            />
          ))}
        </ScrollView>

        {loading ? (
          <View className="py-16 items-center">
            <ActivityIndicator color="#6C55E8" />
          </View>
        ) : all.length === 0 ? (
          <View className="py-16 items-center px-6">
            <Text className="text-[#9CA3AF] dark:text-white/40 text-base text-center">
              {search ? 'No businesses found for that search.' : 'No businesses yet. Check back soon!'}
            </Text>
          </View>
        ) : (
          <View className="px-5 gap-3 pb-6">
            {featured.length > 0 && !search && (
              <>
                <Text className="text-[#111827] dark:text-white font-bold text-lg mb-1">Featured</Text>
                {featured.map(biz => <BusinessCard key={biz.id} biz={biz} />)}
              </>
            )}

            {/* Banner ad slot — natural break between Featured and All */}
            {!search && BannerAd && (
              <View className="items-center my-1">
                <BannerAd
                  unitId={AD_UNIT_IDS.banner}
                  size={BannerAdSize.BANNER}
                  requestOptions={{ requestNonPersonalizedAdsOnly: true }}
                />
              </View>
            )}

            {!search && (
              <Text className="text-[#111827] dark:text-white font-bold text-lg mb-1">All Businesses</Text>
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
