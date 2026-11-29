import { Tabs } from 'expo-router';
import { useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  Dimensions, Animated, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

const { width: SCREEN_W } = Dimensions.get('window');
const TAB_W = SCREEN_W / 5;

// Indicator covers the full tab slot (icon + label zone) minus a small side gap
const IND_W   = TAB_W - 10;
const IND_H   = 54;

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

  const barBg    = isDark ? '#1C1C1E' : '#FFFFFF';
  const indBg    = isDark ? 'rgba(108,85,232,0.17)' : 'rgba(108,85,232,0.10)';
  const active   = '#6C55E8';
  const inactive = isDark ? 'rgba(255,255,255,0.38)' : '#9CA3AF';

  // Slot index for the sliding indicator (skip scan=2, stay on last non-scan)
  const initSlot   = state.index === 2 ? 0 : state.index;
  const indSlot    = useRef(new Animated.Value(initSlot)).current;
  const indScaleX  = useRef(new Animated.Value(1)).current;

  // Per-icon scale (pop bounce on tap)
  const iconScales = useRef(state.routes.map(() => new Animated.Value(1))).current;

  const prevSlotRef = useRef(initSlot);

  useEffect(() => {
    const nextSlot = state.index === 2 ? prevSlotRef.current : state.index;

    if (state.index !== 2) {
      // Slide indicator
      Animated.spring(indSlot, {
        toValue: nextSlot,
        damping: 20,
        stiffness: 200,
        mass: 0.9,
        useNativeDriver: true,
      }).start();

      // Stretch in the direction of travel → snap back
      Animated.sequence([
        Animated.timing(indScaleX, { toValue: 1.14, duration: 90, useNativeDriver: true }),
        Animated.spring(indScaleX, { toValue: 1, damping: 10, stiffness: 240, useNativeDriver: true }),
      ]).start();

      prevSlotRef.current = nextSlot;
    }

    // Icon bounce on the pressed tab
    Animated.sequence([
      Animated.timing(iconScales[state.index], { toValue: 0.74, duration: 70, useNativeDriver: true }),
      Animated.spring(iconScales[state.index], { toValue: 1, damping: 7, stiffness: 300, useNativeDriver: true }),
    ]).start();
  }, [state.index]);

  // Translate X: slot 0 center → slot N center
  // Indicator left = TAB_W/2 - IND_W/2 (slot 0); offset = TAB_W * N
  const indTranslateX = indSlot.interpolate({
    inputRange: [0, 1, 2, 3, 4],
    outputRange: [0, TAB_W, TAB_W * 2, TAB_W * 3, TAB_W * 4],
  });

  return (
    <View
      style={[
        styles.wrapper,
        {
          paddingBottom: insets.bottom,
          backgroundColor: barBg,
          shadowColor: isDark ? '#000' : '#000',
        },
      ]}
    >
      {/* Sliding indicator */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.indicator,
          {
            backgroundColor: indBg,
            left: TAB_W / 2 - IND_W / 2,
            transform: [{ translateX: indTranslateX }, { scaleX: indScaleX }],
          },
        ]}
      />

      {state.routes.map((route, idx) => {
        const isFocused = state.index === idx;
        const isScan    = route.name === 'scan';

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
        };

        /* ── Scan FAB ── */
        if (isScan) {
          return (
            <TouchableOpacity
              key={route.key}
              onPress={onPress}
              style={styles.scanSlot}
              activeOpacity={0.88}
            >
              <Animated.View
                style={[styles.scanCircle, { transform: [{ scale: iconScales[idx] }] }]}
              >
                <Feather name="maximize" size={20} color="#fff" />
              </Animated.View>
              <Text style={[styles.label, { color: isFocused ? active : inactive, marginTop: 4 }]}>
                {LABELS[route.name]}
              </Text>
            </TouchableOpacity>
          );
        }

        /* ── Regular tab ── */
        const icon  = ICONS[route.name] ?? 'circle';
        const label = LABELS[route.name] ?? route.name;
        const color = isFocused ? active : inactive;

        return (
          <TouchableOpacity
            key={route.key}
            onPress={onPress}
            style={styles.tab}
            activeOpacity={0.75}
          >
            <View style={styles.iconZone}>
              <Animated.View style={{ transform: [{ scale: iconScales[idx] }] }}>
                <Feather name={icon} size={22} color={color} />
              </Animated.View>
            </View>
            <Text style={[styles.label, { color }]}>{label}</Text>
          </TouchableOpacity>
        );
      })}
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
  /* Floating card bar */
  wrapper: {
    flexDirection: 'row',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 8,
    alignItems: 'flex-start',
    // Shadow
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.10,
    shadowRadius: 16,
    elevation: 20,
    position: 'relative',
    overflow: 'visible',
  },

  /* Sliding pill behind active tab */
  indicator: {
    position: 'absolute',
    top: 6,
    width: IND_W,
    height: IND_H,
    borderRadius: 14,
  },

  /* Regular tab */
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 6,
  },
  iconZone: {
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10,
    fontWeight: '500',
    marginTop: 2,
    letterSpacing: 0.1,
  },

  /* Scan slot */
  scanSlot: {
    flex: 1,
    alignItems: 'center',
    marginTop: -18,
    paddingBottom: 6,
  },
  scanCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#6C55E8',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#6C55E8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.40,
    shadowRadius: 10,
    elevation: 10,
  },
});
