import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { useTheme, type Theme } from '@/lib/theme';

type Outlined = 'map' | 'receipt' | 'build' | 'bicycle' | 'briefcase' | 'images' | 'person' | 'grid' | 'checkmark-done' | 'people';

/** Tab icon: filled inside a soft pill when it is the open tab. */
export function TabIcon({ name, focused }: { name: Outlined; focused: boolean }) {
  const t = useTheme();
  return (
    <View style={[styles.pill, focused && { backgroundColor: t.accentSoft }]}>
      <Ionicons name={focused ? name : `${name}-outline`} size={23} color={focused ? t.accent : t.muted} />
    </View>
  );
}

/** Same look for the customer/owner tabs and the admin tabs. */
export const tabScreenOptions = (t: Theme) => ({
  tabBarActiveTintColor: t.accent,
  tabBarInactiveTintColor: t.muted,
  tabBarStyle: {
    backgroundColor: t.card,
    borderTopWidth: 1,
    borderTopColor: t.border,
    height: 68,
    paddingTop: 6,
  },
  tabBarLabelStyle: { fontSize: 11, fontWeight: '600' as const, fontFamily: t.fonts.semibold, marginTop: 2 },
  headerStyle: { backgroundColor: t.background },
  headerTitleStyle: { color: t.text, fontWeight: '700' as const, fontFamily: t.fonts.bold, fontSize: 18 },
  headerTitleAlign: 'center' as const,
  headerShadowVisible: false,
  sceneStyle: { backgroundColor: t.background },
});

const styles = StyleSheet.create({
  pill: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
