import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { friendlyError } from './errors';
import { supabase } from './supabase';

const PLACES_CACHE_KEY = '@vulcatic/places_cache_v1';

export type PlaceKind = 'shop' | 'vulcator';

export const SERVICES = {
  flat_tire: 'Flat tire repair',
  vulcanizing: 'Tire vulcanizing',
  replacement: 'Tire replacement',
  air_refill: 'Air refill',
  jump_start: 'Battery jump-start',
};
export type ServiceKey = keyof typeof SERVICES;
export const SERVICE_KEYS = Object.keys(SERVICES) as ServiceKey[];

export type Place = {
  id: number;
  name: string;
  kind: PlaceKind;
  lat: number;
  lng: number;
  address: string | null;
  phone: string | null;
  hours: string | null;
  description: string | null;
  is_demo: boolean;
  owner_id: string | null;
  approved: boolean;
  is_open: boolean | null;
  is_busy?: boolean;
  status_note?: string | null;
  photo_path: string | null;
  /** Price in pesos for each service offered. */
  prices: Partial<Record<ServiceKey, number>>;
  /** null = the usual for its kind. */
  roadside: boolean | null;
  shop_visits: boolean | null;
  created_at: string;
  updated_at: string;
  status_updated_at?: string | null;
};

export type PlaceInput = Pick<Place, 'name' | 'kind' | 'lat' | 'lng' | 'address' | 'phone' | 'hours' | 'description' | 'prices' | 'roadside' | 'shop_visits'>;

export const goesToCustomer = (p: Pick<Place, 'kind' | 'roadside'>) => p.roadside ?? p.kind === 'vulcator';
export const takesVisits = (p: Pick<Place, 'kind' | 'shop_visits'>) => p.shop_visits ?? p.kind === 'shop';

