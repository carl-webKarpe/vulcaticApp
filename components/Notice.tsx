import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/lib/theme';

/** A small colored message box for errors and success messages. */
export function Notice({ text, kind }: { text: string; kind: 'error' | 'success' }) {
  const t = useTheme();
  const isError = kind === 'error';
  const color = isError ? t.danger : t.success;
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole={isError ? 'alert' : undefined}
      style={[styles.box, { backgroundColor: isError ? t.dangerSoft : t.successSoft, borderLeftColor: color }]}
    >
      <View style={[styles.icon, { backgroundColor: color }]}>
        <Ionicons name={isError ? 'alert' : 'checkmark'} size={14} color={t.card} />
      </View>
      <Text style={[styles.text, { color: t.text }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', gap: 10, padding: 12, paddingLeft: 12, borderRadius: 16, borderLeftWidth: 4, alignItems: 'flex-start' },
  icon: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 0 },
  text: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '500' },
});
