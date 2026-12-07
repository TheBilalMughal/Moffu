import { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, ScrollView, FlatList, TextInput, TouchableOpacity, type ViewToken,
  ActivityIndicator, Platform, StyleSheet, Image, Dimensions, Animated,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import { supabase } from '@/lib/supabase';
import { trackFeaturedEvent } from '@/lib/featuredAnalytics';
import { getNativeBannerAd, getNativeBannerAdSize } from '@/lib/ads-safe';
import { AD_UNIT_IDS } from '@/lib/ads';
import { Business, BusinessCard, FeaturedBusinessCard, StripCard } from '@/components/BusinessCard';

const SCREEN_W = Dimensions.get('window').width;

const BannerAd = getNativeBannerAd();
const BannerAdSize = getNativeBannerAdSize();

const BANNER_SECTION_H = 160;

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
  {
    label: 'Travel',
    image: 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=120&q=80',
    bg: '#E3F2FD', darkBg: '#001A2D', accent: '#1976D2',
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

// ─── Section header ───────────────────────────────────────────────────────────

function SectionHeader({ title, isDark }: { title: string; isDark: boolean }) {
  return (
    <Text style={[styles.sectionTitle, { color: isDark ? '#fff' : '#111827' }]}>{title}</Text>
  );
}

// ─── Promo Banner Carousel ────────────────────────────────────────────────────

const BANNERS = [
  {
    id: '1',
    tag: 'Loyalty',
    title: 'Earn points\nat every visit',
    sub: 'Scan at checkout to collect rewards',
    bg: '#FEF3C7', darkBg: '#B45309',
    icon: '⭐',
  },
  {
    id: '2',
    tag: 'New',
    title: 'Fresh businesses\njoining weekly',
    sub: 'Discover new spots in your city',
    bg: '#DBEAFE', darkBg: '#1D4ED8',
    icon: '🏪',
  },
  {
    id: '3',
    tag: 'Business',
    title: 'Grow with\nMoffu Business',
    sub: 'Get listed and reach more customers',
    bg: '#D1FAE5', darkBg: '#047857',
    icon: '📈',
  },
];

function PromoBanner({ scrollX }: { scrollX: Animated.Value }) {
  const isDark = useColorScheme().colorScheme === 'dark';
  const ink = isDark ? '#fff' : '#111827';
  const subInk = isDark ? 'rgba(255,255,255,0.75)' : '#4B5563';
  const chip = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.7)';
  const scrollRef = useRef<any>(null);
  const [active, setActive] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(false);

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      if (!mountedRef.current) return;
      setActive(prev => {
        const next = (prev + 1) % BANNERS.length;
        scrollRef.current?.scrollTo({ x: next * SCREEN_W, animated: true });
        return next;
      });
    }, 3500);
  };

  const goTo = (idx: number) => {
    scrollRef.current?.scrollTo({ x: idx * SCREEN_W, animated: true });
    setActive(idx);
  };

  useEffect(() => {
    mountedRef.current = true;
    startTimer();
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const onScrollEnd = (e: any) => {
    if (!mountedRef.current) return;
    const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_W);
    setActive(idx);
    startTimer();
  };

  return (
    <View style={bannerStyles.wrap}>
      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled={false}
        snapToInterval={SCREEN_W}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          { useNativeDriver: false },
        )}
        contentContainerStyle={{ gap: 0 }}
        scrollEventThrottle={16}
      >
        {BANNERS.map((b, i) => (
          <TouchableOpacity
            key={b.id}
            activeOpacity={0.95}
            style={[bannerStyles.card, { width: SCREEN_W }]}
          >
            {/* Tag pill */}
            <View style={[bannerStyles.tag, { backgroundColor: chip }]}>
              <Text style={[bannerStyles.tagText, { color: ink }]}>{b.tag}</Text>
            </View>

            {/* Text */}
            <Text style={[bannerStyles.title, { color: ink }]}>{b.title}</Text>
            <Text style={[bannerStyles.sub, { color: subInk }]}>{b.sub}</Text>

            {/* Decorative circles */}
            <View style={[bannerStyles.circle1, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.45)' }]} />
            <View style={[bannerStyles.circle2, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.35)' }]} />

            {/* Icon */}
            <View style={[bannerStyles.iconWrap, { backgroundColor: chip }]}>
              <Text style={bannerStyles.iconText}>{b.icon}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </Animated.ScrollView>

      {/* Dot indicators */}
      <View style={bannerStyles.dots}>
        {BANNERS.map((_, i) => (
          <TouchableOpacity key={i} onPress={() => goTo(i)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <View style={[
              bannerStyles.dot,
              i === active ? bannerStyles.dotActive : bannerStyles.dotInactive,
              { backgroundColor: i === active ? ink : isDark ? 'rgba(255,255,255,0.4)' : 'rgba(17,24,39,0.2)' },
            ]} />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const bannerStyles = StyleSheet.create({
  wrap: { marginBottom: 4 },
  card: {
    height: 140,
    borderRadius: 0,
    padding: 20,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  tag: {
    position: 'absolute',
    top: 16,
    left: 20,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  tagText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  title: { fontSize: 20, fontWeight: '800', lineHeight: 26, marginBottom: 4 },
  sub: { fontSize: 13 },
  circle1: {
    position: 'absolute', width: 130, height: 130, borderRadius: 65,
    top: -30, right: 60,
  },
  circle2: {
    position: 'absolute', width: 90, height: 90, borderRadius: 45,
    top: 20, right: -20,
  },
  iconWrap: {
    position: 'absolute', width: 56, height: 56, borderRadius: 28,
    top: 42, right: 24,
    alignItems: 'center', justifyContent: 'center',
  },
  iconText: { fontSize: 26 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 4 },
  dot: { height: 6, borderRadius: 3 },
  dotActive: { width: 20 },
  dotInactive: { width: 6 },
});

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function DiscoverPage() {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const router = useRouter();

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [firstName, setFirstName] = useState<string>('');

  const bannerScrollX = useRef(new Animated.Value(0)).current;
  const topBgColor = bannerScrollX.interpolate({
    inputRange: BANNERS.map((_, i) => i * SCREEN_W),
    outputRange: BANNERS.map(b => (isDark ? b.darkBg : b.bg)),
    extrapolate: 'clamp',
  });

  // Header collapse follows the scroll position
  const scrollY = useRef(new Animated.Value(0)).current;
  const seenFeatured = useRef(new Set<string>());
  const featuredViewabilityConfig = useRef({ itemVisiblePercentThreshold: 50, minimumViewTime: 1000 }).current;
  const onFeaturedViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    for (const token of viewableItems) {
      const biz = token.item as Business | undefined;
      const placementId = biz?.featured_placement_id;
      if (token.isViewable && placementId && !seenFeatured.current.has(placementId)) {
        seenFeatured.current.add(placementId);
        void trackFeaturedEvent(placementId, 'impression');
      }
    }
  }).current;
  const [headerH, setHeaderH] = useState(0);
  const collapse = (from: number, to: number) => scrollY.interpolate({
    inputRange: [0, BANNER_SECTION_H],
    outputRange: [from, to],
    extrapolate: 'clamp',
  });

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

  const loadBusinesses = useCallback(async () => {
    setLoading(true);
    const [orgsRes, featuredRes] = await Promise.all([
      supabase
        .from('organizations')
        .select('id, name, logo_url, cover_url, created_at, category, gbp_name, gbp_address, avg_rating, review_count')
        .eq('is_moffu_business', true)
        .eq('status', 'active')
        .order('name')
        .limit(200),
      supabase.from('featured_listings')
        .select('id, business_id, cover_image_url, campaign_label, start_at, end_at')
        .eq('status', 'active'),
    ]);
    const now = Date.now();
    const featuredByBusiness = new Map<string, any>();
    for (const listing of featuredRes.data ?? []) {
      const start = listing.start_at ? new Date(listing.start_at).getTime() : 0;
      const end = listing.end_at ? new Date(listing.end_at).getTime() : Number.POSITIVE_INFINITY;
      if (start <= now && end > now && !featuredByBusiness.has(listing.business_id)) {
        featuredByBusiness.set(listing.business_id, listing);
      }
    }
    const orgs: Business[] = (orgsRes.data ?? []).map((o: any) => ({
      id: o.id, name: o.name, logo_url: o.logo_url, cover_url: o.cover_url ?? null,
      featured: featuredByBusiness.has(o.id), created_at: o.created_at,
      featured_cover_url: featuredByBusiness.get(o.id)?.cover_image_url ?? null,
      featured_label: featuredByBusiness.get(o.id)?.campaign_label ?? null,
      featured_placement_id: featuredByBusiness.get(o.id)?.id ?? null,
      category: o.category ?? null,
      gbp_name: o.gbp_name ?? null,
      gbp_address: o.gbp_address ?? null,
      avg_rating: o.avg_rating ?? null,
      review_count: o.review_count ?? 0,
    }));
    orgs.sort((a, b) => {
      if (a.featured && !b.featured) return -1;
      if (!a.featured && b.featured) return 1;
      return a.name.localeCompare(b.name);
    });
    setBusinesses(orgs);
    setLoading(false);
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadBusinesses();
    setRefreshing(false);
  }, [loadBusinesses]);

  useEffect(() => { loadBusinesses(); }, [loadBusinesses]);

  const filtered = businesses.filter(b =>
    !search.trim() || b.name.toLowerCase().includes(search.toLowerCase()),
  );
  const featured = filtered.filter(b => b.featured);
  const all = filtered;

  // Strip slices — deterministic from same data until real metrics exist
  const trending   = [...businesses].slice(0, 8);
  const newArrivals = [...businesses]
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
    .slice(0, 8);

  const bg        = isDark ? '#111111' : '#F8F9FA';

  const showStrips = !search && !loading && businesses.length > 0;
  const contentTop = search ? Math.max(headerH - BANNER_SECTION_H, 0) : headerH;

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: contentTop, paddingBottom: 100 }}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: false },
        )}
        scrollEventThrottle={16}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} progressViewOffset={contentTop} />}
      >
        {/* ── Category Cards — now part of the scrollable page ── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catScroll}
        >
          {CATEGORIES.map((cat) => (
            <CategoryCard
              key={cat.label}
              cat={cat}
              active={false}
              onPress={() => router.push(`/category/${encodeURIComponent(cat.label)}`)}
            />
          ))}
        </ScrollView>

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color="#6C55E8" />
          </View>
        ) : (
          <>
            {/* ── Featured ── */}
            {showStrips && featured.length > 0 && (
              <View style={styles.section}>
                <SectionHeader title="Featured" isDark={isDark} />
                <FlatList
                  horizontal
                  data={featured}
                  keyExtractor={biz => biz.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.stripScroll}
                  viewabilityConfig={featuredViewabilityConfig}
                  onViewableItemsChanged={onFeaturedViewableItemsChanged}
                  renderItem={({ item: biz }) => <FeaturedBusinessCard biz={biz} isDark={isDark} onPress={() => {
                    if (biz.featured_placement_id) void trackFeaturedEvent(biz.featured_placement_id, 'click');
                    router.push({ pathname: '/business/[id]', params: { id: biz.id, ...(biz.featured_placement_id ? { featuredPlacementId: biz.featured_placement_id } : {}) } });
                  }} />}
                />
              </View>
            )}

            {/* ── Trending ── */}
            {showStrips && trending.length > 0 && (
              <View style={styles.section}>
                <SectionHeader title="Trending" isDark={isDark} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripScroll}>
                  {trending.map(biz => <StripCard key={biz.id} biz={biz} variant="trending" isDark={isDark} onPress={() => router.push(`/business/${biz.id}`)} />)}
                </ScrollView>
              </View>
            )}

            {/* ── New Arrivals ── */}
            {showStrips && newArrivals.length > 0 && (
              <View style={styles.section}>
                <SectionHeader title="New Arrivals" isDark={isDark} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripScroll}>
                  {newArrivals.map(biz => <StripCard key={biz.id} biz={biz} variant="new" isDark={isDark} onPress={() => router.push(`/business/${biz.id}`)} />)}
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
                  <BusinessCard key={biz.id} biz={biz} isDark={isDark} onPress={() => router.push(`/business/${biz.id}`)} />
                ))}
              </View>
            )}
          </>
        )}
      </Animated.ScrollView>

      {/* ── ONE unified sticky top section: greeting + banner + search ── */}
      <Animated.View
        style={[styles.topSection, { paddingTop: insets.top, backgroundColor: topBgColor }]}
        onLayout={e => {
          const h = e.nativeEvent.layout.height;
          setHeaderH(prev => Math.max(prev, h));
        }}
      >
        {/* Greeting */}
        <Animated.View style={[styles.header, { paddingTop: collapse(4, 0), paddingBottom: collapse(8, 4) }]}>
          <Text style={[styles.headerGreeting, { color: isDark ? 'rgba(255,255,255,0.75)' : '#4B5563' }]}>
            {greeting}{firstName ? ` ${firstName}` : ''}
          </Text>
          <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#111827' }]}>
            {vibe}
          </Text>
        </Animated.View>

        {/* Search bar */}
        <View style={styles.searchWrap}>
          <View style={[
            styles.searchBar,
            { backgroundColor: isDark ? '#1E1A2E' : '#FFFFFF' },
            !isDark && styles.searchShadow,
          ]}>
            <Feather name="search" size={17} color={isDark ? '#9CA3AF' : '#6B7280'} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Restaurants, cafes, hotels..."
              placeholderTextColor={isDark ? '#9CA3AF' : '#6B7280'}
              style={[styles.searchInput, { color: isDark ? '#fff' : '#111827' }]}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Feather name="x" size={16} color={isDark ? '#9CA3AF' : '#6B7280'} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Banner slides up under the search bar as the page scrolls */}
        <Animated.View style={[styles.bannerClip, {
          height: search ? 0 : collapse(BANNER_SECTION_H, 0),
          opacity: collapse(1, 0),
        }]}>
          <PromoBanner scrollX={bannerScrollX} />
        </Animated.View>

        {/* Rounded top edge of the page below */}
        <View style={[styles.sheetEdge, { backgroundColor: bg }]} />
      </Animated.View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1 },

  topSection: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 },
  bannerClip: { overflow: 'hidden', justifyContent: 'flex-end' },
  sheetEdge: { height: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  header: { paddingHorizontal: 20 },
  headerGreeting: { fontSize: 14, fontWeight: '600', marginBottom: 2 },
  headerTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },

  searchWrap: { paddingHorizontal: 20, marginBottom: 12 },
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
  catScroll: { paddingHorizontal: 20, paddingTop: 2, paddingBottom: 4, gap: 10 },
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

  // Strip scroll container
  stripScroll: { paddingHorizontal: 20, gap: 10, paddingBottom: 4 },

  // Main list wrapper
  listWrap: { paddingHorizontal: 20, gap: 10, marginTop: 8 },

  loadingWrap: { paddingVertical: 60, alignItems: 'center' },
  emptyWrap: { paddingVertical: 60, alignItems: 'center', paddingHorizontal: 24 },
  emptyText: { fontSize: 15, textAlign: 'center' },
  adWrap: { alignItems: 'center', marginVertical: 4 },
});
