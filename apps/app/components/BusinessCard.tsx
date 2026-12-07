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
  featured_cover_url?: string | null;
  featured_label?: string | null;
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
      {/* Cover banner — uses cover_url only; gradient fallback if not set */}
      <View style={styles.bizCoverWrap}>
        {biz.cover_url ? (
          <Image source={{ uri: biz.cover_url }} style={styles.bizCoverImg} resizeMode="cover" />
        ) : (
          <View style={[styles.bizCoverFallback, { backgroundColor: isDark ? '#30264D' : '#EDE9FE' }]}>
            <Text style={[styles.bizCoverInitials, { color: isDark ? '#A78BFA' : '#6C55E8' }]}>{initials}</Text>
          </View>
        )}
        {biz.featured && (
          <View style={styles.featuredBadge}>
            <Text style={styles.featuredText}>Featured</Text>
          </View>
        )}
      </View>

      {/* Info row */}
      <View style={styles.bizInfo}>
        {/* Logo circle */}
        <View style={[styles.bizAvatar, { backgroundColor: isDark ? '#252525' : '#EDE9FE' }]}>
          {biz.logo_url ? (
            <Image source={{ uri: biz.logo_url }} style={styles.bizLogoImg} />
          ) : (
            <Text style={[styles.bizInitials, { color: isDark ? '#A78BFA' : '#6C55E8' }]}>
              {initials}
            </Text>
          )}
        </View>

        {/* GBP name + address + rating */}
        <View style={styles.bizNameWrap}>
          <Text
            style={[styles.bizName, { color: isDark ? '#fff' : '#111827' }]}
            numberOfLines={1}
          >
            {displayName}
          </Text>
          {biz.gbp_address ? (
            <Text
              style={[styles.bizAddr, { color: isDark ? '#6B7280' : '#9CA3AF' }]}
              numberOfLines={1}
            >
              {biz.gbp_address}
            </Text>
          ) : null}
          {rating !== null ? (
            <Text style={styles.bizRating}>
              ★ {rating.toFixed(1)}
              {biz.review_count ? ` · ${biz.review_count} reviews` : ''}
            </Text>
          ) : (
            <View style={styles.ptsBadge}>
              <Text style={styles.ptsText}>+10 pts</Text>
            </View>
          )}
        </View>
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
  const image = biz.featured_cover_url || biz.logo_url;
  return (
    <TouchableOpacity activeOpacity={0.86} onPress={onPress} style={[styles.featuredCard, { backgroundColor: isDark ? '#1A1A1A' : '#fff' }]}>
      <View style={styles.featuredImageWrap}>
        {image ? (
          <Image source={{ uri: image }} style={styles.featuredImage} />
        ) : (
          <View style={[styles.featuredImageFallback, { backgroundColor: isDark ? '#30264D' : '#EDE9FE' }]}>
            <Text style={[styles.featuredInitials, { color: isDark ? '#D8CCFF' : '#6C55E8' }]}>{getInitials(name)}</Text>
          </View>
        )}
        <View style={styles.featuredLabel}><Text style={styles.featuredLabelText}>Featured</Text></View>
      </View>
      <View style={styles.featuredInfo}>
        <Text numberOfLines={1} style={[styles.featuredName, { color: isDark ? '#fff' : '#111827' }]}>{name}</Text>
        <Text numberOfLines={1} style={[styles.featuredMeta, { color: isDark ? '#A1A1AA' : '#6B7280' }]}>
          {[biz.category, biz.gbp_address].filter(Boolean).join(' · ') || 'Discover this business'}
        </Text>
        {biz.avg_rating != null && (
          <Text style={styles.featuredRating}>★ {biz.avg_rating.toFixed(1)}{biz.review_count ? ` · ${biz.review_count} reviews` : ''}</Text>
        )}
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
  const badge = STRIP_BADGE[variant];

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
      {/* Cover image at top — uses cover_url only; gradient fallback if not set */}
      <View style={styles.stripCoverWrap}>
        {biz.cover_url ? (
          <Image source={{ uri: biz.cover_url }} style={styles.stripCoverImg} resizeMode="cover" />
        ) : (
          <View style={[styles.stripCoverFallback, { backgroundColor: isDark ? '#30264D' : '#EDE9FE' }]}>
            <Text style={[styles.stripInitials, { color: isDark ? '#A78BFA' : '#6C55E8' }]}>{initials}</Text>
          </View>
        )}
        <View style={[styles.stripBadge, { backgroundColor: isDark ? 'rgba(0,0,0,0.6)' : badge.bg }]}>
          <Text style={[styles.stripBadgeText, { color: isDark ? badge.bg : badge.text }]}>{badge.label}</Text>
        </View>
      </View>

      {/* GBP name + rating */}
      <View style={{ paddingHorizontal: 10, paddingBottom: 10, gap: 3 }}>
        <Text
          style={[styles.stripName, { color: isDark ? '#fff' : '#111827' }]}
          numberOfLines={2}
        >
          {displayName}
        </Text>
        {biz.avg_rating != null ? (
          <Text style={styles.stripRating}>
            ★ {biz.avg_rating.toFixed(1)}{biz.review_count ? ` · ${biz.review_count}` : ''}
          </Text>
        ) : null}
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
  featuredInfo: { paddingHorizontal: 12, paddingVertical: 11, gap: 4 },
  featuredName: { fontSize: 14, fontWeight: '700' },
  featuredMeta: { fontSize: 11 },
  featuredRating: { color: '#B45309', fontSize: 11, fontWeight: '700', marginTop: 2 },
  // Full list card
  bizCard: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  bizShadow: {
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 6 },
      android: { elevation: 2 },
    }),
  },
  bizCoverWrap: { height: 110, width: '100%', backgroundColor: '#EDE9FE' },
  bizCoverImg: { width: '100%', height: '100%' },
  bizCoverFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bizCoverInitials: { fontSize: 32, fontWeight: '700' },
  featuredBadge: {
    position: 'absolute', top: 10, left: 10,
    backgroundColor: '#6C55E8', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
  },
  featuredText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  bizInfo: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  bizAvatar: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0,
  },
  bizLogoImg: { width: 40, height: 40, borderRadius: 20 },
  bizInitials: { fontSize: 14, fontWeight: '700' },
  bizNameWrap: { flex: 1, minWidth: 0, gap: 2 },
  bizName: { fontSize: 14, fontWeight: '700' },
  bizAddr: { fontSize: 12 },
  bizRating: { fontSize: 12, fontWeight: '600', color: '#B45309', marginTop: 1 },
  ptsBadge: {
    backgroundColor: 'rgba(108,85,232,0.12)', borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start', marginTop: 2,
  },
  ptsText: { color: '#6C55E8', fontSize: 11, fontWeight: '700' },

  // Strip card
  stripCard: { width: 160, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#E5E7EB' },
  stripShadow: {
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 8 },
      android: { elevation: 3 },
    }),
  },
  stripCoverWrap: { height: 100, width: '100%', backgroundColor: '#EDE9FE', position: 'relative' },
  stripCoverImg: { width: '100%', height: '100%' },
  stripCoverFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stripInitials: { fontSize: 20, fontWeight: '700' },
  stripName: { fontSize: 13, fontWeight: '600' },
  stripRating: { fontSize: 11, fontWeight: '600', color: '#B45309' },
  stripBadge: { position: 'absolute', bottom: 8, left: 8, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  stripBadgeText: { fontSize: 10, fontWeight: '700' },
});
