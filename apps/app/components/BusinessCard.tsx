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
  featured: boolean;
  created_at?: string;
  category?: string | null;
  gbp_name?: string | null;
  gbp_address?: string | null;
  avg_rating?: number | null;
  review_count?: number | null;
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
      {biz.featured && (
        <View style={styles.featuredBadge}>
          <Text style={styles.featuredText}>Featured</Text>
        </View>
      )}
      <View style={styles.bizRow}>
        {/* Round logo / avatar */}
        <View style={[styles.bizAvatar, { backgroundColor: isDark ? '#252525' : '#EDE9FE' }]}>
          {biz.logo_url ? (
            <Image source={{ uri: biz.logo_url }} style={styles.bizLogoImg} />
          ) : (
            <Text style={[styles.bizInitials, { color: isDark ? '#A78BFA' : '#6C55E8' }]}>
              {initials}
            </Text>
          )}
        </View>

        {/* GBP name + address */}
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
        </View>

        {/* Rating or points badge */}
        <View style={styles.bizRight}>
          {rating !== null ? (
            <>
              <Text style={styles.ratingNum}>{rating.toFixed(1)}</Text>
              <Text style={styles.ratingStar}>★</Text>
            </>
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
      {/* Round logo */}
      <View style={[styles.stripAvatar, { backgroundColor: isDark ? '#252525' : '#EDE9FE' }]}>
        {biz.logo_url ? (
          <Image source={{ uri: biz.logo_url }} style={styles.stripLogoImg} />
        ) : (
          <Text style={[styles.stripInitials, { color: isDark ? '#A78BFA' : '#6C55E8' }]}>
            {initials}
          </Text>
        )}
      </View>

      {/* GBP name */}
      <Text
        style={[styles.stripName, { color: isDark ? '#fff' : '#111827' }]}
        numberOfLines={2}
      >
        {displayName}
      </Text>

      {/* Strip badge */}
      <View style={[styles.stripBadge, { backgroundColor: isDark ? '#252525' : badge.bg }]}>
        <Text style={[styles.stripBadgeText, { color: badge.text }]}>{badge.label}</Text>
      </View>
    </TouchableOpacity>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // Full list card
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
  bizAvatar: {
    width: 46, height: 46, borderRadius: 23,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  bizLogoImg: { width: 46, height: 46, borderRadius: 23 },
  bizInitials: { fontSize: 15, fontWeight: '700' },
  bizNameWrap: { flex: 1, minWidth: 0 },
  bizName: { fontSize: 15, fontWeight: '600' },
  bizAddr: { fontSize: 12, marginTop: 2 },
  bizRight: { alignItems: 'flex-end', gap: 2 },
  ratingNum: { fontSize: 14, fontWeight: '700', color: '#F59E0B' },
  ratingStar: { fontSize: 11, color: '#F59E0B' },
  ptsBadge: {
    backgroundColor: 'rgba(108,85,232,0.12)', borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 4,
  },
  ptsText: { color: '#6C55E8', fontSize: 12, fontWeight: '700' },

  // Strip card
  stripCard: { width: 148, borderRadius: 18, padding: 14, gap: 8 },
  stripShadow: {
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 8 },
      android: { elevation: 3 },
    }),
  },
  stripAvatar: {
    width: 44, height: 44, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  stripLogoImg: { width: 44, height: 44, borderRadius: 22 },
  stripInitials: { fontSize: 15, fontWeight: '700' },
  stripName: { fontSize: 13, fontWeight: '600' },
  stripBadge: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  stripBadgeText: { fontSize: 11, fontWeight: '700' },
});
