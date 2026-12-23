import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { FadeIn } from '@/components/FadeIn';
import { IconBadge } from '@/components/Hero';
import { Notice } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { sendRequest, useJobs, VEHICLES, type Vehicle } from '@/lib/jobs';
import { uploadImage } from '@/lib/posts';
import {
  directionsUrl,
  distanceKm,
  formatDistance,
  formatEta,
  getPlace,
  getRatings,
  goesToCustomer,
  openStatus,
  peso,
  SERVICE_KEYS,
  SERVICES,
  takesVisits,
  usePlaces,
  type Place,
  type Ratings,
  type ServiceKey,
} from '@/lib/places';
import { getPrivateDetails } from '@/lib/profile';
import { useTheme, type TintName } from '@/lib/theme';

const VEHICLE_STORAGE_KEY = '@vulcatic/default_vehicle';

type Step = 0 | 1 | 2 | 3 | 4;
const STEP_LABELS = ['Vehicle', 'Location', 'Problem', 'Help', 'Review'] as const;

const VEHICLE_OPTIONS: { key: Vehicle; title: string; hint: string; icon: keyof typeof Ionicons.glyphMap; tint: TintName }[] = [
  { key: 'motorcycle', title: 'Motorcycle', hint: 'Scooter, motorbike, rental bike', icon: 'bicycle', tint: 'green' },
  { key: 'car', title: 'Car', hint: 'Sedan, SUV, pickup', icon: 'car-outline', tint: 'blue' },
  { key: 'tricycle', title: 'Tricycle', hint: 'Tricycle, habal-habal, tuk-tuk', icon: 'trail-sign-outline', tint: 'amber' },
  { key: 'van', title: 'Van / Truck', hint: 'Van, passenger or delivery', icon: 'bus-outline', tint: 'coral' },
];

const SERVICE_META: Record<ServiceKey, { title: string; hint: string; icon: keyof typeof Ionicons.glyphMap; range: string }> = {
  flat_tire: { title: 'Flat tire', hint: 'Tire is flat or losing air', icon: 'alert-circle-outline', range: '₱100 – ₱150' },
  vulcanizing: { title: 'Tire puncture / Vulcanizing', hint: 'Nail, screw or hole in the tire', icon: 'flame-outline', range: '₱120 – ₱200' },
  replacement: { title: 'Tire replacement', hint: 'Replace damaged tire or inner tube', icon: 'disc-outline', range: '₱250 – ₱450' },
  air_refill: { title: 'Air refill', hint: 'Low tire pressure or air check', icon: 'speedometer-outline', range: '₱20 – ₱40' },
  jump_start: { title: 'Mechanical / Jump-start', hint: 'Battery dead or starter issue', icon: 'battery-charging-outline', range: '₱150 – ₱300' },
};

