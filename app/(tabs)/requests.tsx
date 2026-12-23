import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Linking, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, Vibration, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { FadeIn } from '@/components/FadeIn';
import { JobCard } from '@/components/JobCard';
import { JobChat } from '@/components/JobChat';
import { PlacesMap, type PlacesMapHandle } from '@/components/map/PlacesMap';
import { Notice } from '@/components/Notice';
import { SkeletonList } from '@/components/SkeletonCard';
import { confirm } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { getJobPaymentInfo, isOpenJob, JOB_STATUS, updateJob, useJobs, VEHICLES, type Job, type JobStatus } from '@/lib/jobs';
import { useLoop } from '@/lib/motion';
import { callPlace, directionsUrl, distanceKm, formatDistance, formatEta, goesToCustomer, peso, SERVICES, usePlaces, type Place } from '@/lib/places';
import { avatarUrl } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';

const TIMELINE: { key: JobStatus; label: string; hint: string }[] = [
  { key: 'requested', label: 'Pending', hint: 'Waiting for provider' },
  { key: 'accepted', label: 'Accepted', hint: 'Provider confirmed' },
  { key: 'on_the_way', label: 'Provider En Route', hint: 'Moving towards you' },
  { key: 'arrived', label: 'Arrived · Ready to fix', hint: 'With you now' },
  { key: 'done', label: 'Payment', hint: 'Pay via Cash or scan GCash QR' },
  { key: 'paid', label: 'Completed', hint: 'Paid & completed' },
];

const PRAISE_CHIPS = ['Fast arrival', 'Fair price', 'Friendly', 'Clean work'];
function formatRef(job: Job) {
  const d = job.created_at.slice(0, 10).replace(/-/g, '');
  return `VLC-${d}-${String(job.id).padStart(4, '0')}`;
}

