import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useOnboarding } from '@/lib/onboarding';
import { useTheme } from '@/lib/theme';

const native = Platform.OS !== 'web';

type Slide = {
  key: string;
  tag: string;
  title: string;
  body: string;
  badgeIcon: keyof typeof Ionicons.glyphMap;
  bubbles: Array<{ icon: keyof typeof Ionicons.glyphMap; label: string; color: string }>;
};

const SLIDES: Slide[] = [
  {
    key: 'purpose',
    tag: 'SIARGAO ROADSIDE RESCUE',
    title: 'Flat tire? Tara, ayusin!',
    body: 'Stuck anywhere on the island? Find nearby solo Vulcators for fast roadside rescue or open vulcanizing shops near you.',
    badgeIcon: 'location',
    bubbles: [
      { icon: 'bicycle', label: 'Roadside', color: '#00B14F' },
      { icon: 'storefront', label: 'Shops', color: '#0284C7' },
    ],
  },
  {
    key: 'how',
    tag: '3 EASY STEPS',
    title: 'How Vulcatic works',
    body: 'Tap "Flat tire? Find help", pin your spot, pick your tire or bike issue, and book a Vulcator—or ride straight to a shop.',
    badgeIcon: 'construct',
    bubbles: [
      { icon: 'navigate', label: '1. Pin spot', color: '#0284C7' },
      { icon: 'build', label: '2. Pick issue', color: '#F59E0B' },
      { icon: 'checkmark-circle', label: '3. Get fixed', color: '#00B14F' },
    ],
  },
  {
    key: 'safety',
    tag: 'DAY & NIGHT PROTECTION',
    title: 'Live tracking & Night SOS',
    body: 'Watch your Vulcator arrive in real time, pay easily with Cash or GCash, and use 1-tap Night SOS on dark roads.',
    badgeIcon: 'shield-checkmark',
    bubbles: [
      { icon: 'map', label: 'Live ETA', color: '#00B14F' },
      { icon: 'qr-code', label: 'Cash / GCash', color: '#0284C7' },
      { icon: 'warning', label: 'Night SOS', color: '#EF4444' },
    ],
  },
];

