import { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapView, { Marker, Region } from 'react-native-maps';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import * as Location from 'expo-location';
import { supabase } from '@/lib/supabase';

interface Business {
  id: string;
  name: string;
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
  const mapRef = useRef<MapView>(null);
  const [businesses, setBusinesses]         = useState<Business[]>([]);
  const [selected, setSelected]             = useState<Business | null>(null);
  const [loading, setLoading]               = useState(true);
  const [userLocation, setUserLocation]     = useState<{ latitude: number; longitude: number } | null>(null);
  const [locationDenied, setLocationDenied] = useState(false);
  const [mapReady, setMapReady]             = useState(false);
  // Store pending coords if map wasn't ready when location resolved
  const pendingCoordsRef = useRef<{ latitude: number; longitude: number } | null>(null);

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
        pendingCoordsRef.current = coords;
        // If map already ready, fly immediately; otherwise onMapReady will pick it up
        if (mapReady) {
          mapRef.current?.animateToRegion({ ...coords, latitudeDelta: 0.08, longitudeDelta: 0.08 }, 800);
          pendingCoordsRef.current = null;
        }
      } catch {
        // GPS unavailable — stay on default region
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleMapReady() {
    setMapReady(true);
    // Fly to user location if it was already resolved before map finished loading
    if (pendingCoordsRef.current) {
      const coords = pendingCoordsRef.current;
      pendingCoordsRef.current = null;
      // Small delay so the map tile render completes before animation starts
      setTimeout(() => {
        mapRef.current?.animateToRegion({ ...coords, latitudeDelta: 0.08, longitudeDelta: 0.08 }, 800);
      }, 300);
    }
  }

  useEffect(() => {
    supabase
      .from('organizations')
      .select('id, name, latitude, longitude')
      .eq('status', 'active')
      .not('latitude', 'is', null)
      .limit(100)
      .then(({ data }) => {
        setBusinesses((data ?? []) as Business[]);
        setLoading(false);
      });
  }, []);

  function flyTo(biz: Business) {
    if (!biz.latitude || !biz.longitude) return;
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
          .filter(b => b.latitude && b.longitude)
          .map(biz => (
            <Marker
              key={biz.id}
              coordinate={{ latitude: biz.latitude!, longitude: biz.longitude! }}
              onPress={() => flyTo(biz)}
            >
              <View style={[styles.markerOuter, { backgroundColor: selected?.id === biz.id ? '#6C55E8' : '#FFFFFF' }]}>
                <Feather
                  name="map-pin"
                  size={14}
                  color={selected?.id === biz.id ? '#FFFFFF' : '#6C55E8'}
                />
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

      {/* Selected business card */}
      {selected && (
        <View style={[styles.bottomCard, { paddingBottom: insets.bottom + 16, backgroundColor: isDark ? '#1A1A1A' : '#FFFFFF' }]}>
          <View style={styles.bottomCardInner}>
            <View style={styles.bizAvatar}>
              <Text style={styles.bizInitials}>
                {selected.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.bizName, { color: isDark ? '#FFFFFF' : '#111827' }]}>{selected.name}</Text>
              <Text style={{ color: isDark ? 'rgba(255,255,255,0.4)' : '#9CA3AF', fontSize: 12 }}>Tap to view details</Text>
            </View>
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
  markerOuter: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#6C55E8',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
    borderWidth: 2,
    borderColor: '#6C55E8',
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
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#6C55E8',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
});
