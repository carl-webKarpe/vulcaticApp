import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { useLoop } from '@/lib/motion';
import { useTheme, type TintName } from '@/lib/theme';

type Props = { title?: string; text?: string; gecko?: boolean; children?: ReactNode };

/** Modern emerald-teal header card. With `gecko`, shows a subtle floating mascot badge on the right. */
export function Hero({ title, text, gecko, children }: Props) {
  const t = useTheme();
  const bob = useLoop(1800, true);

  return (
    <LinearGradient colors={t.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
      <View style={styles.topRow}>
        <View style={styles.copy}>
          {title && <Text style={[styles.title, { color: t.onHero, fontFamily: t.fonts.bold }]}>{title}</Text>}
          {text && <Text style={[styles.text, { color: t.onHeroMuted, fontFamily: t.fonts.regular }]}>{text}</Text>}
        </View>
        {gecko && (
          <Animated.View
            style={[
              styles.emblemWrap,
              {
                transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }],
              },
            ]}
          >
            <View style={styles.emblemInner}>
              <Image source={require('@/assets/images/gecko-head.png')} style={styles.gecko} contentFit="contain" accessible={false} />
            </View>
          </Animated.View>
        )}
      </View>

      {children}
    </LinearGradient>
  );
}

/** Icon in a sleek bordered squircle. */
export function IconBadge({ icon, tint, size = 42 }: { icon: keyof typeof Ionicons.glyphMap; tint: TintName; size?: number }) {
  const { bg, fg } = useTheme().tints[tint];
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size, borderRadius: size * 0.34, backgroundColor: bg, borderColor: `${fg}33`, borderWidth: 1 },
      ]}
    >
      <Ionicons name={icon} size={size * 0.5} color={fg} />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 18, padding: 18, gap: 12, overflow: 'hidden' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  copy: { flex: 1 },
  emblemWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(0, 177, 79, 0.22)',
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblemInner: {
    width: '100%',
    height: '100%',
    borderRadius: 27,
    backgroundColor: '#0F172A',
    borderWidth: 2,
    borderColor: '#00B14F',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  gecko: { width: 42, height: 42, marginTop: 4 },
  title: { fontSize: 20, fontWeight: '700', lineHeight: 26, letterSpacing: -0.2 },
  text: { fontSize: 14, lineHeight: 20, marginTop: 3 },
  badge: { alignItems: 'center', justifyContent: 'center' },
});
