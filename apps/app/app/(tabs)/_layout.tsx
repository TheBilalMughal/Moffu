import { Tabs } from 'expo-router';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

const ICON_MAP: Record<string, React.ComponentProps<typeof Feather>['name']> = {
  index:   'compass',
  nearby:  'map-pin',
  rewards: 'gift',
  profile: 'user',
};

function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';

  const bg       = isDark ? '#1A1A1A' : '#FFFFFF';
  const border   = isDark ? '#2A2A2A' : '#E5E7EB';
  const inactive = isDark ? 'rgba(255,255,255,0.3)' : '#9CA3AF';
  const active   = '#6C55E8';

  return (
    <View style={[styles.tabBar, { backgroundColor: bg, borderTopColor: border, paddingBottom: insets.bottom + 8 }]}>
      {state.routes.map((route, index) => {
        const isFocused = state.index === index;
        const isScan    = route.name === 'scan';

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
        };

        if (isScan) {
          return (
            <TouchableOpacity key={route.key} onPress={onPress} style={styles.scanButton} activeOpacity={0.85}>
              <View style={styles.scanCircle}>
                <Feather name="maximize" size={22} color="#ffffff" />
              </View>
            </TouchableOpacity>
          );
        }

        const { options } = descriptors[route.key];
        const rawLabel = (options.tabBarLabel as string) ?? route.name;
        const label = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
        const color = isFocused ? active : inactive;
        const icon  = ICON_MAP[route.name] ?? 'circle';

        return (
          <TouchableOpacity key={route.key} onPress={onPress} style={styles.tab} activeOpacity={0.7}>
            <Feather name={icon} size={20} color={color} />
            <Text style={[styles.label, { color }]}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <CustomTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index"   options={{ tabBarLabel: 'discover' }} />
      <Tabs.Screen name="nearby"  options={{ tabBarLabel: 'nearby' }} />
      <Tabs.Screen name="scan"    options={{ tabBarLabel: 'scan' }} />
      <Tabs.Screen name="rewards" options={{ tabBarLabel: 'rewards' }} />
      <Tabs.Screen name="profile" options={{ tabBarLabel: 'profile' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 10,
    alignItems: 'flex-end',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  label: {
    fontSize: 10,
    fontWeight: '500',
  },
  scanButton: {
    flex: 1,
    alignItems: 'center',
    marginTop: -24,
  },
  scanCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#6C55E8',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#6C55E8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
});
