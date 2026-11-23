import { View, Text, ScrollView, TextInput, TouchableOpacity, FlatList } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const CATEGORIES = ['🍕 food', '☕ cafes', '🏨 hotels', '💆 spa', '🎭 fun', '🛍️ shops'];

const PLACEHOLDER_BUSINESSES = [
  { id: '1', name: 'The Burger Lab', category: 'Food', rating: 4.8, reviews: 312, featured: true },
  { id: '2', name: 'Brewed Awakening', category: 'Cafe', rating: 4.6, reviews: 189, featured: false },
  { id: '3', name: 'Pearl Continental', category: 'Hotel', rating: 4.5, reviews: 892, featured: true },
  { id: '4', name: 'Kolachi Restaurant', category: 'Food', rating: 4.3, reviews: 541, featured: false },
  { id: '5', name: 'Gloria Jeans', category: 'Cafe', rating: 4.1, reviews: 267, featured: false },
];

function RatingStars({ rating }: { rating: number }) {
  return (
    <Text className="text-yellow-400 text-xs font-bold">
      {'★'.repeat(Math.round(rating))}{'☆'.repeat(5 - Math.round(rating))}
    </Text>
  );
}

export default function DiscoverPage() {
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      {/* Topbar */}
      <View className="px-5 pt-4 pb-3">
        <Text className="text-white/50 text-sm">find your next spot</Text>
        <Text className="text-white text-2xl font-bold">discover 🔍</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Search */}
        <View className="px-5 mb-4">
          <View className="bg-surface-raised border border-surface-border rounded-xl flex-row items-center px-4 py-3 gap-3">
            <Text className="text-white/40 text-base">🔍</Text>
            <TextInput
              placeholder="restaurants, cafes, hotels..."
              placeholderTextColor="#ffffff30"
              className="flex-1 text-white text-base"
            />
          </View>
        </View>

        {/* Categories */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-5" contentContainerClassName="px-5 gap-2">
          {CATEGORIES.map((cat) => (
            <TouchableOpacity key={cat} className="bg-surface-raised border border-surface-border rounded-xl px-4 py-2">
              <Text className="text-white text-sm font-medium">{cat}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Featured */}
        <View className="px-5 mb-2 flex-row items-center justify-between">
          <Text className="text-white font-bold text-lg">featured ✨</Text>
          <TouchableOpacity><Text className="text-brand-400 text-sm">see all</Text></TouchableOpacity>
        </View>

        {/* Business list */}
        <View className="px-5 gap-3 pb-6">
          {PLACEHOLDER_BUSINESSES.map((biz) => (
            <TouchableOpacity
              key={biz.id}
              className="bg-surface-card border border-surface-border rounded-2xl p-4"
              activeOpacity={0.8}
            >
              {/* Featured badge */}
              {biz.featured && (
                <View className="bg-brand-500 rounded-lg px-2.5 py-0.5 self-start mb-2">
                  <Text className="text-white text-xs font-bold">✨ featured</Text>
                </View>
              )}

              {/* Business avatar placeholder */}
              <View className="flex-row items-center gap-3 mb-2">
                <View className="w-12 h-12 rounded-xl bg-surface-raised items-center justify-center">
                  <Text className="text-2xl">🏢</Text>
                </View>
                <View className="flex-1">
                  <Text className="text-white font-semibold text-base">{biz.name}</Text>
                  <Text className="text-white/40 text-xs">{biz.category}</Text>
                </View>
                <View className="bg-brand-500/20 rounded-lg px-2 py-1">
                  <Text className="text-brand-300 text-xs font-bold">+10 pts</Text>
                </View>
              </View>

              {/* Rating */}
              <View className="flex-row items-center gap-2">
                <RatingStars rating={biz.rating} />
                <Text className="text-white font-semibold text-sm">{biz.rating}</Text>
                <Text className="text-white/40 text-xs">({biz.reviews} reviews)</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
