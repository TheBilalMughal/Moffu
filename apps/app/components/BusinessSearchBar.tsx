import Feather from '@expo/vector-icons/Feather';
import { useColorScheme } from 'nativewind';
import { Platform, StyleSheet, TextInput, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';

type BusinessSearchBarProps = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  onFocus?: () => void;
  onClear?: () => void;
  containerStyle?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

export function BusinessSearchBar({
  value,
  onChangeText,
  placeholder = 'Restaurants, cafes, hotels...',
  onFocus,
  onClear,
  containerStyle,
  accessibilityLabel = 'Search businesses',
}: BusinessSearchBarProps) {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';

  return (
    <View style={[styles.wrap, containerStyle]}>
      <View style={[styles.bar, { backgroundColor: isDark ? '#1E1A2E' : '#FFFFFF' }, !isDark && styles.shadow]}>
        <Feather name="search" size={17} color={isDark ? '#9CA3AF' : '#6B7280'} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={onFocus}
          placeholder={placeholder}
          placeholderTextColor={isDark ? '#9CA3AF' : '#6B7280'}
          style={[styles.input, { color: isDark ? '#FFFFFF' : '#111827' }]}
          accessibilityLabel={accessibilityLabel}
          returnKeyType="search"
        />
        {value.length > 0 && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={onClear ?? (() => onChangeText(''))}
            hitSlop={8}
          >
            <Feather name="x" size={16} color={isDark ? '#9CA3AF' : '#6B7280'} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 20, marginBottom: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 24, overflow: 'hidden' },
  shadow: {
    ...Platform.select({
      ios: { shadowColor: '#6C55E8', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.12, shadowRadius: 10 },
      android: { elevation: 4 },
    }),
  },
  input: { flex: 1, fontSize: 15 },
});
