import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from './supabase';

const isNative = Platform.OS !== 'web';

if (isNative) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

let requested = false;

/** Sets up the Android channel, asks for notification permission, and saves Expo Push Token if available. */
export async function ensureNotificationPermission(userId?: string) {
  if (!isNative) return;
  try {
    if (!requested) {
      requested = true;
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('vulcatic-jobs', {
          name: 'Booking & roadside updates',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 150, 250],
        });
      }
      const cur = await Notifications.getPermissionsAsync();
      if (!cur.granted) {
        const next = await Notifications.requestPermissionsAsync();
        if (!next.granted) return;
      }
    }
    if (userId) {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId;
      const tokenRes = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined).catch(() => null);
      if (tokenRes?.data) {
        await supabase.from('profiles').update({ expo_push_token: tokenRes.data }).eq('id', userId);
      }
    }
  } catch {}
}

/** Shows an immediate local notification on the phone (safe no-op on web). */
export async function notify(title: string, body: string) {
  if (!isNative) return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: true },
      trigger: null,
    });
  } catch {}
}
