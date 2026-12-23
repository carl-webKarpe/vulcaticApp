import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Bars } from '@/components/Bars';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { IconBadge } from '@/components/Hero';
import { JobCard } from '@/components/JobCard';
import { JobChat } from '@/components/JobChat';
import { PlacesMap, type PlacesMapHandle } from '@/components/map/PlacesMap';
import { Notice } from '@/components/Notice';
import { SkeletonList } from '@/components/SkeletonCard';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { isOpenJob, JOB_STATUS, updateJob, useJobs, VEHICLES, type Job, type JobStatus } from '@/lib/jobs';
import { jobStats } from '@/lib/jobStats';
import {
  callPlace,
  directionsUrl,
  distanceKm,
  formatDistance,
  formatEta,
  getMyPlace,
  getRatings,
  isInSiargao,
  patchPlace,
  peso,
  SERVICES,
  type Place,
} from '@/lib/places';
import { getPrivateDetails, type PrivateDetails } from '@/lib/profile';
import { avatarUrl, publicImageUrl } from '@/lib/supabase';
import { useTheme, type TintName } from '@/lib/theme';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const basePinKey = (placeId: number) => `@vulcatic/base_pin_${placeId}`;

/** Vulcators and shops: Grab-Driver-style active dispatch, customer mini-map, and 2x2 KPI grid. */
export default function Work() {
  const t = useTheme();
  const { profile } = useAuth();
  const userId = profile?.id;
  const isShop = profile?.role === 'shop';
  const { jobs: all, error, reload } = useJobs();
  const [myPlace, setMyPlace] = useState<Place | null>(null);
  const [myDetails, setMyDetails] = useState<PrivateDetails | null>(null);
  const [showQrJobId, setShowQrJobId] = useState<number | null>(null);
  const [showEarnings, setShowEarnings] = useState(false);
  const [rating, setRating] = useState<{ stars: number; ratings: number } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const mapRef = useRef<PlacesMapHandle>(null);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  // A new rating arrives as a changed job, so look again whenever the jobs change.
  useEffect(() => {
    if (!userId || !all) return;
    let active = true;
    Promise.all([getMyPlace(userId), getRatings(), getPrivateDetails(userId).catch(() => null)])
      .then(([place, ratings, details]) => {
        if (!active) return;
        setMyPlace(place);
        setMyDetails(details);
        setRating((place && ratings[place.id]) ?? null);
      })
      .catch(() => {});
    const paidJobs = (all ?? []).filter((j) => j.owner_id === userId && j.status === 'paid');
  const hasOngoingRepair = open.some((j) => ['accepted', 'on_the_way', 'arrived', 'done'].includes(j.status));

  return () => {
      active = false;
    };
  }, [userId, all]);

  const enRouteJob = all?.find((j) => j.owner_id === userId && j.status === 'on_the_way' && j.place_id) ?? null;

  // Automatically stream live GPS location while the Vulcator is "on_the_way",
  // saving their base/home pin first so it restores when the job finishes.
  useEffect(() => {
    if (!enRouteJob?.place_id) return;
    let active = true;
    let sub: Location.LocationSubscription | null = null;
    const placeId = enRouteJob.place_id;

    if (myPlace && myPlace.id === placeId) {
      AsyncStorage.getItem(basePinKey(placeId))
        .then((existing) => {
          if (!existing) {
            AsyncStorage.setItem(basePinKey(placeId), JSON.stringify({ lat: myPlace.lat, lng: myPlace.lng })).catch(() => {});
          }
        })
        .catch(() => {});
    }

    Location.requestForegroundPermissionsAsync()
      .then(async (perm) => {
        if (!active || !perm.granted) return;
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 10000, distanceInterval: 15 },
          ({ coords }) => {
            if (isInSiargao(coords.latitude, coords.longitude)) {
              patchPlace(placeId, { lat: coords.latitude, lng: coords.longitude }).catch(() => {});
            }
          },
        );
      })
      .catch(() => {});

    const paidJobs = (all ?? []).filter((j) => j.owner_id === userId && j.status === 'paid');
  const hasOngoingRepair = open.some((j) => ['accepted', 'on_the_way', 'arrived', 'done'].includes(j.status));

  return () => {
      active = false;
      sub?.remove();
    };
  }, [enRouteJob?.id, enRouteJob?.place_id, myPlace?.id]);

  if (!all)
    return error ? (
      <EmptyState title="Couldn't load" message={error} actionTitle="Try again" onAction={reload} />
    ) : (
      <SkeletonList />
    );

  const jobs = all.filter((j) => j.owner_id === userId);
  const open = jobs.filter(isOpenJob);
  const past = jobs.filter((j) => !isOpenJob(j));
  const stats = jobStats(jobs);
  const waiting = open.filter((j) => j.status === 'requested').length;

  const move = async (job: Job, status: JobStatus) => {
    setBusy(job.id);
    setMessage(null);
    try {
      // Save base pin right before going on_the_way; restore it when done/paid/cancelled.
      if (status === 'on_the_way' && job.place_id && myPlace && myPlace.id === job.place_id) {
        const key = basePinKey(job.place_id);
        const existing = await AsyncStorage.getItem(key).catch(() => null);
        if (!existing) {
          await AsyncStorage.setItem(key, JSON.stringify({ lat: myPlace.lat, lng: myPlace.lng })).catch(() => {});
        }
      }
      await updateJob(job.id, { status });
      if (job.place_id) {
        if (status === 'accepted' || status === 'on_the_way' || status === 'arrived') {
          patchPlace(job.place_id, { is_busy: true }).catch(() => {});
        } else if (status === 'done' || status === 'paid' || status === 'cancelled') {
          patchPlace(job.place_id, { is_busy: false }).catch(() => {});
        }
      }
      if ((status === 'done' || status === 'paid' || status === 'cancelled') && job.place_id) {
        const key = basePinKey(job.place_id);
        const saved = await AsyncStorage.getItem(key).catch(() => null);
        if (saved) {
          const coords = JSON.parse(saved) as { lat: number; lng: number };
          await patchPlace(job.place_id, coords).catch(() => {});
          await AsyncStorage.removeItem(key).catch(() => {});
        }
      }
    } catch (e) {
      setMessage(friendlyError(e));
    } finally {
      await reload();
      setBusy(null);
    }
  };

  const tile = (label: string, value: string, hint: string, star?: boolean) => (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}, ${hint}`}
      style={[styles.tile, { backgroundColor: t.card, borderColor: t.border }]}
    >
      <Text style={[styles.tileLabel, { color: t.muted, fontFamily: t.fonts.medium }]}>{label}</Text>
      <View style={styles.tileValRow}>
        {star && <Ionicons name="star" size={18} color={t.sun} />}
        <Text style={[styles.tileValue, { color: t.text, fontFamily: t.fonts.extrabold }]}>{value}</Text>
      </View>
      <Text style={[styles.tileHint, { color: t.muted, fontFamily: t.fonts.regular }]}>{hint}</Text>
    </View>
  );

  const renderDispatchCard = (job: Job) => {
    const spot = job.lat !== null && job.lng !== null ? { lat: job.lat, lng: job.lng } : null;
    const km = spot && myPlace ? distanceKm(myPlace, spot) : null;
    const button = (
      title: string,
      icon: 'checkmark' | 'close' | 'car' | 'construct' | 'checkmark-done' | 'cash',
      status: JobStatus,
      main = true,
    ) => (
      <Button
        title={title}
        icon={icon}
        variant={main ? 'primary' : 'outline'}
        loading={busy === job.id && main}
        disabled={busy !== null}
        onPress={async () => {
          if (status === 'cancelled' && !(await confirm('Cancel this job?', 'The customer will be told.', 'Cancel job'))) return;
          move(job, status);
        }}
      />
    );

    const paidJobs = (all ?? []).filter((j) => j.owner_id === userId && j.status === 'paid');
  const hasOngoingRepair = open.some((j) => ['accepted', 'on_the_way', 'arrived', 'done'].includes(j.status));

  return (
      <View key={job.id} style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <View style={styles.dispatchHead}>
          <Avatar name={job.customer?.username ?? '?'} path={job.customer?.avatar_url} size={42} />
          <View style={styles.flex}>
            <View style={styles.badgeRow}>
              <View style={[styles.modeBadge, { backgroundColor: spot ? t.tints.green.bg : t.tints.blue.bg }]}>
                <Text style={{ color: spot ? t.tints.green.fg : t.tints.blue.fg, fontSize: 11, fontFamily: t.fonts.bold }}>
                  {spot ? 'Roadside' : 'Shop Visit'}
                </Text>
              </View>
              <Text style={[styles.dispatchMeta, { color: t.muted, fontFamily: t.fonts.medium }]} numberOfLines={1}>
                @{job.customer?.username ?? 'customer'} · {VEHICLES[job.vehicle]}
              </Text>
            </View>
            <Text style={[styles.dispatchPrice, { color: t.text, fontFamily: t.fonts.extrabold }]}>
              {SERVICES[job.service]} · {peso(Number(job.price))}
            </Text>
          </View>
          <Pressable
            onPress={() => callPlace(job.phone)}
            accessibilityLabel="Call customer"
            style={[styles.callCircle, { backgroundColor: t.surface, borderColor: t.border }]}
          >
            <Ionicons name="call-outline" size={18} color={t.text} />
          </Pressable>
        </View>

        {job.photo_path && (
          <Image
            source={{ uri: publicImageUrl(job.photo_path) }}
            style={[styles.issuePhoto, { backgroundColor: t.skeleton }]}
            contentFit="cover"
          />
        )}

        {job.note && (
          <View style={styles.noteRow}>
            <Ionicons name="flag-outline" size={15} color={t.muted} />
            <Text style={[styles.noteText, { color: t.muted, fontFamily: t.fonts.regular }]}>{job.note}</Text>
          </View>
        )}

        {spot && (
          <View style={[styles.miniMap, { borderColor: t.border }]}>
            <PlacesMap
              ref={mapRef}
              places={myPlace ? [myPlace] : []}
              selectedId={null}
              me={spot}
              route={myPlace ? { from: myPlace, to: spot } : null}
              view3d={false}
              picking={false}
              onSelect={() => {}}
              onCenter={() => {}}
              onReady={() => mapRef.current?.focus(spot.lat, spot.lng, 14.5)}
              onError={() => {}}
            />
            <View style={[styles.etaOverlay, t.shadows.card, { backgroundColor: t.card, borderColor: t.border }]}>
              <Text style={[styles.etaText, { color: t.text, fontFamily: t.fonts.bold }]}>
                {km !== null ? `${formatDistance(km).replace(' away', '')} · ${formatEta(km)} away` : 'Customer location'}
              </Text>
            </View>
            <Pressable
              onPress={() => Linking.openURL(directionsUrl(spot))}
              style={[styles.navOverlay, t.shadows.card, { backgroundColor: t.primary }]}
            >
              <Ionicons name="navigate" size={14} color={t.onPrimary} />
              <Text style={{ color: t.onPrimary, fontFamily: t.fonts.semibold, fontSize: 12.5 }}>Navigate</Text>
            </Pressable>
          </View>
        )}

        <JobChat jobId={job.id} forOwner />

        {job.status === 'requested' && (
          hasOngoingRepair ? (
            <View style={{ gap: 8 }}>
              <Notice kind="error" text="Finish your ongoing repair first before accepting another job." />
              {button('Decline', 'close', 'declined', false)}
            </View>
          ) : (
            <View style={styles.row}>
              <View style={styles.flex}>{button('Decline', 'close', 'declined', false)}</View>
              <View style={styles.flex}>{button('Accept Job', 'checkmark', 'accepted')}</View>
            </View>
          )
        )}
        {job.status === 'accepted' && spot && button("I'm on the way", 'car', 'on_the_way')}
        {job.status === 'on_the_way' && button("I've arrived · Ready to fix", 'construct', 'arrived')}
        {(job.status === 'arrived' || (job.status === 'accepted' && !spot)) && button('Job done', 'checkmark-done', 'done')}
        {(job.status === 'accepted' || job.status === 'on_the_way') && spot && button('Job done', 'checkmark-done', 'done', false)}
        {job.status === 'done' && (
          <View style={[styles.payBox, { backgroundColor: t.surface, borderColor: t.border }]}>
            <Text style={[styles.payTitle, { color: t.text, fontFamily: t.fonts.bold }]}>
              Collect payment · {peso(Number(job.price))}
            </Text>
            {(myDetails?.gcash_qr_path || myDetails?.gcash) && (
              <>
                <Button
                  title={showQrJobId === job.id ? 'Hide GCash QR' : 'Show GCash QR for customer'}
                  icon="qr-code-outline"
                  variant="outline"
                  onPress={() => setShowQrJobId((cur) => (cur === job.id ? null : job.id))}
                />
                {showQrJobId === job.id && (
                  <View style={styles.qrDisplay}>
                    {myDetails.gcash_qr_path && (
                      <Image
                        source={{ uri: avatarUrl(myDetails.gcash_qr_path)! }}
                        style={styles.qrImg}
                        contentFit="contain"
                      />
                    )}
                    {myDetails.gcash && (
                      <Text style={[styles.qrNum, { color: t.text, fontFamily: t.fonts.bold }]}>
                        GCash: {myDetails.gcash}
                      </Text>
                    )}
                  </View>
                )}
              </>
            )}
            <View style={styles.row}>
              <View style={styles.flex}>{button('Paid via Cash', 'cash', 'paid')}</View>
              {(myDetails?.gcash_qr_path || myDetails?.gcash) && (
                <View style={styles.flex}>{button('Paid via GCash', 'checkmark', 'paid', false)}</View>
              )}
            </View>
          </View>
        )}
        {(job.status === 'accepted' || job.status === 'on_the_way' || job.status === 'arrived') &&
          button('Cancel job', 'close', 'cancelled', false)}
      </View>
    );
  };

  const tip = (icon: 'sunny' | 'camera' | 'pricetag', tint: TintName, title: string, text: string, go: () => void) => (
    <Pressable
      onPress={go}
      accessibilityRole="button"
      style={({ pressed }) => [styles.tip, { backgroundColor: t.card, borderColor: t.border }, pressed && { opacity: 0.8 }]}
    >
      <IconBadge icon={icon} tint={tint} />
      <View style={styles.flex}>
        <Text style={[styles.tipTitle, { color: t.text, fontFamily: t.fonts.bold }]}>{title}</Text>
        <Text style={[styles.tileHint, { color: t.muted, fontFamily: t.fonts.regular }]}>{text}</Text>
      </View>
    </Pressable>
  );

  const paidJobs = (all ?? []).filter((j) => j.owner_id === userId && j.status === 'paid');
  const hasOngoingRepair = open.some((j) => ['accepted', 'on_the_way', 'arrived', 'done'].includes(j.status));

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
      {/* Clean status strip */}
      <View style={styles.topStrip}>
        <Text style={[styles.topTitle, { color: t.text, fontFamily: t.fonts.bold }]}>
          {waiting ? `${waiting} new ${waiting === 1 ? 'request' : 'requests'}` : open.length ? 'Active dispatch' : 'Ready for jobs'}
        </Text>
        <View style={[styles.activePill, { backgroundColor: open.length ? t.primary : t.surface }]}>
          <Text
            style={{
              color: open.length ? t.onPrimary : t.muted,
              fontFamily: t.fonts.semibold,
              fontSize: 12,
            }}
          >
            {open.length ? `${open.length} Active ${open.length === 1 ? 'Job' : 'Jobs'}` : 'No open jobs'}
          </Text>
        </View>
      </View>

      {(message ?? error) && <Notice kind="error" text={(message ?? error)!} />}
      {enRouteJob && (
        <View style={[styles.gpsBanner, { backgroundColor: t.successSoft }]}>
          <Ionicons name="navigate" size={16} color={t.success} />
          <Text style={[styles.gpsText, { color: t.success, fontFamily: t.fonts.semibold }]}>
            Live GPS sharing is active while you are on the way.
          </Text>
        </View>
      )}

      {open.map(renderDispatchCard)}

      <View style={styles.tiles}>
        {tile('Earned today', peso(stats.today.total), `${stats.today.count} paid ${stats.today.count === 1 ? 'job' : 'jobs'}`)}
        {tile('Last 7 days', peso(stats.week.total), `${stats.week.count} paid · ${stats.monthCompleted} this month`)}
        {tile(
          'Acceptance',
          stats.acceptance === null ? 'None yet' : `${stats.acceptance}%`,
          stats.avgReplyMin ? `~${stats.avgReplyMin}m avg reply` : `${stats.answered} answered · 30 days`,
        )}
        {tile('Rating', rating ? `${rating.stars}` : 'None yet', `${rating?.ratings ?? 0} ${rating?.ratings === 1 ? 'rating' : 'ratings'}`, !!rating)}
      </View>

      <Pressable
        onPress={() => setShowEarnings((v) => !v)}
        accessibilityRole="button"
        style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[styles.heading, { color: t.text, fontFamily: t.fonts.bold }]}>Earnings, last 7 days</Text>
          <Text style={{ color: t.accent, fontSize: 12.5, fontFamily: t.fonts.bold }}>
            {showEarnings ? 'Hide history' : 'View breakdown'}
          </Text>
        </View>
        <Bars
          format={peso}
          rows={stats.perDay.map((d, i) => ({ label: i === 6 ? 'Today' : `${DAYS[d.day.getDay()]} ${d.day.getDate()}`, value: d.total }))}
        />
        {showEarnings && (
          <View style={{ gap: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border }}>
            <Text style={{ color: t.muted, fontSize: 12, fontFamily: t.fonts.bold }}>RECENT PAID JOBS</Text>
            {paidJobs.length === 0 ? (
              <Text style={{ color: t.muted, fontSize: 13 }}>No completed paid jobs yet.</Text>
            ) : (
              paidJobs.slice(0, 6).map((j) => (
                <View key={j.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: t.text, fontSize: 13, fontFamily: t.fonts.medium }} numberOfLines={1}>
                    {SERVICES[j.service]} · {j.created_at.slice(5, 10)}
                  </Text>
                  <Text style={{ color: t.success, fontSize: 13.5, fontFamily: t.fonts.extrabold }}>
                    {peso(Number(j.price))}
                  </Text>
                </View>
              ))
            )}
          </View>
        )}
      </Pressable>

      <Text style={[styles.heading, { color: t.text, fontFamily: t.fonts.bold }]}>{past.length ? 'Recent jobs' : 'Get more customers'}</Text>
      {past.slice(0, 20).map((job) => (
        <JobCard key={job.id} job={job} forOwner />
      ))}
      {past.length === 0 && (
        <>
          {tip('sunny', 'amber', isShop ? 'Switch to Open' : 'Switch to Online', 'Customers can only send requests while you are on.', () =>
            router.navigate('/my-place'),
          )}
          {tip('pricetag', 'blue', 'Add your prices', 'Customers need a price to send a request.', () => router.navigate('/my-place'))}
          {tip('camera', 'coral', 'Add your photo', 'People trust a face more than an empty pin.', () => router.push('/edit-profile'))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 12, width: '100%', maxWidth: 600, alignSelf: 'center', paddingBottom: 40 },
  topStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  topTitle: { fontSize: 18, fontWeight: '700' },
  activePill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  row: { flexDirection: 'row', gap: 10 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  dispatchHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  modeBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  dispatchMeta: { fontSize: 12.5, flex: 1 },
  dispatchPrice: { fontSize: 17, fontWeight: '800', marginTop: 2 },
  issuePhoto: { width: '100%', height: 150, borderRadius: 12 },
  callCircle: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  noteText: { flex: 1, fontSize: 13 },
  miniMap: { height: 180, borderRadius: 14, overflow: 'hidden', borderWidth: 1 },
  etaOverlay: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  etaText: { fontSize: 12, fontWeight: '700' },
  navOverlay: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '45%', borderRadius: 16, borderWidth: 1, padding: 14, gap: 3 },
  tileLabel: { fontSize: 12.5 },
  tileValRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  tileValue: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  tileHint: { fontSize: 12, lineHeight: 17 },
  heading: { fontSize: 16, fontWeight: '700' },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, borderWidth: 1, padding: 14 },
  tipTitle: { fontSize: 15, fontWeight: '700' },
  gpsBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12 },
  gpsText: { flex: 1, fontSize: 13 },
  payBox: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 10 },
  payTitle: { fontSize: 14, fontWeight: '700' },
  qrDisplay: { alignItems: 'center', gap: 6, paddingVertical: 6 },
  qrImg: { width: 180, height: 180, borderRadius: 12, backgroundColor: '#FFFFFF' },
  qrNum: { fontSize: 15, fontWeight: '700' },
});
