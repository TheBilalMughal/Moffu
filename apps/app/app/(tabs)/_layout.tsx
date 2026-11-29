import { Tabs } from 'expo-router';
import { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Dimensions, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

const { width: SCREEN_W } = Dimensions.get('window');
const TAB_W   = SCREEN_W / 5;
const PILL_W  = 64;
const PILL_H  = 32;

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

  const bg       = isDark ? '#1A1A1A' : '#FFFFFF';
  const border   = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
  const inactive = isDark ? 'rgba(255,255,255,0.4)' : '#9CA3AF';
  const active   = '#6C55E8';
  const pillBg   = isDark ? 'rgba(108,85,232,0.20)' : 'rgba(108,85,232,0.13)';

  // Initial slot: if scan is active use 0, else use state.index
  const initSlot  = state.index === 2 ? 0 : state.index;
  const pillSlot  = useRef(new Animated.Value(initSlot)).current;
  const pillScaleX = useRef(new Animated.Value(1)).current;

  // Per-tab icon scale (bounces on press)
  const iconScales = useRef(
    state.routes.map(() => new Animated.Value(1))
  ).current;

  const prevIndex = useRef(state.index);

  useEffect(() => {
    const nextSlot = state.index === 2 ? prevIndex.current : state.index;
    if (state.index !== 2) {
      // Slide pill to new slot
      Animated.spring(pillSlot, {
        toValue: nextSlot,
        useNativeDriver: true,
        damping: 16,
        stiffness: 180,
        mass: 0.85,
      }).start();

      // Stretch in direction of motion then snap back
      const stretch = nextSlot > (prevIndex.current === 2 ? 0 : prevIndex.current) ? 1.18 : 1.18;
      Animated.sequence([
        Animated.timing(pillScaleX, { toValue: stretch, duration: 100, useNativeDriver: true }),
        Animated.spring(pillScaleX, { toValue: 1, damping: 10, stiffness: 220, useNativeDriver: true }),
      ]).start();
    }

    // Bounce the newly active icon
    if (state.index !== 2) {
      Animated.sequence([
        Animated.timing(iconScales[state.index], { toValue: 0.78, duration: 80, useNativeDriver: true }),
        Animated.spring(iconScales[state.index], { toValue: 1, damping: 8, stiffness: 300, useNativeDriver: true }),
      ]).start();
    }

    prevIndex.current = state.index;
  }, [state.index]);

  // translateX: pill base is left = TAB_W/2 - PILL_W/2 (slot 0 center)
  // For slot N: shift right by TAB_W * N
  const pillTranslateX = pillSlot.interpolate({
    inputRange: [0, 1, 2, 3, 4],
    outputRange: [0, TAB_W, TAB_W * 2, TAB_W * 3, TAB_W * 4],
  });

  return (
    <View style={[styles.bar, { backgroundColor: bg, borderTopColor: border, paddingBottom: insets.bottom + 6 }]}>
      {/* Sliding pill indicator */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.pill,
          {
            backgroundColor: pillBg,
            left: TAB_W / 2 - PILL_W / 2,
            transform: [{ translateX: pillTranslateX }, { scaleX: pillScaleX }],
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

        if (isScan) {
          return (
            <TouchableOpacity key={route.key} onPress={onPress} style={styles.scanSlot} activeOpacity={0.88}>
              <Animated.View style={[styles.scanCircle, { transform: [{ scale: iconScales[idx] }] }]}>
                <Feather name="maximize" size={21} color="#ffffff" />
              </Animated.View>
              <Text style={[styles.scanLabel, { color: isFocused ? active : inactive }]}>Scan</Text>
            </TouchableOpacity>
          );
        }

        const icon  = ICONS[route.name] ?? 'circle';
        const label = LABELS[route.name] ?? route.name;
        const color = isFocused ? active : inactive;

        return (
          <TouchableOpacity key={route.key} onPress={onPress} style={styles.tab} activeOpacity={0.75}>
            <View style={styles.iconZone}>
              <Animated.View style={{ transform: [{ scale: iconScales[idx] }] }}>
                <Feather name={icon} size={21} color={color} />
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
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    alignItems: 'flex-start',
    position: 'relative',
  },
  // Sliding pill behind active icon
  pill: {
    position: 'absolute',
    top: 6,
    width: PILL_W,
    height: PILL_H,
    borderRadius: 16,
  },
  // Regular tab: icon + label
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    paddingTop: 2,
  },
  iconZone: {
    width: PILL_W,
    height: PILL_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  // Scan FAB slot
  scanSlot: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    marginTop: -20,
    paddingTop: 2,
  },
  scanCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#6C55E8',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#6C55E8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 8,
  },
  scanLabel: {
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
});
