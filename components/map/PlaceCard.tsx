import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { useFavorites } from '@/lib/favorites';
import { avatarUrl } from '@/lib/supabase';
import { brand, useTheme } from '@/lib/theme';
import { timeAgo } from '@/lib/time';
import {
  callPlace,
  directionsUrl,
  distanceKm,
  formatDistance,
  formatEta,
  getPlaceReviews,
  goesToCustomer,
  KIND_LABEL,
  openStatus,
  peso,
  SERVICE_KEYS,
  SERVICES,
  smsPlace,
  statusLabel,
  takesVisits,
  type Place,
  type PlaceReview,
} from '@/lib/places';

type Props = {
  place: Place;
  me: { lat: number; lng: number } | null;
  isAdmin: boolean;
  rating?: { stars: number; ratings: number };
  stats?: { avgReplyMin: number | null; gcashAccepted: boolean };
  /** Missing when this place can't take requests right now. */
  onRequest?: () => void;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function PlaceCard({ place, me, isAdmin, rating, stats, onRequest, onClose, onEdit, onDelete }: Props) {
  const t = useTheme();
  const { isFavorite, toggleFavorite } = useFavorites();
  const starred = isFavorite(place.id);
  const [reviews, setReviews] = useState<PlaceReview[]>([]);
  const isShop = place.kind === 'shop';
  const tint = t.tints[isShop ? 'coral' : 'green'];
  const phone = place.phone;
  const status = statusLabel(place);
  const photo = avatarUrl(place.photo_path);
  const how = [goesToCustomer(place) && 'Comes to you', takesVisits(place) && 'Visit the shop'].filter(Boolean).join(' · ');

  useEffect(() => {
    let active = true;
    getPlaceReviews(place.id).then((list) => active && setReviews(list.slice(0, 2))).catch(() => {});
    return () => {
      active = false;
    };
  }, [place.id]);

  return (
    <View style={[styles.card, t.shadows.float, { backgroundColor: t.card, borderColor: t.border }]}>
      <View style={[styles.handle, { backgroundColor: t.border }]} />
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: isShop ? brand.orange : brand.green }]}>
          {photo ? (
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : isShop ? (
            <Ionicons name="build" size={22} color="#fff" />
          ) : (
            <Image source={require('@/assets/images/gecko-head.png')} style={styles.gecko} contentFit="contain" />
          )}
        </View>
        <View style={styles.titleWrap}>
          <Text style={[styles.name, { color: t.text }]} numberOfLines={2}>
            {place.name}
          </Text>
          <View style={styles.badges}>
            <View style={[styles.badge, { backgroundColor: tint.bg }]}>
              <Text style={[styles.badgeText, { color: tint.fg }]}>
                {KIND_LABEL[place.kind]}
              </Text>
            </View>
            {place.owner_id && place.approved && (
              <View style={[styles.badge, styles.verified, { backgroundColor: t.successSoft }]}>
                <Ionicons name="shield-checkmark" size={13} color={t.success} />
                <Text style={[styles.badgeText, { color: t.success }]}>Verified</Text>
              </View>
            )}
            {status && (
              <View style={[styles.badge, { backgroundColor: openStatus(place) ? t.successSoft : t.skeleton }]}>
                <Text style={[styles.badgeText, { color: openStatus(place) ? t.success : t.text }]}>{status}</Text>
              </View>
            )}
            {place.is_busy && (
              <View style={[styles.badge, { backgroundColor: t.tints.amber.bg }]}>
                <Text style={[styles.badgeText, { color: t.tints.amber.fg }]}>Busy on a job</Text>
              </View>
            )}
            {stats?.gcashAccepted && (
              <View style={[styles.badge, styles.verified, { backgroundColor: t.tints.blue.bg }]}>
                <Ionicons name="wallet-outline" size={12} color={t.tints.blue.fg} />
                <Text style={[styles.badgeText, { color: t.tints.blue.fg }]}>GCash accepted</Text>
              </View>
            )}
            {stats?.avgReplyMin !== null && stats?.avgReplyMin !== undefined && (
              <View style={[styles.badge, styles.verified, { backgroundColor: t.surface }]}>
                <Ionicons name="time-outline" size={12} color={t.muted} />
                <Text style={[styles.badgeText, { color: t.muted }]}>~{Math.max(1, stats.avgReplyMin)}m reply</Text>
              </View>
            )}
            {place.is_demo && (
              <View style={[styles.badge, { backgroundColor: t.skeleton }]}>
                <Text style={[styles.badgeText, { color: t.muted }]}>DEMO</Text>
              </View>
            )}
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable
            onPress={() => toggleFavorite(place.id)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={starred ? 'Remove from favorites' : 'Save to favorites'}
          >
            <Ionicons name={starred ? 'star' : 'star-outline'} size={24} color={starred ? '#F59E0B' : t.muted} />
          </Pressable>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close-circle" size={28} color={t.muted} />
          </Pressable>
        </View>
      </View>

      <View style={styles.rows}>
        {rating && <Row icon="star" text={`${rating.stars} of 5 · ${rating.ratings} ${rating.ratings === 1 ? 'rating' : 'ratings'}`} />}
        {how ? <Row icon="car-outline" text={how} /> : null}
        {place.address && <Row icon="location-outline" text={place.address} />}
        {place.hours && <Row icon="time-outline" text={place.hours} />}
        {me && (
          <Row
            icon="navigate-outline"
            text={`${formatDistance(distanceKm(me, place))} · ${formatEta(distanceKm(me, place))}`}
          />
        )}
        {SERVICE_KEYS.filter((k) => place.prices[k]).map((k) => (
          <View key={k} style={[styles.price, { backgroundColor: t.surface }]}>
            <Text style={[styles.rowText, { color: t.text, fontFamily: t.fonts.medium }]}>{SERVICES[k]}</Text>
            <Text style={{ color: t.text, fontSize: 14, fontFamily: t.fonts.extrabold }}>{peso(place.prices[k]!)}</Text>
          </View>
        ))}
        {place.status_note && (
          <Row icon="information-circle-outline" text={place.status_note} />
        )}
        {place.description && <Text style={[styles.desc, { color: t.muted }]}>{place.description}</Text>}
        {reviews.length > 0 && (
          <View style={[styles.reviewsBox, { backgroundColor: t.surface }]}>
            {reviews.map((r) => (
              <View key={r.id} style={styles.reviewItem}>
                <Text style={{ color: t.sun, fontSize: 12, fontWeight: '700' }}>
                  {'★'.repeat(r.rating)} <Text style={{ color: t.muted, fontWeight: '500' }}>· {timeAgo(r.created_at)}</Text>
                </Text>
                <Text style={{ color: t.text, fontSize: 13, lineHeight: 18 }}>“{r.review}”</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {place.is_busy && (
        <View style={[styles.busyNotice, { backgroundColor: t.tints.amber.bg }]}>
          <Ionicons name="construct" size={16} color={t.tints.amber.fg} />
          <Text style={{ color: t.tints.amber.fg, fontSize: 12.5, fontWeight: '700', flex: 1 }}>
            Ongoing repair — available again once this Vulcator finishes their current job.
          </Text>
        </View>
      )}
      {onRequest && !place.is_busy && <Button title="Request help" icon="flash" variant="sun" onPress={onRequest} />}
      <View style={styles.actions}>
        {phone ? (
          <>
            <Pressable
              onPress={() => callPlace(phone)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.action, { backgroundColor: onRequest ? t.primary : t.sun }, pressed && styles.pressed]}
            >
              <Ionicons name="call" size={18} color={onRequest ? t.onPrimary : t.onSun} />
              <Text style={[styles.actionText, { color: onRequest ? t.onPrimary : t.onSun }]}>Call now</Text>
            </Pressable>
            <Pressable
              onPress={() => smsPlace(phone)}
              accessibilityRole="button"
              accessibilityLabel={`Text ${place.name}`}
              style={({ pressed }) => [styles.smsBtn, { borderColor: t.border, backgroundColor: t.card }, pressed && styles.pressed]}
            >
              <Ionicons name="chatbubble-outline" size={18} color={t.text} />
            </Pressable>
          </>
        ) : null}
        <Pressable
          onPress={() => Linking.openURL(directionsUrl(place))}
          style={({ pressed }) => [
            styles.action,
            phone ? { borderWidth: 1.5, borderColor: t.border } : { backgroundColor: t.primary },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="navigate" size={18} color={phone ? t.text : t.onPrimary} />
          <Text style={[styles.actionText, { color: phone ? t.text : t.onPrimary }]}>Directions</Text>
        </Pressable>
      </View>

      {isAdmin && (
        <View style={[styles.admin, { borderTopColor: t.border }]}>
          <Text style={[styles.adminLabel, { color: t.muted }]}>ADMIN</Text>
          <Pressable onPress={onEdit} hitSlop={8} style={styles.adminBtn}>
            <Ionicons name="create-outline" size={18} color={t.accent} />
            <Text style={{ color: t.accent, fontWeight: '700' }}>Edit</Text>
          </Pressable>
          <Pressable onPress={onDelete} hitSlop={8} style={styles.adminBtn}>
            <Ionicons name="trash-outline" size={18} color={t.danger} />
            <Text style={{ color: t.danger, fontWeight: '700' }}>Delete</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function Row({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const t = useTheme();
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={17} color={t.muted} />
      <Text style={[styles.rowText, { color: t.text }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: 16,
    paddingTop: 10,
    paddingBottom: 20,
    gap: 12,
  },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 2 },
  top: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  icon: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  gecko: { width: 38, height: 38, marginTop: 4 },
  titleWrap: { flex: 1, gap: 6 },
  name: { fontSize: 18, fontWeight: '700', letterSpacing: -0.2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 11.5, fontWeight: '700' },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  price: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  rows: { gap: 7 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  rowText: { fontSize: 14, flex: 1 },
  desc: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  reviewsBox: { borderRadius: 12, padding: 10, gap: 8, marginTop: 2 },
  busyNotice: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12 },
  reviewItem: { gap: 2 },
  actions: { flexDirection: 'row', gap: 10 },
  smsBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionText: { fontSize: 15, fontWeight: '600' },
  pressed: { opacity: 0.8 },
  admin: { flexDirection: 'row', alignItems: 'center', gap: 18, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  adminLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 1, flex: 1 },
  adminBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