/** 5-step guided breakdown & repair booking wizard (Vehicle → Location → Problem → Help → Review). */
export default function RequestScreen() {
  const t = useTheme();
  const { session, profile } = useAuth();
  const isTourist = profile?.rider_type === 'tourist';
  const { reload } = useJobs();
  const userId = session?.user.id;
  const params = useLocalSearchParams<{ place?: string; ulat?: string; ulng?: string; vehicle?: string; service?: string }>();

  const { places } = usePlaces();
  const [ratings, setRatings] = useState<Ratings>({});
  const [preloadedPlace, setPreloadedPlace] = useState<Place | null>(null);

  const [step, setStep] = useState<Step>(0);
  const [vehicle, setVehicle] = useState<Vehicle>(
    params.vehicle && params.vehicle in VEHICLES ? (params.vehicle as Vehicle) : 'motorcycle',
  );
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(
    params.ulat && params.ulng ? { lat: Number(params.ulat), lng: Number(params.ulng) } : null,
  );
  const [locating, setLocating] = useState(false);
  const [phone, setPhone] = useState('');
  const [landmark, setLandmark] = useState('');
  const [directions, setDirections] = useState('');
  const [service, setService] = useState<ServiceKey>(
    params.service && params.service in SERVICES ? (params.service as ServiceKey) : 'flat_tire',
  );
  const [extraNote, setExtraNote] = useState('');
  const [photo, setPhoto] = useState<{ uri: string; mimeType?: string | null } | null>(null);
  const [helpMode, setHelpMode] = useState<'roadside' | 'shop'>('roadside');
  const [selectedPlaceId, setSelectedPlaceId] = useState<number | null>(params.place ? Number(params.place) : null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync pin-picker coordinates if user returned from MapScreen with ulat/ulng.
  useEffect(() => {
    if (params.ulat && params.ulng) {
      setSpot({ lat: Number(params.ulat), lng: Number(params.ulng) });
      setStep(1);
    }
  }, [params.ulat, params.ulng]);

  useEffect(() => {
    getRatings().then(setRatings).catch(() => {});
    AsyncStorage.getItem(VEHICLE_STORAGE_KEY)
      .then((saved) => {
        if (saved && saved in VEHICLES) setVehicle(saved as Vehicle);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!userId) return;
    getPrivateDetails(userId)
      .then((d) => setPhone((cur) => cur || (d.mobile ?? '')))
      .catch(() => {});
  }, [userId]);

  useEffect(() => {
    if (!params.place) return;
    getPlace(Number(params.place))
      .then((p) => {
        setPreloadedPlace(p);
        setSelectedPlaceId(p.id);
        setHelpMode(goesToCustomer(p) && !takesVisits(p) ? 'roadside' : takesVisits(p) && !goesToCustomer(p) ? 'shop' : 'roadside');
        const firstSvc = SERVICE_KEYS.find((k) => p.prices[k]);
        if (firstSvc) setService(firstSvc);
      })
      .catch(() => {});
  }, [params.place]);

  const allPlaces = useMemo(() => {
    const list = places ?? (preloadedPlace ? [preloadedPlace] : []);
    return spot ? [...list].sort((a, b) => distanceKm(spot, a) - distanceKm(spot, b)) : list;
  }, [places, preloadedPlace, spot]);

  // Providers offering the chosen service, split by roadside vs. shop visit.
  const roadsideList = useMemo(
    () => allPlaces.filter((p) => goesToCustomer(p) && p.owner_id && p.prices[service]),
    [allPlaces, service],
  );
  const shopList = useMemo(
    () => allPlaces.filter((p) => takesVisits(p) && p.owner_id && p.prices[service]),
    [allPlaces, service],
  );

  const openRoadside = useMemo(() => roadsideList.filter((p) => openStatus(p) === true), [roadsideList]);
  const openShops = useMemo(() => shopList.filter((p) => openStatus(p) === true), [shopList]);

  const activeList = helpMode === 'roadside' ? roadsideList : shopList;
  const selectedPlace = useMemo(
    () => activeList.find((p) => p.id === selectedPlaceId) ?? (preloadedPlace?.id === selectedPlaceId ? preloadedPlace : null),
    [activeList, selectedPlaceId, preloadedPlace],
  );

  const lowestPrice = (svc: ServiceKey) => {
    const prices = allPlaces.map((p) => p.prices[svc]).filter((v): v is number => typeof v === 'number');
    return prices.length ? Math.min(...prices) : null;
  };

  // Auto-pick the nearest open provider when entering Help step if none selected yet.
  useEffect(() => {
    if (step !== 3) return;
    if (selectedPlace && activeList.some((p) => p.id === selectedPlace.id)) return;
    const firstOpen = activeList.find((p) => openStatus(p) === true) ?? activeList[0] ?? null;
    setSelectedPlaceId(firstOpen?.id ?? null);
  }, [step, helpMode, activeList, selectedPlace]);

  const detectGps = async () => {
    setError(null);
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new Error('Allow location access to detect your GPS spot.');
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setSpot({ lat: coords.latitude, lng: coords.longitude });
      haptic.success();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLocating(false);
    }
  };

  const goNext = () => {
    setError(null);
    if (step === 1) {
      if (!spot) return setError('Set your location: tap "Detect my location" or "Pin exact spot on map".');
      if (phone.replace(/\D/g, '').length < 7) return setError('Enter your mobile number so the provider can call you.');
    }
    if (step === 3) {
      if (!selectedPlace) return setError('Choose an available provider or shop to continue.');
      if (openStatus(selectedPlace) !== true) {
        return setError(`${selectedPlace.name} is currently closed. Please choose an open provider.`);
      }
    }
    setStep((s) => Math.min(4, s + 1) as Step);
  };

  const pickPhoto = async (camera: boolean) => {
    if (camera && Platform.OS !== 'web') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setError('Allow camera access to take a photo.');
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled && res.assets[0]) {
      setPhoto({ uri: res.assets[0].uri, mimeType: res.assets[0].mimeType });
    }
  };

  const submit = async () => {
    if (!selectedPlace || !userId) return setError('Choose an available provider.');
    setError(null);
    setSending(true);
    try {
      const parts = [landmark.trim(), directions.trim(), extraNote.trim()].filter(Boolean);
      const combinedNote = parts.join(' · ').slice(0, 200) || null;
      const photo_path = photo ? await uploadImage(userId, photo.uri, photo.mimeType) : null;
      await AsyncStorage.setItem(VEHICLE_STORAGE_KEY, vehicle).catch(() => {});
      await sendRequest({
        place_id: selectedPlace.id,
        service,
        vehicle,
        phone: phone.trim(),
        note: combinedNote,
        lat: spot?.lat ?? null,
        lng: spot?.lng ?? null,
        photo_path,
      });
      await reload();
      haptic.success();
      router.back();
      router.navigate('/requests');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setSending(false);
    }
  };

  const chosenPrice = selectedPlace?.prices[service];
  const locationSummary = [landmark.trim(), directions.trim()].filter(Boolean).join(' · ') || (spot ? `${spot.lat.toFixed(4)}, ${spot.lng.toFixed(4)}` : 'Not set');

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* 5-step progress bar */}
          <View style={styles.progressRow}>
            {STEP_LABELS.map((label, i) => {
              const active = i === step;
              const passed = i < step;
              return (
                <Pressable
                  key={label}
                  disabled={!passed}
                  onPress={() => passed && (setError(null), setStep(i as Step))}
                  style={styles.progressCol}
                >
                  <View
                    style={[
                      styles.progressBar,
                      { backgroundColor: active || passed ? t.primary : t.border },
                    ]}
                  />
                  <Text
                    style={[
                      styles.progressLabel,
                      { color: active ? t.accent : passed ? t.text : t.muted, fontWeight: active ? '800' : '600' },
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {step === 0 && (
            <FadeIn key="step-0" style={styles.stepBody}>
              <Text style={[styles.h1, { color: t.text }]}>What are you riding?</Text>
              <Text style={[styles.sub, { color: t.muted }]}>So the vulcator brings the right tools.</Text>
              {VEHICLE_OPTIONS.map((v) => {
                const on = vehicle === v.key;
                return (
                  <Pressable
                    key={v.key}
                    onPress={() => (setVehicle(v.key), haptic.tap())}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    style={({ pressed }) => [
                      styles.optionCard,
                      t.shadows.card,
                      { borderColor: on ? t.primary : t.border, backgroundColor: on ? t.accentSoft : t.card },
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <IconBadge icon={v.icon} tint={v.tint} size={46} />
                    <View style={styles.flex}>
                      <Text style={[styles.optTitle, { color: t.text }]}>{v.title}</Text>
                      <Text style={[styles.optHint, { color: t.muted }]}>{v.hint}</Text>
                    </View>
                    <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? t.primary : t.muted} />
                  </Pressable>
                );
              })}
            </FadeIn>
          )}

          {step === 1 && (
            <FadeIn key="step-1" style={styles.stepBody}>
              <Text style={[styles.h1, { color: t.text }]}>Where are you?</Text>
              <Text style={[styles.sub, { color: t.muted }]}>Use GPS, or pinpoint your exact spot on the map.</Text>

              <View style={styles.locActions}>
                <View style={styles.flex}>
                  <Button title="Detect GPS" icon="locate" variant="outline" onPress={detectGps} loading={locating} />
                </View>
                <View style={styles.flex}>
                  <Button
                    title="Pin on map"
                    icon="map-outline"
                    variant="outline"
                    onPress={() =>
                      router.navigate({
                        pathname: '/',
                        params: { pick: 'user', ...(params.place ? { returnPlace: params.place } : {}) },
                      })
                    }
                  />
                </View>
              </View>

              <View style={[styles.locStatus, { backgroundColor: spot ? t.successSoft : t.surface }]}>
                <Ionicons name={spot ? 'location' : 'location-outline'} size={18} color={spot ? t.success : t.muted} />
                <Text style={[styles.locText, { color: spot ? t.success : t.muted }]}>
                  {spot ? `Location set (${spot.lat.toFixed(5)}, ${spot.lng.toFixed(5)})` : 'Location not set yet.'}
                </Text>
              </View>

              <TextField
                label={isTourist ? 'Your mobile or WhatsApp number' : 'Your mobile number'}
                icon="call-outline"
                placeholder={isTourist ? '+63 917 123 4567' : '0917 123 4567'}
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
                maxLength={30}
              />
              <TextField
                label="Landmark (recommended)"
                icon="flag-outline"
                placeholder={isTourist ? 'e.g. Resort, hotel, or rental shop nearby' : 'e.g. Tourism Road, near market'}
                value={landmark}
                onChangeText={setLandmark}
                maxLength={80}
                autoCapitalize="sentences"
              />
              <TextField
                label="More directions (optional)"
                icon="chatbubble-outline"
                placeholder="e.g. Front of blue store"
                value={directions}
                onChangeText={setDirections}
                maxLength={100}
                multiline
                autoCapitalize="sentences"
              />
            </FadeIn>
          )}

          {step === 2 && (
            <FadeIn key="step-2" style={styles.stepBody}>
              <Text style={[styles.h1, { color: t.text }]}>What happened?</Text>
              <Text style={[styles.sub, { color: t.muted }]}>Pick the closest one to your motorcycle or vehicle issue.</Text>
              {SERVICE_KEYS.map((k) => {
                const on = service === k;
                const minPrice = preloadedPlace?.prices[k] ?? lowestPrice(k);
                const meta = SERVICE_META[k];
                return (
                  <Pressable
                    key={k}
                    onPress={() => (setService(k), haptic.tap())}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    style={({ pressed }) => [
                      styles.optionCard,
                      t.shadows.card,
                      { borderColor: on ? t.primary : t.border, backgroundColor: on ? t.accentSoft : t.card },
                      pressed && { opacity: 0.9 },
                    ]}
                  >
                    <IconBadge icon={meta.icon} tint={on ? 'green' : 'amber'} size={44} />
                    <View style={styles.flex}>
                      <Text style={[styles.optTitle, { color: t.text }]}>{meta.title}</Text>
                      <Text style={[styles.optHint, { color: t.muted }]}>
                        {meta.hint}
                        {minPrice ? ` · from ${peso(minPrice)}` : ''}
                      </Text>
                    </View>
                    <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? t.primary : t.muted} />
                  </Pressable>
                );
              })}
              <TextField
                label="Anything else? (optional)"
                icon="create-outline"
                placeholder="e.g. Rear tire, I have a spare"
                value={extraNote}
                onChangeText={setExtraNote}
                maxLength={100}
                autoCapitalize="sentences"
              />
              <View style={[styles.photoBox, { backgroundColor: t.card, borderColor: t.border }]}>
                <Text style={[styles.photoLabel, { color: t.text, fontFamily: t.fonts.semibold }]}>
                  Photo of tire / issue (optional)
                </Text>
                {photo ? (
                  <View style={styles.photoPreviewRow}>
                    <Image source={{ uri: photo.uri }} style={styles.photoThumb} contentFit="cover" />
                    <Button title="Remove photo" variant="outline" icon="trash-outline" onPress={() => setPhoto(null)} />
                  </View>
                ) : (
                  <View style={styles.locActions}>
                    <View style={styles.flex}>
                      <Button title="Camera" icon="camera-outline" variant="outline" onPress={() => pickPhoto(true)} />
                    </View>
                    <View style={styles.flex}>
                      <Button title="Gallery" icon="images-outline" variant="outline" onPress={() => pickPhoto(false)} />
                    </View>
                  </View>
                )}
              </View>
            </FadeIn>
          )}

          {step === 3 && (
            <FadeIn key="step-3" style={styles.stepBody}>
              <Text style={[styles.h1, { color: t.text }]}>How do you want help?</Text>
              <Text style={[styles.sub, { color: t.muted }]}>
                Individual vulcators come to you; shops serve walk-in breakdowns.
              </Text>

              <Pressable
                onPress={() => (setHelpMode('roadside'), haptic.tap())}
                style={[
                  styles.optionCard,
                  t.shadows.card,
                  { borderColor: helpMode === 'roadside' ? t.primary : t.border, backgroundColor: helpMode === 'roadside' ? t.accentSoft : t.card },
                ]}
              >
                <IconBadge icon="bicycle" tint="green" size={44} />
                <View style={styles.flex}>
                  <Text style={[styles.optTitle, { color: t.text }]}>Request roadside repair</Text>
                  <Text style={[styles.optHint, { color: t.muted }]}>
                    {openRoadside.length} {openRoadside.length === 1 ? 'vulcator' : 'vulcators'} online near you
                  </Text>
                </View>
                <Ionicons name={helpMode === 'roadside' ? 'radio-button-on' : 'radio-button-off'} size={22} color={helpMode === 'roadside' ? t.primary : t.muted} />
              </Pressable>

              <Pressable
                onPress={() => (setHelpMode('shop'), haptic.tap())}
                style={[
                  styles.optionCard,
                  t.shadows.card,
                  { borderColor: helpMode === 'shop' ? t.primary : t.border, backgroundColor: helpMode === 'shop' ? t.accentSoft : t.card },
                ]}
              >
                <IconBadge icon="storefront-outline" tint="coral" size={44} />
                <View style={styles.flex}>
                  <Text style={[styles.optTitle, { color: t.text }]}>Find a shop to visit</Text>
                  <Text style={[styles.optHint, { color: t.muted }]}>
                    {openShops.length} open · {shopList.length} {shopList.length === 1 ? 'shop' : 'shops'} listed
                  </Text>
                </View>
                <Ionicons name={helpMode === 'shop' ? 'radio-button-on' : 'radio-button-off'} size={22} color={helpMode === 'shop' ? t.primary : t.muted} />
              </Pressable>

              <Text style={[styles.sectionTitle, { color: t.text }]}>
                {helpMode === 'roadside' ? 'Pick a vulcator' : 'Pick a shop'}
              </Text>

              {activeList.length === 0 ? (
                <View style={[styles.emptyBox, { backgroundColor: t.card, borderColor: t.border }]}>
                  <Text style={{ color: t.muted, fontSize: 14, textAlign: 'center', lineHeight: 20 }}>
                    No {helpMode === 'roadside' ? 'roadside vulcators' : 'shops'} offer {SERVICES[service]} right now. Try switching to{' '}
                    {helpMode === 'roadside' ? 'Find a shop to visit' : 'Request roadside repair'}.
                  </Text>
                </View>
              ) : (
                activeList.map((p) => {
                  const isOpen = openStatus(p) === true;
                  const isBusy = !!p.is_busy;
                  const on = selectedPlace?.id === p.id && !isBusy;
                  const km = spot ? distanceKm(spot, p) : null;
                  const rate = ratings[p.id];
                  return (
                    <Pressable
                      key={p.id}
                      disabled={isBusy}
                      onPress={() => (setSelectedPlaceId(p.id), haptic.tap())}
                      style={[
                        styles.providerCard,
                        t.shadows.card,
                        {
                          borderColor: on ? t.primary : t.border,
                          backgroundColor: on ? t.accentSoft : t.card,
                          opacity: isOpen && !isBusy ? 1 : 0.55,
                        },
                      ]}
                    >
                      <Avatar name={p.name} path={p.photo_path} size={44} />
                      <View style={styles.flex}>
                        <Text style={[styles.optTitle, { color: t.text }]} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <View style={styles.metaRow}>
                          {km !== null && (
                            <Text style={[styles.optHint, { color: t.muted }]}>
                              {formatDistance(km)} ({formatEta(km)}) ·{' '}
                            </Text>
                          )}
                          <Text
                            style={[
                              styles.optHint,
                              { color: isBusy ? t.tints.amber.fg : isOpen ? t.success : t.danger, fontWeight: '700' },
                            ]}
                          >
                            {isBusy ? 'Ongoing repair · Busy' : isOpen ? 'Open now' : 'Closed now'}
                          </Text>
                          {rate && <Text style={[styles.optHint, { color: t.muted }]}> · ★ {rate.stars}</Text>}
                        </View>
                      </View>
                      <Text style={[styles.priceTag, { color: t.text }]}>{peso(p.prices[service]!)}</Text>
                    </Pressable>
                  );
                })
              )}
            </FadeIn>
          )}

          {step === 4 && selectedPlace && (
            <FadeIn key="step-4" style={styles.stepBody}>
              <Text style={[styles.h1, { color: t.text }]}>Check and send</Text>
              <Text style={[styles.sub, { color: t.muted }]}>Make sure everything is right.</Text>

              <View style={[styles.reviewCard, t.shadows.card, { backgroundColor: t.card, borderColor: t.border }]}>
                <ReviewRow label="Vehicle" value={VEHICLES[vehicle]} onEdit={() => setStep(0)} />
                <View style={[styles.divider, { backgroundColor: t.border }]} />
                <ReviewRow label="Location" value={locationSummary} onEdit={() => setStep(1)} />
                <View style={[styles.divider, { backgroundColor: t.border }]} />
                <ReviewRow label="Problem" value={SERVICE_META[service].title} onEdit={() => setStep(2)} />
                <View style={[styles.divider, { backgroundColor: t.border }]} />
                <ReviewRow
                  label="Help"
                  value={`${selectedPlace.name} (${helpMode === 'roadside' ? 'comes to you' : 'visit shop'})`}
                  onEdit={() => setStep(3)}
                />
                <View style={[styles.divider, { backgroundColor: t.border }]} />
                <View style={styles.reviewRow}>
                  <Text style={[styles.reviewLabel, { color: t.muted }]}>Rate</Text>
                  <Text style={[styles.reviewPrice, { color: t.accent }]}>{chosenPrice ? peso(chosenPrice) : '—'}</Text>
                </View>
              </View>

              <View style={[styles.rateGuide, { backgroundColor: t.accentSoft, borderColor: t.border }]}>
                <Ionicons name="pricetag-outline" size={18} color={t.accent} />
                <View style={styles.flex}>
                  <Text style={{ color: t.text, fontWeight: '700', fontSize: 13 }}>
                    Typical Siargao rate ({SERVICE_META[service].title}): {SERVICE_META[service].range}
                  </Text>
                  <Text style={{ color: t.muted, fontSize: 12, marginTop: 2 }}>
                    {helpMode === 'roadside'
                      ? 'Roadside service may include a small travel fee (+₱50–₱100) depending on distance.'
                      : 'Walk-in shop rate. Pay after repair in cash or GCash—no hidden booking fees.'}
                  </Text>
                </View>
              </View>

              {helpMode === 'shop' && (
                <Button
                  title="Preview directions to shop"
                  icon="navigate-outline"
                  variant="outline"
                  onPress={() => Linking.openURL(directionsUrl(selectedPlace))}
                />
              )}
            </FadeIn>
          )}

          {error && <Notice kind="error" text={error} />}

          <View style={styles.navRow}>
            {step > 0 && (
              <View style={styles.backBtn}>
                <Button title="Back" variant="outline" onPress={() => (setError(null), setStep((s) => (s - 1) as Step))} />
              </View>
            )}
            <View style={styles.flex}>
              {step < 4 ? (
                <Button title="Next" icon="arrow-forward" variant="sun" onPress={goNext} />
              ) : (
                <Button title="Send request" icon="flash" variant="sun" onPress={submit} loading={sending} />
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
  );
}

function ReviewRow({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  const t = useTheme();
  return (
    <View style={styles.reviewRow}>
      <Text style={[styles.reviewLabel, { color: t.muted }]}>{label}</Text>
      <Text style={[styles.reviewValue, { color: t.text }]}>{value}</Text>
      <Pressable onPress={onEdit} hitSlop={8}>
        <Text style={{ color: t.accent, fontWeight: '800', fontSize: 13 }}>Edit</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 14, width: '100%', maxWidth: 600, alignSelf: 'center', paddingBottom: 40 },
  progressRow: { flexDirection: 'row', gap: 6, marginBottom: 4 },
  progressCol: { flex: 1, alignItems: 'center', gap: 4 },
  progressBar: { width: '100%', height: 4, borderRadius: 2 },
  progressLabel: { fontSize: 11 },
  stepBody: { gap: 12 },
  h1: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  sub: { fontSize: 14, lineHeight: 20, marginTop: -6, marginBottom: 2 },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderRadius: 20,
    padding: 14,
  },
  optTitle: { fontSize: 16, fontWeight: '800' },
  optHint: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  locActions: { flexDirection: 'row', gap: 10 },
  locStatus: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14 },
  locText: { fontSize: 13, fontWeight: '700', flex: 1 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  emptyBox: { borderRadius: 18, borderWidth: 1, padding: 18 },
  providerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderRadius: 20,
    padding: 12,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 2 },
  priceTag: { fontSize: 15, fontWeight: '800' },
  reviewCard: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 12 },
  reviewRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  reviewLabel: { width: 78, fontSize: 13, fontWeight: '600' },
  reviewValue: { flex: 1, fontSize: 14, fontWeight: '700', lineHeight: 20 },
  reviewPrice: { flex: 1, fontSize: 18, fontWeight: '800' },
  divider: { height: StyleSheet.hairlineWidth },
  payNote: { fontSize: 13, lineHeight: 19 },
  rateGuide: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 14, borderRadius: 16, borderWidth: 1 },
  navRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  backBtn: { width: 104 },
  photoBox: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  photoLabel: { fontSize: 13.5, fontWeight: '600' },
  photoPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photoThumb: { width: 72, height: 72, borderRadius: 12 },
});
