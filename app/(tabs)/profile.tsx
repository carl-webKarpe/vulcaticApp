import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { FadeIn } from '@/components/FadeIn';
import { Hero, IconBadge } from '@/components/Hero';
import { PostList } from '@/components/PostList';
import { useAuth } from '@/lib/auth';
import { LANG_LABEL, useLang, type Lang } from '@/lib/i18n';
import { useOnboarding } from '@/lib/onboarding';
import { supabase } from '@/lib/supabase';
import { useTheme, type TintName } from '@/lib/theme';
import { ROLE_LABEL } from '@/lib/types';

function Version() {
  const t = useTheme();
  return <Text style={[styles.version, { color: t.muted }]}>Vulcatic version {Constants.expoConfig?.version}</Text>;
}

function confirmSignOut() {
  if (Platform.OS === 'web') {
    if (window.confirm('Sign out of Vulcatic?')) supabase.auth.signOut();
    return;
  }
  Alert.alert('Sign out?', 'You can sign back in any time.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: () => supabase.auth.signOut() },
  ]);
}

export default function Profile() {
  const t = useTheme();
  const { lang, setLang, s } = useLang();
  const { replayOnboarding } = useOnboarding();
  const { session, profile, isAdmin } = useAuth();
  const userId = session?.user.id;

  const langRow = (
    <View style={styles.langRow}>
      <Text style={[styles.langLabel, { color: t.text, fontFamily: t.fonts.semibold }]}>{s.languageLabel}</Text>
      <View style={styles.langPills}>
        {(['en', 'tl', 'ceb'] as Lang[]).map((code) => {
          const active = lang === code;
          return (
            <Pressable
              key={code}
              onPress={() => setLang(code)}
              style={[
                styles.langPill,
                { backgroundColor: active ? t.primary : t.surface, borderColor: active ? t.primary : t.border },
              ]}
            >
              <Text style={{ color: active ? t.onPrimary : t.text, fontSize: 12.5, fontFamily: t.fonts.semibold }}>
                {LANG_LABEL[code]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  if (!session)
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Hero gecko title="Stuck on the road?" text="Find and call roadside help anytime—no account needed.">
          <Button title="Sign in or join" variant="sun" icon="arrow-forward" onPress={() => router.push('/sign-in')} />
        </Hero>

        <Text style={[styles.sectionEyebrow, { color: t.muted, fontFamily: t.fonts.bold }]}>JOIN OR EXPLORE</Text>
        <View style={[styles.menu, { backgroundColor: t.card, borderColor: t.border }]}>
          <Perk
            icon="camera-outline"
            tint="blue"
            title="Share with riders"
            text="Post photos and road tips in the feed."
            onPress={() => router.push('/feed')}
          />
          <View style={[styles.divider, { backgroundColor: t.border }]} />
          <Perk
            icon="flash-outline"
            tint="green"
            title="Fix tires on the road?"
            text="Join as a Vulcator and get on the map."
            onPress={() => router.push('/sign-in')}
          />
          <View style={[styles.divider, { backgroundColor: t.border }]} />
          <Perk
            icon="storefront-outline"
            tint="coral"
            title="Own a vulcanizing shop?"
            text="Let customers find your shop."
            onPress={() => router.push('/sign-in')}
          />
        </View>

        <Text style={[styles.sectionEyebrow, { color: t.muted, fontFamily: t.fonts.bold }]}>SUPPORT & PREFERENCES</Text>
        <View style={[styles.menu, { backgroundColor: t.card, borderColor: t.border }]}>
          <Row icon="chatbubble-ellipses-outline" tint="amber" title="Help & Support" onPress={() => router.push('/support')} />
          <View style={[styles.divider, { backgroundColor: t.border }]} />
          <Row icon="play-circle-outline" tint="green" title="How Vulcatic works" onPress={replayOnboarding} />
          <View style={[styles.divider, { backgroundColor: t.border }]} />
          <Row icon="shield-checkmark-outline" tint="blue" title="Privacy & Terms" onPress={() => router.push('/privacy')} />
          <View style={[styles.divider, { backgroundColor: t.border }]} />
          {langRow}
        </View>
        <Version />
      </ScrollView>
    );

  const username = profile?.username ?? '';

  const header = (
    <FadeIn style={styles.header}>
      <View style={[styles.profileCard, { backgroundColor: t.card, borderColor: t.border }]}>
        <Avatar name={username || '?'} path={profile?.avatar_url} size={72} geckoFallback />
        <Text style={[styles.username, { color: t.text, fontFamily: t.fonts.bold }]}>{username ? `@${username}` : ' '}</Text>
        <Text style={[styles.email, { color: t.muted, fontFamily: t.fonts.regular }]}>{session?.user.email}</Text>
        {profile && (
          <View style={styles.badgesRow}>
            <View style={[styles.rolePill, { backgroundColor: t.accentSoft }]}>
              <Text style={[styles.roleText, { color: t.accent, fontFamily: t.fonts.bold }]}>
                {isAdmin ? 'Admin' : ROLE_LABEL[profile.role]}
              </Text>
            </View>
            {profile.rider_type && (
              <View style={[styles.rolePill, { backgroundColor: t.surface }]}>
                <Text style={[styles.roleText, { color: t.muted, fontFamily: t.fonts.semibold }]}>
                  {profile.rider_type === 'tourist' ? 'Foreigner / Tourist' : 'Local'}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
      <View style={[styles.menu, { backgroundColor: t.card, borderColor: t.border }]}>
        <Row icon="create-outline" tint="green" title="Edit profile" onPress={() => router.push('/edit-profile')} />
        <View style={[styles.divider, { backgroundColor: t.border }]} />
        <Row icon="lock-closed-outline" tint="blue" title="Change password" onPress={() => router.push('/change-password')} />
        <View style={[styles.divider, { backgroundColor: t.border }]} />
        <Row icon="chatbubble-ellipses-outline" tint="amber" title="Help & Support" onPress={() => router.push('/support')} />
        <View style={[styles.divider, { backgroundColor: t.border }]} />
        <Row icon="play-circle-outline" tint="green" title="How Vulcatic works" onPress={replayOnboarding} />
        <View style={[styles.divider, { backgroundColor: t.border }]} />
        <Row icon="shield-checkmark-outline" tint="blue" title="Privacy & Terms" onPress={() => router.push('/privacy')} />
        <View style={[styles.divider, { backgroundColor: t.border }]} />
        {langRow}
        <View style={[styles.divider, { backgroundColor: t.border }]} />
        <Row icon="log-out-outline" tint="coral" title="Sign out" onPress={confirmSignOut} />
      </View>
      <Version />
      {!isAdmin && <Text style={[styles.sectionTitle, { color: t.text, fontFamily: t.fonts.bold }]}>My posts</Text>}
    </FadeIn>
  );

  // Admins have no feed, so no posts to list.
  if (isAdmin) return <ScrollView contentContainerStyle={styles.page}>{header}</ScrollView>;

  return (
    <PostList
      onlyUserId={userId}
      header={header}
      emptyTitle="Nothing here yet"
      emptyMessage="Your posts will show up here. Share your first photo!"
    />
  );
}

type Item = { icon: keyof typeof Ionicons.glyphMap; tint: TintName; title: string };

function Row({ icon, tint, title, onPress }: Item & { onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      <IconBadge icon={icon} tint={tint} />
      <Text style={[styles.rowTitle, { color: t.text }]}>{title}</Text>
      <Ionicons name="chevron-forward" size={20} color={t.muted} />
    </Pressable>
  );
}

function Perk({ icon, tint, title, text, onPress }: Item & { text: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.perkRow, pressed && onPress && { opacity: 0.65 }]}
    >
      <IconBadge icon={icon} tint={tint} />
      <View style={styles.flex}>
        <Text style={[styles.perkTitle, { color: t.text, fontFamily: t.fonts.bold }]}>{title}</Text>
        <Text style={[styles.perkText, { color: t.muted, fontFamily: t.fonts.regular }]}>{text}</Text>
      </View>
      {onPress && <Ionicons name="chevron-forward" size={18} color={t.muted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  perkRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, paddingVertical: 14 },
  page: { padding: 16, gap: 12, width: '100%', maxWidth: 600, alignSelf: 'center', paddingBottom: 40 },
  header: { gap: 14, marginBottom: 14 },
  profileCard: { alignItems: 'center', borderRadius: 16, borderWidth: 1, padding: 20 },
  username: { fontSize: 20, fontWeight: '700', marginTop: 10 },
  email: { fontSize: 13.5, marginTop: 2 },
  badgesRow: { flexDirection: 'row', gap: 6, marginTop: 10 },
  rolePill: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10 },
  roleText: { fontSize: 12, fontWeight: '700' },
  sectionEyebrow: { fontSize: 11.5, letterSpacing: 0.8, marginTop: 4, marginLeft: 4 },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  langLabel: { fontSize: 14, fontWeight: '600' },
  langPills: { flexDirection: 'row', gap: 6 },
  langPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  menu: { borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 4 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 54 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  rowTitle: { flex: 1, fontSize: 15, fontWeight: '600' },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, borderWidth: 1, padding: 14 },
  perkTitle: { fontSize: 16, fontWeight: '800' },
  perkText: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  version: { fontSize: 13, textAlign: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: '800' },
});
