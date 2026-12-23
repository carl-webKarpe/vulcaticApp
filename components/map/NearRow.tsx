import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { IconBadge } from '@/components/Hero';
import { callPlace, distanceKm, formatDistance, formatEta, KIND_LABEL, statusLabel, type Place } from '@/lib/places';
import { useTheme } from '@/lib/theme';

type Props = { place: Place; me: { lat: number; lng: number } | null; onPress: () => void; onRequest?: () => void };

/** One line in the "nearest help" list: tap to open, subtle Call icon, and single primary Request pill. */
export function NearRow({ place, me, onPress, onRequest }: Props) {
  const t = useTheme();
  const km = me ? distanceKm(me, place) : null;
  const details = [
    km !== null && `${formatDistance(km)} · ${formatEta(km)}`,
    place.is_busy ? 'Busy on a job' : statusLabel(place) ?? place.hours,
    place.address,
  ].filter(Boolean);
  return (
    <View style={[styles.row, { borderTopColor: t.border }]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${place.name}, ${KIND_LABEL[place.kind]}, ${details.join(', ')}`}
        style={({ pressed }) => [styles.main, pressed && { opacity: 0.6 }]}
      >
        {place.photo_path ? (
          <Avatar name={place.name} path={place.photo_path} size={44} />
        ) : (
          <IconBadge icon={place.kind === 'shop' ? 'build' : 'bicycle'} tint={place.kind === 'shop' ? 'coral' : 'green'} size={44} />
        )}
        <View style={styles.text}>
          <Text style={[styles.name, { color: t.text, fontFamily: t.fonts.bold }]} numberOfLines={1}>
            {place.name}
          </Text>
          <Text style={[styles.details, { color: t.muted, fontFamily: t.fonts.regular }]} numberOfLines={2}>
            {details.join(' · ')}
          </Text>
        </View>
      </Pressable>
      <View style={styles.actions}>
        {place.phone && (
          <Pressable
            onPress={() => callPlace(place.phone)}
            accessibilityRole="button"
            accessibilityLabel={`Call ${place.name}`}
            style={({ pressed }) => [
              styles.callCircle,
              { backgroundColor: t.surface, borderColor: t.border },
              pressed && { opacity: 0.75 },
            ]}
          >
            <Ionicons name="call-outline" size={18} color={t.text} />
          </Pressable>
        )}
        {onRequest && (
          <Pressable
            onPress={onRequest}
            accessibilityRole="button"
            accessibilityLabel={`Request ${place.name}`}
            style={({ pressed }) => [styles.reqBtn, { backgroundColor: t.primary }, pressed && { opacity: 0.88 }]}
          >
            <Text style={{ color: t.onPrimary, fontFamily: t.fonts.semibold, fontSize: 13 }}>Request</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  text: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700' },
  details: { fontSize: 12.5, lineHeight: 18, marginTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  callCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reqBtn: { height: 38, paddingHorizontal: 14, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
