import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/lib/theme';

const native = Platform.OS !== 'web';

/**
 * Sleek motion-graphic splash screen (about 2.2s):
 * Expanding radar rings, crisp emblem reveal, staggered brand typography,
 * and a subtle progress sweep. Tap anywhere to skip.
 */
export function Intro({ play, onFinish }: { play: boolean; onFinish?: () => void }) {
  const t = useTheme();
  const [done, setDone] = useState(false);

  const finish = () => {
    setDone(true);
    onFinish?.();
  };

  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const badge = useRef(new Animated.Value(0)).current;
  const words = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current;
  const cover = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!play) return;
    let active = true;

    const timing = (value: Animated.Value, toValue: number, duration: number, delay = 0, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(value, { toValue, duration, delay, easing, useNativeDriver: native });

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((calm) => {
        if (!active) return;
        if (calm) {
          [badge, words, bar].forEach((v) => v.setValue(1));
          timing(cover, 0, 280, 650).start(() => active && finish());
          return;
        }

        Animated.sequence([
          Animated.parallel([
            timing(badge, 1, 520, 0, Easing.out(Easing.back(1.35))),
            timing(ring1, 1, 1300, 120, Easing.out(Easing.quad)),
            timing(ring2, 1, 1300, 380, Easing.out(Easing.quad)),
            timing(words, 1, 460, 240),
            timing(bar, 1, 1350, 200, Easing.inOut(Easing.cubic)),
          ]),
          timing(cover, 0, 320, 350, Easing.in(Easing.cubic)),
        ]).start(() => active && finish());
      });

    return () => {
      active = false;
      [ring1, ring2, badge, words, bar, cover].forEach((v) => v.stopAnimation());
    };
  }, [play, ring1, ring2, badge, words, bar, cover]);

  if (done) return null;

  const pulseStyle = (v: Animated.Value) => ({
    opacity: v.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.42, 0] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.85, 2.3] }) }],
  });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: cover, zIndex: 50 }]}>
      <Pressable
        style={styles.fill}
        onPress={finish}
        accessibilityRole="button"
        accessibilityLabel="Vulcatic. Tap to skip the intro."
      >
        <LinearGradient colors={t.hero} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.fill}>
          {/* Subtle decorative ambient circles */}
          <View style={[styles.ambient, styles.ambientTop]} />
          <View style={[styles.ambient, styles.ambientBottom]} />

          <View style={styles.center}>
            <View style={styles.stage}>
              <Animated.View style={[styles.radarRing, { borderColor: '#34D399' }, pulseStyle(ring1)]} />
              <Animated.View style={[styles.radarRing, { borderColor: t.sun }, pulseStyle(ring2)]} />

              <Animated.View
                style={[
                  styles.badgeOuter,
                  {
                    opacity: badge.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
                    transform: [
                      { scale: badge.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
                      { translateY: badge.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
                    ],
                  },
                ]}
              >
                <View style={styles.badgeInner}>
                  <Image source={require('@/assets/images/gecko-head.png')} style={styles.emblem} contentFit="contain" />
                </View>
                <View style={[styles.liveDot, { backgroundColor: t.sun }]} />
              </Animated.View>
            </View>

            <Animated.View
              style={[
                styles.words,
                {
                  opacity: words,
                  transform: [{ translateY: words.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
                },
              ]}
            >
              <Text style={styles.name}>Vulcatic</Text>
              <Text style={styles.tagline}>Roadside help, right where you are</Text>

              <View style={styles.track}>
                <Animated.View
                  style={[
                    styles.trackFill,
                    {
                      backgroundColor: t.sun,
                      transform: [
                        {
                          translateX: bar.interpolate({ inputRange: [0, 1], outputRange: [-120, 0] }),
                        },
                      ],
                    },
                  ]}
                />
              </View>
            </Animated.View>
          </View>

          <View style={styles.footer}>
            <Text style={styles.skip}>Tap anywhere to continue</Text>
          </View>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  ambient: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.06)' },
  ambientTop: { width: 320, height: 320, top: -110, right: -90 },
  ambientBottom: { width: 260, height: 260, bottom: -90, left: -80 },
  stage: { width: 160, height: 160, alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  radarRing: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2,
  },
  badgeOuter: {
    width: 112,
    height: 112,
    borderRadius: 34,
    backgroundColor: 'rgba(255,255,255,0.16)',
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  badgeInner: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblem: { width: 64, height: 64 },
  liveDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    borderColor: '#0A3829',
  },
  words: { alignItems: 'center' },
  name: { color: '#FFFFFF', fontSize: 40, fontWeight: '900', letterSpacing: -0.6 },
  tagline: { color: 'rgba(255,255,255,0.86)', fontSize: 16, fontWeight: '600', marginTop: 6, textAlign: 'center' },
  track: {
    width: 120,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
    marginTop: 22,
  },
  trackFill: { width: '100%', height: '100%', borderRadius: 2 },
  footer: { paddingBottom: 36, alignItems: 'center' },
  skip: { color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '600', letterSpacing: 0.2 },
});
