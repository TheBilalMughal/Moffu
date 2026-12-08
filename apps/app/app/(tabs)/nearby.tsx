import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, FlatList, Image, Keyboard, Linking, Modal,
  PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text,
  TouchableOpacity, View, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapView, { BoundingBox, Marker, Region } from 'react-native-maps';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import * as Location from 'expo-location';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'expo-router';
import { BusinessSearchBar } from '@/components/BusinessSearchBar';

type Coordinates = { latitude: number; longitude: number };
type Business = {
  id: string;
  name: string;
  gbp_name: string | null;
  avg_rating: number | null;
  review_count: number | null;
  latitude: number | null;
  longitude: number | null;
  logo_url: string | null;
  cover_url: string | null;
  category: string | null;
  gbp_address: string | null;
  phone: string | null;
};
type SortMode = 'best' | 'nearest' | 'rated';

const DEFAULT_REGION: Region = { latitude: 24.8607, longitude: 67.0011, latitudeDelta: 0.08, longitudeDelta: 0.08 };
const PURPLE = '#6C55E8';
const INK = '#17171C';
const MUTED = '#777780';
const BORDER = '#E8E8ED';
const BUSINESS_SELECT = 'id, name, gbp_name, avg_rating, review_count, latitude, longitude, logo_url, cover_url, category, gbp_address, phone';

