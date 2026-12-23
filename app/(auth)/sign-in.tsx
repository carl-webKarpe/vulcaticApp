import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { FadeIn } from '@/components/FadeIn';
import { IconBadge } from '@/components/Hero';
import { Notice } from '@/components/Notice';
import { TextField, type TextFieldRef } from '@/components/TextField';
import { resetPasswordRedirect, useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { LANG_LABEL, useLang, type Lang } from '@/lib/i18n';
import { VEHICLES, type Vehicle } from '@/lib/jobs';
import { supabase } from '@/lib/supabase';
import { useTheme, type TintName } from '@/lib/theme';
import type { RiderType, Role } from '@/lib/types';

type Mode = 'sign-in' | 'sign-up' | 'forgot';

const ROLES: { role: Role; icon: keyof typeof Ionicons.glyphMap; tint: TintName; title: string; hint: string }[] = [
  { role: 'user', icon: 'person', tint: 'blue', title: 'I need help', hint: 'Find someone to fix my tire' },
  { role: 'vulcator', icon: 'bicycle', tint: 'green', title: 'I fix tires on the road', hint: 'I go to the customer' },
  { role: 'shop', icon: 'build', tint: 'coral', title: 'I own a shop', hint: 'Customers come to me' },
];

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VEHICLE_STORAGE_KEY = '@vulcatic/default_vehicle';

export default function SignIn() {
  const t = useTheme();
  const { lang, setLang, s } = useLang();
  const { linkError, clearLinkError } = useAuth();
  const [mode, setMode] = useState<Mode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<Role>('user');

  // User sign-up fill-up fields
  const [riderType, setRiderType] = useState<RiderType>('local');
  const [defaultVehicle, setDefaultVehicle] = useState<Vehicle>('motorcycle');

  // Shared & Vulcator/Shop verification fill-up fields
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [serviceArea, setServiceArea] = useState('');
  const [gcash, setGcash] = useState('');

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; kind: 'error' | 'success' } | null>(null);
  const emailRef = useRef<TextFieldRef>(null);
  const passwordRef = useRef<TextFieldRef>(null);

  const TITLES: Record<Mode, { title: string; subtitle: string; button: string }> = {
    'sign-in': { title: s.signInTitle, subtitle: s.signInSub, button: 'Sign in' },
    'sign-up': { title: s.signUpTitle, subtitle: s.signUpSub, button: 'Create account' },
    forgot: { title: 'Forgot password?', subtitle: "Enter your email and we'll send you a reset link.", button: 'Send reset link' },
  };

  const copy = TITLES[mode];
  const shownMessage = message ?? (linkError ? { text: `That link didn't work: ${linkError}`, kind: 'error' as const } : null);
  const isOwnerRole = role === 'vulcator' || role === 'shop';

  const switchMode = (next: Mode) => {
    setMode(next);
    setMessage(null);
    clearLinkError();
  };

  const validate = (): string | null => {
    if (mode === 'sign-up') {
      if (!USERNAME_RE.test(username)) return 'Username must be 3–20 letters, numbers or _.';
      if (isOwnerRole) {
        if (fullName.trim().length < 2) return 'Please enter your full name for admin verification.';
        if (mobile.replace(/\D/g, '').length < 7) return 'Please enter a valid mobile number.';
        if (serviceArea.trim().length < 2) return 'Please enter your town or service area (e.g. General Luna).';
        if (gcash.trim() && gcash.replace(/\D/g, '').length < 7) return 'GCash number looks too short.';
      } else {
        if (mobile.trim() && mobile.replace(/\D/g, '').length < 7) return 'Mobile / WhatsApp number looks too short.';
      }
    }
    if (!EMAIL_RE.test(email.trim())) return 'Please enter a valid email address.';
    if (mode !== 'forgot' && password.length < 6) return 'Password must be at least 6 characters.';
    return null;
  };

  const submit = async () => {
    clearLinkError();
    const problem = validate();
    if (problem) {
      setMessage({ text: problem, kind: 'error' });
      return;
    }
    setMessage(null);
    setLoading(true);
    try {
      if (mode === 'sign-up') {
        if (!isOwnerRole) {
          await AsyncStorage.setItem(VEHICLE_STORAGE_KEY, defaultVehicle).catch(() => {});
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              username,
              role,
              rider_type: isOwnerRole ? null : riderType,
              full_name: fullName.trim() || null,
              mobile: mobile.trim() || null,
              service_area: isOwnerRole ? serviceArea.trim() || null : null,
              gcash: isOwnerRole ? gcash.trim() || null : null,
            },
          },
        });
        if (error) throw error;
        if (!data.session)
          setMessage({ text: 'Account created! Check your email to confirm it, then sign in.', kind: 'success' });
      } else if (mode === 'sign-in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: resetPasswordRedirect(),
        });
        if (error) throw error;
        setMessage({
          text: 'Check your email! Open the link on this phone to choose a new password.',
          kind: 'success',
        });
      }
    } catch (e) {
      setMessage({ text: friendlyError(e), kind: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: t.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.container}>
            {/* Language quick switcher */}
            <View style={styles.langRow}>
              {(['en', 'tl', 'ceb'] as Lang[]).map((code) => {
                const active = lang === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => setLang(code)}
                    style={[
                      styles.langPill,
                      { backgroundColor: active ? t.text : t.card, borderColor: active ? t.text : t.border },
                    ]}
                  >
                    <Text style={{ color: active ? t.card : t.muted, fontSize: 12, fontFamily: t.fonts.semibold }}>
                      {LANG_LABEL[code]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.brandHead}>
              <View style={[styles.logoBadge, { backgroundColor: t.accentSoft, borderColor: t.border }]}>
                <Image source={require('@/assets/images/gecko-head.png')} style={styles.logoImg} contentFit="contain" />
              </View>
              <Text style={[styles.brandTitle, { color: t.text, fontFamily: t.fonts.bold }]}>{copy.title}</Text>
              <Text style={[styles.brandSub, { color: t.muted, fontFamily: t.fonts.regular }]}>{copy.subtitle}</Text>
            </View>

            {mode !== 'forgot' && (
              <View style={[styles.tabs, { backgroundColor: t.surface, borderColor: t.border }]}>
                {(['sign-in', 'sign-up'] as const).map((m) => {
                  const active = mode === m;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => switchMode(m)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.tab,
                        active && [styles.tabActive, t.shadows.card, { backgroundColor: t.card }],
                      ]}
                    >
                      <Text style={[styles.tabText, { color: active ? t.text : t.muted }]}>
                        {m === 'sign-in' ? 'Sign in' : 'Create account'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <FadeIn delay={60} distance={10} style={styles.form}>
              {mode === 'sign-up' && (
                <View style={styles.roles} accessibilityRole="radiogroup">
                  {ROLES.map((r) => {
                    const active = role === r.role;
                    return (
                      <Pressable
                        key={r.role}
                        onPress={() => setRole(r.role)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: active }}
                        style={({ pressed }) => [
                          styles.role,
                          t.shadows.card,
                          { borderColor: active ? t.accent : t.border, backgroundColor: active ? t.accentSoft : t.card },
                          pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] },
                        ]}
                      >
                        <IconBadge icon={r.icon} tint={r.tint} />
                        <View style={styles.flex}>
                          <Text style={[styles.roleTitle, { color: t.text }]}>{r.title}</Text>
                          <Text style={{ color: active ? t.text : t.muted, fontSize: 13.5 }}>{r.hint}</Text>
                        </View>
                        <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={22} color={active ? t.accent : t.muted} />
                      </Pressable>
                    );
                  })}
                  {role !== 'user' && (
                    <Text style={{ color: t.muted, fontSize: 13.5, lineHeight: 19 }}>
                      An admin will verify your details before you can go on the map.
                    </Text>
                  )}
                </View>
              )}

              {/* User-only: Local vs Foreigner / Tourist toggle + quick fill-up */}
              {mode === 'sign-up' && !isOwnerRole && (
                <View style={[styles.sectionCard, { backgroundColor: t.card, borderColor: t.border }]}>
                  <Text style={[styles.sectionTitle, { color: t.text, fontFamily: t.fonts.bold }]}>Are you a local or tourist?</Text>
                  <View style={styles.riderRow}>
                    {(
                      [
                        { key: 'local', label: 'Local', icon: 'home-outline' },
                        { key: 'tourist', label: 'Foreigner / Tourist', icon: 'airplane-outline' },
                      ] as const
                    ).map((opt) => {
                      const on = riderType === opt.key;
                      return (
                        <Pressable
                          key={opt.key}
                          onPress={() => setRiderType(opt.key)}
                          style={[
                            styles.riderChip,
                            { borderColor: on ? t.primary : t.border, backgroundColor: on ? t.accentSoft : t.surface },
                          ]}
                        >
                          <Ionicons name={opt.icon} size={16} color={on ? t.accent : t.muted} />
                          <Text style={{ color: on ? t.accent : t.text, fontFamily: t.fonts.semibold, fontSize: 13 }}>
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <TextField
                    label="Full name (optional)"
                    icon="person-outline"
                    placeholder={riderType === 'tourist' ? 'e.g. Alex Smith' : 'e.g. Juan Dela Cruz'}
                    value={fullName}
                    onChangeText={setFullName}
                    maxLength={80}
                    autoCapitalize="words"
                  />
                  <TextField
                    label={riderType === 'tourist' ? 'Mobile / WhatsApp number' : 'Mobile number (recommended)'}
                    icon="call-outline"
                    placeholder={riderType === 'tourist' ? '+63 917 123 4567' : '0917 123 4567'}
                    keyboardType="phone-pad"
                    value={mobile}
                    onChangeText={setMobile}
                    maxLength={30}
                  />

                  <Text style={[styles.subLabel, { color: t.text, fontFamily: t.fonts.semibold }]}>Default vehicle</Text>
                  <View style={styles.vehicleRow}>
                    {(Object.keys(VEHICLES) as Vehicle[]).map((v) => {
                      const on = defaultVehicle === v;
                      return (
                        <Pressable
                          key={v}
                          onPress={() => setDefaultVehicle(v)}
                          style={[
                            styles.vehicleChip,
                            { borderColor: on ? t.primary : t.border, backgroundColor: on ? t.accentSoft : t.surface },
                          ]}
                        >
                          <Text style={{ color: on ? t.accent : t.muted, fontFamily: t.fonts.semibold, fontSize: 12.5 }}>
                            {VEHICLES[v]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Vulcator / Shop verification fill-up form */}
              {mode === 'sign-up' && isOwnerRole && (
                <View style={[styles.sectionCard, { backgroundColor: t.card, borderColor: t.border }]}>
                  <Text style={[styles.sectionTitle, { color: t.text, fontFamily: t.fonts.bold }]}>
                    {role === 'shop' ? 'Shop verification details' : 'Vulcator verification details'}
                  </Text>
                  <TextField
                    label="Full name *"
                    icon="person-outline"
                    placeholder="e.g. Marlon Santos"
                    value={fullName}
                    onChangeText={setFullName}
                    maxLength={80}
                    autoCapitalize="words"
                  />
                  <TextField
                    label="Mobile number *"
                    icon="call-outline"
                    placeholder="0917 123 4567"
                    keyboardType="phone-pad"
                    value={mobile}
                    onChangeText={setMobile}
                    maxLength={30}
                  />
                  <TextField
                    label="Service area / Town *"
                    icon="location-outline"
                    placeholder="e.g. General Luna, Dapa, Pilar"
                    value={serviceArea}
                    onChangeText={setServiceArea}
                    maxLength={80}
                    autoCapitalize="words"
                  />
                  <TextField
                    label="GCash number (optional)"
                    icon="wallet-outline"
                    placeholder="0917 123 4567"
                    keyboardType="phone-pad"
                    value={gcash}
                    onChangeText={setGcash}
                    maxLength={30}
                  />
                </View>
              )}

              {mode === 'sign-up' && (
                <TextField
                  label="Username"
                  icon="at"
                  placeholder="gecko_fan"
                  value={username}
                  onChangeText={(v) => setUsername(v.replace(/\s/g, ''))}
                  maxLength={20}
                  returnKeyType="next"
                  onSubmitEditing={() => emailRef.current?.focus()}
                  hint="3–20 letters, numbers or _"
                />
              )}
              <TextField
                ref={emailRef}
                label="Email"
                icon="mail-outline"
                placeholder="you@example.com"
                keyboardType="email-address"
                autoComplete="email"
                textContentType="emailAddress"
                value={email}
                onChangeText={setEmail}
                returnKeyType={mode === 'forgot' ? 'send' : 'next'}
                onSubmitEditing={() => (mode === 'forgot' ? submit() : passwordRef.current?.focus())}
              />
              {mode !== 'forgot' && (
                <TextField
                  ref={passwordRef}
                  label="Password"
                  icon="lock-closed-outline"
                  placeholder={mode === 'sign-up' ? 'At least 6 characters' : 'Your password'}
                  password
                  autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                  textContentType={mode === 'sign-up' ? 'newPassword' : 'password'}
                  value={password}
                  onChangeText={setPassword}
                  returnKeyType="go"
                  onSubmitEditing={submit}
                  hint={
                    mode === 'sign-up'
                      ? password.length >= 6
                        ? 'Good — 6+ characters'
                        : 'Use at least 6 characters'
                      : undefined
                  }
                />
              )}

              {mode === 'sign-in' && (
                <Pressable onPress={() => switchMode('forgot')} hitSlop={8} style={styles.forgot}>
                  <Text style={{ color: t.accent, fontWeight: '600' }}>Forgot password?</Text>
                </Pressable>
              )}

              {shownMessage && <Notice text={shownMessage.text} kind={shownMessage.kind} />}

              <Button title={copy.button} onPress={submit} loading={loading} />
              <View style={styles.securityRow}>
                <Ionicons name="shield-checkmark-outline" size={16} color={t.accent} />
                <Text style={[styles.securityText, { color: t.muted }]}>
                  Encrypted login · Your phone & location stay private
                </Text>
              </View>
            </FadeIn>

            <View style={styles.switchRow}>
              {mode === 'forgot' ? (
                <Pressable onPress={() => switchMode('sign-in')} hitSlop={8}>
                  <Text style={{ color: t.accent, fontWeight: '700' }}>← Back to sign in</Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => switchMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')} hitSlop={8}>
                  <Text style={{ color: t.muted, fontSize: 15 }}>
                    {mode === 'sign-in' ? 'New here? ' : 'Already have an account? '}
                    <Text style={{ color: t.accent, fontWeight: '700' }}>
                      {mode === 'sign-in' ? 'Create an account' : 'Sign in'}
                    </Text>
                  </Text>
                </Pressable>
              )}
            </View>
            <View style={styles.switchRow}>
              <Button title="Continue without an account" variant="ghost" icon="map-outline" onPress={() => router.replace('/')} />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1, paddingVertical: 16 },
  container: { padding: 16, width: '100%', maxWidth: 440, alignSelf: 'center' },
  langRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 4 },
  langPill: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 12, borderWidth: 1 },
  brandHead: { alignItems: 'center', paddingTop: 8, paddingBottom: 8, gap: 6 },
  logoBadge: { width: 56, height: 56, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  logoImg: { width: 36, height: 36 },
  brandTitle: { fontSize: 24, fontWeight: '700', letterSpacing: -0.3, textAlign: 'center' },
  brandSub: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 14, borderWidth: 1, marginTop: 12, gap: 4 },
  tab: { flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabActive: {},
  tabText: { fontSize: 14, fontWeight: '600' },
  form: { gap: 14, marginTop: 16 },
  roles: { gap: 10 },
  role: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderRadius: 14, padding: 14, minHeight: 62 },
  roleTitle: { fontSize: 16, fontWeight: '800' },
  sectionCard: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  sectionTitle: { fontSize: 14.5, fontWeight: '700' },
  subLabel: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  riderRow: { flexDirection: 'row', gap: 8 },
  riderChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  vehicleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  vehicleChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1.5 },
  forgot: { alignSelf: 'flex-end', marginTop: -4 },
  securityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 2 },
  securityText: { fontSize: 12, fontWeight: '600' },
  switchRow: { alignItems: 'center', marginTop: 20 },
});