/** Live tracking view matching the clean Grab/Angkas Active Request layout. */
function ActiveTracker({
  job,
  provider,
  children,
}: {
  job: Job;
  provider: Place | null;
  children: React.ReactNode;
}) {
  const t = useTheme();
  const mapRef = useRef<PlacesMapHandle>(null);
  const spin = useLoop(2200);
  const arrivedPinged = useRef(false);
  const stepIdx = TIMELINE.findIndex((s) => s.key === job.status);
  const customerSpot = job.lat !== null && job.lng !== null ? { lat: job.lat, lng: job.lng } : null;
  const km = provider && customerSpot ? distanceKm(customerSpot, provider) : null;
  const isTracking = (job.status === 'accepted' || job.status === 'on_the_way') && !!provider;
  const isRoadside = provider ? goesToCustomer(provider) : true;
  const statusLabel = job.status === 'requested' ? 'Pending' : JOB_STATUS[job.status];

  useEffect(() => {
    if (job.status === 'arrived' && !arrivedPinged.current) {
      arrivedPinged.current = true;
      if (Platform.OS !== 'web') Vibration.vibrate([0, 260, 120, 260]);
    }
  }, [job.status]);

  const shareStatus = () => {
    const coords = customerSpot ? `https://maps.google.com/?q=${customerSpot.lat},${customerSpot.lng}` : 'Siargao';
    const providerLine = `${job.place_name}${job.place_phone ? ` (${job.place_phone})` : ''}`;
    Share.share({
      message: `Vulcatic Breakdown Update (${formatRef(job)})\nProvider: ${providerLine}\nStatus: ${JOB_STATUS[job.status]}\nMy location: ${coords}`,
    }).catch(() => {});
  };

  return (
    <FadeIn style={styles.activeWrap}>
      {/* Clean top bar: Active Request + VLC ref pill on left, solid status pill on right */}
      <View style={[styles.topBar, { backgroundColor: t.card, borderColor: t.border }]}>
        <View style={styles.flex}>
          <Text style={[styles.topTitle, { color: t.text, fontFamily: t.fonts.bold }]}>Active Request</Text>
          <View style={[styles.refPill, { backgroundColor: t.surface }]}>
            <Text style={[styles.refCode, { color: t.muted, fontFamily: t.fonts.semibold }]}>{formatRef(job)}</Text>
          </View>
        </View>
        <View
          style={[
            styles.statusPill,
            { backgroundColor: job.status === 'requested' ? t.sun : t.primary },
          ]}
        >
          <Text
            style={[
              styles.statusPillText,
              {
                color: job.status === 'requested' ? t.onSun : t.onPrimary,
                fontFamily: t.fonts.semibold,
              },
            ]}
          >
            {statusLabel}
          </Text>
        </View>
      </View>

      {/* Finding help radar while pending */}
      {job.status === 'arrived' && (
        <Notice kind="success" text={`${job.place_name} has arrived at your spot and is ready to fix!`} />
      )}
      {job.status === 'requested' && (
        <View style={[styles.radarCard, { backgroundColor: t.card, borderColor: t.border }]}>
          <View style={styles.radarStage}>
            <Animated.View
              style={[
                styles.radarRing,
                {
                  borderColor: t.border,
                  borderTopColor: t.sun,
                  transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
                },
              ]}
            />
            <Image source={require('@/assets/images/gecko-head.png')} style={styles.radarGecko} contentFit="contain" />
          </View>
          <Text style={[styles.radarTitle, { color: t.text, fontFamily: t.fonts.bold }]}>Finding help near you</Text>
          <Text style={[styles.radarSub, { color: t.muted, fontFamily: t.fonts.regular }]}>
            {job.place_name} received your request · {SERVICES[job.service]} ({peso(Number(job.price))})
          </Text>
        </View>
      )}

      {job.status === 'arrived' && (
        <Notice kind="success" text={`${job.place_name} has arrived at your location and is ready to fix your vehicle!`} />
      )}

      {/* Live route map with floating ETA overlay pill */}
      {isTracking && provider && (
        <View style={[styles.mapWrap, { borderColor: t.border }]}>
          <PlacesMap
            ref={mapRef}
            places={[provider]}
            selectedId={provider.id}
            me={customerSpot}
            route={customerSpot ? { from: provider, to: customerSpot } : null}
            view3d={false}
            picking={false}
            onSelect={() => {}}
            onCenter={() => {}}
            onReady={() => mapRef.current?.focus(provider.lat, provider.lng, 14.5)}
            onError={() => {}}
          />
          {km !== null && (
            <View style={[styles.etaOverlay, t.shadows.card, { backgroundColor: t.card, borderColor: t.border }]}>
              <Text style={[styles.etaText, { color: t.text, fontFamily: t.fonts.bold }]}>
                ETA {formatEta(km)} · {formatDistance(km).replace(' away', '')}
              </Text>
            </View>
          )}
          <Pressable
            onPress={() => mapRef.current?.focus(provider.lat, provider.lng, 15)}
            style={[styles.focusOverlay, t.shadows.card, { backgroundColor: t.card, borderColor: t.border }]}
            accessibilityLabel="Center map on provider"
          >
            <Ionicons name="locate" size={18} color={t.accent} />
          </Pressable>
        </View>
      )}

      {/* Compact 4/5-step vertical timeline card */}
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        {TIMELINE.map((step, i) => {
          const done = i < stepIdx;
          const current = i === stepIdx;
          return (
            <View key={step.key} style={styles.tlRow}>
              <View style={styles.tlRail}>
                <View
                  style={[
                    styles.tlDot,
                    {
                      borderColor: done || current ? t.primary : t.border,
                      backgroundColor: done || current ? t.primary : t.card,
                    },
                  ]}
                >
                  {done && <Ionicons name="checkmark" size={11} color={t.onPrimary} />}
                </View>
                {i < TIMELINE.length - 1 && (
                  <View style={[styles.tlLine, { backgroundColor: done ? t.primary : t.border }]} />
                )}
              </View>
              <View style={styles.tlCopy}>
                <View style={styles.tlTitleRow}>
                  <Text
                    style={[
                      styles.tlTitle,
                      {
                        color: current || done ? t.text : t.muted,
                        fontFamily: current ? t.fonts.bold : t.fonts.semibold,
                      },
                    ]}
                  >
                    {i + 1}. {step.label}
                  </Text>
                  {done && <Ionicons name="checkmark" size={14} color={t.primary} />}
                </View>
                {current && (
                  <Text style={[styles.tlHint, { color: t.muted, fontFamily: t.fonts.regular }]}>{step.hint}</Text>
                )}
              </View>
            </View>
          );
        })}
      </View>

      {/* Provider info + chat + action buttons */}
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <View style={styles.providerRow}>
          <Avatar name={job.place_name} path={provider?.photo_path ?? null} size={40} />
          <View style={styles.flex}>
            <Text style={[styles.providerName, { color: t.text, fontFamily: t.fonts.bold }]} numberOfLines={1}>
              {job.place_name}
            </Text>
            <Text style={[styles.providerSub, { color: t.muted, fontFamily: t.fonts.regular }]}>
              {SERVICES[job.service]} · {VEHICLES[job.vehicle]} · {peso(Number(job.price))}
            </Text>
          </View>
          {!isRoadside && provider && (
            <Pressable
              onPress={() => Linking.openURL(directionsUrl(provider))}
              style={[styles.iconPill, { backgroundColor: t.surface, borderColor: t.border }]}
              accessibilityLabel="Directions to shop"
            >
              <Ionicons name="navigate-outline" size={18} color={t.text} />
            </Pressable>
          )}
        </View>
        <JobChat jobId={job.id} />
        <Pressable
          onPress={shareStatus}
          accessibilityRole="button"
          style={[styles.shareBtn, { borderColor: t.border, backgroundColor: t.surface }]}
        >
          <Ionicons name="share-social-outline" size={16} color={t.accent} />
          <Text style={{ color: t.accent, fontSize: 13, fontFamily: t.fonts.bold }}>Share location & Vulcator</Text>
        </Pressable>
        {children}
      </View>
    </FadeIn>
  );
}

