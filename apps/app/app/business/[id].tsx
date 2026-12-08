import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, AppState, View, Text, ScrollView, TouchableOpacity, Image,
  ActivityIndicator, Platform, StyleSheet, Share, Linking, Animated,
} from 'react-native';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import { supabase } from '@/lib/supabase';
import { trackFeaturedEvent } from '@/lib/featuredAnalytics';
import { getDisplayName, getInitials } from '@/components/BusinessCard';

const COVER_H = 200;
const LOGO_SIZE = 76;
const LOGO_OVERLAP = 36;

interface BusinessDetail {
  id: string;
  name: string;
  logo_url: string | null;
  cover_url: string | null;
  category: string | null;
  gbp_name: string | null;
  gbp_address: string | null;
  phone: string | null;
  avg_rating: number | null;
  review_count: number | null;
  status: string;
  google_location_id: string | null;
  google_place_id?: string | null;
}

interface Review {
  id: string;
  reviewer_name: string;
  reviewer_photo_url: string | null;
  rating: number;
  body: string | null;
  published_at: string;
}

function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {Array.from({ length: 5 }, (_, i) => {
        const filled = i < Math.floor(rating);
        const half = !filled && i === Math.floor(rating) && rating % 1 >= 0.5;
        return (
          <Feather
            key={i}
            name="star"
            size={size}
            color={filled || half ? '#F59E0B' : '#D1D5DB'}
          />
        );
      })}
    </View>
  );
}

function ReviewerAvatar({ name, photoUrl, isDark }: { name: string; photoUrl: string | null; isDark: boolean }) {
  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  if (photoUrl) {
    return <Image source={{ uri: photoUrl }} style={styles.reviewerPhoto} />;
  }
  return (
    <View style={[styles.reviewerInitialsBg, { backgroundColor: isDark ? '#2D2D2D' : '#EDE9FE' }]}>
      <Text style={[styles.reviewerInitialsText, { color: isDark ? '#A78BFA' : '#6C55E8' }]}>{initials}</Text>
    </View>
  );
}

function formatDate(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diff = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 2592000) return `${Math.floor(diff / 86400)}d ago`;
  if (diff < 31536000) return `${Math.floor(diff / 2592000)}mo ago`;
  return `${Math.floor(diff / 31536000)}y ago`;
}

function formatReviewCount(n: number) {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return `${n}`;
}