/** "150" or "19.50" typed by the owner, as a price from 1 to 100,000. null = not a valid price. */
export function parsePrice(text: string): number | null {
  const clean = text.replace(/[₱,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const n = Number(clean);
  return n >= 1 && n <= 100000 ? n : null;
}

export const peso = (n: number) => `₱${n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

export const KIND_LABEL: Record<PlaceKind, string> = {
  shop: 'Vulcanizing shop',
  vulcator: 'Mobile Vulcator',
};

/** Siargao Island: the map stays inside this area. [west, south, east, north] */
export const SIARGAO_BOUNDS: [number, number, number, number] = [125.9, 9.66, 126.24, 10.12];
export const SIARGAO_CENTER = { lat: 9.885, lng: 126.08 };

export function isInSiargao(lat: number, lng: number) {
  const [w, s, e, n] = SIARGAO_BOUNDS;
  return lng >= w && lng <= e && lat >= s && lat <= n;
}

const STATUS_HOURS = 12;

/** true = open/available, false = closed/off, null = unknown or too old to trust. */
export function openStatus(p: Pick<Place, 'is_open' | 'updated_at' | 'status_updated_at'>, now = Date.now()): boolean | null {
  const since = p.status_updated_at ?? p.updated_at;
  if (p.is_open === true && now - Date.parse(since) > STATUS_HOURS * 3600_000) return null;
  return p.is_open;
}

export function statusLabel(p: Place): string | null {
  const open = openStatus(p);
  if (open === null) return null;
  if (p.kind === 'shop') return open ? 'Open now' : 'Closed';
  return open ? 'Available now' : 'Not available';
}

/** Pins everyone may see. Demo pins have made-up phone numbers, so they stay hidden. */
const isPublic = (p: Place) => p.approved && !p.is_demo;

type PlacesSnapshot = { places: Place[] | null; error: string | null };
let snap: PlacesSnapshot = { places: null, error: null };
const listeners = new Set<(s: PlacesSnapshot) => void>();
let activeChannel: ReturnType<typeof supabase.channel> | null = null;
let fetching = false;

function emit(next: PlacesSnapshot, cache = false) {
  snap = next;
  if (cache && next.places) {
    AsyncStorage.setItem(PLACES_CACHE_KEY, JSON.stringify(next.places)).catch(() => {});
  }
  listeners.forEach((fn) => fn(snap));
}

function loadPlaces() {
  if (fetching) return;
  fetching = true;
  supabase
    .from('places')
    .select('*')
    .eq('approved', true)
    .eq('is_demo', false)
    .order('name')
    .returns<Place[]>()
    .then(({ data, error: e }) => {
      fetching = false;
      if (e) emit({ ...snap, error: friendlyError(e) });
      else emit({ places: data ?? [], error: null }, true);
    });
}

function startPlacesSync() {
  if (snap.places === null) {
    AsyncStorage.getItem(PLACES_CACHE_KEY)
      .then((raw) => {
        if (!raw || snap.places !== null) return;
        const parsed = JSON.parse(raw) as Place[];
        if (Array.isArray(parsed) && parsed.length > 0) emit({ places: parsed, error: null });
      })
      .catch(() => {});
    loadPlaces();
  }
  if (activeChannel) return;
  try {
    activeChannel = supabase
      .channel('places-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'places' }, (payload) => {
        const list = snap.places ?? [];
        if (payload.eventType === 'DELETE') {
          emit({ ...snap, places: list.filter((p) => p.id !== (payload.old as Place).id) }, true);
          return;
        }
        const row = payload.new as Place;
        if (!isPublic(row)) {
          emit({ ...snap, places: list.filter((p) => p.id !== row.id) }, true);
          return;
        }
        const exists = list.some((p) => p.id === row.id);
        emit({ ...snap, places: exists ? list.map((p) => (p.id === row.id ? row : p)) : [...list, row] }, true);
      })
      .subscribe();
  } catch {}
}

/** All places, kept up to date live (shared Supabase Realtime subscription). */
export function usePlaces() {
  const [state, setState] = useState<PlacesSnapshot>(snap);

  useEffect(() => {
    listeners.add(setState);
    setState(snap);
    startPlacesSync();
    return () => {
      listeners.delete(setState);
      if (listeners.size === 0 && activeChannel) {
        supabase.removeChannel(activeChannel);
        activeChannel = null;
      }
    };
  }, []);

  return { places: state.places, error: state.error, reload: loadPlaces };
}

export type Ratings = Record<number, { stars: number; ratings: number }>;

export type PlaceStats = Record<number, { avgReplyMin: number | null; gcashAccepted: boolean }>;

/** Average stars for each place. Says nothing about who rated. */
export async function getRatings(): Promise<Ratings> {
  const { data, error } = await supabase.rpc('place_ratings');
  if (error) throw error;
  return Object.fromEntries(
    ((data ?? []) as { place_id: number; stars: number; ratings: number }[]).map((r) => [r.place_id, { stars: Number(r.stars), ratings: Number(r.ratings) }]),
  );
}

/** Public reply speed & GCash acceptance per place. */
export async function getPlaceStats(): Promise<PlaceStats> {
  const { data, error } = await supabase.rpc('place_stats');
  if (error) throw error;
  return Object.fromEntries(
    ((data ?? []) as { place_id: number; avg_reply_min: number | null; gcash_accepted: boolean }[]).map((r) => [
      r.place_id,
      { avgReplyMin: r.avg_reply_min, gcashAccepted: !!r.gcash_accepted },
    ]),
  );
}

export async function getPlace(id: number) {
  const { data, error } = await supabase.from('places').select('*').eq('id', id).single<Place>();
  if (error) throw error;
  return data;
}

export async function savePlace(input: PlaceInput, id?: number) {
  const q = id ? supabase.from('places').update(input).eq('id', id) : supabase.from('places').insert(input);
  // .single() makes an edit that the security rules blocked fail instead of looking saved.
  const { error } = await q.select('id').single();
  if (error) throw error;
}

export async function patchPlace(
  id: number,
  patch: Partial<Pick<Place, 'is_open' | 'is_busy' | 'status_note' | 'approved' | 'lat' | 'lng'>>,
) {
  const { data, error } = await supabase.from('places').update(patch).eq('id', id).select('*').single<Place>();
  if (error) throw error;
  return data;
}

export async function getMyPlace(userId: string) {
  const { data, error } = await supabase.from('places').select('*').eq('owner_id', userId).maybeSingle<Place>();
  if (error) throw error;
  return data;
}

export async function getWaitingPlaces() {
  const { data, error } = await supabase.from('places').select('*').eq('approved', false).order('created_at').returns<Place[]>();
  if (error) throw error;
  return data ?? [];
}

export async function deletePlace(id: number) {
  const { error } = await supabase.from('places').delete().eq('id', id);
  if (error) throw error;
}

export type PlaceReview = { id: number; rating: number; review: string; created_at: string };

/** Recent anonymized reviews for a place (returns [] cleanly if 0013 isn't applied yet). */
export async function getPlaceReviews(placeId: number): Promise<PlaceReview[]> {
  const { data, error } = await supabase.rpc('place_reviews', { target_place: placeId });
  if (error) return [];
  return (data ?? []) as PlaceReview[];
}

export function callPlace(phone: string | null) {
  const number = phone?.replace(/[^\d+]/g, '');
  if (number) Linking.openURL(`tel:${number}`);
}

export function smsPlace(phone: string | null) {
  const number = phone?.replace(/[^\d+]/g, '');
  if (number) Linking.openURL(`sms:${number}`);
}

/** Distance in km between two points (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(km: number) {
  return km < 1 ? `${Math.round(km * 1000)} m away` : `${km.toFixed(km < 10 ? 1 : 0)} km away`;
}

/** Rough travel time on Siargao roads (~25 km/h). */
export function formatEta(km: number) {
  const mins = Math.max(2, Math.round((km / 25) * 60));
  return mins >= 60 ? `~${Math.round(mins / 60)} hr` : `~${mins} min`;
}

/** Opens turn-by-turn directions in Google Maps (free, no API key needed). */
export function directionsUrl(p: { lat: number; lng: number }) {
  return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;
}
