import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, Tabs, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { TabIcon, tabScreenOptions } from '@/components/TabIcon';
import { getReport } from '@/lib/admin';
import { useTheme } from '@/lib/theme';

const TABS: { name: string; route: string; title: string; label?: string; icon: 'grid' | 'checkmark-done' | 'people' | 'map' | 'person' }[] = [
  { name: 'index', route: '/admin', title: 'Admin dashboard', label: 'Dashboard', icon: 'grid' },
  { name: 'approvals', route: '/admin/approvals', title: 'Approvals', icon: 'checkmark-done' },
  { name: 'accounts', route: '/admin/accounts', title: 'Accounts', icon: 'people' },
  { name: 'map', route: '/admin/map', title: 'Map', icon: 'map' },
  { name: 'me', route: '/admin/me', title: 'My account', label: 'Me', icon: 'person' },
];

/** Responsive Admin navigation: Left Sidebar on tablet/desktop (>=768px), Bottom Tab Bar on phone. */
export default function AdminLayout() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const pathname = usePathname();
  const [waiting, setWaiting] = useState(0);

  useEffect(() => {
    let active = true;
    getReport()
      .then((r) => active && setWaiting(r.pending_accounts + r.pending_pins))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  const baseOptions = tabScreenOptions(t);

  return (
    <View style={[styles.root, { backgroundColor: t.background }]}>
      {isWide && (
        <View style={[styles.sidebar, { backgroundColor: t.card, borderRightColor: t.border }]}>
          <View style={styles.brand}>
            <Image source={require('@/assets/images/gecko-head.png')} style={styles.logo} contentFit="contain" />
            <View>
              <Text style={[styles.brandName, { color: t.text, fontFamily: t.fonts.bold }]}>Vulcatic</Text>
              <Text style={[styles.brandRole, { color: t.muted, fontFamily: t.fonts.medium }]}>Admin Console</Text>
            </View>
          </View>
          <View style={styles.navList}>
            {TABS.map((item) => {
              const active =
                item.route === '/admin'
                  ? pathname === '/admin' || pathname === '/admin/index'
                  : pathname.startsWith(item.route);
              const badge = item.name === 'approvals' && waiting > 0 ? waiting : null;
              return (
                <Pressable
                  key={item.name}
                  onPress={() => router.navigate(item.route as '/admin')}
                  style={({ pressed }) => [
                    styles.navItem,
                    active && { backgroundColor: t.accentSoft },
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Ionicons name={active ? item.icon : `${item.icon}-outline`} size={20} color={active ? t.accent : t.muted} />
                  <Text
                    style={[
                      styles.navLabel,
                      {
                        color: active ? t.accent : t.text,
                        fontFamily: active ? t.fonts.bold : t.fonts.medium,
                      },
                    ]}
                  >
                    {item.label ?? item.title}
                  </Text>
                  {badge !== null && (
                    <View style={[styles.badge, { backgroundColor: t.sun }]}>
                      <Text style={[styles.badgeText, { color: t.onSun, fontFamily: t.fonts.bold }]}>{badge}</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.content}>
        <Tabs
          screenOptions={{
            ...baseOptions,
            tabBarStyle: isWide ? { display: 'none' } : baseOptions.tabBarStyle,
          }}
        >
          {TABS.map(({ name, title, label, icon }) => (
            <Tabs.Screen
              key={name}
              name={name}
              options={{
                title,
                tabBarLabel: label ?? title,
                headerShown: name !== 'map',
                tabBarBadge: name === 'approvals' && waiting > 0 ? waiting : undefined,
                tabBarIcon: ({ focused }) => <TabIcon name={icon} focused={focused} />,
              }}
            />
          ))}
        </Tabs>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  sidebar: { width: 224, borderRightWidth: 1, padding: 16, gap: 20 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6, paddingTop: 4 },
  logo: { width: 34, height: 34 },
  brandName: { fontSize: 17, fontWeight: '700' },
  brandRole: { fontSize: 12 },
  navList: { gap: 4 },
  navItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 12 },
  navLabel: { flex: 1, fontSize: 14 },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  content: { flex: 1 },
});
