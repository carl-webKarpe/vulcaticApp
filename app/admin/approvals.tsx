import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Notice } from '@/components/Notice';
import { SkeletonList } from '@/components/SkeletonCard';
import { getWaiting, setAccountStatus } from '@/lib/admin';
import { confirm } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { callPlace, deletePlace, directionsUrl, KIND_LABEL, patchPlace, peso, SERVICE_KEYS, SERVICES } from '@/lib/places';
import { useTheme } from '@/lib/theme';
import { timeAgo } from '@/lib/time';
import { ROLE_LABEL } from '@/lib/types';

type Tab = 'all' | 'accounts' | 'pins';

/** Step 1: approve the account. Step 2: check its map location. The database enforces who may do this. */
export default function Approvals() {
  const t = useTheme();
  const [waiting, setWaiting] = useState<Awaited<ReturnType<typeof getWaiting>> | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; kind: 'error' | 'success' } | null>(null);

  const load = useCallback(
    () =>
      getWaiting()
        .then(setWaiting)
        .catch((e) => setMessage({ text: friendlyError(e), kind: 'error' })),
    [],
  );
  useFocusEffect(
    useCallback(() => {
      setMessage(null);
      load();
    }, [load]),
  );

  const run = async (key: string, done: string, action: () => Promise<void>) => {
    setBusy(key);
    setMessage(null);
    try {
      await action();
      await load();
      setMessage({ text: done, kind: 'success' });
    } catch (e) {
      setMessage({ text: friendlyError(e), kind: 'error' });
    } finally {
      setBusy(null);
    }
  };

  if (!waiting)
    return message ? (
      <EmptyState title="Couldn't load" message={message.text} actionTitle="Try again" onAction={load} />
    ) : (
      <SkeletonList />
    );

  const showAccounts = tab === 'all' || tab === 'accounts';
  const showPins = tab === 'all' || tab === 'pins';

  const DetailRow = ({ icon, text, phone }: { icon: keyof typeof Ionicons.glyphMap; text: string; phone?: string }) => (
    <View style={styles.detailRow}>
      <Ionicons name={icon} size={16} color={t.muted} />
      <Text style={[styles.detailText, { color: t.text, fontFamily: t.fonts.regular }]}>{text}</Text>
      {phone && (
        <Pressable
          onPress={() => callPlace(phone)}
          style={[styles.callChip, { backgroundColor: t.accentSoft }]}
          accessibilityLabel={`Call ${phone}`}
        >
          <Ionicons name="call" size={13} color={t.accent} />
          <Text style={{ color: t.accent, fontSize: 12, fontFamily: t.fonts.bold }}>Call</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {message && <Notice kind={message.kind} text={message.text} />}

      {/* Segmented filter */}
      <View style={[styles.tabs, { backgroundColor: t.surface, borderColor: t.border }]}>
        {(
          [
            { key: 'all', label: `All (${waiting.accounts.length + waiting.pins.length})` },
            { key: 'accounts', label: `Accounts (${waiting.accounts.length})` },
            { key: 'pins', label: `Pins (${waiting.pins.length})` },
          ] as const
        ).map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setTab(item.key)}
              style={[styles.tab, active && { backgroundColor: t.card }]}
            >
              <Text
                style={{
                  color: active ? t.text : t.muted,
                  fontSize: 12.5,
                  fontFamily: active ? t.fonts.bold : t.fonts.medium,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!waiting.accounts.length && !waiting.pins.length && (
        <EmptyState icon="checkmark-done-outline" title="All caught up" message="No one is waiting for approval." actionTitle="Check again" onAction={load} />
      )}

      {showAccounts && waiting.accounts.length > 0 && (
        <Text style={[styles.heading, { color: t.text, fontFamily: t.fonts.bold }]}>
          New accounts ({waiting.accounts.length})
        </Text>
      )}
      {showAccounts &&
        waiting.accounts.map((p) => (
          <View key={p.id} style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
            <View style={styles.topRow}>
              <Avatar name={p.username} path={p.avatar_url} size={44} />
              <View style={styles.flex}>
                <Text style={[styles.name, { color: t.text, fontFamily: t.fonts.bold }]}>@{p.username}</Text>
                <Text style={[styles.sub, { color: t.muted, fontFamily: t.fonts.regular }]}>
                  {ROLE_LABEL[p.role]} · joined {timeAgo(p.created_at)}
                </Text>
              </View>
            </View>
            {(p.details?.full_name || p.details?.mobile || p.details?.service_area || p.details?.gcash) && (
              <View style={[styles.detailsBox, { backgroundColor: t.surface }]}>
                {p.details?.full_name && <DetailRow icon="person-outline" text={p.details.full_name} />}
                {p.details?.mobile && <DetailRow icon="call-outline" text={p.details.mobile} phone={p.details.mobile} />}
                {p.details?.service_area && <DetailRow icon="location-outline" text={p.details.service_area} />}
                {p.details?.gcash && <DetailRow icon="wallet-outline" text={`GCash: ${p.details.gcash}`} />}
              </View>
            )}
            <View style={styles.btnRow}>
              <View style={styles.flex}>
                <Button
                  title="Reject"
                  icon="close"
                  variant="outline"
                  disabled={!!busy}
                  onPress={async () => {
                    if (await confirm('Reject this account?', `@${p.username} won't be able to add a pin. You can undo this in Accounts.`, 'Reject'))
                      run(p.id, `@${p.username} was rejected.`, () => setAccountStatus(p.id, 'rejected'));
                  }}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  title="Approve"
                  icon="checkmark"
                  loading={busy === p.id}
                  disabled={!!busy}
                  onPress={() => run(p.id, `@${p.username} is approved and can choose a spot.`, () => setAccountStatus(p.id, 'approved'))}
                />
              </View>
            </View>
          </View>
        ))}

      {showPins && waiting.pins.length > 0 && (
        <Text style={[styles.heading, { color: t.text, fontFamily: t.fonts.bold }]}>
          Map locations ({waiting.pins.length})
        </Text>
      )}
      {showPins &&
        waiting.pins.map((p) => (
          <View key={p.id} style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
            <View style={styles.topRow}>
              <Avatar name={p.name} path={p.photo_path} size={52} />
              <View style={styles.flex}>
                <Text style={[styles.name, { color: t.text, fontFamily: t.fonts.bold }]}>{p.name}</Text>
                <Text style={[styles.sub, { color: t.muted, fontFamily: t.fonts.regular }]}>{KIND_LABEL[p.kind]}</Text>
              </View>
            </View>
            <View style={[styles.detailsBox, { backgroundColor: t.surface }]}>
              {p.details?.full_name && <DetailRow icon="person-outline" text={p.details.full_name} />}
              {p.phone && <DetailRow icon="call-outline" text={p.phone} phone={p.phone} />}
              {p.details?.gcash && <DetailRow icon="wallet-outline" text={`GCash: ${p.details.gcash}`} />}
              {p.address && <DetailRow icon="location-outline" text={p.address} />}
              {p.hours && <DetailRow icon="time-outline" text={p.hours} />}
              {p.description && <DetailRow icon="information-circle-outline" text={p.description} />}
              {SERVICE_KEYS.filter((k) => p.prices[k]).map((k) => (
                <DetailRow key={k} icon="pricetag-outline" text={`${SERVICES[k]}: ${peso(p.prices[k]!)}`} />
              ))}
            </View>
            <Button title="Check the spot on map" icon="map-outline" variant="ghost" onPress={() => Linking.openURL(directionsUrl(p))} />
            <View style={styles.btnRow}>
              <View style={styles.flex}>
                <Button
                  title="Reject"
                  icon="close"
                  variant="outline"
                  disabled={!!busy}
                  onPress={async () => {
                    if (await confirm('Reject this location?', `"${p.name}" will be deleted. The owner can send a new one.`, 'Reject'))
                      run(String(p.id), `${p.name} was rejected.`, () => deletePlace(p.id));
                  }}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  title="Approve pin"
                  icon="checkmark"
                  loading={busy === String(p.id)}
                  disabled={!!busy}
                  onPress={() =>
                    run(String(p.id), `${p.name} is now on the map.`, async () => {
                      await patchPlace(p.id, { approved: true });
                    })
                  }
                />
              </View>
            </View>
          </View>
        ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heading: { fontSize: 16, fontWeight: '700' },
  container: { padding: 16, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center', paddingBottom: 40 },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 12, borderWidth: 1, gap: 4 },
  tab: { flex: 1, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 16, fontWeight: '700' },
  sub: { fontSize: 13, marginTop: 2 },
  detailsBox: { borderRadius: 12, padding: 12, gap: 8 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailText: { flex: 1, fontSize: 13.5, lineHeight: 19 },
  callChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  btnRow: { flexDirection: 'row', gap: 10 },
});
