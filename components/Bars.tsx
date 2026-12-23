import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/lib/theme';

/** Every bar shows its name and number, so the chart also reads as a table. */
export function Bars({ rows, format = String }: { rows: { label: string; value: number }[]; format?: (n: number) => string }) {
  const t = useTheme();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <View style={styles.bars}>
      {rows.map((r) => {
        const pct = Math.max(r.value > 0 ? 6 : 0, (r.value / max) * 100);
        return (
          <View key={r.label} accessible accessibilityLabel={`${r.label}: ${format(r.value)}`} style={styles.row}>
            <Text style={[styles.label, { color: t.muted }]}>{r.label}</Text>
            <View style={[styles.track, { backgroundColor: t.surface }]}>
              <View style={[styles.bar, { backgroundColor: t.primary, width: `${pct}%` }]} />
            </View>
            <Text style={[styles.value, { color: t.text }]}>{format(r.value)}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { width: 72, fontSize: 13, fontWeight: '600' },
  track: { flex: 1, height: 12, borderRadius: 6, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: 6 },
  value: { minWidth: 36, fontSize: 13, fontWeight: '800', textAlign: 'right' },
});