export function Onboarding({ introDone }: { introDone: boolean }) {
  const { ready, active, showWelcome, completeOnboarding, dismissWelcome } = useOnboarding();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const t = useTheme();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);

  // Light ambient motion graphics (60fps native driver)
  const floatAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const pillFloat = useRef(new Animated.Value(0)).current;

  // Welcome overlay animation
  const welcomeOpacity = useRef(new Animated.Value(0)).current;
  const welcomeScale = useRef(new Animated.Value(0.8)).current;
  const confettiFloat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) return;
    setPage(0);

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
        Animated.timing(floatAnim, { toValue: 0, duration: 2000, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      ]),
    );
    const pillLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pillFloat, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
        Animated.timing(pillFloat, { toValue: 0, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      ]),
    );
    const pulseLoop = Animated.loop(
      Animated.timing(pulseAnim, { toValue: 1, duration: 2200, easing: Easing.out(Easing.quad), useNativeDriver: native }),
    );

    floatLoop.start();
    pillLoop.start();
    pulseLoop.start();

    return () => {
      floatLoop.stop();
      pillLoop.stop();
      pulseLoop.stop();
    };
  }, [active, floatAnim, pillFloat, pulseAnim]);

  useEffect(() => {
    if (!showWelcome) return;
    welcomeOpacity.setValue(0);
    welcomeScale.setValue(0.82);
    confettiFloat.setValue(0);

    Animated.parallel([
      Animated.timing(welcomeOpacity, { toValue: 1, duration: 280, useNativeDriver: native }),
      Animated.spring(welcomeScale, { toValue: 1, friction: 6, tension: 70, useNativeDriver: native }),
      Animated.timing(confettiFloat, {
        toValue: 1,
        duration: 2400,
        easing: Easing.out(Easing.quad),
        useNativeDriver: native,
      }),
    ]).start();

    const timer = setTimeout(() => {
      Animated.timing(welcomeOpacity, { toValue: 0, duration: 260, useNativeDriver: native }).start(() => {
        dismissWelcome();
      });
    }, 2500);

    return () => clearTimeout(timer);
  }, [showWelcome, welcomeOpacity, welcomeScale, confettiFloat, dismissWelcome]);

  if (!ready || !introDone) return null;

  const goToPage = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, nextIndex));
    setPage(clamped);
    scrollRef.current?.scrollTo({ x: clamped * width, animated: true });
  };

  const onMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
    if (idx !== page) setPage(idx);
  };

  if (showWelcome) {
    return (
      <Animated.View style={[StyleSheet.absoluteFill, styles.welcomeBackdrop, { opacity: welcomeOpacity, zIndex: 45 }]}>
        <Pressable style={styles.welcomePress} onPress={dismissWelcome}>
          <Animated.View
            style={[
              styles.confettiWrap,
              {
                transform: [
                  { translateY: confettiFloat.interpolate({ inputRange: [0, 1], outputRange: [-18, 12] }) },
                ],
              },
            ]}
          >
            <View style={[styles.confettiSquare, { backgroundColor: '#FF6B35', top: '26%', left: '18%', transform: [{ rotate: '18deg' }] }]} />
            <View style={[styles.confettiDot, { backgroundColor: '#38BDF8', top: '30%', left: '36%' }]} />
            <View style={[styles.confettiSquare, { backgroundColor: '#FACC15', top: '24%', left: '46%', width: 18, height: 18, transform: [{ rotate: '-14deg' }] }]} />
            <View style={[styles.confettiRibbon, { backgroundColor: '#00B14F', top: '22%', right: '24%', transform: [{ rotate: '28deg' }] }]} />
            <View style={[styles.confettiSquare, { backgroundColor: '#38BDF8', top: '42%', right: '14%', width: 20, height: 20, transform: [{ rotate: '24deg' }] }]} />
            <View style={[styles.confettiRibbon, { backgroundColor: '#FF6B35', top: '52%', right: '22%', transform: [{ rotate: '-25deg' }] }]} />
            <View style={[styles.confettiRibbon, { backgroundColor: '#38BDF8', top: '54%', left: '16%', transform: [{ rotate: '20deg' }] }]} />
            <View style={[styles.confettiDot, { backgroundColor: '#FACC15', top: '44%', right: '28%' }]} />
          </Animated.View>

          <Animated.View style={[styles.welcomeCenter, { transform: [{ scale: welcomeScale }] }]}>
            <View style={styles.welcomeTitleRow}>
              <Ionicons name="sparkles" size={24} color="#FACC15" />
              <Text style={[styles.welcomeTitle, { fontFamily: t.fonts.extrabold }]}>Welcome to Vulcatic!</Text>
              <Ionicons name="sparkles" size={24} color="#FACC15" />
            </View>

            <View style={styles.welcomeCircle}>
              <Image source={require('@/assets/images/gecko.png')} style={styles.welcomeGecko} contentFit="contain" />
            </View>

            <Text style={[styles.welcomeSub, { fontFamily: t.fonts.semibold }]}>Tap anywhere to explore the map</Text>
          </Animated.View>
        </Pressable>
      </Animated.View>
    );
  }

  if (!active) return null;

  const isLast = page === SLIDES.length - 1;
  const heroY = floatAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -9] });
  const pillY = pillFloat.interpolate({ inputRange: [0, 1], outputRange: [0, 6] });
  const pulseScale = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.48] });
  const pulseOpacity = pulseAnim.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.36, 0] });

  return (
    <View style={[StyleSheet.absoluteFill, styles.container, { zIndex: 45 }]}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top + 12, 24) }]}>
        {page > 0 ? (
          <Pressable
            onPress={() => goToPage(page - 1)}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Previous slide"
          >
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </Pressable>
        ) : (
          <View style={{ width: 42, height: 42 }} />
        )}
        <Text style={[styles.stepCounter, { fontFamily: t.fonts.bold }]}>
          {page + 1} / {SLIDES.length}
        </Text>
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
      >
        {SLIDES.map((slide, idx) => (
          <View key={slide.key} style={[styles.slide, { width }]}>
            <View style={styles.artStage}>
              <View style={styles.skyBlob} />
              <View style={styles.sunDisc} />
              <View style={styles.roadSweep} />

              {idx === 0 ? (
                <View style={styles.heroWrap}>
                  <Animated.View
                    style={[
                      styles.pulseRing,
                      { transform: [{ scale: pulseScale }], opacity: pulseOpacity },
                    ]}
                  />
                  <Animated.View style={{ transform: [{ translateY: heroY }] }}>
                    <Image source={require('@/assets/images/gecko.png')} style={styles.heroGecko} contentFit="contain" />
                  </Animated.View>
                  <Animated.View style={[styles.floatPill, { bottom: 18, left: 0, transform: [{ translateY: pillY }] }]}>
                    <Ionicons name="location" size={16} color="#00B14F" />
                    <Text style={[styles.floatPillText, { fontFamily: t.fonts.bold }]}>Siargao Rescue</Text>
                  </Animated.View>
                  <Animated.View style={[styles.floatPill, { top: 22, right: 0, transform: [{ translateY: heroY }] }]}>
                    <Ionicons name="flash" size={15} color="#F59E0B" />
                    <Text style={[styles.floatPillText, { fontFamily: t.fonts.bold }]}>Fast Dispatch</Text>
                  </Animated.View>
                </View>
              ) : (
                <View style={styles.heroWrap}>
                  <Animated.View
                    style={[
                      styles.pulseRing,
                      { transform: [{ scale: pulseScale }], opacity: pulseOpacity },
                    ]}
                  />
                  <Animated.View style={[styles.centerBadge, { transform: [{ translateY: heroY }] }]}>
                    <Ionicons name={slide.badgeIcon} size={50} color="#FFFFFF" />
                  </Animated.View>
                  {slide.bubbles.map((b, bIdx) => {
                    const pos =
                      bIdx === 0
                        ? { top: 14, left: -4 }
                        : bIdx === 1
                          ? { top: 14, right: -4 }
                          : { bottom: 14, alignSelf: 'center' as const };
                    return (
                      <Animated.View
                        key={b.label}
                        style={[styles.serviceBubble, pos, { transform: [{ translateY: bIdx % 2 === 0 ? pillY : heroY }] }]}
                      >
                        <View style={[styles.serviceIconCircle, { backgroundColor: `${b.color}1A` }]}>
                          <Ionicons name={b.icon} size={18} color={b.color} />
                        </View>
                        <Text style={[styles.serviceBubbleText, { fontFamily: t.fonts.bold }]}>{b.label}</Text>
                      </Animated.View>
                    );
                  })}
                </View>
              )}
            </View>

            <View style={styles.copyWrap}>
              <View style={styles.tagPill}>
                <Text style={[styles.tagText, { fontFamily: t.fonts.bold }]}>{slide.tag}</Text>
              </View>
              <Text style={[styles.slideTitle, { fontFamily: t.fonts.extrabold }]}>{slide.title}</Text>
              <Text style={[styles.slideBody, { fontFamily: t.fonts.regular }]}>{slide.body}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.bottomWrap, { paddingBottom: Math.max(insets.bottom + 20, 28) }]}>
        <View style={styles.dotsRow}>
          {SLIDES.map((s, i) => {
            const current = i === page;
            return current ? (
              <View key={s.key} style={styles.activeDotPill}>
                <Ionicons name="bicycle" size={14} color="#00B14F" />
              </View>
            ) : (
              <Pressable key={s.key} onPress={() => goToPage(i)} style={styles.dot} hitSlop={8} />
            );
          })}
        </View>

        <View style={styles.actionsRow}>
          <Pressable onPress={completeOnboarding} style={styles.skipBtn} hitSlop={10}>
            <Text style={[styles.skipText, { fontFamily: t.fonts.bold }]}>Skip</Text>
          </Pressable>

          <Pressable
            onPress={() => (isLast ? completeOnboarding() : goToPage(page + 1))}
            style={({ pressed }) => [styles.nextBtn, pressed && { opacity: 0.9 }]}
          >
            <Text style={[styles.nextText, { fontFamily: t.fonts.bold }]}>
              {isLast ? 'Get Started' : 'Next'}
            </Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: '#FFFFFF' },
  topBar: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 5,
  },
  stepCounter: { fontSize: 13, color: '#64748B' },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#00B14F',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#00B14F',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  slide: { flex: 1, justifyContent: 'center', paddingHorizontal: 26 },
  artStage: {
    height: 310,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 20,
  },
  skyBlob: {
    position: 'absolute',
    width: 290,
    height: 230,
    borderRadius: 120,
    backgroundColor: '#E6F9EE',
    transform: [{ rotate: '-8deg' }],
  },
  sunDisc: {
    position: 'absolute',
    width: 146,
    height: 146,
    borderRadius: 73,
    backgroundColor: '#FDE68A',
    top: 30,
    right: 36,
  },
  roadSweep: {
    position: 'absolute',
    width: 260,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FF7A1A',
    bottom: 24,
    right: 14,
    opacity: 0.9,
    transform: [{ rotate: '-6deg' }],
  },
  heroWrap: {
    width: 290,
    height: 264,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pulseRing: {
    position: 'absolute',
    width: 132,
    height: 132,
    borderRadius: 66,
    borderWidth: 2.5,
    borderColor: '#00B14F',
  },
  heroGecko: { width: 204, height: 224 },
  floatPill: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  floatPillText: { fontSize: 12.5, color: '#0F172A' },
  centerBadge: {
    width: 122,
    height: 122,
    borderRadius: 61,
    backgroundColor: '#0F172A',
    borderWidth: 4,
    borderColor: '#00B14F',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  serviceBubble: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  serviceIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceBubbleText: { fontSize: 12.5, color: '#0F172A' },
  copyWrap: { paddingHorizontal: 4, gap: 10 },
  tagPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  tagText: { fontSize: 11, letterSpacing: 0.6, color: '#15803D' },
  slideTitle: { fontSize: 27, lineHeight: 33, color: '#0F172A' },
  slideBody: { fontSize: 15.5, lineHeight: 23, color: '#475569' },
  bottomWrap: { paddingHorizontal: 26, gap: 22 },
  dotsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  dot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: '#CBD5E1' },
  activeDotPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skipBtn: { paddingVertical: 12, paddingHorizontal: 16 },
  skipText: { fontSize: 15.5, color: '#00B14F' },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#00B14F',
    paddingHorizontal: 26,
    paddingVertical: 14,
    borderRadius: 999,
    shadowColor: '#00B14F',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  nextText: { fontSize: 15.5, color: '#FFFFFF' },

  // Welcome celebratory overlay
  welcomeBackdrop: { backgroundColor: 'rgba(11, 20, 34, 0.78)' },
  welcomePress: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  confettiWrap: StyleSheet.absoluteFill,
  confettiSquare: { position: 'absolute', width: 22, height: 22, borderRadius: 6 },
  confettiDot: { position: 'absolute', width: 14, height: 14, borderRadius: 7 },
  confettiRibbon: { position: 'absolute', width: 28, height: 10, borderRadius: 5 },
  welcomeCenter: { alignItems: 'center', gap: 22 },
  welcomeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  welcomeTitle: { fontSize: 27, color: '#FFFFFF', textAlign: 'center' },
  welcomeCircle: {
    width: 196,
    height: 196,
    borderRadius: 98,
    backgroundColor: '#E6F9EE',
    borderWidth: 4,
    borderColor: '#00B14F',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#00B14F',
    shadowOpacity: 0.35,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  welcomeGecko: { width: 168, height: 180, marginTop: 12 },
  welcomeSub: { fontSize: 13.5, color: 'rgba(255,255,255,0.78)' },
});
