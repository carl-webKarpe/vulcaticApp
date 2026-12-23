import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { uploadImage } from './posts';
import { AVATARS_BUCKET, supabase } from './supabase';

/** Only the person sees these; the admin sees them for Vulcators and shops. */
export type PrivateDetails = {
  full_name: string | null;
  mobile: string | null;
  gcash: string | null;
  gcash_qr_path?: string | null;
  service_area?: string | null;
};

export async function getPrivateDetails(userId: string) {
  const { data, error } = await supabase
    .from('private_details')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle<PrivateDetails>();
  if (error) throw error;
  return data ?? { full_name: null, mobile: null, gcash: null, gcash_qr_path: null };
}

export async function savePrivateDetails(userId: string, details: PrivateDetails) {
  const { error } = await supabase.from('private_details').upsert({ user_id: userId, ...details });
  if (error) throw error;
}

/** Uploads a crisp 600px QR code image for GCash payments. */
export async function saveGcashQr(userId: string, uri: string) {
  const qr = await (await ImageManipulator.manipulate(uri).resize({ width: 600 }).renderAsync()).saveAsync({
    compress: 0.9,
    format: SaveFormat.JPEG,
  });
  return uploadImage(userId, qr.uri, 'image/jpeg', AVATARS_BUCKET);
}

/** Shrinks the photo first, so pins load fast on slow internet. */
export async function saveAvatar(userId: string, uri: string) {
  const small = await (await ImageManipulator.manipulate(uri).resize({ width: 256 }).renderAsync()).saveAsync({
    compress: 0.8,
    format: SaveFormat.JPEG,
  });
  const path = await uploadImage(userId, small.uri, 'image/jpeg', AVATARS_BUCKET);
  const { error } = await supabase.from('profiles').update({ avatar_url: path }).eq('id', userId).select('id').single();
  if (error) throw error;
}
