import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const NEARBY = [
  { id: '1', name: 'The Burger Lab', distance: '0.2 km', category: 'Food', open: true },
  { id: '2', name: 'Brewed Awakening', distance: '0.5 km', category: 'Cafe', open: true },
  { id: '3', name: 'Kolachi Restaurant', distance: '0.8 km', category: 'Food', open: false },
  { id: '4', name: 'Gloria Jeans', distance: '1.1 km', category: 'Cafe', open: true },
  { id: '5', name: 'The Burger Lab DHA', distance: '1.4 km', category: 'Food', open: true },
];

export default function NearbyPage() {
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <View className="px-5 pt-4 pb-3">
        <Text className="text-white/50 text-sm">businesses near you</Text>
        <Text className="text-white text-2xl font-bold">nearby 📍</Text>
      </View>

      {/* Map placeholder */}
      <View className="mx-5 mb-4 h-40 bg-surface-raised border border-surface-border rounded-2xl items-center justify-center">
        <Text className="text-4xl mb-1">🗺️</Text>
        <Text className="text-white/40 text-sm">map coming soon</Text>
      </View>

      <View className="px-5 mb-2">
        <Text className="text-white/50 text-sm">{NEARBY.length} spots within 2 km</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View className="px-5 gap-3 pb-6">
          {NEARBY.map((biz) => (
            <TouchableOpacity
              key={biz.id}
              className="bg-surface-card border border-surface-border rounded-2xl p-4 flex-row items-center gap-3"
              activeOpacity={0.8}
            >
              <View className="w-12 h-12 rounded-xl bg-surface-raised items-center justify-center">
                <Text className="text-2xl">🏢</Text>
              </View>
              <View className="flex-1">
                <Text className="text-white font-semibold text-base">{biz.name}</Text>
                <Text className="text-white/40 text-xs">{biz.category} · {biz.distance}</Text>
              </View>
              <View className={`rounded-lg px-2 py-1 ${biz.open ? 'bg-green-500/20' : 'bg-red-500/20'}`}>
                <Text className={`text-xs font-bold ${biz.open ? 'text-green-400' : 'text-red-400'}`}>
                  {biz.open ? 'open' : 'closed'}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
