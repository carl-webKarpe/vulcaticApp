import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { useLoop } from '@/lib/motion';
import { callPlace, distanceKm, formatDistance, formatEta, KIND_LABEL, openStatus, usePlaces } from '@/lib/places';

/** High-visibility Night Breakdown / SOS screen for dark Siargao roads. */
export default function SosScreen() {
  const { places } = usePlaces();
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(true);
  const blink = useLoop(900, true);

  const locate = async () => {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return;
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setMe({ lat: coords.latitude, lng: coords.longitude });
    } catch {
    } finally {
      setLocating(false);
    }
  };

  useEffect(() => {
    locate();
  }, []);

  const emergencyList = useMemo(() => {
    const list = (places ?? []).filter((p) => !!p.phone);
    const sorted = me ? [...list].sort((a, b) => distanceKm(me, a) - distanceKm(me, b)) : list;
    return sorted.slice(0, 6);
  }, [places, me]);

  const shareLocation = () => {
    const coords = me
      ? `https://www.google.com/maps/search/?api=1&query=${me.lat},${me.lng}`
      : 'Siargao Island (GPS unavailable)';
    Share.share({
      message: `EMERGENCY BREAKDOWN: I need roadside help! My location: ${coords}`,
    }).catch(() => {});
  };

  const exitSos = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Pressable onPress={exitSos} style={styles.exitBar} accessibilityRole="button" accessibilityLabel="Exit Night SOS">
        <Ionicons name="close-circle" size={20} color="#FFB300" />
        <Text style={styles.exitText}>Exit SOS · Back to Map</Text>
      </Pressable>
      {/* High-visibility hazard beacon */}
      <Animated.View
        style={[
          styles.beacon,
          {
            backgroundColor: blink.interpolate({
              inputRange: [0, 1],
              outputRange: ['#B91C1C', '#F59E0B'],
            }),
          },
        ]}
      >
        <Ionicons name="warning" size={44} color="#FFFFFF" />
        <Text style={styles.beaconTitle}>NIGHT BREAKDOWN SOS</Text>
        <Text style={styles.beaconSub}>Keep your screen facing traffic or share your GPS pin below.</Text>
      </Animated.View>

      {/* GPS Coordinates & Share */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Your exact GPS spot</Text>
        {locating ? (
          <View style={styles.gpsRow}>
            <ActivityIndicator color="#FFB300" />
            <Text style={styles.gpsText}>Detecting GPS coordinates…</Text>
          </View>
        ) : me ? (
          <Text style={styles.gpsCoords}>
            {me.lat.toFixed(5)}, {me.lng.toFixed(5)}
          </Text>
        ) : (
          <Text style={styles.gpsText}>Location permission needed to show coordinates.</Text>
        )}
        <View style={styles.btnRow}>
          <View style={styles.flex}>
            <Button title="Share SOS Pin" icon="share-outline" variant="sun" onPress={shareLocation} />
          </View>
          <View style={styles.flex}>
            <Button title="Refresh GPS" icon="locate" variant="outline" onPress={locate} />
          </View>
        </View>
      </View>

      {/* Nearest Providers to Call Immediately */}
      <Text style={styles.sectionTitle}>Nearest providers to call</Text>
      {emergencyList.map((p) => {
        const km = me ? distanceKm(me, p) : null;
        const isOpen = openStatus(p) === true;
        return (
          <View key={p.id} style={styles.providerRow}>
            <View style={styles.flex}>
              <Text style={styles.provName} numberOfLines={1}>
                {p.name}
              </Text>
              <Text style={styles.provMeta}>
                {KIND_LABEL[p.kind]}
                {km !== null ? ` · ${formatDistance(km)} (${formatEta(km)})` : ''}
                {isOpen ? ' · Open now' : ''}
              </Text>
              <Text style={styles.provPhone}>{p.phone}</Text>
            </View>
            <Pressable
              onPress={() => callPlace(p.phone)}
              style={({ pressed }) => [styles.callBtn, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={`Call ${p.name}`}
            >
              <Ionicons name="call" size={18} color="#FFFFFF" />
              <Text style={styles.callText}>Call</Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: '#12080C' },
  container: { padding: 16, gap: 14, width: '100%', maxWidth: 600, alignSelf: 'center', paddingBottom: 40 },
  exitBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2B121B',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#522233',
    paddingVertical: 11,
  },
  exitText: { color: '#FFB300', fontSize: 14, fontWeight: '700' },
  beacon: { borderRadius: 20, padding: 22, alignItems: 'center', gap: 6 },
  beaconTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: 0.8, textAlign: 'center' },
  beaconSub: { color: 'rgba(255,255,255,0.9)', fontSize: 13.5, textAlign: 'center', lineHeight: 19 },
  card: { backgroundColor: '#1F1117', borderRadius: 16, borderWidth: 1, borderColor: '#3D1E2A', padding: 16, gap: 10 },
  cardTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  gpsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gpsText: { color: '#CBD5E1', fontSize: 13.5 },
  gpsCoords: { color: '#FFB300', fontSize: 18, fontWeight: '800' },
  btnRow: { flexDirection: 'row', gap: 10 },
  sectionTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', marginTop: 4 },
  providerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#1F1117',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#3D1E2A',
    padding: 14,
  },
  provName: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '700' },
  provMeta: { color: '#94A3B8', fontSize: 12.5, marginTop: 2 },
  provPhone: { color: '#FFB300', fontSize: 13, fontWeight: '700', marginTop: 3 },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#00B14F',
    paddingHorizontal: 16,
    height: 44,
    borderRadius: 22,
  },
  callText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
