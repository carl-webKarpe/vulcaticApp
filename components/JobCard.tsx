import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { JOB_STATUS, VEHICLES, type Job, type JobStatus } from '@/lib/jobs';
import { peso, SERVICES } from '@/lib/places';
import { useTheme } from '@/lib/theme';
import { timeAgo } from '@/lib/time';

const STEPS: { key: JobStatus; label: string }[] = [
  { key: 'requested', label: 'Sent' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'on_the_way', label: 'On the way' },
  { key: 'arrived', label: 'Arrived' },
  { key: 'done', label: 'Done' },
];

/** One job, seen by the customer or by the Vulcator/shop. Buttons go in `children`. */
export function JobCard({ job, forOwner, children }: { job: Job; forOwner?: boolean; children?: ReactNode }) {
  const t = useTheme();
  const name = forOwner ? `@${job.customer?.username ?? 'customer'}` : job.place_name;
  const tint = t.tints[job.status === 'paid' ? 'green' : job.status === 'declined' || job.status === 'cancelled' ? 'coral' : 'amber'];
  const stepIndex = STEPS.findIndex((s) => s.key === job.status);

  return (
    <View style={[styles.card, t.shadows.card, { backgroundColor: t.card, borderColor: t.border }]}>
      <View style={styles.row}>
        <Avatar name={forOwner ? (job.customer?.username ?? '?') : job.place_name} path={forOwner ? job.customer?.avatar_url : null} size={46} />
        <View style={styles.flex}>
          <Text style={[styles.name, { color: t.text }]} numberOfLines={1}>
            {name}
          </Text>
          <Text style={[styles.line, { color: t.muted }]}>
            {SERVICES[job.service]} · {VEHICLES[job.vehicle]} · {timeAgo(job.created_at)}
          </Text>
        </View>
        <Text style={[styles.price, { color: t.text }]}>{peso(Number(job.price))}</Text>
      </View>

      <View style={styles.badgeRow}>
        <View style={[styles.badge, { backgroundColor: tint.bg }]}>
          <View style={[styles.dot, { backgroundColor: tint.fg }]} />
          <Text style={[styles.badgeText, { color: tint.fg }]}>{JOB_STATUS[job.status]}</Text>
        </View>
        {job.status === 'paid' && (
          <Text style={[styles.refText, { color: t.muted }]}>
            VLC-{job.created_at.slice(0, 10).replace(/-/g, '')}-{String(job.id).padStart(4, '0')}
          </Text>
        )}
      </View>

      {stepIndex >= 0 && (
        <View style={styles.stepper}>
          {STEPS.map((s, i) => {
            const done = i <= stepIndex;
            const current = i === stepIndex;
            return (
              <View key={s.key} style={styles.stepWrap}>
                <View style={styles.stepLineRow}>
                  <View style={[styles.stepLine, { backgroundColor: i === 0 ? 'transparent' : done ? t.primary : t.border }]} />
                  <View
                    style={[
                      styles.stepDot,
                      {
                        backgroundColor: done ? t.primary : t.surface,
                        borderColor: done ? t.primary : t.border,
                      },
                      current && styles.stepDotCurrent,
                    ]}
                  >
                    {done && <Ionicons name="checkmark" size={11} color={t.onPrimary} />}
                  </View>
                  <View style={[styles.stepLine, { backgroundColor: i === STEPS.length - 1 ? 'transparent' : i < stepIndex ? t.primary : t.border }]} />
                </View>
                <Text style={[styles.stepLabel, { color: current ? t.text : done ? t.accent : t.muted, fontWeight: current ? '800' : '600' }]}>
                  {s.label}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      {job.note ? <Text style={[styles.note, { color: t.text }]}>{job.note}</Text> : null}
      {job.rating ? (
        <View style={styles.ratingBox}>
          <Text style={[styles.line, { color: t.text, fontWeight: '700' }]}>
            {'★'.repeat(job.rating)} ({job.rating}/5)
          </Text>
          {job.review ? <Text style={[styles.line, { color: t.muted }]}>“{job.review}”</Text> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 17, fontWeight: '800' },
  line: { fontSize: 14, lineHeight: 20 },
  price: { fontSize: 17, fontWeight: '800' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  badgeText: { fontSize: 13, fontWeight: '800' },
  refText: { fontSize: 11.5, fontWeight: '600' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  ratingBox: { gap: 2 },
  stepper: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 4 },
  stepWrap: { flex: 1, alignItems: 'center', gap: 6 },
  stepLineRow: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  stepLine: { flex: 1, height: 2.5 },
  stepDot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  stepDotCurrent: { transform: [{ scale: 1.15 }] },
  stepLabel: { fontSize: 11, textAlign: 'center' },
  note: { fontSize: 15, lineHeight: 21 },
});
