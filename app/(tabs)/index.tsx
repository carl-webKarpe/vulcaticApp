import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pulse } from '@/components/Pulse';
import { NearRow } from '@/components/map/NearRow';
import { PlaceCard } from '@/components/map/PlaceCard';
import { PlacesMap, type PlacesMapHandle } from '@/components/map/PlacesMap';
import { Notice } from '@/components/Notice';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import {
  deletePlace,
  distanceKm,
  formatDistance,
  formatEta,
  getMyPlace,
  getPlaceStats,
  getRatings,
  isInSiargao,
  openStatus,
  SERVICE_KEYS,
  SIARGAO_CENTER,
  usePlaces,
  type Place,
  type PlaceKind,
  type PlaceStats,
  type Ratings,
} from '@/lib/places';
import { isOpenJob, JOB_STATUS, useJobs } from '@/lib/jobs';
import { useTheme, type TintName } from '@/lib/theme';

type Filter = 'all' | 'open' | PlaceKind;

export default function MapScreen() {
  const t = useTheme();
  const map = useRef<PlacesMapHandle>(null);
  const { places, error, reload } = usePlaces();
  const { isAdmin, profile, session } = useAuth();
  const isOwner = !isAdmin && (profile?.role === 'vulcator' || profile?.role === 'shop');
  const { jobs, latestAlert, clearAlert } = useJobs();
  const activeJob = !isAdmin && profile?.role === 'user' ? jobs?.find(isOpenJob) ?? null : null;
  const ownerActiveJob = isOwner ? jobs?.find((j) => j.owner_id === profile?.id && isOpenJob(j)) ?? null : null;

  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [locating, setLocating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [mapKey, setMapKey] = useState(0);
  const [view3d, setView3d] = useState(true);
  const [nightMap, setNightMap] = useState(false);
  const [ratings, setRatings] = useState<Ratings>({});
  const [placeStats, setPlaceStats] = useState<PlaceStats>({});
  const [myOwnPlace, setMyOwnPlace] = useState<Place | null>(null);
  const center = useRef(SIARGAO_CENTER);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Owners come here from "My shop" to choose their spot: pick=new, or pick=<their pin id>.
  // Users come here from the booking wizard to pinpoint their breakdown spot: pick=user.
  const { pick, returnPlace } = useLocalSearchParams<{ pick?: string; returnPlace?: string }>();
  const isUserPick = pick === 'user';

  useEffect(() => {
    if (!pick) return;
    setSelectedId(null);
    setListOpen(false);
    setPicking(true);
  }, [pick]);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search), 150);
    return () => clearTimeout(id);
  }, [search]);

  // Stars & stats are an extra: without them the map still works.
  useFocusEffect(
    useCallback(() => {
      getRatings().then(setRatings).catch(() => {});
      getPlaceStats().then(setPlaceStats).catch(() => {});
      if (isOwner && profile?.id) {
        getMyPlace(profile.id).then(setMyOwnPlace).catch(() => {});
      }
    }, [isOwner, profile?.id]),
  );

  const all = useMemo(() => {
    if (isOwner) return myOwnPlace ? [myOwnPlace] : [];
    return places ?? [];
  }, [isOwner, myOwnPlace, places]);

  const shown = useMemo(() => {
    if (isOwner) return myOwnPlace ? [myOwnPlace] : [];
    const q = debouncedSearch.trim().toLowerCase();
    const list = (places ?? []).filter(
      (p) =>
        (filter === 'all' || (filter === 'open' ? openStatus(p) === true : p.kind === filter)) &&
        (!q || `${p.name} ${p.address ?? ''}`.toLowerCase().includes(q)),
    );
    return me ? [...list].sort((a, b) => distanceKm(me, a) - distanceKm(me, b)) : list;
  }, [isOwner, myOwnPlace, places, filter, debouncedSearch, me]);
  const selected = useMemo(() => all.find((p) => p.id === selectedId) ?? null, [all, selectedId]);
  const nearestOpen = useMemo(
    () =>
      !isAdmin
        ? shown.find((p) => openStatus(p) === true && !!p.owner_id && SERVICE_KEYS.some((k) => p.prices[k])) ?? null
        : null,
    [isAdmin, shown],
  );
  const counts = useMemo(
    () => ({
      all: all.length,
      open: all.filter((p) => openStatus(p) === true).length,
      shop: all.filter((p) => p.kind === 'shop').length,
      vulcator: all.filter((p) => p.kind === 'vulcator').length,
    }),
    [all],
  );

  const stopPicking = () => {
    setPicking(false);
    router.setParams({ pick: undefined, returnPlace: undefined });
  };

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = (text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, 3500);
  };

  const locateMe = async (move = true) => {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        showToast('Allow location access to see where you are on the map.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setMe(here);
      if (!isInSiargao(here.lat, here.lng)) showToast("You're not on Siargao right now, so the map stays on the island.");
      else if (move) map.current?.focus(here.lat, here.lng, picking ? 17 : 14.5);
    } catch (e) {
      showToast(friendlyError(e));
    } finally {
      setLocating(false);
    }
  };

  const onDelete = async () => {
    if (!selected) return;
    if (!(await confirm('Delete this pin?', `"${selected.name}" will be removed from everyone's map.`, 'Delete'))) return;
    try {
      await deletePlace(selected.id);
      setSelectedId(null);
      haptic.success();
    } catch (e) {
      showToast(friendlyError(e));
    }
  };

  const chip = (key: Filter, label: string, icon: keyof typeof Ionicons.glyphMap) => {
    const active = filter === key;
    const count = places && counts[key] > 0 ? ` ${counts[key]}` : '';
    return (
      <Pressable
        key={key}
        onPress={() => {
          setFilter(key);
          setSelectedId(null);
          haptic.tap();
        }}
        style={[
          styles.chip,
          { backgroundColor: active ? t.text : t.card, borderColor: active ? t.text : t.border },
        ]}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
      >
        <Ionicons name={icon} size={16} color={active ? t.card : t.muted} />
        <Text style={[styles.chipText, { color: active ? t.card : t.text, fontFamily: t.fonts.semibold }]}>
          {label}{count}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.fill, { backgroundColor: t.background }]}>
      <PlacesMap
        key={mapKey}
        ref={map}
        places={shown}
        selectedId={selectedId}
        me={me}
        mePhoto={profile?.avatar_url}
        view3d={view3d}
        nightMode={nightMap}
        picking={picking}
        onSelect={(id) => {
          if (picking) return;
          setSelectedId(id);
          setListOpen(false);
          if (id) haptic.tap();
        }}
        onCenter={(c) => (center.current = c)}
        onReady={() => setMapReady(true)}
        onError={() => setMapError(true)}
      />

      {/* Header + filters (Users & Admins see search + filters; Owners see their own pin header only) */}
      <SafeAreaView edges={['top']} style={styles.topOverlay} pointerEvents="box-none">
        {isOwner ? (
          <View style={[styles.header, { backgroundColor: t.card, borderColor: t.border }]}>
            <Image source={require('@/assets/images/gecko-head.png')} style={styles.headerIcon} contentFit="contain" />
            <View style={styles.flex}>
              <Text style={{ color: t.text, fontFamily: t.fonts.bold, fontSize: 15 }} numberOfLines={1}>
                {myOwnPlace ? myOwnPlace.name : 'My map pin'}
              </Text>
              <Text style={{ color: myOwnPlace && openStatus(myOwnPlace) ? t.primary : t.muted, fontFamily: t.fonts.semibold, fontSize: 12 }}>
                {myOwnPlace ? (openStatus(myOwnPlace) ? '● Online · Visible to riders' : '○ Offline · Hidden from riders') : 'No pin placed yet'}
              </Text>
            </View>
          </View>
        ) : (
          <>
            <View style={[styles.header, { backgroundColor: t.card, borderColor: t.border }]}>
              <Image source={require('@/assets/images/gecko-head.png')} style={styles.headerIcon} contentFit="contain" />
              <TextInput
                style={[styles.search, { color: t.text }]}
                placeholder="Search a name or town"
                placeholderTextColor={t.muted}
                accessibilityLabel="Search shops and Vulcators by name or town"
                value={search}
                onChangeText={(v) => {
                  setSearch(v);
                  setSelectedId(null);
                }}
                returnKeyType="search"
                onSubmitEditing={() => setListOpen(true)}
                editable={!picking}
              />
              {search ? (
                <Pressable onPress={() => setSearch('')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear search">
                  <Ionicons name="close-circle" size={24} color={t.muted} />
                </Pressable>
              ) : (
                <Ionicons name="search" size={22} color={t.muted} />
              )}
            </View>
            {!picking && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.chipScroll}
                contentContainerStyle={styles.chips}
                keyboardShouldPersistTaps="handled"
              >
                {chip('all', 'All', 'apps')}
                {chip('shop', 'Shops', 'build')}
                {chip('vulcator', 'Vulcators', 'bicycle')}
                {chip('open', 'Open now', 'flash')}
              </ScrollView>
            )}
          </>
        )}
        {(error || mapError) && (
          <Pressable
            onPress={() => {
              if (mapError) {
                setMapError(false);
                setMapReady(false);
                setMapKey((k) => k + 1);
              }
              reload();
            }}
            style={styles.notice}
          >
            <Notice
              kind={!mapError && places && places.length > 0 ? 'success' : 'error'}
              text={
                mapError
                  ? "Couldn't load the map. Tap to try again."
                  : places && places.length > 0
                    ? 'Weak signal · Showing cached shops & numbers. Tap to retry.'
                    : `${error} Tap to try again.`
              }
            />
          </Pressable>
        )}
        {toast && (
          <View style={styles.notice}>
            <Notice kind="error" text={toast} />
          </View>
        )}
        {latestAlert && !picking && (
          <Pressable
            onPress={() => {
              clearAlert();
              router.navigate('/requests');
            }}
            style={styles.notice}
          >
            <Notice
              kind={latestAlert.status === 'declined' || latestAlert.status === 'cancelled' ? 'error' : 'success'}
              text={`${latestAlert.place_name}: ${JOB_STATUS[latestAlert.status]}. Tap to view.`}
            />
          </Pressable>
        )}
        {activeJob && !picking && !listOpen && (
          <Pressable
            onPress={() => router.navigate('/requests')}
            accessibilityRole="button"
            accessibilityLabel={`Active request with ${activeJob.place_name}: ${JOB_STATUS[activeJob.status]}. Tap to view.`}
            style={({ pressed }) => [
              styles.liveBanner,
              t.shadows.float,
              { backgroundColor: t.card, borderColor: t.primary },
              pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
            ]}
          >
            <View style={[styles.liveDot, { backgroundColor: t.primary }]} />
            <View style={styles.flex}>
              <Text style={[styles.liveTitle, { color: t.text }]} numberOfLines={1}>
                {JOB_STATUS[activeJob.status]} · {activeJob.place_name}
              </Text>
              <Text style={[styles.liveSub, { color: t.muted }]}>Tap to track your request</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={t.accent} />
          </Pressable>
        )}
      </SafeAreaView>

      {!mapReady && !mapError && (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator size="large" color={t.accent} />
          <Text style={[styles.loadingText, { color: t.muted }]}>Loading the map of Siargao…</Text>
        </View>
      )}

      {/* Admins and owners: choose a spot by moving the map under the center pin */}
      {picking && (
        <>
          <View style={styles.bottom}>
            <View style={[styles.pickCard, { backgroundColor: t.card, borderColor: t.border }]}>
              <Text style={[styles.pickTitle, { color: t.text }]}>
                {isUserPick ? 'Move the map to your breakdown spot' : 'Move the map to place the pin'}
              </Text>
              <Text style={{ color: t.muted, fontSize: 14 }}>The tip of the big pin is your spot. Zoom in close.</Text>
              <Pressable onPress={() => locateMe()} accessibilityRole="button" style={styles.sheetHint}>
                {locating ? <ActivityIndicator color={t.accent} /> : <Ionicons name="locate" size={20} color={t.accent} />}
                <Text style={{ color: t.accent, fontWeight: '700', fontSize: 15 }}>Use my current location</Text>
              </Pressable>
              <View style={styles.pickButtons}>
                <Pressable onPress={stopPicking} style={[styles.pickBtn, { borderColor: t.border, borderWidth: 1.5 }]}>
                  <Text style={{ color: t.text, fontWeight: '700' }}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    const lat = String(center.current.lat);
                    const lng = String(center.current.lng);
                    if (isUserPick) {
                      const placeParam = returnPlace ? { place: returnPlace } : {};
                      stopPicking();
                      router.push({ pathname: '/request', params: { ...placeParam, ulat: lat, ulng: lng } });
                    } else {
                      const id = pick && pick !== 'new' ? { id: pick } : {};
                      stopPicking();
                      router.push({ pathname: '/place-form', params: { ...id, lat, lng } });
                    }
                  }}
                  style={[styles.pickBtn, { backgroundColor: t.primary }]}
                >
                  <Ionicons name="checkmark" size={18} color={t.onPrimary} />
                  <Text style={{ color: t.onPrimary, fontWeight: '700' }}>Use this spot</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </>
      )}

      {/* Floating buttons */}
      {!picking && !listOpen && (
        <View style={[styles.fabs, { bottom: selected ? undefined : 88, top: selected ? 170 : undefined }]}>
          {!isOwner && !isAdmin && (
            <Pressable
              onPress={() => router.push('/sos')}
              accessibilityRole="button"
              accessibilityLabel="Night breakdown SOS"
              style={[styles.fab, { backgroundColor: '#DC2626', borderColor: '#DC2626' }]}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 12 }}>SOS</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => locateMe()}
            accessibilityRole="button"
            style={[styles.fab, { backgroundColor: t.card, borderColor: t.border }]}
            accessibilityLabel="Show my location"
          >
            {locating ? <ActivityIndicator color={t.accent} /> : <Ionicons name="locate" size={24} color={t.accent} />}
          </Pressable>
          <Pressable
            onPress={() => {
              setSelectedId(null);
              map.current?.resetView();
            }}
            style={[styles.fab, { backgroundColor: t.card, borderColor: t.border }]}
            accessibilityLabel="Show the whole island"
          >
            <Ionicons name="scan-outline" size={22} color={t.text} />
          </Pressable>
          <Pressable
            onPress={() => setNightMap((v) => !v)}
            accessibilityRole="switch"
            accessibilityState={{ checked: nightMap }}
            accessibilityLabel="Night map mode"
            style={[styles.fab, { backgroundColor: nightMap ? '#0F172A' : t.card, borderColor: nightMap ? '#34D399' : t.border }]}
          >
            <Ionicons name={nightMap ? 'sunny' : 'moon'} size={20} color={nightMap ? '#FBBF24' : t.text} />
          </Pressable>
          <Pressable
            onPress={() => setView3d((v) => !v)}
            accessibilityRole="switch"
            accessibilityState={{ checked: view3d }}
            accessibilityLabel="3D map"
            style={[styles.fab, { backgroundColor: view3d ? t.primary : t.card, borderColor: t.border }]}
          >
            <Text style={{ color: view3d ? t.onPrimary : t.text, fontWeight: '800', fontSize: 15 }}>3D</Text>
          </Pressable>
        </View>
      )}

      {!picking && (
        <View style={selected || listOpen ? styles.bottomDocked : styles.bottom} pointerEvents="box-none">
          {selected ? (
            <PlaceCard
              place={selected}
              me={me}
              isAdmin={isAdmin}
              rating={ratings[selected.id]}
              stats={placeStats[selected.id]}
              onRequest={
                !isAdmin &&
                (!session || profile?.role === 'user') &&
                selected.owner_id &&
                openStatus(selected) === true &&
                SERVICE_KEYS.some((k) => selected.prices[k])
                  ? () => (session ? router.push({ pathname: '/request', params: { place: String(selected.id) } }) : router.push('/sign-in'))
                  : undefined
              }
              onClose={() => setSelectedId(null)}
              onEdit={() => router.push({ pathname: '/place-form', params: { id: String(selected.id) } })}
              onDelete={onDelete}
            />
          ) : listOpen ? (
            <View style={[styles.sheet, t.shadows.float, { backgroundColor: t.card, borderColor: t.border }]}>
              <View style={[styles.handle, { backgroundColor: t.border }]} />
              <View style={styles.sheetHead}>
                <Text style={[styles.sheetTitle, { color: t.text }]}>{me ? 'Nearest help' : 'Who can help'}</Text>
                <Pressable onPress={() => setListOpen(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close list">
                  <Ionicons name="chevron-down" size={28} color={t.text} />
                </Pressable>
              </View>
              {!isAdmin && (!session || profile?.role === 'user') && (
                <Pressable
                  onPress={() => {
                    setListOpen(false);
                    if (session) router.push('/request');
                    else router.push('/sign-in');
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.wizardCta,
                    { backgroundColor: t.surface, borderColor: t.border },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Ionicons name="construct-outline" size={18} color={t.accent} />
                  <Text style={[styles.wizardCtaText, { color: t.text }]}>Describe your issue & match nearby help</Text>
                  <Ionicons name="chevron-forward" size={18} color={t.accent} />
                </Pressable>
              )}
              {me ? (
                <Pressable
                  onPress={() =>
                    Share.share({
                      message: `I need roadside help at this spot on Siargao: https://www.google.com/maps/search/?api=1&query=${me.lat},${me.lng}`,
                    }).catch(() => {})
                  }
                  style={styles.sheetHint}
                  accessibilityRole="button"
                >
                  <Ionicons name="share-outline" size={18} color={t.accent} />
                  <Text style={{ color: t.accent, fontWeight: '700', fontSize: 14 }}>Share my GPS spot link</Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => locateMe(false)} style={styles.sheetHint} accessibilityRole="button">
                  <Ionicons name="locate" size={20} color={t.accent} />
                  <Text style={{ color: t.accent, fontWeight: '700', fontSize: 15 }}>
                    {locating ? 'Finding you…' : 'Use my location to show the nearest first'}
                  </Text>
                </Pressable>
              )}
              {nearestOpen && (
                <View style={[styles.fastCard, { backgroundColor: t.accentSoft, borderColor: t.primary }]}>
                  <View style={styles.flex}>
                    <Text style={[styles.fastKicker, { color: t.accent }]}>
                      {me ? `FASTEST MATCH · ${formatEta(distanceKm(me, nearestOpen))}` : 'OPEN NOW · READY TO HELP'}
                    </Text>
                    <Text style={[styles.fastName, { color: t.text }]} numberOfLines={1}>
                      {nearestOpen.name}
                    </Text>
                    {me && (
                      <Text style={{ color: t.muted, fontSize: 12, fontWeight: '600' }}>
                        {formatDistance(distanceKm(me, nearestOpen))}
                      </Text>
                    )}
                  </View>
                  <Pressable
                    onPress={() => {
                      setListOpen(false);
                      if (session) router.push({ pathname: '/request', params: { place: String(nearestOpen.id) } });
                      else router.push('/sign-in');
                    }}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.fastBtn, t.shadows.sun, { backgroundColor: t.sun }, pressed && { opacity: 0.85 }]}
                  >
                    <Ionicons name="flash" size={16} color={t.onSun} />
                    <Text style={{ color: t.onSun, fontWeight: '800', fontSize: 14 }}>Book</Text>
                  </Pressable>
                </View>
              )}
              <FlatList
                data={shown}
                keyExtractor={(p) => String(p.id)}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <NearRow
                    place={item}
                    me={me}
                    onPress={() => {
                      setListOpen(false);
                      setSelectedId(item.id);
                    }}
                    onRequest={
                      !isAdmin &&
                      (!session || profile?.role === 'user') &&
                      item.owner_id &&
                      openStatus(item) === true &&
                      SERVICE_KEYS.some((k) => item.prices[k])
                        ? () => {
                            setListOpen(false);
                            if (session) router.push({ pathname: '/request', params: { place: String(item.id) } });
                            else router.push('/sign-in');
                          }
                        : undefined
                    }
                  />
                )}
                ListEmptyComponent={
                  <Text style={[styles.emptyText, { color: t.muted }]}>
                    {!places ? 'Loading…' : all.length ? 'Nothing matches. Try another word or filter.' : 'No shops or Vulcators listed yet.'}
                  </Text>
                }
              />
            </View>
          ) : isOwner ? (
            <View style={styles.bottomRow} pointerEvents="box-none">
              <View style={styles.flex}>
                <Pressable
                  onPress={() => router.navigate(ownerActiveJob ? '/work' : '/my-place')}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.addBtn,
                    styles.nearBtn,
                    { backgroundColor: ownerActiveJob ? t.primary : t.card, borderWidth: 1, borderColor: ownerActiveJob ? t.primary : t.border },
                    pressed && { opacity: 0.88 },
                  ]}
                >
                  <Ionicons
                    name={ownerActiveJob ? 'briefcase' : 'settings-outline'}
                    size={20}
                    color={ownerActiveJob ? t.onPrimary : t.text}
                  />
                  <Text style={[styles.addText, { color: ownerActiveJob ? t.onPrimary : t.text, fontFamily: t.fonts.semibold }]}>
                    {ownerActiveJob ? 'Active job · Open Work' : 'Manage my pin'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.bottomRow} pointerEvents="box-none">
              <View style={styles.flex}>
              <Pulse color={t.sun} radius={30} on={!isAdmin}>
              <Pressable
                onPress={() => {
                  setListOpen(true);
                  if (!me && !isAdmin) locateMe(false);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.addBtnWrap, t.shadows.sun, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
              >
                <LinearGradient colors={t.sunGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.addBtn, styles.nearBtn]}>
                  <Ionicons name={isAdmin ? 'list' : 'flash'} size={22} color={t.onSun} />
                  <Text style={[styles.addText, { color: t.onSun }]}>{isAdmin ? 'See list' : 'Flat tire? Find help'}</Text>
                </LinearGradient>
              </Pressable>
              </Pulse>
              </View>
              {isAdmin && (
              <Pressable
                onPress={() => {
                  setPicking(true);
                  haptic.tap();
                }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.addBtn, { backgroundColor: t.card }, pressed && { opacity: 0.85 }]}
              >
                <Ionicons name="add-circle" size={22} color={t.accent} />
                <Text style={[styles.addText, { color: t.accent }]}>Add a pin</Text>
              </Pressable>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const shadow = {
  shadowColor: '#000',
  shadowOpacity: 0.15,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 5,
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  topOverlay: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 12, paddingTop: 8, gap: 10 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 32,
    ...shadow,
  },
  headerIcon: { width: 40, height: 40 },
  search: { flex: 1, fontSize: 16, minHeight: 44, outlineStyle: 'none' } as object,
  chipScroll: { flexGrow: 0, marginHorizontal: -12 },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 4 },
  sheet: {
    maxHeight: 460,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: 16,
    paddingTop: 10,
    paddingBottom: 20,
  },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 8 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  sheetTitle: { fontSize: 22, fontWeight: '800' },
  sheetHint: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  emptyText: { fontSize: 15, textAlign: 'center', paddingVertical: 24 },
  bottomRow: { flexDirection: 'row', gap: 10 },
  nearBtn: { justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    ...shadow,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  notice: { ...shadow, borderRadius: 12 },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { fontSize: 14 },
  fabs: { position: 'absolute', right: 12, gap: 10 },
  fab: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    ...shadow,
  },
  bottom: { position: 'absolute', left: 12, right: 12, bottom: 16, alignItems: 'stretch' },
  bottomDocked: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'stretch' },
  addBtnWrap: { borderRadius: 30, overflow: 'hidden' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    height: 58,
    borderRadius: 29,
    ...shadow,
  },
  addText: { fontSize: 16, fontWeight: '800' },
  pickCard: { borderRadius: 28, padding: 16, gap: 4, borderWidth: StyleSheet.hairlineWidth, ...shadow },
  pickTitle: { fontSize: 16, fontWeight: '800' },
  pickButtons: { flexDirection: 'row', gap: 10, marginTop: 12 },
  pickBtn: { flex: 1, height: 46, borderRadius: 14, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1.5,
  },
  liveDot: { width: 10, height: 10, borderRadius: 5 },
  liveTitle: { fontSize: 14, fontWeight: '800' },
  liveSub: { fontSize: 12, fontWeight: '600' },
  fastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1.5,
    marginVertical: 6,
  },
  fastKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
  fastName: { fontSize: 16, fontWeight: '800', marginTop: 1 },
  fastBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 40, paddingHorizontal: 14, borderRadius: 20 },
  wizardCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 6,
  },
  wizardCtaText: { flex: 1, fontSize: 13, fontWeight: '700' },
});
