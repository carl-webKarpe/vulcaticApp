import type { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/lib/theme';

import { Button } from './Button';

type Props = {
  title: string;
  message: string;
  actionTitle?: string;
  onAction?: () => void;
  /** Not shown in this design: the gecko is used instead. */
  icon?: keyof typeof Ionicons.glyphMap;
};

/** Friendly screen with the gecko, for "nothing here yet" and "something went wrong". */
export function EmptyState({ title, message, actionTitle, onAction }: Props) {
  const t = useTheme();
  return (
    <View style={styles.wrap}>
      <View style={[styles.ring, { borderColor: t.accentSoft }]}>
        <View style={[styles.glow, { backgroundColor: t.accentSoft }]}>
          <Image source={require('@/assets/images/gecko.png')} style={styles.gecko} contentFit="contain" />
        </View>
      </View>
      <Text style={[styles.title, { color: t.text }]}>{title}</Text>
      <Text style={[styles.message, { color: t.muted }]}>{message}</Text>
      {actionTitle && onAction && (
        <View style={styles.action}>
          <Button title={actionTitle} onPress={onAction} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 24, gap: 8 },
  ring: { padding: 10, borderRadius: 110, borderWidth: 2, borderStyle: 'dashed', marginBottom: 12 },
  glow: { width: 170, height: 170, borderRadius: 85, alignItems: 'center', justifyContent: 'center' },
  gecko: { width: 104, height: 156 },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center', letterSpacing: -0.2 },
  message: { fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 320 },
  action: { marginTop: 12, minWidth: 180 },
});