export default function BusinessDetailPage() {
  const { id, featuredPlacementId: featuredPlacementParam } = useLocalSearchParams<{ id: string; featuredPlacementId?: string | string[] }>();
  const featuredPlacementId = Array.isArray(featuredPlacementParam) ? featuredPlacementParam[0] : featuredPlacementParam;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [biz, setBiz] = useState<BusinessDetail | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [savingToggle, setSavingToggle] = useState(false);
  const [expandedReviews, setExpandedReviews] = useState<Set<string>>(new Set());
  const heartScale = useRef(new Animated.Value(1)).current;
  const scrollY    = useRef(new Animated.Value(0)).current;
  const ICONS_H    = 64;
  const OVERLAP    = 24; // px the strip overlaps the cover
  // sticky strip fades in when scrollable strip would scroll above freeze line
  // Strip visual top = paddingTop + marginTop = (COVER_H-ICONS_H-OVERLAP) + (-OVERLAP)
  const FREEZE_Y   = COVER_H - ICONS_H - 2 * OVERLAP;
  const stickyOpacity = scrollY.interpolate({
    inputRange: [FREEZE_Y - 8, FREEZE_Y + 8],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const scrollStripOpacity = scrollY.interpolate({
    inputRange: [FREEZE_Y - 8, FREEZE_Y + 8],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  // ── theme ──────────────────────────────────────────────────────────────────
  const bg         = isDark ? '#111111' : '#F5F5F7';
  const card       = isDark ? '#1C1C1E' : '#FFFFFF';
  const border     = isDark ? '#2A2A2A' : '#E5E7EB';
  const ink        = isDark ? '#FFFFFF' : '#111827';
  const subInk     = isDark ? '#9CA3AF' : '#6B7280';
  const purpleLight = isDark ? '#2D2460' : '#EDE9FE';
  const purpleText  = isDark ? '#A78BFA' : '#6C55E8';

  // ── featured dwell tracking ────────────────────────────────────────────────
  useFocusEffect(useCallback(() => {
    if (!featuredPlacementId) return;
    let foregroundStartedAt: number | null = Date.now();
    let elapsedMs = 0;
    let sent = false;
    void trackFeaturedEvent(featuredPlacementId, 'detail_view');
    const pause = () => {
      if (foregroundStartedAt !== null) {
        elapsedMs += Date.now() - foregroundStartedAt;
        foregroundStartedAt = null;
      }
    };
    const resume = () => { if (foregroundStartedAt === null) foregroundStartedAt = Date.now(); };
    const sub = AppState.addEventListener('change', s => { if (s === 'active') resume(); else pause(); });
    return () => {
      pause();
      sub.remove();
      if (!sent && elapsedMs >= 1000) { sent = true; void trackFeaturedEvent(featuredPlacementId, 'detail_dwell', elapsedMs); }
    };
  }, [featuredPlacementId]));

  // ── data loading ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!id) return;

    async function load() {
      const [bizRes, userRes] = await Promise.all([
        supabase
          .from('organizations')
          .select('id, name, logo_url, cover_url, category, gbp_name, gbp_address, phone, avg_rating, review_count, status, google_location_id')
          .eq('id', id)
          .single(),
        supabase.auth.getUser(),
      ]);

      if (!bizRes.data) { setLoading(false); return; }
      const bizData = bizRes.data as BusinessDetail;
      const placeRes = bizData.google_location_id
        ? await supabase
            .from('google_locations')
            .select('dataforseo_place_id')
            .eq('id', bizData.google_location_id)
            .maybeSingle()
        : { data: null };
      setBiz({ ...bizData, google_place_id: placeRes.data?.dataforseo_place_id ?? null });

      // Load reviews and saved state in parallel
      const [revRes, savedRes] = await Promise.all([
        bizData.google_location_id
          ? supabase
              .from('reviews')
              .select('id, reviewer_name, reviewer_photo_url, rating, body, published_at')
              .eq('location_id', bizData.google_location_id)
              .order('published_at', { ascending: false })
              .limit(20)
          : Promise.resolve({ data: [] }),
        userRes.data?.user
          ? supabase
              .from('app_saved_businesses')
              .select('id')
              .eq('org_id', id)
              .eq('user_id', userRes.data.user.id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      if (revRes.data) setReviews(revRes.data as Review[]);
      setSaved(!!savedRes.data);
      setLoading(false);
    }

    void load();
  }, [id]);

  // ── save / unsave ──────────────────────────────────────────────────────────
  async function toggleSaved() {
    if (savingToggle || !biz) return;
    setSavingToggle(true);

    Animated.sequence([
      Animated.spring(heartScale, { toValue: 1.35, useNativeDriver: true, speed: 30 }),
      Animated.spring(heartScale, { toValue: 1, useNativeDriver: true, speed: 20 }),
    ]).start();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setSavingToggle(false); return; }

    if (saved) {
      await supabase.from('app_saved_businesses').delete().eq('org_id', biz.id).eq('user_id', user.id);
      setSaved(false);
    } else {
      await supabase.from('app_saved_businesses').insert({ org_id: biz.id, user_id: user.id });
      setSaved(true);
    }
    setSavingToggle(false);
  }

  // ── share ──────────────────────────────────────────────────────────────────
  async function handleShare() {
    if (!biz) return;
    const name = getDisplayName({ ...biz, featured: false });
    await Share.share({
      message: `Check out ${name} on Moffu!`,
      title: name,
    });
  }

  // ── directions ────────────────────────────────────────────────────────────
  async function openDirections() {
    if (!biz?.gbp_address) return;
    const query = encodeURIComponent(`${biz.gbp_name || biz.name}, ${biz.gbp_address}`);
    const placeId = biz.google_place_id
      ? `&query_place_id=${encodeURIComponent(biz.google_place_id)}`
      : '';
    await Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}${placeId}`);
  }

  async function openCall() {
    const phone = biz?.phone?.replace(/[^\d+*#]/g, '');
    if (!phone) {
      Alert.alert('Phone number unavailable', 'This business has not added a phone number yet.');
      return;
    }
    try {
      await Linking.openURL(`tel:${phone}`);
    } catch {
      Alert.alert('Could not start call', 'Please try again from your phone.');
    }
  }

  // ── loading / not found ───────────────────────────────────────────────────
  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: bg }]}>
        <View style={[styles.loadingCover, { height: COVER_H + insets.top, backgroundColor: purpleLight }]} />
        <View style={styles.loadingCenter}>
          <ActivityIndicator color="#6C55E8" size="large" />
        </View>
      </View>
    );
  }

  if (!biz) {
    return (
      <View style={[styles.root, { backgroundColor: bg }]}>
        <View style={[styles.headerBar, { paddingTop: insets.top + 12 }]} pointerEvents="box-none">
          <TouchableOpacity onPress={() => router.back()} style={[styles.floatBtn, { backgroundColor: card }]} activeOpacity={0.8}>
            <Feather name="arrow-left" size={18} color={ink} />
          </TouchableOpacity>
        </View>
        <View style={styles.loadingCenter}>
          <Text style={{ color: subInk, fontSize: 16 }}>Business not found.</Text>
        </View>
      </View>
    );
  }

  const displayName = getDisplayName({ ...biz, featured: false });
  const initials = getInitials(displayName);
  const hasLogo = !!biz.logo_url;

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <Stack.Screen options={{ gestureEnabled: true, headerShown: false }} />

      {/* ── Fixed cover banner (stays visible always) ───────────────────── */}
      <View style={[styles.coverFixed, { height: COVER_H + insets.top }]}>
        {biz.cover_url ? (
          <Image
            source={{ uri: biz.cover_url }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.coverGradient]} />
        )}
        <View style={[StyleSheet.absoluteFill, styles.coverOverlay]} />
      </View>

      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        style={[styles.scrollView, { top: insets.top + ICONS_H, backgroundColor: 'transparent' }]}
        contentContainerStyle={{ paddingTop: COVER_H - ICONS_H - OVERLAP, paddingBottom: 100 }}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true },
        )}
        scrollEventThrottle={16}
      >
        {/* ── Profile strip — sticky at top of scroll view (below icons) ── */}
        <Animated.View style={{ opacity: scrollStripOpacity }}>
        <View style={[styles.profileStrip, { backgroundColor: card, borderBottomColor: border }]}>
          {/* Logo + Name row */}
          <View style={styles.profileNameRow}>
            <View style={[styles.logo, styles.logoFallback, { backgroundColor: purpleLight }]}>
              {hasLogo ? (
                <Image source={{ uri: biz.logo_url! }} style={StyleSheet.absoluteFill} />
              ) : (
                <Text style={[styles.logoInitials, { color: purpleText }]}>{initials}</Text>
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              {/* Name + verified badge */}
              <View style={styles.nameVerifiedRow}>
                <Text style={[styles.bizName, { color: ink, flex: 1 }]} numberOfLines={1}>{displayName}</Text>
                <Feather name="check-circle" size={15} color="#059669" style={{ marginLeft: 6 }} />
              </View>
              {biz.avg_rating ? (
                <View style={styles.ratingRow}>
                  <Stars rating={biz.avg_rating} size={12} />
                  <Text style={[styles.ratingNum, { color: ink }]}>{biz.avg_rating.toFixed(1)}</Text>
                  {biz.review_count ? (
                    <Text style={[styles.ratingCount, { color: subInk }]}>
                      ({formatReviewCount(biz.review_count)}+)
                    </Text>
                  ) : null}
                </View>
              ) : null}
              {biz.category ? (
                <Text style={[styles.categoryFlat, { color: subInk }]} numberOfLines={1}>{biz.category}</Text>
              ) : null}
            </View>
          </View>

          {/* Address flat row */}
          {biz.gbp_address ? (
            <TouchableOpacity style={[styles.addressRow, { borderTopColor: border }]} onPress={openDirections} activeOpacity={0.7}>
              <Feather name="map-pin" size={13} color="#3B82F6" />
              <Text style={[styles.addressText, { color: subInk }]} numberOfLines={1}>{biz.gbp_address}</Text>
              <Feather name="chevron-right" size={13} color={subInk} />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={[styles.callBusinessButton, { borderTopColor: border }]} onPress={() => void openCall()} activeOpacity={0.75} accessibilityLabel="Call business">
            <Feather name="phone" size={16} color={purpleText} />
            <Text style={[styles.callBusinessText, { color: ink }]}>Call business</Text>
          </TouchableOpacity>
        </View>
        </Animated.View>

        {/* ── Loyalty points banner ────────────────────────────────────────── */}
        <View style={styles.loyaltyCard}>
          <View style={styles.loyaltyLeft}>
            <Text style={styles.loyaltyTitle}>Earn Loyalty Points</Text>
            <Text style={styles.loyaltySub}>Visit this business and scan to earn points</Text>
          </View>
          <View style={styles.loyaltyBadge}>
            <Text style={styles.loyaltyPts}>+10</Text>
            <Text style={styles.loyaltyPtsLabel}>pts</Text>
          </View>
        </View>

        {/* ── Reviews section separator ────────────────────────────────────── */}
        {reviews.length > 0 ? (
          <View style={[styles.sectionSeparator, { backgroundColor: isDark ? '#1A1A1A' : '#F0EFF6' }]}>
            <View style={[styles.sectionSeparatorBar, { backgroundColor: purpleText, opacity: 0.5 }]} />
            <Text style={[styles.sectionSeparatorText, { color: purpleText }]}>Reviews</Text>
            <View style={[styles.sectionSeparatorBar, { backgroundColor: purpleText, opacity: 0.5 }]} />
          </View>
        ) : null}

        {/* ── Reviews ─────────────────────────────────────────────────────── */}
        {reviews.length > 0 ? (
          <View style={[styles.card, { backgroundColor: card, borderColor: border }, !isDark && styles.shadow]}>
            <View style={styles.reviewsHeader}>
              <Text style={[styles.sectionTitle, { color: ink }]}>Reviews</Text>
              {biz.review_count ? (
                <View style={[styles.reviewCountBadge, { backgroundColor: purpleLight }]}>
                  <Text style={[styles.reviewCountBadgeText, { color: purpleText }]}>
                    {formatReviewCount(biz.review_count)}+
                  </Text>
                </View>
              ) : null}
            </View>

            {reviews.map((r, idx) => {
              const expanded = expandedReviews.has(r.id);
              const longBody = (r.body?.length ?? 0) > 160;
              return (
                <View key={r.id}>
                  {idx > 0 ? <View style={[styles.divider, { backgroundColor: border, marginVertical: 16 }]} /> : null}
                  <View style={styles.reviewRow}>
                    <ReviewerAvatar name={r.reviewer_name} photoUrl={r.reviewer_photo_url} isDark={isDark} />
                    <View style={{ flex: 1, gap: 4 }}>
                      <View style={styles.reviewMeta}>
                        <Text style={[styles.reviewerName, { color: ink }]} numberOfLines={1}>
                          {r.reviewer_name}
                        </Text>
                        <Text style={[styles.reviewDate, { color: subInk }]}>{formatDate(r.published_at)}</Text>
                      </View>
                      <Stars rating={r.rating} size={12} />
                      {r.body ? (
                        <>
                          <Text
                            style={[styles.reviewBody, { color: subInk }]}
                            numberOfLines={expanded ? undefined : 4}
                          >
                            {r.body}
                          </Text>
                          {longBody ? (
                            <TouchableOpacity
                              onPress={() => {
                                setExpandedReviews(prev => {
                                  const next = new Set(prev);
                                  expanded ? next.delete(r.id) : next.add(r.id);
                                  return next;
                                });
                              }}
                              activeOpacity={0.7}
                            >
                              <Text style={{ color: purpleText, fontSize: 13, fontWeight: '600', marginTop: 2 }}>
                                {expanded ? 'Show less' : 'Read more'}
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                        </>
                      ) : null}
                      {r.rating >= 1 && r.rating < 3 ? (
                        <View style={[styles.ratingChip, { backgroundColor: '#FEE2E2' }]}>
                          <Text style={{ color: '#DC2626', fontSize: 11, fontWeight: '600' }}>
                            {r.rating === 1 ? '1 star' : '2 stars'}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
      </Animated.ScrollView>

      {/* ── Sticky profile strip (fades in when scrollable one leaves view) */}
      <Animated.View
        style={[
          styles.profileStrip,
          styles.stickyStrip,
          { opacity: stickyOpacity, backgroundColor: card, borderBottomColor: border, top: insets.top + ICONS_H },
        ]}
        pointerEvents="box-none"
      >
        <View style={styles.profileNameRow}>
          <View style={[styles.logo, styles.logoFallback, { backgroundColor: purpleLight }]}>
            {hasLogo ? (
              <Image source={{ uri: biz.logo_url! }} style={StyleSheet.absoluteFill} />
            ) : (
              <Text style={[styles.logoInitials, { color: purpleText }]}>{initials}</Text>
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.nameVerifiedRow}>
              <Text style={[styles.bizName, { color: ink, flex: 1 }]} numberOfLines={1}>{displayName}</Text>
              <Feather name="check-circle" size={15} color="#059669" style={{ marginLeft: 6 }} />
            </View>
            {biz.avg_rating ? (
              <View style={styles.ratingRow}>
                <Stars rating={biz.avg_rating} size={12} />
                <Text style={[styles.ratingNum, { color: ink }]}>{biz.avg_rating.toFixed(1)}</Text>
                {biz.review_count ? (
                  <Text style={[styles.ratingCount, { color: subInk }]}>
                    ({formatReviewCount(biz.review_count)}+)
                  </Text>
                ) : null}
              </View>
            ) : null}
            {biz.category ? (
              <Text style={[styles.categoryFlat, { color: subInk }]} numberOfLines={1}>{biz.category}</Text>
            ) : null}
          </View>
        </View>
        {biz.gbp_address ? (
          <TouchableOpacity style={[styles.addressRow, { borderTopColor: border }]} onPress={openDirections} activeOpacity={0.7}>
            <Feather name="map-pin" size={13} color="#3B82F6" />
            <Text style={[styles.addressText, { color: subInk }]} numberOfLines={1}>{biz.gbp_address}</Text>
            <Feather name="chevron-right" size={13} color={subInk} />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={[styles.callBusinessButton, { borderTopColor: border }]} onPress={() => void openCall()} activeOpacity={0.75} accessibilityLabel="Call business">
          <Feather name="phone" size={16} color={purpleText} />
          <Text style={[styles.callBusinessText, { color: ink }]}>Call business</Text>
        </TouchableOpacity>
      </Animated.View>

      {/* ── Header buttons bar (always on top) ───────────────────────────── */}
      <View style={[styles.headerBar, { paddingTop: insets.top + 12 }]} pointerEvents="box-none">
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.floatBtn}
          activeOpacity={0.8}
        >
          <Feather name="arrow-left" size={18} color="#fff" />
        </TouchableOpacity>

        <View style={styles.floatGroup}>
          <TouchableOpacity onPress={() => void openCall()} style={styles.floatBtn} activeOpacity={0.8} accessibilityLabel="Call business">
            <Feather name="phone" size={18} color="#fff" />
          </TouchableOpacity>
          <Animated.View style={{ transform: [{ scale: heartScale }] }}>
            <TouchableOpacity
              onPress={toggleSaved}
              style={styles.floatBtn}
              activeOpacity={0.8}
              disabled={savingToggle}
            >
              <Feather
                name="heart"
                size={18}
                color={saved ? '#EF4444' : '#fff'}
                style={saved ? { opacity: 1 } : { opacity: 0.9 }}
              />
            </TouchableOpacity>
          </Animated.View>
          <TouchableOpacity
            onPress={handleShare}
            style={styles.floatBtn}
            activeOpacity={0.8}
          >
            <Feather name="share-2" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  coverFixed: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 0 },
  scrollView: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  stickyStrip: { position: 'absolute', left: 0, right: 0, zIndex: 10, marginTop: 0 },

  coverGradient: {
    backgroundColor: '#6C55E8',
  },
  coverOverlay: {
    backgroundColor: 'rgba(0,0,0,0.25)',
  },

  profileStrip: {
    marginTop: -24,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 22,
    paddingBottom: 18,
  },
  profileNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: LOGO_SIZE / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  logoFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoInitials: { fontSize: 22, fontWeight: '800' },
  bizName: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  ratingNum: { fontSize: 13, fontWeight: '700' },
  ratingCount: { fontSize: 12 },
  categoryFlat: { fontSize: 12, marginTop: 2 },
  nameVerifiedRow: { flexDirection: 'row', alignItems: 'center' },
  addressRow: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: 10, paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  callBusinessButton: {
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 2,
  },
  callBusinessText: { fontSize: 13, fontWeight: '600' },
  addressText: { flex: 1, fontSize: 12 },

  card: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
  shadow: {
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 10 },
      android: { elevation: 3 },
    }),
  },

  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: -16 },

  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  infoIconWrap: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  infoLabel: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  infoSub: { fontSize: 12, marginTop: 1 },

  loyaltyCard: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#6C55E8',
  },
  loyaltyLeft: { flex: 1, gap: 4 },
  loyaltyTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  loyaltySub: { color: 'rgba(255,255,255,0.75)', fontSize: 13 },
  loyaltyBadge: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  loyaltyPts: { color: '#fff', fontSize: 18, fontWeight: '800' },
  loyaltyPtsLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 11 },

  reviewsHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  sectionTitle: { fontSize: 18, fontWeight: '800' },
  reviewCountBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3 },
  reviewCountBadgeText: { fontSize: 12, fontWeight: '700' },

  reviewRow: { flexDirection: 'row', gap: 12 },
  reviewerPhoto: { width: 40, height: 40, borderRadius: 20 },
  reviewerInitialsBg: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  reviewerInitialsText: { fontSize: 14, fontWeight: '700' },
  reviewMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reviewerName: { fontSize: 14, fontWeight: '700', flex: 1 },
  reviewDate: { fontSize: 12 },
  reviewBody: { fontSize: 14, lineHeight: 21, marginTop: 2 },
  ratingChip: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start', marginTop: 4 },

  headerBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 50,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  floatBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.38)',
  },
  floatGroup: {
    flexDirection: 'row',
    gap: 8,
  },

  loadingCover: { width: '100%' },
  loadingCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 60 },

  sectionSeparator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 4,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  sectionSeparatorBar: { flex: 1, height: 1 },
  sectionSeparatorText: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },
});