/** The customer's requests: follow the open one with live map tracking, pay, and rate. */
export default function Requests() {
  const t = useTheme();
  const { jobs, error, reload, latestAlert, clearAlert } = useJobs();
  const { places } = usePlaces();
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [payInfo, setPayInfo] = useState<Record<number, { gcash: string | null; gcash_qr_path: string | null }>>({});
  const [draftRating, setDraftRating] = useState<Record<number, { stars: number; review: string }>>({});
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  // Auto-fetch GCash number & QR code when a job enters Step 5 (Payment = 'done').
  useEffect(() => {
    const due = (jobs ?? []).filter((j) => j.status === 'done' && !payInfo[j.id]);
    due.forEach((j) => {
      getJobPaymentInfo(j.id)
        .then((info) => setPayInfo((cur) => ({ ...cur, [j.id]: info })))
        .catch(() => {});
    });
  }, [jobs, payInfo]);

  const run = async (job: Job, action: () => Promise<void>) => {
    setBusy(job.id);
    setMessage(null);
    try {
      await action();
    } catch (e) {
      setMessage(friendlyError(e));
    } finally {
      await reload();
      setBusy(null);
    }
  };

  const openJobs = useMemo(() => (jobs ?? []).filter(isOpenJob), [jobs]);
  const pastJobs = useMemo(() => (jobs ?? []).filter((j) => !isOpenJob(j)), [jobs]);

  if (!jobs)
    return error ? (
      <EmptyState title="Couldn't load" message={error} actionTitle="Try again" onAction={reload} />
    ) : (
      <SkeletonList />
    );

  const renderActions = (job: Job) => {
    const accepted = ['accepted', 'on_the_way', 'arrived', 'done'].includes(job.status);
    const canCancel = job.status === 'requested' || job.status === 'accepted';
    const info = payInfo[job.id];
    return (
      <>
        {job.status === 'done' && (
          <View style={[styles.payBox, { backgroundColor: t.surface, borderColor: t.border }]}>
            <Text style={[styles.payTitle, { color: t.text, fontFamily: t.fonts.bold }]}>
              Payment · {peso(Number(job.price))}
            </Text>
            {info?.gcash_qr_path && (
              <Image source={{ uri: avatarUrl(info.gcash_qr_path)! }} style={styles.qrImg} contentFit="contain" />
            )}
            <Text style={[styles.gcash, { color: t.text, fontFamily: t.fonts.semibold }]}>
              {info?.gcash
                ? `GCash: ${info.gcash}`
                : info
                  ? 'Pay in cash directly to the provider.'
                  : 'Loading payment options…'}
            </Text>
          </View>
        )}
        {accepted && job.status !== 'done' && info && (
          <Text style={[styles.gcash, { color: t.text }]}>
            {info.gcash ? `GCash: ${info.gcash}` : 'No GCash number. Please pay by cash.'}
          </Text>
        )}
        {accepted && job.status !== 'done' && !info && (
          <Button
            title="Show GCash & QR"
            icon="wallet-outline"
            variant="outline"
            disabled={busy !== null}
            onPress={() =>
              run(job, async () => {
                const res = await getJobPaymentInfo(job.id);
                setPayInfo((cur) => ({ ...cur, [job.id]: res }));
              })
            }
          />
        )}
        {(canCancel || ((job.status === 'requested' || accepted) && job.place_phone)) && (
          <View style={styles.actionRow}>
            {canCancel && (
              <View style={styles.flex}>
                <Button
                  title="Cancel"
                  variant="outline"
                  loading={busy === job.id}
                  disabled={busy !== null}
                  onPress={async () => {
                    if (await confirm('Cancel this request?', `${job.place_name} will be told.`, 'Cancel request'))
                      run(job, () => updateJob(job.id, { status: 'cancelled' }));
                  }}
                />
              </View>
            )}
            {(job.status === 'requested' || accepted) && job.place_phone && (
              <View style={styles.flex}>
                <Button
                  title="Call Provider"
                  icon="call"
                  variant="primary"
                  onPress={() => callPlace(job.place_phone)}
                />
              </View>
            )}
          </View>
        )}
        {(job.status === 'declined' || job.status === 'cancelled') && (
          <Button title="Find another provider" icon="map-outline" variant="outline" onPress={() => router.navigate('/')} />
        )}
        {(job.status === 'done' || job.status === 'paid') && !job.rating && (
          <View style={[styles.rateBox, { backgroundColor: t.surface, borderColor: t.border }]}>
            <Text style={[styles.rate, { color: t.text, fontFamily: t.fonts.bold }]}>Rate your experience</Text>
            <View style={styles.stars}>
              {[1, 2, 3, 4, 5].map((n) => {
                const picked = (draftRating[job.id]?.stars ?? 0) >= n;
                return (
                  <Pressable
                    key={n}
                    disabled={busy !== null}
                    onPress={() =>
                      setDraftRating((cur) => ({ ...cur, [job.id]: { stars: n, review: cur[job.id]?.review ?? '' } }))
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`${n} of 5 stars`}
                    style={styles.star}
                  >
                    <Ionicons name={picked ? 'star' : 'star-outline'} size={30} color={t.sun} />
                  </Pressable>
                );
              })}
            </View>
            {(draftRating[job.id]?.stars ?? 0) > 0 && (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.praiseRow}>
                  {PRAISE_CHIPS.map((chip) => (
                    <Pressable
                      key={chip}
                      onPress={() =>
                        setDraftRating((cur) => {
                          const prev = cur[job.id]?.review ?? '';
                          const next = prev ? `${prev}, ${chip}` : chip;
                          return { ...cur, [job.id]: { stars: cur[job.id]?.stars ?? 5, review: next.slice(0, 200) } };
                        })
                      }
                      style={[styles.praiseChip, { backgroundColor: t.card, borderColor: t.border }]}
                    >
                      <Text style={{ color: t.accent, fontSize: 12, fontFamily: t.fonts.semibold }}>{chip}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <TextInput
                  value={draftRating[job.id]?.review ?? ''}
                  onChangeText={(txt) =>
                    setDraftRating((cur) => ({ ...cur, [job.id]: { stars: cur[job.id]?.stars ?? 5, review: txt } }))
                  }
                  placeholder="Optional comment (e.g. Fast & helpful)…"
                  placeholderTextColor={t.muted}
                  maxLength={200}
                  style={[styles.reviewInput, { backgroundColor: t.card, borderColor: t.border, color: t.text }]}
                />
                <Button
                  title="Submit rating"
                  icon="checkmark"
                  variant="primary"
                  loading={busy === job.id}
                  disabled={busy !== null}
                  onPress={() => {
                    const d = draftRating[job.id];
                    if (!d?.stars) return;
                    run(job, () =>
                      updateJob(job.id, {
                        rating: d.stars,
                        review: d.review.trim() || null,
                      }),
                    );
                  }}
                />
              </>
            )}
          </View>
        )}
      </>
    );
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={t.accent}
          colors={[t.primary]}
          onRefresh={async () => {
            setRefreshing(true);
            await reload();
            setRefreshing(false);
          }}
        />
      }
    >
      {(message ?? error) && <Notice kind="error" text={(message ?? error)!} />}
      {latestAlert && (
        <Pressable onPress={clearAlert} accessibilityRole="button" accessibilityLabel="Dismiss status update">
          <Notice
            kind={latestAlert.status === 'declined' || latestAlert.status === 'cancelled' ? 'error' : 'success'}
            text={`${latestAlert.place_name}: ${JOB_STATUS[latestAlert.status]}. (Tap to dismiss)`}
          />
        </Pressable>
      )}
      {jobs.length === 0 && (
        <EmptyState
          title="No requests yet"
          message="Describe your breakdown issue or tap an open provider on the map."
          actionTitle="Request help"
          onAction={() => router.push('/request')}
        />
      )}

      {openJobs.map((job) => (
        <ActiveTracker
          key={job.id}
          job={job}
          provider={places?.find((p) => p.id === job.place_id) ?? null}
        >
          {renderActions(job)}
        </ActiveTracker>
      ))}

      {pastJobs.length > 0 && <Text style={[styles.pastHeading, { color: t.text, fontFamily: t.fonts.bold }]}>Past requests</Text>}
      {pastJobs.map((job) => (
        <JobCard key={job.id} job={job}>
          {renderActions(job)}
          {job.place_id && (
            <Button
              title="Book again"
              icon="refresh-outline"
              variant="outline"
              onPress={() =>
                router.push({
                  pathname: '/request',
                  params: { place: String(job.place_id), vehicle: job.vehicle, service: job.service },
                })
              }
            />
          )}
        </JobCard>
      ))}

      <Button
        title="Need help? Contact support"
        icon="help-buoy-outline"
        variant="ghost"
        onPress={() => router.push('/support')}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 14, width: '100%', maxWidth: 600, alignSelf: 'center', paddingBottom: 40 },
  activeWrap: { gap: 12 },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  topTitle: { fontSize: 17, fontWeight: '700' },
  refPill: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginTop: 4 },
  refCode: { fontSize: 11.5, fontWeight: '600' },
  statusPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  statusPillText: { fontSize: 12, fontWeight: '600' },
  radarCard: { borderRadius: 16, borderWidth: 1, padding: 20, alignItems: 'center', gap: 6 },
  radarStage: { width: 76, height: 76, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  radarRing: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 38, borderWidth: 3.5 },
  radarGecko: { width: 44, height: 44 },
  radarTitle: { fontSize: 17, fontWeight: '700' },
  radarSub: { fontSize: 13, lineHeight: 19, textAlign: 'center', maxWidth: 300 },
  mapWrap: { height: 210, borderRadius: 16, overflow: 'hidden', borderWidth: 1 },
  etaOverlay: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  etaText: { fontSize: 12.5, fontWeight: '700' },
  focusOverlay: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  tlRow: { flexDirection: 'row', gap: 10, minHeight: 34 },
  tlRail: { alignItems: 'center', width: 20 },
  tlDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tlLine: { width: 2, flex: 1, marginVertical: 2 },
  tlCopy: { flex: 1, paddingBottom: 8 },
  tlTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tlTitle: { fontSize: 13.5 },
  tlHint: { fontSize: 12, marginTop: 1 },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  providerName: { fontSize: 15, fontWeight: '700' },
  providerSub: { fontSize: 12.5, marginTop: 1 },
  iconPill: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actionRow: { flexDirection: 'row', gap: 10 },
  pastHeading: { fontSize: 16, fontWeight: '700', marginTop: 4 },
  payBox: { borderRadius: 14, borderWidth: 1, padding: 14, alignItems: 'center', gap: 8 },
  payTitle: { fontSize: 15, fontWeight: '700' },
  qrImg: { width: 190, height: 190, borderRadius: 12, backgroundColor: '#FFFFFF' },
  gcash: { fontSize: 15, fontWeight: '700', textAlign: 'center', paddingVertical: 2 },
  rate: { fontSize: 15, fontWeight: '700' },
  rateBox: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 8 },
  stars: { flexDirection: 'row' },
  star: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  praiseRow: { gap: 6 },
  praiseChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  reviewInput: { height: 42, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 14 },
});
