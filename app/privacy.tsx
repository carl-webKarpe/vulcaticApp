import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/lib/theme';

const SECTIONS = [
  {
    icon: 'location-outline' as const,
    title: '1. Location & GPS',
    body: 'Vulcatic uses your GPS location only while you are finding nearby shops, pinning a breakdown spot, or sharing live arrival tracking for an active request. We do not sell or share your location history with advertisers.',
  },
  {
    icon: 'person-outline' as const,
    title: '2. Account & Contact Details',
    body: 'Your name, mobile/WhatsApp number, and default vehicle are used only to pre-fill roadside requests and let your assigned Vulcator or Admin contact you during an active job or verification.',
  },
  {
    icon: 'card-outline' as const,
    title: '3. Payments & GCash QR',
    body: 'Repairs are paid directly between rider and Vulcator/Shop in Cash or via the provider’s GCash QR code. Vulcatic does not store your GCash PIN, bank credentials, or card numbers.',
  },
  {
    icon: 'camera-outline' as const,
    title: '4. Photos & Community Feed',
    body: 'Photos you attach to a breakdown request or post in the Siargao Riders Feed are stored securely to help Vulcators bring the right parts and help fellow riders.',
  },
  {
    icon: 'shield-checkmark-outline' as const,
    title: '5. Terms of Service & Safety',
    body: 'Vulcatic connects riders with independent Vulcators and vulcanizing shops in Siargao. Always park safely off the road, turn on hazard lights or Night SOS on dark roads, and confirm the rate before repair.',
  },
];

export default function PrivacyScreen() {
  const t = useTheme();
  return (
    <ScrollView contentContainerStyle={[styles.page, { backgroundColor: t.background }]}>
      <View style={[styles.hero, { backgroundColor: t.card, borderColor: t.border }]}>
        <View style={[styles.badge, { backgroundColor: t.accentSoft }]}>
          <Ionicons name="document-text-outline" size={24} color={t.accent} />
        </View>
        <Text style={[styles.title, { color: t.text, fontFamily: t.fonts.extrabold }]}>Privacy Policy & Terms</Text>
        <Text style={[styles.sub, { color: t.muted, fontFamily: t.fonts.regular }]}>
          How Vulcatic protects your location, contact details, and safety on Siargao roads.
        </Text>
      </View>

      {SECTIONS.map((s) => (
        <View key={s.title} style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
          <View style={styles.cardHeader}>
            <Ionicons name={s.icon} size={18} color={t.accent} />
            <Text style={[styles.cardTitle, { color: t.text, fontFamily: t.fonts.bold }]}>{s.title}</Text>
          </View>
          <Text style={[styles.cardBody, { color: t.muted, fontFamily: t.fonts.regular }]}>{s.body}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 18, paddingBottom: 40, gap: 12 },
  hero: { padding: 18, borderRadius: 16, borderWidth: 1, gap: 8 },
  badge: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22 },
  sub: { fontSize: 14, lineHeight: 20 },
  card: { padding: 16, borderRadius: 16, borderWidth: 1, gap: 6 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 15 },
  cardBody: { fontSize: 13.5, lineHeight: 20 },
});
