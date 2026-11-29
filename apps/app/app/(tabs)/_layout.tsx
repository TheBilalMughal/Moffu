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
const H_MARGIN = 14;          // gap from screen edges
const CARD_W   = SCREEN_W - H_MARGIN * 2;
const TAB_W    = CARD_W / 5;  // 5 slots inside the card
const IND_W    = TAB_W - 6;   // indicator width per slot
const IND_H    = 52;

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

  const barBg  = isDark ? '#1C1C1E' : '#FFFFFF';
  const indBg  = isDark ? 'rgba(108,85,232,0.18)' : 'rgba(108,85,232,0.11)';
  const active  = '#6C55E8';
  const inactive = isDark ? 'rgba(255,255,255,0.38)' : '#9CA3AF';

  const initSlot  = state.index === 2 ? 0 : state.index;
  const indSlot   = useRef(new Animated.Value(initSlot)).current;
  const indScaleX = useRef(new Animated.Value(1)).current;
  const iconScales = useRef(state.routes.map(() => new Animated.Value(1))).current;
  const prevSlot  = useRef(initSlot);

  useEffect(() => {
    const nextSlot = state.index === 2 ? prevSlot.current : state.index;

    if (state.index !== 2) {
      Animated.spring(indSlot, {
        toValue: nextSlot,
        damping: 22,
        stiffness: 210,
        mass: 0.85,
        useNativeDriver: true,
      }).start();

      Animated.sequence([
        Animated.timing(indScaleX, { toValue: 1.16, duration: 85, useNativeDriver: true }),
        Animated.spring(indScaleX, { toValue: 1, damping: 10, stiffness: 240, useNativeDriver: true }),
      ]).start();

      prevSlot.current = nextSlot;
    }

    // Icon pop
    Animated.sequence([
      Animated.timing(iconScales[state.index], { toValue: 0.72, duration: 65, useNativeDriver: true }),
      Animated.spring(iconScales[state.index], { toValue: 1, damping: 7, stiffness: 300, useNativeDriver: true }),
    ]).start();
  }, [state.index]);

  // translateX offset: slot 0 → 0, slot N → TAB_W * N
  const indTranslateX = indSlot.interpolate({
    inputRange: [0, 1, 2, 3, 4],
    outputRange: [0, TAB_W, TAB_W * 2, TAB_W * 3, TAB_W * 4],
  });

  return (
    /*
     * Outer wrapper — transparent, full-width.
     * React Navigation measures this for bottom inset.
     * paddingBottom pushes the card above the home indicator + adds floating gap.
     */
    <View style={[styles.outer, { paddingBottom: insets.bottom + 10 }]}>

      {/* Floating card */}
      <View style={[styles.card, { backgroundColor: barBg }]}>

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
          const color     = isFocused ? active : inactive;

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
          };

          /* ── Scan ── */
          if (isScan) {
            return (
              <TouchableOpacity key={route.key} onPress={onPress} style={styles.tab} activeOpacity={0.85}>
                <Animated.View
                  style={[styles.scanBubble, { transform: [{ scale: iconScales[idx] }] }]}
                >
                  <Feather name="maximize" size={20} color="#fff" />
                </Animated.View>
                <Text style={[styles.label, { color }]}>{LABELS[route.name]}</Text>
              </TouchableOpacity>
            );
          }

          /* ── Normal tab ── */
          const icon  = ICONS[route.name] ?? 'circle';
          const label = LABELS[route.name] ?? route.name;

          return (
            <TouchableOpacity key={route.key} onPress={onPress} style={styles.tab} activeOpacity={0.75}>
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
  /* Transparent outer — full width, provides total height to React Nav */
  outer: {
    paddingHorizontal: H_MARGIN,
    paddingTop: 6,
    backgroundColor: 'transparent',
  },

  /* Floating card — all 4 corners rounded, shadow */
  card: {
    flexDirection: 'row',
    borderRadius: 26,
    paddingTop: 8,
    paddingBottom: 10,
    alignItems: 'flex-start',
    overflow: 'visible',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.13,
        shadowRadius: 20,
      },
      android: {
        elevation: 18,
      },
    }),
  },

  /* Sliding indicator inside card */
  indicator: {
    position: 'absolute',
    top: 6,
    width: IND_W,
    height: IND_H,
    borderRadius: 16,
  },

  /* Each tab slot */
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingTop: 2,
    paddingBottom: 2,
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

  /* Scan bubble — purple circle within the card */
  scanBubble: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#6C55E8',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -4,
    ...Platform.select({
      ios: {
        shadowColor: '#6C55E8',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.45,
        shadowRadius: 10,
      },
      android: {
        elevation: 10,
      },
    }),
  },
});
