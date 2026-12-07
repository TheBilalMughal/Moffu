import { useCallback, useEffect, useState } from 'react';
import {
  AppState, View, Text, ScrollView, TouchableOpacity, Image,
  ActivityIndicator, Platform, StyleSheet,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import { supabase } from '@/lib/supabase';
import { trackFeaturedEvent } from '@/lib/featuredAnalytics';
import { getDisplayName, getInitials } from '@/components/BusinessCard';

interface BusinessDetail {
  id: string;
  name: string;
  logo_url: string | null;
  category: string | null;
  gbp_name: string | null;
  gbp_address: string | null;
  avg_rating: number | null;
  review_count: number | null;
  status: string;
  website?: string | null;
}

function StarRating({ rating, isDark }: { rating: number; isDark: boolean }) {
  const full = Math.floor(rating);
  const half = rating - full >= 0.5;
  const stars = Array.from({ length: 5 }, (_, i) => {
    if (i < full) return 'full';
    if (i === full && half) return 'half';
    return 'empty';
  });
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {stars.map((s, i) => (
        <Text key={i} style={{ fontSize: 16, color: s === 'empty' ? (isDark ? '#374151' : '#D1D5DB') : '#F59E0B' }}>
          {s === 'half' ? '½' : '★'}
        </Text>
      ))}
    </View>
  );
}

