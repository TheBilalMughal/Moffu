import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'nativewind';
import { useEffect } from 'react';

const THEME_KEY = '@moffu/theme';

export function useThemeInit() {
  const { setColorScheme } = useColorScheme();
  useEffect(() => {
    // Default to dark immediately, then override from storage
    setColorScheme('dark');
    AsyncStorage.getItem(THEME_KEY)
      .then(v => { if (v === 'light' || v === 'dark') setColorScheme(v); })
      .catch(() => {});
  }, []);
}

export function useThemeToggle() {
  const { colorScheme, setColorScheme } = useColorScheme();
  const isDark = colorScheme !== 'light';
  function toggle() {
    const next = isDark ? 'light' : 'dark';
    setColorScheme(next);
    AsyncStorage.setItem(THEME_KEY, next).catch(() => {});
  }
  return { isDark, toggle };
}
