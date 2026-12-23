import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Notice } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import { SkeletonList } from '@/components/SkeletonCard';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { deletePlace, getMyPlace, isInSiargao, openStatus, patchPlace, peso, SERVICE_KEYS, SERVICES, type Place } from '@/lib/places';
import { useTheme } from '@/lib/theme';

/** Shop and Vulcator owners: sleek Online/Offline bar, GPS pin update, and service rates. */
export default function MyPlace() {
  const t = useTheme();
  const { profile, refreshProfile } = useAuth();
  const userId = profile?.id;
  const isShop = profile?.role === 'shop';
  const [place, setPlace] = useState<Place | null | undefined>(undefined);
  const [noteDraft, setNoteDraft] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; kind: 'error' | 'success' } | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const p = await getMyPlace(userId);
      setPlace(p);
      setNoteDraft(p?.status_note ?? '');
      setMessage(null);
    } catch (e) {
      setMessage({ text: friendlyError(e), kind: 'error' });
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  /** Runs one action with a spinner, and shows what happened. */
  const run = async (name: string, action: () => Promise<string | null>) => {
    setBusy(name);
    setMessage(null);
    try {
      const done = await action();
      if (done) setMessage({ text: done, kind: 'success' });
      haptic.success();
    } catch (e) {
      setMessage({ text: friendlyError(e), kind: 'error' });
    } finally {
      setBusy(null);
    }
  };

  if (profile && profile.status !== 'approved')
    return (
      <View>
        <EmptyState
          icon={profile.status === 'pending' ? 'time-outline' : 'ban-outline'}
          title={profile.status === 'pending' ? 'Waiting for approval' : 'Account suspended'}
          message={
            profile.status === 'pending'
              ? 'An admin is checking your account. After that, you can choose your spot on the map.'
              : "You can't use this screen right now. Please contact the Vulcatic admin."
          }
          actionTitle="Check again"
          onAction={() => run('check', async () => (await refreshProfile(), null))}
        />
        {busy === 'check' && <ActivityIndicator color={t.accent} />}
        {message && (
          <View style={styles.container}>
            <Notice kind={message.kind} text={message.text} />
          </View>
        )}
      </View>
    );

  if (place === undefined)
    return message ? (
      <EmptyState title="Couldn't load" message={message.text} actionTitle="Try again" onAction={load} />
    ) : (
      <SkeletonList />
    );

  if (!place)
    return (
      <EmptyState
        icon="location-outline"
        title={isShop ? 'Put your shop on the map' : 'Put your service on the map'}
        message="Choose your spot, add your phone number, and an admin will check it."
        actionTitle="Choose my spot"
        onAction={() => router.navigate({ pathname: '/', params: { pick: 'new' } })}
      />
    );

  const on = openStatus(place) === true;
  const hasPrices = SERVICE_KEYS.some((k) => place.prices[k]);
  const pricedServices = SERVICE_KEYS.filter((k) => place.prices[k]);
  const since = place.status_updated_at ?? place.updated_at;
  const minsLeft = on ? Math.max(0, Math.round((12 * 3600_000 - (Date.now() - Date.parse(since))) / 60_000)) : 0;
  const timeLeftLabel = minsLeft >= 60 ? `${Math.floor(minsLeft / 60)}h ${minsLeft % 60}m` : `${minsLeft}m`;

  const toggleOnline = () =>
    run('status', async () => {
      setPlace(await patchPlace(place.id, { is_open: !on }));
      return null;
    });

  const updateLocation = () =>
    run('location', async () => {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new Error('Allow location access, then try again.');
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      if (!isInSiargao(coords.latitude, coords.longitude))
        throw new Error("You're not on Siargao right now, so your pin was not moved.");
      setPlace(await patchPlace(place.id, { lat: coords.latitude, lng: coords.longitude }));
      return 'Your pin is now where you are.';
    });

  const remove = async () => {
    const sure = await confirm('Remove from the map?', `"${place.name}" will be deleted. You would need approval again.`, 'Remove');
    if (!sure) return;
    run('remove', async () => {
      await deletePlace(place.id);
      setPlace(null);
      return null;
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Grab-Driver-style Online / Offline toggle bar */}
      <Pressable
        onPress={toggleOnline}
        disabled={!!busy}
        accessibilityRole="switch"
        accessibilityState={{ checked: on, busy: busy === 'status' }}
        accessibilityLabel={isShop ? 'Shop is open' : 'I am available'}
        style={[styles.card, { backgroundColor: t.card, borderColor: on ? t.primary : t.border }]}
      >
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <View style={styles.statusHead}>
              <View style={[styles.dot, { backgroundColor: on ? t.primary : t.muted }]} />
              <Text style={[styles.statusTitle, { color: t.text, fontFamily: t.fonts.bold }]}>
                {on ? (isShop ? 'Open · Ready for customers' : 'Online · Ready for requests') : isShop ? 'Closed' : 'Offline'}
              </Text>
            </View>
            <Text style={[styles.statusSub, { color: t.muted, fontFamily: t.fonts.regular }]}>
              {on ? `Visible to riders · ${timeLeftLabel} left before auto-off` : 'Switch on when you start working'}
            </Text>
            {on && (
              <Pressable
                onPress={() =>
                  run('renew', async () => {
                    setPlace(await patchPlace(place.id, { is_open: true }));
                    return 'Online timer renewed for 12 more hours.';
                  })
                }
                disabled={!!busy}
                style={{ marginTop: 6, alignSelf: 'flex-start' }}
              >
                <Text style={{ color: t.accent, fontSize: 12.5, fontFamily: t.fonts.bold }}>
                  ↻ Renew 12h online
                </Text>
              </Pressable>
            )}
          </View>
          {busy === 'status' ? (
            <ActivityIndicator color={t.primary} />
          ) : (
            <Switch
              value={on}
              onValueChange={toggleOnline}
              disabled={!!busy}
              trackColor={{ false: t.border, true: t.primary }}
              thumbColor="#FFFFFF"
            />
          )}
        </View>
      </Pressable>

      {on && (
        <View style={[styles.card, { backgroundColor: t.card, borderColor: place.is_busy ? t.sun : t.border }]}>
          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <Text style={[styles.statusTitle, { color: t.text, fontFamily: t.fonts.bold }]}>
                {place.is_busy ? 'Busy on another job' : 'Available right now'}
              </Text>
              <Text style={[styles.statusSub, { color: t.muted, marginLeft: 0 }]}>
                Turn on when you are tied up for a few minutes
              </Text>
            </View>
            <Switch
              value={!!place.is_busy}
              onValueChange={() =>
                run('busy', async () => {
                  setPlace(await patchPlace(place.id, { is_busy: !place.is_busy }));
                  return null;
                })
              }
              disabled={!!busy}
              trackColor={{ false: t.border, true: t.sun }}
              thumbColor="#FFFFFF"
            />
          </View>
          <View style={[styles.divider, { backgroundColor: t.border }]} />
          <TextField
            label="Quick status / stock note (optional)"
            icon="pricetag-outline"
            placeholder="e.g. Out of 17&quot; inner tubes today"
            value={noteDraft}
            onChangeText={setNoteDraft}
            maxLength={100}
            autoCapitalize="sentences"
          />
          <Button
            title="Save note"
            variant="outline"
            icon="checkmark"
            loading={busy === 'note'}
            disabled={!!busy}
            onPress={() =>
              run('note', async () => {
                setPlace(await patchPlace(place.id, { status_note: noteDraft.trim() || null }));
                return 'Status note updated.';
              })
            }
          />
        </View>
      )}

      {!place.approved && (
        <View style={[styles.waiting, { backgroundColor: t.accentSoft }]}>
          <Ionicons name="time" size={22} color={t.accent} />
          <Text style={[styles.waitingText, { color: t.text }]}>Waiting for admin approval. Customers can't see you yet.</Text>
        </View>
      )}

      {!hasPrices && (
        <View style={[styles.priceGuard, { backgroundColor: t.tints.amber.bg }]}>
          <View style={styles.priceGuardRow}>
            <Ionicons name="pricetag" size={20} color={t.tints.amber.fg} />
            <Text style={[styles.waitingText, { color: t.text }]}>
              Add at least one service price so customers can see your Request button.
            </Text>
          </View>
          <Button
            title="Add service prices"
            icon="add-circle-outline"
            variant="sun"
            onPress={() => router.push({ pathname: '/place-form', params: { id: String(place.id) } })}
          />
        </View>
      )}

      {message && <Notice kind={message.kind} text={message.text} />}

      {/* Provider identity + GPS pin update */}
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <View style={styles.profileRow}>
          <Avatar name={place.name} path={profile?.avatar_url} size={52} />
          <View style={styles.flex}>
            <View style={styles.nameRow}>
              <Text style={[styles.name, { color: t.text, fontFamily: t.fonts.bold }]} numberOfLines={1}>
                {place.name}
              </Text>
              {place.approved && <Ionicons name="checkmark-circle" size={18} color={t.primary} />}
            </View>
            <Text style={[styles.sub, { color: t.muted, fontFamily: t.fonts.regular }]} numberOfLines={1}>
              {place.phone ?? 'No phone yet'} {place.address ? `· ${place.address}` : ''}
            </Text>
          </View>
        </View>
        {!isShop && (
          <Button
            title="Update my GPS location"
            icon="locate"
            variant="outline"
            onPress={updateLocation}
            loading={busy === 'location'}
            disabled={!!busy}
          />
        )}
      </View>

      {/* Clean Service Rates card */}
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[styles.sectionTitle, { color: t.text, fontFamily: t.fonts.bold }]}>Service Rates</Text>
        {pricedServices.length === 0 ? (
          <Text style={[styles.sub, { color: t.muted }]}>No service prices added yet.</Text>
        ) : (
          pricedServices.map((k, idx) => (
            <View key={k}>
              {idx > 0 && <View style={[styles.divider, { backgroundColor: t.border }]} />}
              <View style={styles.rateRow}>
                <Text style={[styles.rateName, { color: t.text, fontFamily: t.fonts.medium }]}>{SERVICES[k]}</Text>
                <Text style={[styles.ratePrice, { color: t.text, fontFamily: t.fonts.extrabold }]}>
                  {peso(place.prices[k]!)}
                </Text>
              </View>
            </View>
          ))
        )}
        <View style={[styles.divider, { backgroundColor: t.border }]} />
        <Pressable
          onPress={() => router.push({ pathname: '/place-form', params: { id: String(place.id) } })}
          style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.65 }]}
        >
          <Text style={[styles.linkText, { color: t.text, fontFamily: t.fonts.semibold }]}>Edit details & prices</Text>
          <Ionicons name="chevron-forward" size={18} color={t.muted} />
        </Pressable>
        <View style={[styles.divider, { backgroundColor: t.border }]} />
        <Pressable
          onPress={() => router.navigate({ pathname: '/', params: { pick: String(place.id) } })}
          style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.65 }]}
        >
          <Text style={[styles.linkText, { color: t.text, fontFamily: t.fonts.semibold }]}>Change my spot on the map</Text>
          <Ionicons name="chevron-forward" size={18} color={t.muted} />
        </Pressable>
        <View style={[styles.divider, { backgroundColor: t.border }]} />
        <Pressable
          onPress={() => router.push('/edit-profile')}
          style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.65 }]}
        >
          <Text style={[styles.linkText, { color: t.text, fontFamily: t.fonts.semibold }]}>Edit photo & GCash</Text>
          <Ionicons name="chevron-forward" size={18} color={t.muted} />
        </Pressable>
      </View>

      <Button title="Remove from the map" icon="trash-outline" variant="ghost" onPress={remove} loading={busy === 'remove'} disabled={!!busy} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 12, width: '100%', maxWidth: 600, alignSelf: 'center', paddingBottom: 40 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  statusTitle: { fontSize: 15, fontWeight: '700' },
  statusSub: { fontSize: 12.5, marginTop: 2, marginLeft: 17 },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14 },
  waitingText: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  priceGuard: { padding: 14, borderRadius: 16, gap: 10 },
  priceGuardRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 17, fontWeight: '700' },
  sub: { fontSize: 13, marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  divider: { height: StyleSheet.hairlineWidth },
  rateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  rateName: { fontSize: 14 },
  ratePrice: { fontSize: 14, fontWeight: '800' },
  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  linkText: { fontSize: 14, fontWeight: '600' },
});