export default function BusinessDetailPage() {
  const { id, featuredPlacementId: featuredPlacementParam } = useLocalSearchParams<{ id: string; featuredPlacementId?: string | string[] }>();
  const featuredPlacementId = Array.isArray(featuredPlacementParam) ? featuredPlacementParam[0] : featuredPlacementParam;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';

  const [biz, setBiz] = useState<BusinessDetail | null>(null);
  const [loading, setLoading] = useState(true);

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
    const resume = () => {
      if (foregroundStartedAt === null) foregroundStartedAt = Date.now();
    };
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') resume(); else pause();
    });
    return () => {
      pause();
      subscription.remove();
      if (!sent && elapsedMs >= 1000) {
        sent = true;
        void trackFeaturedEvent(featuredPlacementId, 'detail_dwell', elapsedMs);
      }
    };
  }, [featuredPlacementId]));

  const bg = isDark ? '#111111' : '#F8F9FA';
  const card = isDark ? '#1A1A1A' : '#FFFFFF';
  const border = isDark ? '#2A2A2A' : '#E5E7EB';
  const textPrimary = isDark ? '#fff' : '#111827';
  const textSecondary = isDark ? '#9CA3AF' : '#6B7280';

  useEffect(() => {
    if (!id) return;
    supabase
      .from('organizations')
      .select('id, name, logo_url, category, gbp_name, gbp_address, avg_rating, review_count, status')
      .eq('id', id)
      .single()
      .then(({ data }) => {
        if (data) setBiz(data as BusinessDetail);
        setLoading(false);
      });
  }, [id]);

  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: bg, paddingTop: insets.top }]}>
        <View style={[styles.header, { borderBottomColor: border }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
            <Feather name="arrow-left" size={20} color={textPrimary} />
          </TouchableOpacity>
          <View style={styles.headerFlex} />
        </View>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color="#6C55E8" />
        </View>
      </View>
    );
  }

  if (!biz) {
    return (
      <View style={[styles.root, { backgroundColor: bg, paddingTop: insets.top }]}>
        <View style={[styles.header, { borderBottomColor: border }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
            <Feather name="arrow-left" size={20} color={textPrimary} />
          </TouchableOpacity>
          <View style={styles.headerFlex} />
        </View>
        <View style={styles.loadingWrap}>
          <Text style={{ color: textSecondary }}>Business not found.</Text>
        </View>
      </View>
    );
  }

  const displayName = getDisplayName({ ...biz, featured: false });
  const initials = getInitials(displayName);

  return (
    <View style={[styles.root, { backgroundColor: bg, paddingTop: insets.top }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <Feather name="arrow-left" size={20} color={textPrimary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: textPrimary }]} numberOfLines={1}>
          {displayName}
        </Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Hero card */}
        <View style={[styles.heroCard, { backgroundColor: card, borderColor: border }, !isDark && styles.cardShadow]}>
          {/* Logo */}
          <View style={[styles.logoWrap, { backgroundColor: isDark ? '#252525' : '#EDE9FE' }]}>
            {biz.logo_url ? (
              <Image source={{ uri: biz.logo_url }} style={styles.logoImg} />
            ) : (
              <Text style={[styles.logoInitials, { color: isDark ? '#A78BFA' : '#6C55E8' }]}>{initials}</Text>
            )}
          </View>

          {/* Name + category */}
          <Text style={[styles.bizName, { color: textPrimary }]}>{displayName}</Text>
          {biz.category ? (
            <View style={[styles.catBadge, { backgroundColor: isDark ? '#252525' : '#EDE9FE' }]}>
              <Text style={[styles.catBadgeText, { color: isDark ? '#A78BFA' : '#6C55E8' }]}>{biz.category}</Text>
            </View>
          ) : null}

          {/* Rating row */}
          {biz.avg_rating !== null && biz.avg_rating !== undefined ? (
            <View style={styles.ratingRow}>
              <StarRating rating={biz.avg_rating} isDark={isDark} />
              <Text style={[styles.ratingNum, { color: textPrimary }]}>{biz.avg_rating.toFixed(1)}</Text>
              {biz.review_count ? (
                <Text style={[styles.reviewCount, { color: textSecondary }]}>
                  ({biz.review_count} reviews)
                </Text>
              ) : null}
            </View>
          ) : null}

          {/* Address */}
          {biz.gbp_address ? (
            <View style={styles.addressRow}>
              <Feather name="map-pin" size={14} color={textSecondary} />
              <Text style={[styles.address, { color: textSecondary }]} numberOfLines={2}>
                {biz.gbp_address}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Loyalty points banner */}
        <View style={[styles.loyaltyCard, { backgroundColor: '#6C55E8' }]}>
          <View style={styles.loyaltyLeft}>
            <Text style={styles.loyaltyTitle}>Earn Loyalty Points</Text>
            <Text style={styles.loyaltySub}>Visit this business and scan to earn points</Text>
          </View>
          <View style={styles.loyaltyBadge}>
            <Text style={styles.loyaltyPts}>+10</Text>
            <Text style={styles.loyaltyPtsLabel}>pts</Text>
          </View>
        </View>

        {/* Info section */}
        <View style={[styles.infoCard, { backgroundColor: card, borderColor: border }, !isDark && styles.cardShadow]}>
          <Text style={[styles.infoTitle, { color: textPrimary }]}>About</Text>
          <View style={styles.infoRow}>
            <Feather name="tag" size={15} color={textSecondary} />
            <Text style={[styles.infoText, { color: textSecondary }]}>
              {biz.category ?? 'General'} business
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Feather name="check-circle" size={15} color="#10B981" />
            <Text style={[styles.infoText, { color: textSecondary }]}>
              Verified Moffu Business
            </Text>
          </View>
          {biz.avg_rating !== null && biz.avg_rating !== undefined ? (
            <View style={styles.infoRow}>
              <Feather name="star" size={15} color="#F59E0B" />
              <Text style={[styles.infoText, { color: textSecondary }]}>
                {biz.avg_rating.toFixed(1)} Google rating{biz.review_count ? ` from ${biz.review_count} reviews` : ''}
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerFlex: { flex: 1 },
  backBtn: { width: 36, alignItems: 'flex-start' },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', textAlign: 'center' },

  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  cardShadow: {
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 10 },
      android: { elevation: 3 },
    }),
  },

  heroCard: {
    margin: 20,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  logoWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 4,
  },
  logoImg: { width: 80, height: 80, borderRadius: 40 },
  logoInitials: { fontSize: 26, fontWeight: '800' },
  bizName: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  catBadge: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4 },
  catBadgeText: { fontSize: 13, fontWeight: '600' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ratingNum: { fontSize: 16, fontWeight: '700' },
  reviewCount: { fontSize: 13 },
  addressRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingHorizontal: 8 },
  address: { flex: 1, fontSize: 14, lineHeight: 20, textAlign: 'center' },

  loyaltyCard: {
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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

  infoCard: {
    marginHorizontal: 20,
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  infoTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  infoText: { fontSize: 14, flex: 1 },
});
