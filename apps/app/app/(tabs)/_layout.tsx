import { Tabs } from 'expo-router';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';

// Icons as inline SVG text approximations using Unicode/text
function DiscoverIcon({ active }: { active: boolean }) {
  return <Text style={[styles.icon, active && styles.iconActive]}>⊞</Text>;
}
function NearbyIcon({ active }: { active: boolean }) {
  return <Text style={[styles.icon, active && styles.iconActive]}>⊙</Text>;
}
function RewardsIcon({ active }: { active: boolean }) {
  return <Text style={[styles.icon, active && styles.iconActive]}>✦</Text>;
}
function ProfileIcon({ active }: { active: boolean }) {
  return <Text style={[styles.icon, active && styles.iconActive]}>⊚</Text>;
}
function ScanIcon() {
  return <Text style={styles.scanIcon}>⊕</Text>;
}

function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.tabBar, { paddingBottom: insets.bottom + 8 }]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const isFocused = state.index === index;
        const isScan = route.name === 'scan';

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
        };

        if (isScan) {
          return (
            <TouchableOpacity key={route.key} onPress={onPress} style={styles.scanButton} activeOpacity={0.85}>
              <View style={styles.scanCircle}>
                <ScanIcon />
              </View>
            </TouchableOpacity>
          );
        }

        const label = options.tabBarLabel as string ?? route.name;
        const icons: Record<string, (a: boolean) => JSX.Element> = {
          index:   (a) => <DiscoverIcon active={a} />,
          nearby:  (a) => <NearbyIcon active={a} />,
          rewards: (a) => <RewardsIcon active={a} />,
          profile: (a) => <ProfileIcon active={a} />,
        };

        return (
          <TouchableOpacity key={route.key} onPress={onPress} style={styles.tab} activeOpacity={0.7}>
            {icons[route.name]?.(isFocused)}
            <Text style={[styles.tabLabel, isFocused && styles.tabLabelActive]}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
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
    backgroundColor: '#1A1A1A',
    borderTopWidth: 1,
    borderTopColor: '#2A2A2A',
    paddingTop: 10,
    alignItems: 'flex-end',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  icon: {
    fontSize: 20,
    color: '#ffffff40',
  },
  iconActive: {
    color: '#6C55E8',
  },
  tabLabel: {
    fontSize: 10,
    color: '#ffffff40',
    fontWeight: '500',
  },
  tabLabelActive: {
    color: '#6C55E8',
    fontWeight: '700',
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
  scanIcon: {
    fontSize: 28,
    color: '#ffffff',
  },
});
