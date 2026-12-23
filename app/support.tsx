import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { FadeIn } from '@/components/FadeIn';
import { IconBadge } from '@/components/Hero';
import { useAuth } from '@/lib/auth';
import { useTheme, type TintName } from '@/lib/theme';

const TOPICS: { icon: keyof typeof Ionicons.glyphMap; tint: TintName; title: string; body: string }[] = [
  {
    icon: 'flash-outline',
    tint: 'amber',
    title: 'Booking & search delays',
    body: 'Use "Flat tire? Find help" on the map to see the Fastest Match card for the nearest open shop or mobile Vulcator. If a provider takes too long to answer, you can call them directly or cancel and pick another provider.',
  },
  {
    icon: 'refresh-circle-outline',
    tint: 'coral',
    title: 'Cancellations & rebooking',
    body: 'You can cancel a request any time while it is "Waiting for an answer" or "Accepted". If a provider declines or cancels, tap "Find another provider" on the request card to return to the map right away.',
  },
  {
    icon: 'wallet-outline',
    tint: 'green',
    title: 'Transparent pricing & payments',
    body: 'Every service price is set upfront by the shop or Vulcator with no hidden booking fees. Pay directly in cash or via their GCash number (shown in Requests once your booking is accepted).',
  },
  {
    icon: 'shield-checkmark-outline',
    tint: 'blue',
    title: 'Account security & privacy',
    body: 'Your mobile number and GPS pin are only shared with the specific provider you request. You can update your password any time in Profile → Change password, and all providers are verified by an admin before going live.',
  },
];

/** Customer & provider help center: FAQs, booking help, and direct support contact. */
export default function SupportScreen() {
  const t = useTheme();
  const { session, profile } = useAuth();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const emailSupport = () => {
    const version = Constants.expoConfig?.version ?? '2.0.3';
    const user = profile?.username ? `@${profile.username}` : 'Guest';
    const body = encodeURIComponent(`Hi Vulcatic Support,\n\nAccount: ${user}\nApp version: ${version}\n\nHow can we help?\n`);
    Linking.openURL(`mailto:support@vulcatic.app?subject=Vulcatic%20Support&body=${body}`);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.head}>
        <Text style={[styles.headTitle, { color: t.text, fontFamily: t.fonts.bold }]}>How can we help?</Text>
        <Text style={[styles.headSub, { color: t.muted, fontFamily: t.fonts.regular }]}>
          Quick answers for bookings, cancellations, payments, and account safety.
        </Text>
      </View>

      <FadeIn delay={60} style={styles.section}>
        <Text style={[styles.heading, { color: t.text }]}>Common questions</Text>
        {TOPICS.map((item, i) => {
          const open = openIndex === i;
          return (
            <Pressable
              key={item.title}
              onPress={() => setOpenIndex(open ? null : i)}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              style={[styles.card, t.shadows.card, { backgroundColor: t.card, borderColor: open ? t.accent : t.border }]}
            >
              <View style={styles.row}>
                <IconBadge icon={item.icon} tint={item.tint} size={40} />
                <Text style={[styles.cardTitle, { color: t.text }]}>{item.title}</Text>
                <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={t.muted} />
              </View>
              {open && <Text style={[styles.body, { color: t.muted }]}>{item.body}</Text>}
            </Pressable>
          );
        })}
      </FadeIn>

      <FadeIn delay={120} style={[styles.card, t.shadows.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[styles.cardTitle, { color: t.text }]}>Still need help?</Text>
        <Text style={[styles.body, { color: t.muted }]}>
          Reach our support team directly by email. Include your username or booking details so we can assist you faster.
        </Text>
        <Button title="Email Vulcatic Support" icon="mail-outline" variant="primary" onPress={emailSupport} />
        {session && (
          <Button title="View my requests" icon="receipt-outline" variant="outline" onPress={() => router.navigate('/requests')} />
        )}
      </FadeIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16, width: '100%', maxWidth: 600, alignSelf: 'center', paddingBottom: 40 },
  head: { gap: 4, paddingTop: 4 },
  headTitle: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  headSub: { fontSize: 14, lineHeight: 20 },
  section: { gap: 10 },
  heading: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTitle: { flex: 1, fontSize: 15, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 21 },
});