function distanceKm(from: Coordinates, to: Coordinates): number {
  const rad = (v: number) => (v * Math.PI) / 180;
  const dLat = rad(to.latitude - from.latitude);
  const dLon = rad(to.longitude - from.longitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.latitude)) * Math.cos(rad(to.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function distanceLabel(km: number | null): string {
  if (km == null) return 'Location unavailable';
  if (km < 1) return `${Math.max(10, Math.round(km * 1000 / 10) * 10)} m away`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`;
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0] ?? '').join('').toUpperCase() || 'B';
}

function displayName(biz: Business): string { return biz.gbp_name || biz.name; }

function boundsForRegion(region: Region): BoundingBox {
  const normalizeLongitude = (value: number) => ((value + 180) % 360 + 360) % 360 - 180;
  return {
    northEast: {
      latitude: Math.min(90, region.latitude + region.latitudeDelta / 2),
      longitude: normalizeLongitude(region.longitude + region.longitudeDelta / 2),
    },
    southWest: {
      latitude: Math.max(-90, region.latitude - region.latitudeDelta / 2),
      longitude: normalizeLongitude(region.longitude - region.longitudeDelta / 2),
    },
  };
}

function isValidBounds(bounds: BoundingBox): boolean {
  const values = [
    bounds.northEast.latitude, bounds.northEast.longitude,
    bounds.southWest.latitude, bounds.southWest.longitude,
  ];
  return values.every(Number.isFinite)
    && bounds.northEast.latitude >= bounds.southWest.latitude
    && bounds.northEast.latitude <= 90 && bounds.southWest.latitude >= -90
    && bounds.northEast.longitude >= -180 && bounds.northEast.longitude <= 180
    && bounds.southWest.longitude >= -180 && bounds.southWest.longitude <= 180;
}

async function visibleMapBounds(map: MapView | null, region: Region): Promise<BoundingBox> {
  try {
    const bounds = await map?.getMapBoundaries();
    if (bounds && isValidBounds(bounds)) return bounds;
  } catch (error) {
    console.warn('Could not read map viewport bounds; using the settled map region instead:', error);
  }
  return boundsForRegion(region);
}

async function loadMapBusinesses(bounds: BoundingBox): Promise<Business[]> {
  const west = bounds.southWest.longitude;
  const east = bounds.northEast.longitude;
  const rows: Business[] = [];
  const pageSize = 500;
  let offset = 0;
  while (true) {
    let request = supabase.from('organizations').select(BUSINESS_SELECT)
      .eq('is_moffu_business', true).eq('status', 'active')
      .gte('latitude', bounds.southWest.latitude).lte('latitude', bounds.northEast.latitude)
      .order('name').range(offset, offset + pageSize - 1);
    request = west <= east
      ? request.gte('longitude', west).lte('longitude', east)
      : request.or(`longitude.gte.${west},longitude.lte.${east}`);
    const { data, error } = await request;
    if (error) throw error;
    const page = (data ?? []) as Business[];
    rows.push(...page);
    if (page.length < pageSize) break;
    offset += pageSize;
  }
  return rows;
}

async function loadAllMapBusinesses(): Promise<Business[]> {
  const rows: Business[] = [];
  const pageSize = 500;
  let offset = 0;
  while (true) {
    const { data, error } = await supabase.from('organizations').select(BUSINESS_SELECT)
      .eq('is_moffu_business', true).eq('status', 'active')
      .order('name').range(offset, offset + pageSize - 1);
    if (error) throw error;
    const page = (data ?? []) as Business[];
    rows.push(...page);
    if (page.length < pageSize) break;
    offset += pageSize;
  }
  return rows;
}

async function searchBusinesses(term: string): Promise<Business[]> {
  const safeTerm = term.replace(/[%,()]/g, ' ').trim();
  if (safeTerm.length < 2) return [];
  const pattern = `%${safeTerm}%`;
  const [nameResult, gbpResult] = await Promise.all([
    supabase.from('organizations').select(BUSINESS_SELECT).eq('is_moffu_business', true).eq('status', 'active').ilike('name', pattern).limit(8),
    supabase.from('organizations').select(BUSINESS_SELECT).eq('is_moffu_business', true).eq('status', 'active').ilike('gbp_name', pattern).limit(8),
  ]);
  if (nameResult.error && gbpResult.error) throw nameResult.error;
  const byId = new Map<string, Business>();
  for (const biz of [...(nameResult.data ?? []), ...(gbpResult.data ?? [])] as Business[]) byId.set(biz.id, biz);
  const needle = safeTerm.toLocaleLowerCase();
  return [...byId.values()].sort((a, b) => {
    const rank = (biz: Business) => {
      const names = [biz.name, biz.gbp_name].filter((value): value is string => !!value).map(value => value.toLocaleLowerCase());
      return names.some(value => value.startsWith(needle)) ? 0 : names.some(value => value.includes(needle)) ? 1 : 2;
    };
    return rank(a) - rank(b) || displayName(a).localeCompare(displayName(b));
  }).slice(0, 8);
}

export default function NearbyPage() {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const router = useRouter();
  const mapRef = useRef<MapView>(null);
  const expectedCameraCenter = useRef<Coordinates | null>(null);
  const suggestionRequestId = useRef(0);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const listTranslateY = useRef(new Animated.Value(screenHeight)).current;
  const selectedCardTranslateX = useRef(new Animated.Value(0)).current;
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [locationDenied, setLocationDenied] = useState(false);
  const [locationLoading, setLocationLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Business[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [category, setCategory] = useState('');
  const [region, setRegion] = useState<Region>(DEFAULT_REGION);
  const [mapListBusinesses, setMapListBusinesses] = useState<Business[]>([]);
  const [mapListCenter, setMapListCenter] = useState<Coordinates | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [refreshingMarkers, setRefreshingMarkers] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('best');
  const [listOpen, setListOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selected, setSelected] = useState<Business | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [savingId, setSavingId] = useState<string | null>(null);

  const surface = isDark ? '#1C1C1E' : '#FFFFFF';
  const canvas = isDark ? '#111113' : '#F7F7FA';
  const textColor = isDark ? '#F6F6F8' : INK;
  const secondary = isDark ? '#A4A4AD' : MUTED;
  const outline = isDark ? '#38383D' : BORDER;

  useEffect(() => {
    if (locationLoading) return;
    let cancelled = false;
    setLoading(true);
    void loadAllMapBusinesses().then(rows => {
      if (cancelled) return;
      setBusinesses(rows);
      setRefreshingMarkers(true);
    }).catch(error => {
      console.warn('Moffu businesses could not load:', error);
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [locationLoading]);

  useEffect(() => {
    const term = query.trim();
    const requestId = ++suggestionRequestId.current;
    if (!suggestionsOpen || term.length < 2) {
      setSuggestions([]);
      setSuggestionsLoading(false);
      return;
    }
    setSuggestionsLoading(true);
    const timer = setTimeout(() => {
      void searchBusinesses(term).then(rows => {
        if (requestId === suggestionRequestId.current) setSuggestions(rows);
      }).catch(error => {
        console.warn('Business suggestions could not load:', error);
        if (requestId === suggestionRequestId.current) setSuggestions([]);
      }).finally(() => {
        if (requestId === suggestionRequestId.current) setSuggestionsLoading(false);
      });
    }, 220);
    return () => {
      clearTimeout(timer);
      if (requestId === suggestionRequestId.current) suggestionRequestId.current += 1;
    };
  }, [query, suggestionsOpen]);

  useEffect(() => {
    if (!refreshingMarkers) return;
    const timer = setTimeout(() => setRefreshingMarkers(false), 700);
    return () => clearTimeout(timer);
  }, [refreshingMarkers]);

  useEffect(() => {
    if (listOpen) {
      Animated.spring(listTranslateY, { toValue: 0, useNativeDriver: true, damping: 26, stiffness: 220, mass: 0.8 }).start();
    } else {
      listTranslateY.setValue(screenHeight);
    }
  }, [listOpen, listTranslateY, screenHeight]);

  const locate = useCallback(async (showDenied: boolean) => {
    setLocationLoading(true);
    try {
      const existing = await Location.getForegroundPermissionsAsync();
      const permission = existing.status === 'granted' ? existing : await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setLocationDenied(true);
        if (showDenied) Alert.alert('Location access needed', 'Allow location access to see accurate distances from your current location.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const coords = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      setUserLocation(coords);
      setLocationDenied(false);
      const nextRegion = { ...coords, latitudeDelta: 0.045, longitudeDelta: 0.045 };
      expectedCameraCenter.current = coords;
      setRegion(nextRegion);
      mapRef.current?.animateToRegion(nextRegion, 450);
    } catch (error) {
      console.warn('Could not get current location:', error);
      if (showDenied) Alert.alert('Location unavailable', 'Your current location could not be read. Please try again.');
    } finally { setLocationLoading(false); }
  }, []);

  function moveCameraTo(nextRegion: Region, duration: number) {
    expectedCameraCenter.current = { latitude: nextRegion.latitude, longitude: nextRegion.longitude };
    setRegion(nextRegion);
    mapRef.current?.animateToRegion(nextRegion, duration);
  }

  function handleMapRegionSettled(nextRegion: Region) {
    const expected = expectedCameraCenter.current;
    if (expected && distanceKm(expected, nextRegion) > 0.4) return;
    expectedCameraCenter.current = null;
    setRegion(nextRegion);
  }

  useEffect(() => {
    let cancelled = false;
    async function loadSaved() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      const { data } = await supabase.from('app_saved_businesses').select('org_id').eq('user_id', user.id);
      if (!cancelled) setSavedIds(new Set((data ?? []).map(row => row.org_id)));
    }
    void loadSaved().catch(error => console.warn('Saved businesses could not load:', error));
    return () => { cancelled = true; };
  }, []);

  const categories = useMemo(() => [...new Set(businesses.map(b => b.category?.trim()).filter((value): value is string => !!value))].sort((a, b) => a.localeCompare(b)), [businesses]);
  const distanceOrigin = userLocation ?? { latitude: region.latitude, longitude: region.longitude };
  const businessesWithDistance = useMemo(() => businesses.map(biz => ({
    biz,
    km: Number.isFinite(biz.latitude) && Number.isFinite(biz.longitude)
      ? distanceKm(distanceOrigin, { latitude: biz.latitude!, longitude: biz.longitude! }) : null,
  })), [businesses, distanceOrigin.latitude, distanceOrigin.longitude]);

  const suggestionRows = useMemo(() => suggestions.map(biz => ({
    biz,
    km: Number.isFinite(biz.latitude) && Number.isFinite(biz.longitude)
      ? distanceKm(distanceOrigin, { latitude: biz.latitude!, longitude: biz.longitude! }) : null,
  })), [distanceOrigin.latitude, distanceOrigin.longitude, suggestions]);

  const filtered = useMemo(() => {
    let rows = businessesWithDistance.filter(({ biz }) => {
      if (category && biz.category !== category) return false;
      const search = query.trim().toLocaleLowerCase();
      if (search && ![biz.name, biz.gbp_name, biz.category, biz.gbp_address].some(value => value?.toLocaleLowerCase().includes(search))) return false;
      return true;
    });
    rows = [...rows].sort((a, b) => {
      if (sortMode === 'nearest') return (a.km ?? Infinity) - (b.km ?? Infinity);
      if (sortMode === 'rated') return (b.biz.avg_rating ?? 0) - (a.biz.avg_rating ?? 0) || (b.biz.review_count ?? 0) - (a.biz.review_count ?? 0);
      // Best here is a transparent tie-break order: rating, review volume, then distance.
      return (b.biz.avg_rating ?? 0) - (a.biz.avg_rating ?? 0)
        || (b.biz.review_count ?? 0) - (a.biz.review_count ?? 0)
        || (a.km ?? Infinity) - (b.km ?? Infinity);
    });
    return rows;
  }, [businessesWithDistance, category, query, sortMode]);

  const listRows = useMemo(() => {
    const center = mapListCenter ?? { latitude: region.latitude, longitude: region.longitude };
    let rows = mapListBusinesses
      .map(biz => ({
        biz,
        km: Number.isFinite(biz.latitude) && Number.isFinite(biz.longitude)
          ? distanceKm(center, { latitude: biz.latitude!, longitude: biz.longitude! }) : null,
      }))
      .filter(({ biz }) => {
        if (category && biz.category !== category) return false;
        const search = query.trim().toLocaleLowerCase();
        return !search || [biz.name, biz.gbp_name, biz.category, biz.gbp_address].some(value => value?.toLocaleLowerCase().includes(search));
      });
    rows = [...rows].sort((a, b) => {
      if (sortMode === 'nearest') return (a.km ?? Infinity) - (b.km ?? Infinity);
      if (sortMode === 'rated') return (b.biz.avg_rating ?? 0) - (a.biz.avg_rating ?? 0) || (b.biz.review_count ?? 0) - (a.biz.review_count ?? 0);
      return (b.biz.avg_rating ?? 0) - (a.biz.avg_rating ?? 0)
        || (b.biz.review_count ?? 0) - (a.biz.review_count ?? 0)
        || (a.km ?? Infinity) - (b.km ?? Infinity);
    });
    return rows;
  }, [category, mapListBusinesses, mapListCenter, query, region.latitude, region.longitude, sortMode]);

  const markerRows = useMemo(() => {
    const located = filtered.filter(({ biz }) => Number.isFinite(biz.latitude) && Number.isFinite(biz.longitude));
    const parent = located.map((_, index) => index);
    const find = (index: number): number => {
      if (parent[index] !== index) parent[index] = find(parent[index]!);
      return parent[index]!;
    };
    const join = (a: number, b: number) => {
      const rootA = find(a);
      const rootB = find(b);
      if (rootA !== rootB) parent[rootB] = rootA;
    };
    const cellSize = 56;
    const cellBuckets = new Map<string, number[]>();
    const mercatorY = (latitude: number) => {
      const safeLatitude = Math.max(-85, Math.min(85, latitude));
      const radians = safeLatitude * Math.PI / 180;
      return Math.log(Math.tan(Math.PI / 4 + radians / 2));
    };
    const northY = mercatorY(region.latitude + region.latitudeDelta / 2);
    const southY = mercatorY(region.latitude - region.latitudeDelta / 2);
    const worldHeight = Math.max(0.000001, northY - southY);
    const worldWidth = Math.max(0.000001, region.longitudeDelta);
    const points = located.map(({ biz }) => {
      const longitudeOffset = ((biz.longitude! - region.longitude + 540) % 360) - 180;
      return {
        x: screenWidth / 2 + longitudeOffset / worldWidth * screenWidth,
        y: (northY - mercatorY(biz.latitude!)) / worldHeight * screenHeight,
      };
    });

    for (let index = 0; index < points.length; index++) {
      const point = points[index]!;
      const cellX = Math.floor(point.x / cellSize);
      const cellY = Math.floor(point.y / cellSize);
      for (let x = cellX - 1; x <= cellX + 1; x++) {
        for (let y = cellY - 1; y <= cellY + 1; y++) {
          for (const neighbor of cellBuckets.get(`${x}:${y}`) ?? []) {
            const other = points[neighbor]!;
            if (Math.hypot(point.x - other.x, point.y - other.y) <= cellSize) join(index, neighbor);
          }
        }
      }
      const key = `${cellX}:${cellY}`;
      const bucket = cellBuckets.get(key) ?? [];
      bucket.push(index);
      cellBuckets.set(key, bucket);
    }

    const groups = new Map<number, typeof located>();
    located.forEach((row, index) => {
      const root = find(index);
      const group = groups.get(root) ?? [];
      group.push(row);
      groups.set(root, group);
    });
    return [...groups.values()].map(group => ({
      key: group.map(item => item.biz.id).join('|'),
      rows: group,
      coordinate: {
        latitude: group.reduce((sum, item) => sum + item.biz.latitude!, 0) / group.length,
        longitude: group.reduce((sum, item) => sum + item.biz.longitude!, 0) / group.length,
      },
    }));
  }, [filtered, region.latitude, region.latitudeDelta, region.longitude, region.longitudeDelta, screenHeight, screenWidth]);

  const listSheetPan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderRelease: (_, gesture) => { if (gesture.dy > 90 || gesture.vy > 1.1) setListOpen(false); },
  }), []);
  const detailSheetPan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderRelease: (_, gesture) => { if (gesture.dy > 80 || gesture.vy > 1.1) setDetailOpen(false); },
  }), []);

  const selectedIndex = filtered.findIndex(row => row.biz.id === selected?.id);
  const selectedCardPan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 14 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onMoveShouldSetPanResponderCapture: (_, gesture) => Math.abs(gesture.dx) > 14 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, gesture) => selectedCardTranslateX.setValue(gesture.dx),
    onPanResponderRelease: (_, gesture) => {
      const springBack = () => Animated.spring(selectedCardTranslateX, {
        toValue: 0,
        useNativeDriver: true,
        damping: 22,
        stiffness: 240,
        mass: 0.75,
      }).start();
      if (selectedIndex < 0 || Math.abs(gesture.dx) < 40) {
        springBack();
        return;
      }
      const nextIndex = selectedIndex + (gesture.dx < 0 ? 1 : -1);
      const next = filtered[nextIndex];
      if (!next) {
        springBack();
        return;
      }
      const direction = gesture.dx < 0 ? -1 : 1;
      Animated.timing(selectedCardTranslateX, {
        toValue: direction * screenWidth,
        duration: 140,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        focusBusiness(next.biz);
        selectedCardTranslateX.setValue(-direction * screenWidth);
        Animated.spring(selectedCardTranslateX, {
          toValue: 0,
          useNativeDriver: true,
          damping: 24,
          stiffness: 260,
          mass: 0.75,
        }).start();
      });
    },
  }), [filtered, screenWidth, selectedCardTranslateX, selectedIndex]);

  function focusBusiness(biz: Business) {
    setSelected(biz);
    if (Number.isFinite(biz.latitude) && Number.isFinite(biz.longitude)) {
      const nextRegion = { latitude: biz.latitude!, longitude: biz.longitude!, latitudeDelta: 0.006, longitudeDelta: 0.006 };
      moveCameraTo(nextRegion, 400);
    }
  }

  function selectSuggestion(biz: Business) {
    Keyboard.dismiss();
    setSuggestionsOpen(false);
    setSuggestions([]);
    setQuery('');
    setCategory('');
    setBusinesses(current => current.some(item => item.id === biz.id) ? current : [...current, biz]);
    focusBusiness(biz);
  }

  async function toggleSaved(biz: Business) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { Alert.alert('Sign in to save', 'Log in to keep businesses in your saved list.'); return; }
    setSavingId(biz.id);
    const wasSaved = savedIds.has(biz.id);
    const result = wasSaved
      ? await supabase.from('app_saved_businesses').delete().eq('org_id', biz.id).eq('user_id', user.id)
      : await supabase.from('app_saved_businesses').insert({ org_id: biz.id, user_id: user.id });
    setSavingId(null);
    if (result.error) { Alert.alert('Could not update saved businesses', result.error.message); return; }
    setSavedIds(previous => { const next = new Set(previous); wasSaved ? next.delete(biz.id) : next.add(biz.id); return next; });
  }

  async function openDirections(biz: Business) {
    if (!Number.isFinite(biz.latitude) || !Number.isFinite(biz.longitude)) {
      Alert.alert('Directions unavailable', 'This business does not have verified map coordinates yet.');
      return;
    }
    const destination = `${biz.latitude},${biz.longitude}`;
    const url = Platform.OS === 'ios'
      ? `https://maps.apple.com/?daddr=${destination}`
      : `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
    if (await Linking.canOpenURL(url)) await Linking.openURL(url);
  }

  async function openCall(biz: Business) {
    const phone = biz.phone?.replace(/[^\d+*#]/g, '');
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

  async function openList() {
    Keyboard.dismiss();
    setSuggestionsOpen(false);
    setListOpen(true);
    setListLoading(true);
    try {
      const bounds = await visibleMapBounds(mapRef.current, region);
      const rows = await loadMapBusinesses(bounds);
      setMapListBusinesses(rows);
      const crossesDateLine = bounds.southWest.longitude > bounds.northEast.longitude;
      const longitude = crossesDateLine
        ? ((bounds.southWest.longitude + bounds.northEast.longitude + 360) / 2 + 180) % 360 - 180
        : (bounds.southWest.longitude + bounds.northEast.longitude) / 2;
      setMapListCenter({
        latitude: (bounds.southWest.latitude + bounds.northEast.latitude) / 2,
        longitude,
      });
    } catch (error) {
      console.warn('Could not load businesses in the current map view:', error);
      Alert.alert('Could not load businesses', 'Please check your connection and try again.');
    } finally {
      setListLoading(false);
    }
  }
  function goToMyLocation() {
    if (userLocation) {
      const nextRegion = { ...userLocation, latitudeDelta: 0.045, longitudeDelta: 0.045 };
      moveCameraTo(nextRegion, 400);
    }
    else void locate(true);
  }

  function renderBusinessRow({ item }: { item: typeof listRows[number] }) {
    const biz = item.biz;
    const title = displayName(biz);
    return (
      <TouchableOpacity style={[styles.businessRow, { borderBottomColor: outline }]} activeOpacity={0.72} onPress={() => { focusBusiness(biz); setDetailOpen(true); }}>
        <View style={styles.logoFrame}>
          {biz.logo_url ? <Image source={{ uri: biz.logo_url }} style={styles.logoImage} /> : <Text style={styles.logoInitials}>{initials(title)}</Text>}
        </View>
        <View style={styles.businessText}>
          <Text numberOfLines={1} style={[styles.businessName, { color: textColor }]}>{title}</Text>
          <View style={styles.metaRow}>
            <Feather name="star" size={13} color="#E5A323" />
            <Text style={[styles.metaText, { color: textColor }]}>{biz.avg_rating != null ? biz.avg_rating.toFixed(1) : 'New'}</Text>
            {biz.review_count != null && <Text style={[styles.metaText, { color: secondary }]}>({biz.review_count.toLocaleString()})</Text>}
            <Text style={[styles.metaText, { color: secondary }]}>·</Text>
            <Text style={[styles.metaText, { color: secondary }]}>{distanceLabel(item.km)}</Text>
          </View>
          {!!biz.category && <Text numberOfLines={1} style={[styles.categoryLine, { color: secondary }]}>{biz.category}</Text>}
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={savedIds.has(biz.id) ? `Unsave ${title}` : `Save ${title}`} onPress={() => void toggleSaved(biz)} disabled={savingId === biz.id} style={styles.rowAction}>
          <Feather name={savedIds.has(biz.id) ? 'heart' : 'heart'} size={19} color={savedIds.has(biz.id) ? '#D64B62' : secondary} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  }

  function closeList() { setListOpen(false); }
  function closeDetails() { setDetailOpen(false); }

  return (
    <View style={StyleSheet.absoluteFill}>
      <MapView
        ref={mapRef} style={StyleSheet.absoluteFill} initialRegion={DEFAULT_REGION}
        onMapReady={() => { void locate(false); }}
        userInterfaceStyle="light" showsUserLocation={!!userLocation} showsMyLocationButton={false}
        onUserLocationChange={event => {
          const coordinate = event.nativeEvent.coordinate;
          if (!coordinate) return;
          const { latitude, longitude } = coordinate;
          if (Number.isFinite(latitude) && Number.isFinite(longitude)) setUserLocation({ latitude, longitude });
        }}
        onPanDrag={() => { expectedCameraCenter.current = null; }}
        onRegionChangeComplete={handleMapRegionSettled}
      >
        {markerRows.map(group => group.rows.length > 1 ? (
          <Marker key={`cluster-${group.key}`} coordinate={group.coordinate} tracksViewChanges={refreshingMarkers} onPress={() => moveCameraTo({ ...group.coordinate, latitudeDelta: Math.max(0.008, region.latitudeDelta / 2), longitudeDelta: Math.max(0.008, region.longitudeDelta / 2) }, 350)}>
            <View style={styles.clusterMarker}><Text style={styles.clusterText}>{group.rows.length}</Text></View>
          </Marker>
        ) : (
          <Marker key={group.rows[0]!.biz.id} coordinate={{ latitude: group.rows[0]!.biz.latitude!, longitude: group.rows[0]!.biz.longitude! }} anchor={{ x: 0.5, y: 1 }} tracksViewChanges={refreshingMarkers} onPress={() => focusBusiness(group.rows[0]!.biz)}>
            <View style={styles.markerStack}>
              <View style={[styles.pinLabel, selected?.id === group.rows[0]!.biz.id && styles.pinLabelSelected]}>
                <Text numberOfLines={1} style={[styles.pinName, { color: selected?.id === group.rows[0]!.biz.id ? '#FFFFFF' : INK }]}>{displayName(group.rows[0]!.biz)}</Text>
                {group.rows[0]!.biz.avg_rating != null && <Text style={[styles.pinRating, selected?.id === group.rows[0]!.biz.id && styles.pinRatingSelected]}>★ {group.rows[0]!.biz.avg_rating.toFixed(1)}</Text>}
              </View>
              <View style={[styles.pinLabelStem, selected?.id === group.rows[0]!.biz.id && styles.pinLabelStemSelected]} />
              <View style={styles.markerPin}>
                <Feather name="map-pin" size={31} color={selected?.id === group.rows[0]!.biz.id ? PURPLE : '#5140C8'} />
                <View style={styles.markerPinDot} />
              </View>
            </View>
          </Marker>
        ))}
      </MapView>

      <View pointerEvents="box-none" style={[styles.topControls, { paddingTop: insets.top + 8 }]}>
        <BusinessSearchBar
          value={query}
          onChangeText={value => { setQuery(value); setSuggestionsOpen(true); }}
          onFocus={() => setSuggestionsOpen(true)}
          onClear={() => { setQuery(''); setSuggestionsOpen(false); Keyboard.dismiss(); }}
          containerStyle={{ marginBottom: 0 }}
        />
        {suggestionsOpen && query.trim().length >= 2 && <View style={[styles.suggestionsPanel, { backgroundColor: surface, borderColor: outline }]}>
          {suggestionsLoading && <View style={styles.suggestionStatus}><ActivityIndicator size="small" color={PURPLE} /></View>}
          {!suggestionsLoading && suggestionRows.length === 0 && <Text style={[styles.suggestionEmpty, { color: secondary }]}>No matching businesses</Text>}
          {!suggestionsLoading && suggestionRows.map(({ biz, km }) => <TouchableOpacity key={biz.id} style={[styles.suggestionRow, { borderBottomColor: outline }]} onPress={() => selectSuggestion(biz)} activeOpacity={0.75}>
            <Logo biz={biz} size={42} />
            <View style={styles.suggestionText}>
              <Text numberOfLines={1} style={[styles.businessName, { color: textColor }]}>{displayName(biz)}</Text>
              <View style={styles.metaRow}><Feather name="star" size={12} color="#E5A323" /><Text style={[styles.suggestionRating, { color: textColor }]}>{biz.avg_rating != null ? biz.avg_rating.toFixed(1) : 'New'}</Text>{biz.review_count != null && <Text style={[styles.suggestionReviews, { color: secondary }]}>({biz.review_count.toLocaleString()})</Text>}</View>
            </View>
            <Text style={[styles.suggestionDistance, { color: secondary }]}>{distanceLabel(km)}</Text>
          </TouchableOpacity>)}
        </View>}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories} keyboardShouldPersistTaps="handled">
          <CategoryChip label="All" selected={!category} onPress={() => setCategory('')} isDark={isDark} />
          {categories.map(value => <CategoryChip key={value} label={value} selected={category === value} onPress={() => setCategory(category === value ? '' : value)} isDark={isDark} />)}
          {!!category && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear category filter" onPress={() => setCategory('')} style={[styles.clearCategory, { backgroundColor: surface }]}><Feather name="x" size={14} color={textColor} /><Text style={[styles.clearCategoryText, { color: textColor }]}>Clear</Text></TouchableOpacity>}
        </ScrollView>
      </View>

      {locationDenied && <TouchableOpacity onPress={() => void locate(true)} style={[styles.locationBanner, { top: insets.top + 121, backgroundColor: surface }]}>
        <Feather name="map-pin" size={14} color={PURPLE} /><Text style={[styles.locationBannerText, { color: textColor }]}>Enable location for accurate distances</Text><Feather name="chevron-right" size={15} color={secondary} />
      </TouchableOpacity>}

      {loading && <View style={styles.loading}><ActivityIndicator color={PURPLE} /></View>}
      {!loading && businesses.length > 0 && businesses.some(b => !Number.isFinite(b.latitude) || !Number.isFinite(b.longitude)) && (
        <View style={[styles.coordinateNotice, { top: insets.top + 123, backgroundColor: surface }]}><Feather name="info" size={14} color={secondary} /><Text style={[styles.coordinateNoticeText, { color: secondary }]}>Some businesses do not have verified map coordinates.</Text></View>
      )}

      <TouchableOpacity style={[styles.myLocation, { right: 18, bottom: insets.bottom + 105 + (selected && !listOpen ? 88 : 0), backgroundColor: surface }]} onPress={goToMyLocation} activeOpacity={0.8} accessibilityLabel="Go to my location">
        {locationLoading ? <ActivityIndicator size="small" color={PURPLE} /> : <Feather name="crosshair" size={20} color={PURPLE} />}
      </TouchableOpacity>

      {selected && selectedIndex >= 0 && !listOpen && <Animated.View style={[styles.mapSelected, { bottom: insets.bottom + 108, backgroundColor: surface, transform: [{ translateX: selectedCardTranslateX }] }]} {...selectedCardPan.panHandlers}>
        <TouchableOpacity style={styles.mapSelectedBody} onPress={() => { setDetailOpen(true); }} activeOpacity={0.8} accessibilityHint="Swipe left or right to browse other businesses on the map">
          <Logo biz={selected} size={42} />
          <View style={{ flex: 1 }}><Text numberOfLines={1} style={[styles.businessName, { color: textColor }]}>{displayName(selected)}</Text><Text style={[styles.metaText, { color: secondary }]}>{selected.avg_rating != null ? `★ ${selected.avg_rating.toFixed(1)} · ` : ''}{distanceLabel(businessesWithDistance.find(row => row.biz.id === selected.id)?.km ?? null)}</Text><Text style={[styles.cardPosition, { color: secondary }]}>{selectedIndex + 1} of {filtered.length} · Swipe for more</Text></View>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => void openCall(selected)} style={[styles.iconButton, { backgroundColor: canvas }]} accessibilityLabel="Call business"><Feather name="phone" size={17} color={PURPLE} /></TouchableOpacity>
        <TouchableOpacity onPress={() => setSelected(null)} style={styles.closeMapSelected} accessibilityLabel="Close selected business"><Feather name="x" size={17} color={secondary} /></TouchableOpacity>
      </Animated.View>}

      <TouchableOpacity style={[styles.resultsButton, { bottom: insets.bottom + 22, backgroundColor: INK }]} onPress={openList} activeOpacity={0.85}>
        <Feather name="list" size={18} color="#FFFFFF" /><Text style={styles.resultsButtonText}>View businesses</Text><View style={styles.resultCount}><Text style={styles.resultCountText}>{filtered.length}</Text></View>
      </TouchableOpacity>

      {listOpen && <View pointerEvents="box-none" style={styles.listOverlay}>
          <Pressable style={[styles.listBackdrop, { bottom: insets.bottom + 84 }]} onPress={closeList} />
          <Animated.View style={[styles.listSheet, { height: Math.min(screenHeight * 0.73, 680), backgroundColor: surface, paddingBottom: Math.max(insets.bottom + 76, 88), transform: [{ translateY: listTranslateY }] }]}>
            <View style={styles.sheetHandleArea} {...listSheetPan.panHandlers}><View style={[styles.sheetHandle, { backgroundColor: isDark ? '#55555C' : '#D7D7DE' }]} /></View>
            <View style={styles.sheetHeader}>
              <View><Text style={[styles.sheetTitle, { color: textColor }]}>{sortMode === 'best' ? 'Best here' : sortMode === 'nearest' ? 'Nearest' : 'Top rated'}</Text><Text style={[styles.sheetSubtitle, { color: secondary }]}>Businesses visible on this map</Text></View>
              <Text style={[styles.totalCount, { color: secondary }]}>{listRows.length} {listRows.length === 1 ? 'business' : 'businesses'}</Text>
              <TouchableOpacity onPress={closeList} accessibilityLabel="Close business list" style={styles.sheetClose}><Feather name="x" size={18} color={secondary} /></TouchableOpacity>
            </View>
            <View style={[styles.sortRow, { borderBottomColor: outline }]}>
              <SortButton title="Best here" active={sortMode === 'best'} onPress={() => setSortMode('best')} isDark={isDark} />
              <SortButton title="Nearest" active={sortMode === 'nearest'} onPress={() => setSortMode('nearest')} isDark={isDark} />
              <SortButton title="Top rated" active={sortMode === 'rated'} onPress={() => setSortMode('rated')} isDark={isDark} />
            </View>
            <FlatList
              data={listRows} keyExtractor={row => row.biz.id} renderItem={renderBusinessRow}
              keyboardShouldPersistTaps="handled" contentContainerStyle={listRows.length ? styles.listContent : styles.emptyList}
              ListEmptyComponent={<View style={styles.emptyState}>{listLoading ? <ActivityIndicator color={PURPLE} /> : <><Feather name="map" size={26} color={secondary} /><Text style={[styles.emptyTitle, { color: textColor }]}>No businesses in this map view</Text><Text style={[styles.emptyBody, { color: secondary }]}>Move the map to another area or change the filters.</Text></>}</View>}
            />
          </Animated.View>
      </View>}

      <Modal visible={detailOpen && !!selected} transparent animationType="slide" presentationStyle="overFullScreen" onRequestClose={closeDetails}>
        <View style={styles.modalRoot}>
          <Pressable style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.42)' }]} onPress={closeDetails} />
          {selected && <View style={[styles.detailSheet, { backgroundColor: surface, paddingBottom: Math.max(insets.bottom, 14) }]}>
            <View style={styles.sheetHandleArea} {...detailSheetPan.panHandlers}><View style={[styles.sheetHandle, { backgroundColor: isDark ? '#55555C' : '#D7D7DE' }]} /></View>
            <View style={styles.detailActions}>
              <TouchableOpacity style={[styles.iconButton, { backgroundColor: canvas }]} onPress={closeDetails} accessibilityLabel="Back to business list"><Feather name="chevron-down" size={19} color={textColor} /></TouchableOpacity>
              <View style={{ flex: 1 }} />
              <TouchableOpacity style={[styles.iconButton, { backgroundColor: canvas }]} onPress={() => void toggleSaved(selected)} disabled={savingId === selected.id} accessibilityLabel={savedIds.has(selected.id) ? 'Remove from saved businesses' : 'Save business'}><Feather name="heart" size={18} color={savedIds.has(selected.id) ? '#D64B62' : textColor} /></TouchableOpacity>
              <TouchableOpacity style={[styles.iconButton, { backgroundColor: canvas }]} onPress={() => void openCall(selected)} accessibilityLabel="Call business"><Feather name="phone" size={17} color={textColor} /></TouchableOpacity>
              <TouchableOpacity style={[styles.iconButton, { backgroundColor: canvas }]} onPress={() => void openDirections(selected)} accessibilityLabel="Get directions"><Feather name="navigation" size={18} color={textColor} /></TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.detailCover}>
                {selected.cover_url ? <Image source={{ uri: selected.cover_url }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <View style={[StyleSheet.absoluteFill, styles.coverFallback]}><Feather name="map" size={34} color="rgba(108,85,232,0.42)" /></View>}
              </View>
              <View style={[styles.profileStripe, { backgroundColor: surface }]}>
                <Logo biz={selected} size={68} large />
                <View style={styles.profileInfo}>
                  <Text numberOfLines={2} style={[styles.detailName, { color: textColor }]}>{displayName(selected)}</Text>
                  {!!selected.category && <Text style={[styles.detailCategory, { color: secondary }]}>{selected.category}</Text>}
                  <View style={styles.metaRow}><Feather name="star" size={14} color="#E5A323" /><Text style={[styles.metaText, { color: textColor }]}>{selected.avg_rating != null ? selected.avg_rating.toFixed(1) : 'New'}</Text>{selected.review_count != null && <Text style={[styles.metaText, { color: secondary }]}>· {selected.review_count.toLocaleString()} reviews</Text>}</View>
                </View>
              </View>
              {!!selected.gbp_address && <View style={[styles.addressLine, { borderTopColor: outline }]}><Feather name="map-pin" size={16} color={PURPLE} /><Text style={[styles.addressText, { color: secondary }]}>{selected.gbp_address}</Text></View>}
              <View style={styles.detailButtons}>
                <TouchableOpacity style={styles.primaryDetailButton} onPress={() => { closeDetails(); closeList(); router.push(`/business/${selected.id}`); }} activeOpacity={0.85}><Text style={styles.primaryDetailText}>View business</Text><Feather name="arrow-up-right" size={16} color="#FFFFFF" /></TouchableOpacity>
                <TouchableOpacity style={[styles.secondaryDetailButton, { borderColor: outline }]} onPress={() => void openDirections(selected)} activeOpacity={0.8}><Feather name="navigation" size={16} color={PURPLE} /><Text style={[styles.secondaryDetailText, { color: textColor }]}>Directions</Text></TouchableOpacity>
                <TouchableOpacity style={[styles.secondaryDetailButton, { borderColor: outline }]} onPress={() => void openCall(selected)} activeOpacity={0.8} accessibilityLabel="Call business"><Feather name="phone" size={16} color={PURPLE} /><Text style={[styles.secondaryDetailText, { color: textColor }]}>Call</Text></TouchableOpacity>
              </View>
            </ScrollView>
          </View>}
        </View>
      </Modal>
    </View>
  );
}

function Logo({ biz, size, large = false }: { biz: Business; size: number; large?: boolean }) {
  return <View style={[styles.logoFrame, { width: size, height: size, borderRadius: large ? 16 : 13 }]}>{biz.logo_url ? <Image source={{ uri: biz.logo_url }} style={styles.logoImage} /> : <Text style={[styles.logoInitials, large && { fontSize: 19 }]}>{initials(displayName(biz))}</Text>}</View>;
}

function CategoryChip({ label, selected, onPress, isDark }: { label: string; selected: boolean; onPress: () => void; isDark: boolean }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={selected && label !== 'All' ? `${label}, selected. Tap to clear filter` : `Filter by ${label}`} onPress={onPress} activeOpacity={0.78} style={[styles.categoryChip, { backgroundColor: selected ? PURPLE : isDark ? '#1C1C1E' : '#FFFFFF', borderColor: selected ? PURPLE : isDark ? '#38383D' : BORDER }]}>
    <Text numberOfLines={1} style={[styles.categoryChipText, { color: selected ? '#FFFFFF' : isDark ? '#F6F6F8' : INK }]}>{label}</Text>
    {selected && label !== 'All' && <Feather name="x" size={13} color="#FFFFFF" />}
  </TouchableOpacity>;
}

function SortButton({ title, active, onPress, isDark }: { title: string; active: boolean; onPress: () => void; isDark: boolean }) {
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.sortButton, { backgroundColor: active ? (isDark ? 'rgba(108,85,232,0.22)' : '#F0EDFF') : 'transparent' }]} activeOpacity={0.8}><Text style={[styles.sortButtonText, { color: active ? PURPLE : isDark ? '#A4A4AD' : MUTED, fontWeight: active ? '600' : '500' }]}>{title}</Text></TouchableOpacity>;
}

const styles = StyleSheet.create({
  topControls: { position: 'absolute', left: 0, right: 0, gap: 10, zIndex: 20, elevation: 20 },
  suggestionsPanel: { position: 'absolute', top: 62, left: 20, right: 20, zIndex: 30, elevation: 12, maxHeight: 360, borderWidth: 1, borderRadius: 16, overflow: 'hidden', shadowColor: '#111827', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.14, shadowRadius: 12 },
  suggestionStatus: { height: 54, justifyContent: 'center', alignItems: 'center' },
  suggestionEmpty: { paddingHorizontal: 16, paddingVertical: 18, fontSize: 13 },
  suggestionRow: { minHeight: 68, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 11, borderBottomWidth: StyleSheet.hairlineWidth },
  suggestionText: { flex: 1, minWidth: 0, gap: 4 },
  suggestionRating: { fontSize: 12, fontWeight: '600' },
  suggestionReviews: { fontSize: 11 },
  suggestionDistance: { marginLeft: 5, fontSize: 11, fontWeight: '500' },
  categories: { gap: 8, paddingHorizontal: 20, paddingVertical: 1 },
  categoryChip: { minHeight: 36, borderRadius: 10, borderWidth: 1, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 6, shadowColor: '#111', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2 },
  categoryChipText: { fontSize: 12, fontWeight: '600' },
  clearCategory: { minHeight: 36, borderRadius: 10, paddingHorizontal: 11, flexDirection: 'row', gap: 4, alignItems: 'center' },
  clearCategoryText: { fontSize: 12, fontWeight: '600' },
  locationBanner: { position: 'absolute', left: 16, right: 86, minHeight: 38, borderRadius: 11, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 7, elevation: 3 },
  locationBannerText: { flex: 1, fontSize: 11 },
  coordinateNotice: { position: 'absolute', left: 16, right: 84, minHeight: 36, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, elevation: 2 },
  coordinateNoticeText: { flex: 1, fontSize: 10 },
  loading: { position: 'absolute', top: '48%', alignSelf: 'center', padding: 13, backgroundColor: '#FFFFFF', borderRadius: 14, elevation: 4 },
  markerStack: { alignItems: 'center', maxWidth: 190 },
  pinLabel: { minHeight: 29, maxWidth: 190, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: '#FFFFFF', borderColor: '#DCDCE4', borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pinLabelSelected: { backgroundColor: PURPLE, borderColor: PURPLE },
  pinName: { flexShrink: 1, fontSize: 10, fontWeight: '600' },
  pinRating: { fontSize: 9, fontWeight: '700', color: '#A96F00' },
  pinRatingSelected: { color: '#FFFFFF' },
  pinLabelStem: { width: 1, height: 5, backgroundColor: '#A4A4AD' },
  pinLabelStemSelected: { backgroundColor: PURPLE },
  markerPin: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  markerPinDot: { position: 'absolute', top: 9, width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' },
  clusterMarker: { width: 42, height: 42, borderRadius: 21, backgroundColor: PURPLE, borderWidth: 3, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', elevation: 4 },
  clusterText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  myLocation: { position: 'absolute', width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#111', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.16, shadowRadius: 6 },
  mapSelected: { position: 'absolute', left: 16, right: 16, minHeight: 72, borderRadius: 18, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 9, elevation: 5 },
  mapSelectedBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  cardPosition: { fontSize: 9, marginTop: 2 },
  closeMapSelected: { padding: 8 },
  resultsButton: { position: 'absolute', alignSelf: 'center', minHeight: 52, borderRadius: 15, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 10, elevation: 5, shadowColor: '#111', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.2, shadowRadius: 8 },
  resultsButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  resultCount: { minWidth: 25, height: 25, paddingHorizontal: 5, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  resultCountText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(17,17,20,0.26)' },
  listOverlay: { ...StyleSheet.absoluteFill, zIndex: 30 },
  listBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(17,17,20,0.26)' },
  listSheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, overflow: 'hidden', zIndex: 1 },
  sheetHandleArea: { height: 26, alignItems: 'center', justifyContent: 'center' },
  sheetHandle: { width: 36, height: 4, borderRadius: 2 },
  sheetHeader: { paddingTop: 7, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: 21, fontWeight: '700', letterSpacing: -0.3 },
  sheetSubtitle: { fontSize: 12, marginTop: 3 },
  totalCount: { fontSize: 12, fontWeight: '600', marginLeft: 'auto', marginRight: 8 },
  sheetClose: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#F2F2F5', alignItems: 'center', justifyContent: 'center' },
  sortRow: { minHeight: 47, flexDirection: 'row', alignItems: 'center', gap: 5, borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: 3 },
  sortButton: { minHeight: 34, paddingHorizontal: 11, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  sortButtonText: { fontSize: 12 },
  locationHint: { minHeight: 40, flexDirection: 'row', gap: 7, alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: BORDER },
  locationHintText: { flex: 1, fontSize: 11 },
  enableText: { color: PURPLE, fontSize: 12, fontWeight: '700' },
  listContent: { paddingBottom: 8 },
  businessRow: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 11 },
  logoFrame: { width: 52, height: 52, borderRadius: 13, overflow: 'hidden', backgroundColor: '#EEEAFE', alignItems: 'center', justifyContent: 'center' },
  logoImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  logoInitials: { color: PURPLE, fontSize: 15, fontWeight: '700' },
  businessText: { flex: 1, gap: 4 },
  businessName: { fontSize: 14, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 11 },
  categoryLine: { fontSize: 11 },
  rowAction: { width: 38, height: 42, alignItems: 'center', justifyContent: 'center' },
  emptyList: { flexGrow: 1, justifyContent: 'center' },
  emptyState: { alignItems: 'center', gap: 9, paddingHorizontal: 28 },
  emptyTitle: { fontSize: 16, fontWeight: '600' },
  emptyBody: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  detailSheet: { maxHeight: '82%', borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden' },
  detailActions: { height: 48, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 9 },
  iconButton: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  detailCover: { height: 178, marginTop: 7, backgroundColor: '#F0EDFF' },
  coverFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#F0EDFF' },
  profileStripe: { flexDirection: 'row', gap: 13, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 16, marginTop: -1 },
  profileInfo: { flex: 1, justifyContent: 'center', gap: 5 },
  detailName: { fontSize: 18, lineHeight: 22, fontWeight: '700', letterSpacing: -0.3 },
  detailCategory: { fontSize: 12 },
  addressLine: { marginHorizontal: 20, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, paddingBottom: 5, flexDirection: 'row', gap: 9, alignItems: 'flex-start' },
  addressText: { flex: 1, fontSize: 13, lineHeight: 19 },
  detailButtons: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 15 },
  primaryDetailButton: { flex: 1, minHeight: 48, borderRadius: 13, backgroundColor: PURPLE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  primaryDetailText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  secondaryDetailButton: { minHeight: 48, borderRadius: 13, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  secondaryDetailText: { fontSize: 13, fontWeight: '600' },
});
