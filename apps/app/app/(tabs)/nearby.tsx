import { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapView, { Marker, Region } from 'react-native-maps';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import * as Location from 'expo-location';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'expo-router';

interface Business {
  id: string;
  name: string;
  gbp_name: string | null;
  gbp_address: string | null;
  avg_rating: number | null;
  latitude: number | null;
  longitude: number | null;
}

const KARACHI_REGION: Region = {
  latitude: 24.8607,
  longitude: 67.0011,
  latitudeDelta: 0.08,
  longitudeDelta: 0.08,
};

export default function NearbyPage() {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const router = useRouter();
  const mapRef = useRef<MapView>(null);
  const [businesses, setBusinesses]         = useState<Business[]>([]);
  const [selected, setSelected]             = useState<Business | null>(null);
  const [loading, setLoading]               = useState(true);
  const [userLocation, setUserLocation]     = useState<{ latitude: number; longitude: number } | null>(null);
  const [locationDenied, setLocationDenied] = useState(false);
  const [mapReady, setMapReady]             = useState(false);

  // Request location permission and get current position on mount
  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationDenied(true);
        return;
      }
      try {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        setUserLocation(coords);
      } catch {
        // GPS unavailable — stay on default region
      }
    })();
  }, []);

  function handleMapReady() {
    setMapReady(true);
  }

  useEffect(() => {
    let cancelled = false;
    async function loadBusinesses() {
      const { data, error } = await supabase
        .from('organizations')
        .select('id, name, gbp_name, gbp_address, avg_rating, latitude, longitude')
        .eq('is_moffu_business', true)
        .eq('status', 'active')
        .order('name')
        .limit(200);

      if (error) console.warn('Nearby businesses could not load:', error.message);
      const rows = (data ?? []) as Business[];
      let cursor = 0;
      const workers = Array.from({ length: Math.min(4, rows.length) }, async () => {
        while (cursor < rows.length) {
          const index = cursor++;
          const business = rows[index];
          if (!business || (business.latitude != null && business.longitude != null) || !business.gbp_address?.trim()) continue;
          try {
            const [point] = await Location.geocodeAsync(business.gbp_address);
            if (point) {
              business.latitude = point.latitude;
              business.longitude = point.longitude;
            }
          } catch {
            // Keep the business visible in the list state; it simply cannot be pinned.
          }
        }
      });
      await Promise.all(workers);
      if (!cancelled) {
        setBusinesses(rows);
        setLoading(false);
      }
    }
    void loadBusinesses().catch(error => {
      console.warn('Nearby businesses could not load:', error);
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!mapReady || loading) return;
    const coordinates = businesses
      .filter((biz): biz is Business & { latitude: number; longitude: number } =>
        Number.isFinite(biz.latitude) && Number.isFinite(biz.longitude),
      )
      .map(({ latitude, longitude }) => ({ latitude, longitude }));
    if (coordinates.length === 0) return;

    const timer = setTimeout(() => {
      if (coordinates.length === 1) {
        mapRef.current?.animateToRegion({
          ...coordinates[0],
          latitudeDelta: 0.04,
          longitudeDelta: 0.04,
        }, 500);
        return;
      }
      mapRef.current?.fitToCoordinates(coordinates, {
        edgePadding: { top: insets.top + 110, right: 44, bottom: insets.bottom + 145, left: 44 },
        animated: true,
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [businesses, insets.bottom, insets.top, loading, mapReady]);

  function flyTo(biz: Business) {
    if (biz.latitude == null || biz.longitude == null) return;
    mapRef.current?.animateToRegion({
      latitude: biz.latitude,
      longitude: biz.longitude,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    }, 400);
    setSelected(biz);
  }

  function recenter() {
    if (userLocation) {
      mapRef.current?.animateToRegion({ ...userLocation, latitudeDelta: 0.08, longitudeDelta: 0.08 }, 400);
    } else {
      mapRef.current?.animateToRegion(KARACHI_REGION, 400);
    }
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={KARACHI_REGION}
        userInterfaceStyle={isDark ? 'dark' : 'light'}
        showsUserLocation
        showsMyLocationButton={false}
        onMapReady={handleMapReady}
      >
        {businesses
          .filter((b): b is Business & { latitude: number; longitude: number } =>
            Number.isFinite(b.latitude) && Number.isFinite(b.longitude),
          )
          .map(biz => (
            <Marker
              key={biz.id}
              coordinate={{ latitude: biz.latitude!, longitude: biz.longitude! }}
              onPress={() => flyTo(biz)}
            >
              <View style={styles.markerWrap}>
                <View style={[
                  styles.markerLabel,
                  {
                    backgroundColor: selected?.id === biz.id ? '#6C55E8' : (isDark ? '#1A1A1A' : '#FFFFFF'),
                    borderColor: selected?.id === biz.id ? '#6C55E8' : (isDark ? '#3A3A3A' : '#E5E7EB'),
                  },
                ]}>
                  <Text numberOfLines={1} style={[styles.markerName, { color: selected?.id === biz.id ? '#FFFFFF' : (isDark ? '#FFFFFF' : '#111827') }]}>
                    {biz.gbp_name ?? biz.name}
                  </Text>
                  <View style={styles.markerRating}>
                    <Feather name="star" size={11} color="#F59E0B" />
                    <Text style={[styles.markerRatingText, { color: selected?.id === biz.id ? '#FFFFFF' : (isDark ? '#D1D5DB' : '#6B7280') }]}>
                      {biz.avg_rating != null ? biz.avg_rating.toFixed(1) : 'New'}
                    </Text>
                  </View>
                </View>
                <View style={[styles.markerTip, { backgroundColor: selected?.id === biz.id ? '#6C55E8' : (isDark ? '#1A1A1A' : '#FFFFFF') }]} />
              </View>
            </Marker>
          ))}
      </MapView>

      {/* Top header pill */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={[styles.headerCard, { backgroundColor: isDark ? '#1A1A1A' : '#FFFFFF' }]}>
          <Feather name="map" size={16} color="#6C55E8" />
          <Text style={[styles.headerText, { color: isDark ? '#FFFFFF' : '#111827' }]}>
            Nearby Businesses
          </Text>
        </View>
      </View>

      {/* Location denied banner */}
      {locationDenied && (
        <View style={[styles.deniedBanner, { top: insets.top + 70, backgroundColor: isDark ? '#2A1A1A' : '#FFF3F3' }]}>
          <Feather name="alert-circle" size={14} color="#EF4444" />
          <Text style={styles.deniedText}>Location access denied. Enable it in Settings to see your position.</Text>
        </View>
      )}

      {/* Loading indicator */}
      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator color="#6C55E8" />
        </View>
      )}

      {!loading && businesses.some(b => !Number.isFinite(b.latitude) || !Number.isFinite(b.longitude)) && (
        <View style={[styles.noCoordinatesBanner, { top: insets.top + 72, backgroundColor: isDark ? '#1A1A1A' : '#FFFFFF' }]}>
          <Feather name="map-pin" size={15} color="#6C55E8" />
          <Text style={[styles.noCoordinatesText, { color: isDark ? '#D1D5DB' : '#4B5563' }]}>
            Some business addresses could not be placed on the map.
          </Text>
        </View>
      )}

      {/* Selected business card */}
      {selected && (
        <View style={[styles.bottomCard, { paddingBottom: insets.bottom + 16, backgroundColor: isDark ? '#1A1A1A' : '#FFFFFF' }]}>
          <View style={styles.bottomCardInner}>
            <TouchableOpacity
              style={styles.selectedBusinessInfo}
              onPress={() => router.push(`/business/${selected.id}`)}
              activeOpacity={0.85}
            >
            <View style={styles.bizAvatar}>
              <Text style={styles.bizInitials}>
                {(selected.gbp_name ?? selected.name).split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.bizName, { color: isDark ? '#FFFFFF' : '#111827' }]}>{selected.gbp_name ?? selected.name}</Text>
              <View style={styles.selectedRating}>
                <Feather name="star" size={12} color="#F59E0B" />
                <Text style={{ color: isDark ? 'rgba(255,255,255,0.6)' : '#6B7280', fontSize: 12 }}>
                  {selected.avg_rating != null ? `${selected.avg_rating.toFixed(1)} · ` : ''}Tap to view details
                </Text>
              </View>
            </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={() => setSelected(null)}
              activeOpacity={0.7}
            >
              <Feather name="x" size={16} color={isDark ? 'rgba(255,255,255,0.4)' : '#9CA3AF'} />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* My Location button — floats above the navbar pill */}
      <TouchableOpacity
        style={[
          styles.myLocationBtn,
          {
            bottom: insets.bottom + 100 + (selected ? 110 : 0),
            backgroundColor: userLocation ? '#6C55E8' : (isDark ? '#1A1A1A' : '#FFFFFF'),
          },
        ]}
        onPress={recenter}
        activeOpacity={0.8}
      >
        <Feather
          name="crosshair"
          size={20}
          color={userLocation ? '#FFFFFF' : '#6C55E8'}
        />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  headerText: {
    fontSize: 15,
    fontWeight: '600',
  },
  markerWrap: {
    alignItems: 'center',
    maxWidth: 220,
  },
  markerLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    maxWidth: 220,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 4,
  },
  markerName: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '600',
  },
  markerRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  markerRatingText: {
    fontSize: 10,
    fontWeight: '600',
  },
  markerTip: {
    width: 10,
    height: 10,
    marginTop: -5,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#E5E7EB',
    transform: [{ rotate: '45deg' }],
  },
  selectedRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  deniedBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  deniedText: {
    flex: 1,
    fontSize: 12,
    color: '#EF4444',
  },
  noCoordinatesBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  noCoordinatesText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomCard: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
    paddingTop: 16,
    paddingHorizontal: 20,
  },
  bottomCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  selectedBusinessInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bizAvatar: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#6C55E820',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bizInitials: {
    color: '#6C55E8',
    fontWeight: 'bold',
    fontSize: 15,
  },
  bizName: {
    fontSize: 16,
    fontWeight: '600',
  },
  closeBtn: {
    padding: 6,
  },
  myLocationBtn: {
    position: 'absolute',
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#6C55E8',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
});
