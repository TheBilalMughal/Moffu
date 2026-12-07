/**
 * Shared business card components used across Discover, Category and any
 * future screen that shows Moffu Business listings.
 *
 * Always shows GBP name (gbp_name) over the internal org name so the
 * display is consistent with what the owner registered on Google.
 */

import {
  View, Text, TouchableOpacity, Image, Platform, StyleSheet,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';

// ─── Shared Business interface ────────────────────────────────────────────────

export interface Business {
  id: string;
  name: string;
  logo_url: string | null;
  cover_url?: string | null;
  featured: boolean;
  created_at?: string;
  category?: string | null;
  gbp_name?: string | null;
  gbp_address?: string | null;
  avg_rating?: number | null;
  review_count?: number | null;
  featured_placement_id?: string | null;
}

// ─── Helper: GBP-first display name ──────────────────────────────────────────

export function getDisplayName(biz: Business): string {
  return biz.gbp_name ?? biz.name;
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map(w => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function formatReviewCount(count: number): string {
  return count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count);
}

function RatingStars({ rating, size }: { rating: number; size: number }) {
  return (
    <View style={styles.ratingStars}>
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

function BusinessRating({ biz, isDark, compact = false }: {
  biz: Business;
  isDark: boolean;
  compact?: boolean;
}) {
  if (!biz.avg_rating) return null;

  return (
    <View style={styles.ratingRow}>
      <RatingStars rating={biz.avg_rating} size={compact ? 9 : 11} />
      <Text numberOfLines={1} style={[styles.ratingNumber, compact && styles.compactRatingNumber, { color: isDark ? '#FFFFFF' : '#111827' }]}>
        {biz.avg_rating.toFixed(1)}
      </Text>
      {biz.review_count ? (
        <Text numberOfLines={1} style={[styles.ratingCount, compact && styles.compactRatingCount, { color: isDark ? '#A1A1AA' : '#6B7280' }]}>
          ({formatReviewCount(biz.review_count)}+)
        </Text>
      ) : null}
    </View>
  );
}

// ─── Full list card (Discover "All Businesses", Category page) ────────────────

export function BusinessCard({
  biz,
  isDark,
  onPress,
}: {
  biz: Business;
  isDark: boolean;
  onPress: () => void;
}) {
  const displayName = getDisplayName(biz);
  const initials = getInitials(displayName);
  const rating = biz.avg_rating ?? null;

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      style={[
        styles.bizCard,
        {
          backgroundColor: isDark ? '#1A1A1A' : '#FFFFFF',
          borderColor: isDark ? '#2A2A2A' : '#E5E7EB',
        },
        !isDark && styles.bizShadow,
      ]}
    >
      {/* Cover banner */}
      <View style={styles.bizCoverWrap}>
        {biz.cover_url ? (
          <Image source={{ uri: biz.cover_url }} style={styles.bizCoverImg} resizeMode="cover" />
        ) : (
          <View style={[styles.bizCoverFallback, { backgroundColor: isDark ? '#30264D' : '#EDE9FE' }]} />
        )}
        {biz.featured && (
          <View style={styles.featuredBadge}>
            <Text style={styles.featuredText}>Featured</Text>
          </View>
        )}
      </View>

      {/* Info row — original layout */}
      <View style={styles.bizRow}>
        <View style={[styles.bizAvatar, { backgroundColor: isDark ? '#252525' : '#EDE9FE' }]}>
          {biz.logo_url ? (
            <Image source={{ uri: biz.logo_url }} style={styles.bizLogoImg} />
          ) : (
            <Text style={[styles.bizInitials, { color: isDark ? '#A78BFA' : '#6C55E8' }]}>
              {initials}
            </Text>
          )}
        </View>

        <View style={styles.bizNameWrap}>
          <View>
            <Text style={[styles.bizName, { color: isDark ? '#fff' : '#111827' }]} numberOfLines={1}>
              {displayName}
            </Text>
            {biz.gbp_address ? (
              <Text style={[styles.bizAddr, { color: isDark ? '#6B7280' : '#9CA3AF' }]} numberOfLines={1}>
                {biz.gbp_address}
              </Text>
            ) : null}
          </View>
          <BusinessRating biz={biz} isDark={isDark} />
        </View>

        {rating === null && (
          <View style={styles.ptsBadge}>
            <Text style={styles.ptsText}>+10 pts</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

// ─── Horizontal strip card (Trending / New Arrivals / Deals) ─────────────────

type StripVariant = 'trending' | 'new' | 'deal';

export function FeaturedBusinessCard({ biz, isDark, onPress }: {
  biz: Business;
  isDark: boolean;
  onPress: () => void;
}) {
  const name = getDisplayName(biz);
  const image = biz.cover_url || biz.logo_url;
  return (
    <TouchableOpacity activeOpacity={0.86} onPress={onPress} style={[styles.featuredCard, { backgroundColor: isDark ? '#1A1A1A' : '#fff' }]}>
      <View style={styles.featuredImageWrap}>
        {image ? (
          <Image source={{ uri: image }} style={styles.featuredImage} />
        ) : (
          <View style={[styles.featuredImageFallback, { backgroundColor: isDark ? '#30264D' : '#EDE9FE' }]} />
        )}
        <View style={styles.featuredLabel}><Text style={styles.featuredLabelText}>Featured</Text></View>
      </View>
      <View style={styles.featuredInfo}>
        <View style={[styles.featuredAvatar, { backgroundColor: isDark ? '#252525' : '#EDE9FE' }]}>
          {biz.logo_url ? (
            <Image source={{ uri: biz.logo_url }} style={styles.featuredAvatarImg} />
          ) : (
            <Text style={[styles.featuredInitials, { color: isDark ? '#A78BFA' : '#6C55E8' }]}>{getInitials(name)}</Text>
          )}
        </View>
        <View style={styles.featuredTextWrap}>
          <Text numberOfLines={1} style={[styles.featuredName, { color: isDark ? '#fff' : '#111827' }]}>{name}</Text>
          <Text numberOfLines={1} style={[styles.featuredMeta, { color: isDark ? '#A1A1AA' : '#6B7280' }]}>
            {[biz.category, biz.gbp_address].filter(Boolean).join(' · ') || 'Discover this business'}
          </Text>
          <BusinessRating biz={biz} isDark={isDark} compact />
        </View>
      </View>
    </TouchableOpacity>
  );
}

const STRIP_BADGE: Record<StripVariant, { label: string; bg: string; text: string }> = {
  trending: { label: 'Trending', bg: '#FEF3C7', text: '#D97706' },
  new:      { label: 'New',      bg: '#D1FAE5', text: '#059669' },
  deal:     { label: 'Deal',     bg: '#EDE9FE', text: '#7C3AED' },
};

export function StripCard({
  biz,
  variant,
  isDark,
  onPress,
}: {
  biz: Business;
  variant: StripVariant;
  isDark: boolean;
  onPress: () => void;
}) {
  const displayName = getDisplayName(biz);
  const initials = getInitials(displayName);

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      style={[
        styles.stripCard,
        { backgroundColor: isDark ? '#1A1A1A' : '#FFFFFF' },
        !isDark && styles.stripShadow,
      ]}
    >
      {/* Cover banner */}
      <View style={styles.stripCoverWrap}>
        {biz.cover_url ? (
          <Image source={{ uri: biz.cover_url }} style={styles.stripCoverImg} resizeMode="cover" />
        ) : (
          <View style={[styles.stripCoverFallback, { backgroundColor: isDark ? '#30264D' : '#EDE9FE' }]} />
        )}
      </View>

      {/* Info row — same pattern as BusinessCard */}
      <View style={styles.stripRow}>
        <View style={[styles.stripAvatar, { backgroundColor: isDark ? '#252525' : '#EDE9FE' }]}>
          {biz.logo_url ? (
            <Image source={{ uri: biz.logo_url }} style={styles.stripLogoImg} />
          ) : (
            <Text style={[styles.stripInitials, { color: isDark ? '#A78BFA' : '#6C55E8' }]}>
              {initials}
            </Text>
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0, justifyContent: 'space-between', minHeight: 40 }}>
          <Text style={[styles.stripName, { color: isDark ? '#fff' : '#111827' }]} numberOfLines={2}>
            {displayName}
          </Text>
          <BusinessRating biz={biz} isDark={isDark} compact />
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  featuredCard: { width: 270, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#E5E7EB' },
  featuredImageWrap: { height: 148, position: 'relative', backgroundColor: '#EDE9FE' },
  featuredImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  featuredImageFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  featuredInitials: { fontSize: 32, fontWeight: '700' },
  featuredLabel: {
    position: 'absolute', top: 10, left: 10,
    backgroundColor: '#FFFFFF', borderColor: '#DDD6F2', borderWidth: 1,
    borderRadius: 5, paddingHorizontal: 9, paddingVertical: 5,
    ...Platform.select({
      ios: { shadowColor: '#21154A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.16, shadowRadius: 3 },
      android: { elevation: 3 },
    }),
  },
  featuredLabelText: { color: '#51408F', fontSize: 10, fontWeight: '700', letterSpacing: 0.35 },
  featuredInfo: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 11, gap: 10 },
  featuredAvatar: {
    width: 42, height: 42, borderRadius: 21,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0,
  },
  featuredAvatarImg: { width: 42, height: 42, borderRadius: 21 },
  featuredTextWrap: { flex: 1, minWidth: 0 },
  featuredName: { fontSize: 14, fontWeight: '700' },
  featuredMeta: { fontSize: 11, marginTop: 2 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3, flexWrap: 'nowrap' },
  ratingStars: { flexDirection: 'row', alignItems: 'center', gap: 1, flexShrink: 0 },
  ratingNumber: { fontSize: 12, fontWeight: '700', flexShrink: 0 },
  compactRatingNumber: { fontSize: 10 },
  ratingCount: { fontSize: 11, flexShrink: 1 },
  compactRatingCount: { fontSize: 9 },
  // Full list card
  bizCard: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  bizShadow: {
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 6 },
      android: { elevation: 2 },
    }),
  },
  bizCoverWrap: { height: 120, width: '100%', position: 'relative' },
  bizCoverImg: { width: '100%', height: '100%' },
  bizCoverFallback: { flex: 1 },
  featuredBadge: {
    position: 'absolute', top: 10, left: 10,
    backgroundColor: '#6C55E8', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
  },
  featuredText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  bizRow: { flexDirection: 'row', alignItems: 'stretch', gap: 12, padding: 14 },
  bizAvatar: {
    width: 46, height: 46, borderRadius: 23,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  bizLogoImg: { width: 46, height: 46, borderRadius: 23 },
  bizInitials: { fontSize: 15, fontWeight: '700' },
  bizNameWrap: { flex: 1, minWidth: 0, justifyContent: 'space-between', minHeight: 46 },
  bizName: { fontSize: 15, fontWeight: '600' },
  bizAddr: { fontSize: 12, marginTop: 2 },
  ptsBadge: {
    backgroundColor: 'rgba(108,85,232,0.12)', borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 4,
  },
  ptsText: { color: '#6C55E8', fontSize: 12, fontWeight: '700' },

  // Strip card
  stripCard: { width: 148, borderRadius: 18, overflow: 'hidden' },
  stripShadow: {
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 8 },
      android: { elevation: 3 },
    }),
  },
  stripCoverWrap: { height: 96, width: '100%', position: 'relative', overflow: 'hidden' },
  stripCoverImg: { width: '100%', height: '100%' },
  stripCoverFallback: { flex: 1 },
  stripBadgeOverlay: {
    position: 'absolute', top: 8, left: 8,
    borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3,
  },
  stripBadgeText: { fontSize: 11, fontWeight: '700' },
  stripRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 },
  stripAvatar: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    flexShrink: 0,
  },
  stripLogoImg: { width: 36, height: 36, borderRadius: 18 },
  stripInitials: { fontSize: 13, fontWeight: '700' },
  stripName: { fontSize: 12, fontWeight: '600' },
});
