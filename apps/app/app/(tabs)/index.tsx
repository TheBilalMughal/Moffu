import { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TextInput, TouchableOpacity,
  ActivityIndicator, Platform, StyleSheet, Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import { supabase } from '@/lib/supabase';
import { getNativeBannerAd, getNativeBannerAdSize } from '@/lib/ads-safe';
import { AD_UNIT_IDS } from '@/lib/ads';

const BannerAd = getNativeBannerAd();
const BannerAdSize = getNativeBannerAdSize();

// ─── Category data ────────────────────────────────────────────────────────────

interface Category {
  label: string;
  image: string;
  bg: string;
  darkBg: string;
  accent: string;
}

const CATEGORIES: Category[] = [
  {
    label: 'Food',
    image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=120&q=80',
    bg: '#EDE9FE', darkBg: '#2D2040', accent: '#7C5CFA',
  },
  {
    label: 'Cafes',
    image: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=120&q=80',
    bg: '#FFF8E1', darkBg: '#2D2800', accent: '#F9A825',
  },
  {
    label: 'Hotels',
    image: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=120&q=80',
    bg: '#E8EAF6', darkBg: '#1E2140', accent: '#3949AB',
  },
  {
    label: 'Spa',
    image: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=120&q=80',
    bg: '#FCE4EC', darkBg: '#2D1020', accent: '#E91E63',
  },
  {
    label: 'Fun',
    image: 'https://images.unsplash.com/photo-1522869635100-9f4c5e86aa37?w=120&q=80',
    bg: '#E8F5E9', darkBg: '#0D2010', accent: '#43A047',
  },
  {
    label: 'Shops',
    image: 'https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?w=120&q=80',
    bg: '#FFF3E0', darkBg: '#2D1A00', accent: '#FB8C00',
  },
  {
    label: 'Health',
    image: 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=120&q=80',
    bg: '#E0F2F1', darkBg: '#012020', accent: '#00897B',
  },
];

// ─── Category Card (image-style pastel card) ──────────────────────────────────

function CategoryCard({
  cat, active, onPress,
}: { cat: Category; active: boolean; onPress: () => void }) {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const bg = isDark ? cat.darkBg : cat.bg;

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8} style={styles.catWrap}>
      <View style={[
        styles.catCard,
        { backgroundColor: bg },
        active && { borderWidth: 2, borderColor: cat.accent },
        !isDark && styles.catShadow,
      ]}>
        {/* Round image — top-left */}
        <Image source={{ uri: cat.image }} style={styles.catImage} />

        {/* Decorative shadow circle — bottom-right (like reference) */}
        <View style={[styles.catCircle, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.65)' }]} />

        {/* Name — bottom-left */}
        <Text style={[styles.catLabel, { color: isDark ? '#fff' : '#1F2937' }]}>
          {cat.label}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

// ─── Business interfaces ───────────────────────────────────────────────────────

interface Business {
  id: string;
  name: string;
  logo_url: string | null;
  featured: boolean;
  created_at?: string;
  category?: string | null;
}

// ─── Horizontal strip card (Trending / New / Deals) ──────────────────────────

type StripVariant = 'trending' | 'new' | 'deal';

const STRIP_BADGE: Record<StripVariant, { label: string; bg: string; text: string }> = {
  trending: { label: 'Trending', bg: '#FEF3C7', text: '#D97706' },
  new:      { label: 'New',      bg: '#D1FAE5', text: '#059669' },
  deal:     { label: 'Deal',     bg: '#EDE9FE', text: '#7C3AED' },
};

function StripCard({ biz, variant }: { biz: Business; variant: StripVariant }) {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const initials = biz.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const badge = STRIP_BADGE[variant];

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      style={[
        styles.stripCard,
        { backgroundColor: isDark ? '#1A1A1A' : '#FFFFFF' },
        !isDark && styles.stripShadow,
      ]}
    >
      {/* Logo area */}
      <View style={[styles.stripLogo, { backgroundColor: isDark ? '#252525' : '#F3F4F6' }]}>
        <Text style={[styles.stripInitials, { color: isDark ? '#fff' : '#374151' }]}>{initials}</Text>
      </View>
      {/* Info */}
      <Text style={[styles.stripName, { color: isDark ? '#fff' : '#111827' }]} numberOfLines={1}>
        {biz.name}
      </Text>
      {/* Badge */}
      <View style={[styles.stripBadge, { backgroundColor: isDark ? '#252525' : badge.bg }]}>
        <Text style={[styles.stripBadgeText, { color: badge.text }]}>{badge.label}</Text>
      </View>
    </TouchableOpacity>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────

function SectionHeader({ title, isDark }: { title: string; isDark: boolean }) {
  return (
    <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#111827' }]}>{title}</Text>
  );
}

// ─── Main list BusinessCard ───────────────────────────────────────────────────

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

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function DiscoverPage() {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [firstName, setFirstName] = useState<string>('');

  const greeting = (() => {
    const h = new Date().getHours();
    if (h >= 5  && h < 12) return 'gm,';
    if (h >= 12 && h < 17) return 'Hey,';
    if (h >= 17 && h < 21) return 'Evening,';
    return 'Night owl,';
  })();

  const vibe = (() => {
    const h = new Date().getHours();
    if (h >= 5  && h < 12) return "what's the move today?";
    if (h >= 12 && h < 17) return "where you pulling up?";
    if (h >= 17 && h < 21) return "where's the vibe at?";
    return "still out here, no cap.";
  })();

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      // Try auth metadata first (fastest, no extra query)
      const metaName = user.user_metadata?.full_name || user.user_metadata?.name || '';
      if (metaName) {
        setFirstName(metaName.split(' ')[0]);
        return;
      }
      // Fallback: consumer_users table
      supabase.from('consumer_users').select('full_name, display_name').eq('id', user.id).single()
        .then(({ data }) => {
          const name = data?.full_name || data?.display_name || '';
          if (name) setFirstName(name.split(' ')[0]);
        });
    });
  }, []);

  useEffect(() => {
    async function load() {
      setLoading(true);

      // Step 1: get org_ids approved for Moffu Business
      const { data: approvedRequests } = await supabase
        .from('business_join_requests')
        .select('org_id, category')
        .eq('status', 'approved');

      const approvedOrgIds = (approvedRequests ?? []).map((r: any) => r.org_id);
      const categoryByOrg = new Map<string, string | null>(
        (approvedRequests ?? []).map((r: any) => [r.org_id, r.category ?? null]),
      );

      if (approvedOrgIds.length === 0) {
        setBusinesses([]);
        setLoading(false);
        return;
      }

      // Step 2: fetch only approved Moffu Business orgs
      const [orgsRes, featuredRes] = await Promise.all([
        supabase.from('organizations').select('id, name, logo_url, created_at, category').in('id', approvedOrgIds).order('name').limit(200),
        supabase.from('featured_listings').select('business_id').eq('status', 'active'),
      ]);
      const featuredIds = new Set((featuredRes.data ?? []).map((f: any) => f.business_id));
      const orgs: Business[] = (orgsRes.data ?? []).map((o: any) => ({
        id: o.id, name: o.name, logo_url: o.logo_url,
        featured: featuredIds.has(o.id), created_at: o.created_at,
        // prefer category from org (set on approval), fall back to request's category
        category: o.category ?? categoryByOrg.get(o.id) ?? null,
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
    if (search.trim() && !b.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (activeCategory && b.category !== activeCategory) return false;
    return true;
  });
  const featured = filtered.filter(b => b.featured);
  const all = filtered;

  // Strip slices — deterministic from same data until real metrics exist
  const trending   = [...businesses].slice(0, 8);
  const newArrivals = [...businesses]
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
    .slice(0, 8);
  const deals = businesses.filter(b => b.featured).slice(0, 8);

  const bg        = isDark ? '#111111' : '#F8F9FA';

  const showStrips = !search && !loading && businesses.length > 0;

  return (
    <View style={[styles.root, { backgroundColor: bg, paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.headerGreeting, { color: isDark ? '#A78BFA' : '#7C5CFA' }]}>
          {greeting}{firstName ? ` ${firstName}` : ''}
        </Text>
        <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#111827' }]}>
          {vibe}
        </Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Search */}
        <View style={styles.searchWrap}>
          <View style={[
            styles.searchBar,
            { backgroundColor: isDark ? '#1E1A2E' : '#EDE9FE' },
            !isDark && styles.searchShadow,
          ]}>
            <Feather name="search" size={17} color={isDark ? '#A78BFA' : '#7C5CFA'} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Restaurants, cafes, hotels..."
              placeholderTextColor={isDark ? '#7C6FAA' : '#A78BFA'}
              style={[styles.searchInput, { color: isDark ? '#fff' : '#1F2937' }]}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Feather name="x" size={16} color={isDark ? '#A78BFA' : '#7C5CFA'} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Category Cards */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catScroll}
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
          <View style={styles.loadingWrap}>
            <ActivityIndicator color="#6C55E8" />
          </View>
        ) : (
          <>
            {/* ── Trending ── */}
            {showStrips && trending.length > 0 && (
              <View style={styles.section}>
                <SectionHeader title="Trending" isDark={isDark} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripScroll}>
                  {trending.map(biz => <StripCard key={biz.id} biz={biz} variant="trending" />)}
                </ScrollView>
              </View>
            )}

            {/* ── New Arrivals ── */}
            {showStrips && newArrivals.length > 0 && (
              <View style={styles.section}>
                <SectionHeader title="New Arrivals" isDark={isDark} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripScroll}>
                  {newArrivals.map(biz => <StripCard key={biz.id} biz={biz} variant="new" />)}
                </ScrollView>
              </View>
            )}

            {/* ── Deals & Offers ── */}
            {showStrips && deals.length > 0 && (
              <View style={styles.section}>
                <SectionHeader title="Deals & Offers" isDark={isDark} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripScroll}>
                  {deals.map(biz => <StripCard key={biz.id} biz={biz} variant="deal" />)}
                </ScrollView>
              </View>
            )}

            {/* ── Main list ── */}
            {all.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Text style={[styles.emptyText, { color: isDark ? 'rgba(255,255,255,0.4)' : '#9CA3AF' }]}>
                  {search ? 'No businesses found.' : 'No businesses yet. Check back soon!'}
                </Text>
              </View>
            ) : (
              <View style={styles.listWrap}>
                {featured.length > 0 && !search && (
                  <>
                    <SectionHeader title="Featured" isDark={isDark} />
                    {featured.map(biz => <BusinessCard key={biz.id} biz={biz} isDark={isDark} />)}
                  </>
                )}

                {!search && BannerAd && (
                  <View style={styles.adWrap}>
                    <BannerAd
                      unitId={AD_UNIT_IDS.banner}
                      size={BannerAdSize.BANNER}
                      requestOptions={{ requestNonPersonalizedAdsOnly: true }}
                    />
                  </View>
                )}

                {!search && (
                  <SectionHeader title="All Businesses" isDark={isDark} />
                )}
                {all.filter(b => search || !b.featured).map(biz => (
                  <BusinessCard key={biz.id} biz={biz} isDark={isDark} />
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },

  header: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  headerGreeting: { fontSize: 14, fontWeight: '600', marginBottom: 2 },
  headerTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },

  searchWrap: { paddingHorizontal: 20, marginBottom: 20 },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, paddingVertical: 14,
    borderRadius: 24, overflow: 'hidden',
  },
  searchShadow: {
    ...Platform.select({
      ios: { shadowColor: '#6C55E8', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.12, shadowRadius: 10 },
      android: { elevation: 4 },
    }),
  },
  searchInput: { flex: 1, fontSize: 15 },

  // Category scroll
  catScroll: { paddingHorizontal: 20, paddingBottom: 4, gap: 10 },
  catWrap: { alignItems: 'center' },
  catCard: {
    width: 126,
    height: 118,
    borderRadius: 24,
    padding: 14,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  catShadow: {
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.1, shadowRadius: 10 },
      android: { elevation: 4 },
    }),
  },
  catImage: { width: 42, height: 42, borderRadius: 21 },
  catCircle: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: 36,
    bottom: -20,
    right: -20,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6 },
      android: { elevation: 4 },
    }),
  },
  catLabel: { fontSize: 13, fontWeight: '600', marginTop: 6 },

  // Section
  section: { marginBottom: 4 },
  sectionTitle: { fontSize: 17, fontWeight: '700', paddingHorizontal: 20, marginBottom: 12, marginTop: 20 },

  // Strip cards
  stripScroll: { paddingHorizontal: 20, gap: 10, paddingBottom: 4 },
  stripCard: {
    width: 148,
    borderRadius: 18,
    padding: 14,
    gap: 8,
  },
  stripShadow: {
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 8 },
      android: { elevation: 3 },
    }),
  },
  stripLogo: {
    width: 44, height: 44, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  stripInitials: { fontSize: 15, fontWeight: '700' },
  stripName: { fontSize: 13, fontWeight: '600' },
  stripBadge: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  stripBadgeText: { fontSize: 11, fontWeight: '700' },

  // Main list
  listWrap: { paddingHorizontal: 20, gap: 10, marginTop: 8 },
  bizCard: {
    borderRadius: 16, borderWidth: 1, padding: 14,
  },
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

  loadingWrap: { paddingVertical: 60, alignItems: 'center' },
  emptyWrap: { paddingVertical: 60, alignItems: 'center', paddingHorizontal: 24 },
  emptyText: { fontSize: 15, textAlign: 'center' },
  adWrap: { alignItems: 'center', marginVertical: 4 },
});
