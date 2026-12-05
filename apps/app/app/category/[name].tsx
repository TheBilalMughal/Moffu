import { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  ActivityIndicator, Platform, StyleSheet,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import { supabase } from '@/lib/supabase';

interface Business {
  id: string;
  name: string;
  logo_url: string | null;
  featured: boolean;
  category: string | null;
}

function BusinessCard({ biz, isDark }: { biz: Business; isDark: boolean }) {
  const initials = biz.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      style={[
        styles.bizCard,
        {
          backgroundColor: isDark ? '#1A1A1A' : '#FFFFFF',
          borderColor: isDark ? '#2A2A2A' : '#E5E7EB',
        },
        !isDark && styles.bizShadow,
      ]}
    >
      {biz.featured && (
        <View style={styles.featuredBadge}>
          <Text style={styles.featuredText}>Featured</Text>
        </View>
      )}
      <View style={styles.bizRow}>
        <View style={[styles.bizAvatar, { backgroundColor: isDark ? '#252525' : '#F3F4F6' }]}>
          <Text style={[styles.bizInitials, { color: isDark ? '#fff' : '#374151' }]}>{initials}</Text>
        </View>
        <View style={styles.bizNameWrap}>
          <Text style={[styles.bizName, { color: isDark ? '#fff' : '#111827' }]}>{biz.name}</Text>
        </View>
        <View style={styles.ptsBadge}>
          <Text style={styles.ptsText}>+10 pts</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function CategoryPage() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const categoryName = decodeURIComponent(name ?? '');
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);

  const bg = isDark ? '#111111' : '#F8F9FA';

  useEffect(() => {
    async function load() {
      setLoading(true);
      const [orgsRes, featuredRes] = await Promise.all([
        supabase
          .from('organizations')
          .select('id, name, logo_url, category')
          .eq('is_moffu_business', true)
          .eq('status', 'active')
          .eq('category', categoryName)
          .order('name')
          .limit(200),
        supabase.from('featured_listings').select('business_id').eq('status', 'active'),
      ]);
      const featuredIds = new Set((featuredRes.data ?? []).map((f: any) => f.business_id));
      const orgs: Business[] = (orgsRes.data ?? []).map((o: any) => ({
        id: o.id, name: o.name, logo_url: o.logo_url,
        featured: featuredIds.has(o.id), category: o.category ?? null,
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
  }, [categoryName]);

  return (
    <View style={[styles.root, { backgroundColor: bg, paddingTop: insets.top }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: isDark ? '#1E1E1E' : '#E5E7EB' }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <Feather name="arrow-left" size={20} color={isDark ? '#fff' : '#111827'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#111827' }]}>
          {categoryName}
        </Text>
        <View style={styles.backBtn} />
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color="#6C55E8" />
        </View>
      ) : businesses.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Feather name="briefcase" size={40} color={isDark ? '#374151' : '#D1D5DB'} />
          <Text style={[styles.emptyTitle, { color: isDark ? '#9CA3AF' : '#6B7280' }]}>
            No businesses yet
          </Text>
          <Text style={[styles.emptyText, { color: isDark ? '#6B7280' : '#9CA3AF' }]}>
            No {categoryName} businesses have joined Moffu yet. Check back soon.
          </Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
        >
          <Text style={[styles.count, { color: isDark ? '#6B7280' : '#9CA3AF' }]}>
            {businesses.length} business{businesses.length !== 1 ? 'es' : ''}
          </Text>
          {businesses.map(biz => (
            <BusinessCard key={biz.id} biz={biz} isDark={isDark} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { width: 36, alignItems: 'flex-start' },
  headerTitle: { fontSize: 18, fontWeight: '700', flex: 1, textAlign: 'center' },

  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  emptyWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32, gap: 12 },
  emptyTitle: { fontSize: 17, fontWeight: '600', marginTop: 8 },
  emptyText: { fontSize: 14, textAlign: 'center', lineHeight: 20 },

  list: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 100, gap: 10 },
  count: { fontSize: 13, marginBottom: 4 },

  bizCard: { borderRadius: 16, borderWidth: 1, padding: 14 },
  bizShadow: {
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 6 },
      android: { elevation: 2 },
    }),
  },
  featuredBadge: {
    backgroundColor: '#6C55E8', borderRadius: 8, paddingHorizontal: 8,
    paddingVertical: 2, alignSelf: 'flex-start', marginBottom: 8,
  },
  featuredText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  bizRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bizAvatar: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  bizInitials: { fontSize: 15, fontWeight: '700' },
  bizNameWrap: { flex: 1 },
  bizName: { fontSize: 15, fontWeight: '600' },
  ptsBadge: { backgroundColor: 'rgba(108,85,232,0.12)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  ptsText: { color: '#6C55E8', fontSize: 12, fontWeight: '700' },
});
