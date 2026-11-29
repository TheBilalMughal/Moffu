import { Tabs } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  Dimensions, Animated, Platform, Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import { supabase } from '@/lib/supabase';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

const { width: SCREEN_W } = Dimensions.get('window');
const H_MARGIN   = 14;
const H_PAD      = 10;
const CARD_W     = SCREEN_W - H_MARGIN * 2;
const TAB_W      = (CARD_W - H_PAD * 2) / 5;
const IND_W    = TAB_W;
const IND_H    = 60;

const ICONS: Record<string, React.ComponentProps<typeof Feather>['name']> = {
  index:   'compass',
  nearby:  'map-pin',
  rewards: 'gift',
  profile: 'user',
};

const LABELS: Record<string, string> = {
  index:   'Discover',
  nearby:  'Nearby',
  scan:    'Scan',
  rewards: 'Rewards',
  profile: 'Profile',
};

function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';

  const barBg   = isDark ? '#1C1C1E' : '#FFFFFF';
  const indBg   = isDark ? 'rgba(108,85,232,0.20)' : 'rgba(108,85,232,0.12)';
  const active  = '#6C55E8';
  const inactive = isDark ? 'rgba(255,255,255,0.38)' : '#9CA3AF';

  const initSlot  = state.index === 2 ? 0 : state.index;
  const indSlot   = useRef(new Animated.Value(initSlot)).current;
  const indScaleX = useRef(new Animated.Value(1)).current;
  // Hides indicator when scan tab is active
  const indOpacity = useRef(new Animated.Value(state.index === 2 ? 0 : 1)).current;
  const iconScales = useRef(state.routes.map(() => new Animated.Value(1))).current;
  const prevSlot    = useRef(initSlot);
  const [cardH, setCardH]       = useState(0);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      supabase
        .from('consumer_users')
        .select('avatar_url')
        .eq('id', user.id)
        .single()
        .then(({ data }) => { if (data?.avatar_url) setAvatarUri(data.avatar_url); });
    });
  }, []);

  useEffect(() => {
    if (state.index === 2) {
      // Scan selected — fade indicator out
      Animated.timing(indOpacity, { toValue: 0, duration: 130, useNativeDriver: true }).start();
    } else {
      // Fade indicator back in and slide to new slot
      Animated.timing(indOpacity, { toValue: 1, duration: 100, useNativeDriver: true }).start();

      Animated.spring(indSlot, {
        toValue: state.index,
        damping: 22,
        stiffness: 210,
        mass: 0.85,
        useNativeDriver: true,
      }).start();

      Animated.sequence([
        Animated.timing(indScaleX, { toValue: 1.16, duration: 85, useNativeDriver: true }),
        Animated.spring(indScaleX, { toValue: 1, damping: 10, stiffness: 240, useNativeDriver: true }),
      ]).start();

      prevSlot.current = state.index;
    }

    // Icon bounce on every tab press
    Animated.sequence([
      Animated.timing(iconScales[state.index], { toValue: 0.72, duration: 65, useNativeDriver: true }),
      Animated.spring(iconScales[state.index], { toValue: 1, damping: 7, stiffness: 300, useNativeDriver: true }),
    ]).start();
  }, [state.index]);

  const indTranslateX = indSlot.interpolate({
    inputRange: [0, 1, 2, 3, 4],
    outputRange: [0, TAB_W, TAB_W * 2, TAB_W * 3, TAB_W * 4],
  });

  return (
    /*
     * position: absolute → screen content fills behind the navbar.
     * pointerEvents="box-none" → transparent outer area lets touches
     * pass through to the content underneath.
     */
    <View
      pointerEvents="box-none"
      style={[styles.outer, { bottom: insets.bottom + 10 }]}
    >
      <View
        style={[styles.card, { backgroundColor: barBg }]}
        onLayout={(e) => setCardH(e.nativeEvent.layout.height)}
      >

        {/* Sliding indicator — top computed from measured card height */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            {
              top: cardH > 0 ? (cardH - IND_H) / 2 : 0,
              backgroundColor: indBg,
              left: H_PAD + TAB_W / 2 - IND_W / 2,
              opacity: indOpacity,
              transform: [{ translateX: indTranslateX }, { scaleX: indScaleX }],
            },
          ]}
        />

        {state.routes.map((route, idx) => {
          const isFocused = state.index === idx;
          const isScan    = route.name === 'scan';
          const color     = isFocused ? active : inactive;

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
          };

          /* ── Scan ── */
          if (isScan) {
            return (
              <TouchableOpacity key={route.key} onPress={onPress} style={styles.tab} activeOpacity={0.85}>
                <Animated.View style={[styles.scanBubble, { transform: [{ scale: iconScales[idx] }] }]}>
                  <Feather name="maximize" size={20} color="#fff" />
                </Animated.View>
                <Text style={[styles.label, { color }]}>{LABELS[route.name]}</Text>
              </TouchableOpacity>
            );
          }

          /* ── Profile tab with avatar ── */
          if (route.name === 'profile' && avatarUri) {
            return (
              <TouchableOpacity key={route.key} onPress={onPress} style={styles.tab} activeOpacity={0.75}>
                <View style={styles.iconZone}>
                  <Animated.View style={{ transform: [{ scale: iconScales[idx] }] }}>
                    <View style={[
                      styles.avatarRing,
                      isFocused && { borderColor: active },
                    ]}>
                      <Image source={{ uri: avatarUri }} style={styles.avatarImg} />
                    </View>
                  </Animated.View>
                </View>
                <Text style={[styles.label, { color }]}>{LABELS[route.name]}</Text>
              </TouchableOpacity>
            );
          }

          /* ── Normal tab ── */
          return (
            <TouchableOpacity key={route.key} onPress={onPress} style={styles.tab} activeOpacity={0.75}>
              <View style={styles.iconZone}>
                <Animated.View style={{ transform: [{ scale: iconScales[idx] }] }}>
                  <Feather name={ICONS[route.name] ?? 'circle'} size={22} color={color} />
                </Animated.View>
              </View>
              <Text style={[styles.label, { color }]}>{LABELS[route.name] ?? route.name}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index"   options={{ tabBarLabel: 'discover' }} />
      <Tabs.Screen name="nearby"  options={{ tabBarLabel: 'nearby' }} />
      <Tabs.Screen name="scan"    options={{ tabBarLabel: 'scan' }} />
      <Tabs.Screen name="rewards" options={{ tabBarLabel: 'rewards' }} />
      <Tabs.Screen name="profile" options={{ tabBarLabel: 'profile' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  /* Absolutely positioned outer — content renders behind it */
  outer: {
    position: 'absolute',
    left: H_MARGIN,
    right: H_MARGIN,
  },

  /* Floating card — all 4 corners rounded, strong shadow */
  card: {
    flexDirection: 'row',
    borderRadius: 60,
    paddingTop: 6,
    paddingBottom: 6,
    paddingHorizontal: 10,
    alignItems: 'center',
    overflow: 'visible',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.26,
        shadowRadius: 32,
      },
      android: {
        elevation: 32,
      },
    }),
  },

  /* Sliding indicator — top set dynamically from measured cardH */
  indicator: {
    position: 'absolute',
    width: IND_W,
    height: IND_H,
    borderRadius: 27,
  },

  /* Tab slot */
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconZone: {
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0.1,
  },

  /* Profile avatar in tab — ring wraps image, border shows outside */
  avatarRing: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 1,
  },
  avatarImg: {
    width: 21,
    height: 21,
    borderRadius: 10.5,
  },

  /* Scan bubble */
  scanBubble: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#6C55E8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 0,
    ...Platform.select({
      ios: {
        shadowColor: '#6C55E8',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.5,
        shadowRadius: 12,
      },
      android: { elevation: 10 },
    }),
  },
});
