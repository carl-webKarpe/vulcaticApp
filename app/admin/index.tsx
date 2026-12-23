import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Bars } from '@/components/Bars';
import { EmptyState } from '@/components/EmptyState';
import { IconBadge } from '@/components/Hero';
import { Notice } from '@/components/Notice';
import { SkeletonList } from '@/components/SkeletonCard';
import { getReport, type Report } from '@/lib/admin';
import { friendlyError } from '@/lib/errors';
import { useTheme, type TintName } from '@/lib/theme';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Dashboard() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setReport(await getReport());
      setError(null);
    } catch (e) {
      setError(friendlyError(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!report)
    return error ? (
      <EmptyState title="Couldn't load" message={error} actionTitle="Try again" onAction={load} />
    ) : (
      <SkeletonList />
    );

  const waiting = report.pending_accounts + report.pending_pins;

  return (
    <ScrollView
      contentContainerStyle={[styles.container, isWide && { maxWidth: 960 }]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={t.accent}
          colors={[t.primary]}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
    >
      {error && <Notice kind="error" text={error} />}

      {/* 1. Compact Action Strip */}
      <View
        style={[
          styles.actionStrip,
          {
            backgroundColor: waiting ? t.tints.amber.bg : t.card,
            borderColor: waiting ? t.sun : t.border,
          },
        ]}
      >
        <IconBadge icon={waiting ? 'time-outline' : 'checkmark-done'} tint={waiting ? 'amber' : 'green'} size={42} />
        <View style={styles.flex}>
          <Text style={[styles.stripTitle, { color: t.text, fontFamily: t.fonts.bold }]}>
            {waiting ? `${waiting} ${waiting === 1 ? 'item' : 'items'} waiting for review` : 'All caught up'}
          </Text>
          <Text style={[styles.stripSub, { color: t.muted, fontFamily: t.fonts.regular }]}>
            {waiting
              ? `${report.pending_accounts} new accounts · ${report.pending_pins} map locations`
              : 'No accounts or map pins waiting for approval.'}
          </Text>
        </View>
        {waiting > 0 && (
          <Pressable
            onPress={() => router.navigate('/admin/approvals')}
            style={[styles.reviewBtn, { backgroundColor: t.sun }]}
            accessibilityRole="button"
          >
            <Text style={{ color: t.onSun, fontFamily: t.fonts.bold, fontSize: 13 }}>Review</Text>
            <Ionicons name="arrow-forward" size={14} color={t.onSun} />
          </Pressable>
        )}
      </View>

      {/* 2. Today's Live Operations */}
      <Text style={[styles.sectionTitle, { color: t.text, fontFamily: t.fonts.bold }]}>Live operations</Text>
      <View style={styles.tiles}>
        <Tile icon="checkmark-circle" tint="green" label="Open now" value={report.open_now} wide={isWide} />
        <Tile icon="location" tint="coral" label="Live on map" value={report.live_pins} wide={isWide} />
        <Tile icon="flash" tint="amber" label="Jobs today" value={report.jobs_today ?? 0} wide={isWide} />
        <Tile icon="checkmark-done" tint="green" label="Completed today" value={report.jobs_completed_today ?? 0} wide={isWide} />
      </View>

      {/* 3. Community & Growth */}
      <Text style={[styles.sectionTitle, { color: t.text, fontFamily: t.fonts.bold }]}>Community & accounts</Text>
      <View style={styles.tiles}>
        <Tile icon="person" tint="blue" label="Users" value={report.users} wide={isWide} />
        <Tile icon="bicycle" tint="green" label="Vulcators" value={report.vulcators} wide={isWide} />
        <Tile icon="build" tint="coral" label="Shops" value={report.shops} wide={isWide} />
        <Tile icon="ban" tint="amber" label="Suspended" value={report.rejected_accounts} wide={isWide} />
      </View>

      <View style={[styles.chartsWrap, isWide && styles.chartsRow]}>
        <View style={[styles.card, isWide && styles.flex, { backgroundColor: t.card, borderColor: t.border }]}>
          <Text style={[styles.cardTitle, { color: t.text, fontFamily: t.fonts.bold }]}>New accounts · last 7 days</Text>
          <Bars
            rows={report.signups.map((s, i, all) => ({
              label: i === all.length - 1 ? 'Today' : `${DAYS[new Date(`${s.day}T00:00:00`).getDay()]} ${Number(s.day.slice(8))}`,
              value: s.count,
            }))}
          />
        </View>

        <View style={[styles.card, isWide && styles.flex, { backgroundColor: t.card, borderColor: t.border }]}>
          <Text style={[styles.cardTitle, { color: t.text, fontFamily: t.fonts.bold }]}>Accounts by type</Text>
          <Bars
            rows={[
              { label: 'Users', value: report.users },
              { label: 'Vulcators', value: report.vulcators },
              { label: 'Shops', value: report.shops },
            ]}
          />
        </View>
      </View>

      <Text style={[styles.note, { color: t.muted }]}>
        Counts only. Private calls, messages, and job details stay between customers and providers.
      </Text>
    </ScrollView>
  );
}

function Tile({
  icon,
  tint,
  label,
  value,
  wide,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  tint: TintName;
  label: string;
  value: number;
  wide: boolean;
}) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[
        styles.tile,
        wide && { flexBasis: '22%' },
        { backgroundColor: t.card, borderColor: t.border },
      ]}
    >
      <IconBadge icon={icon} tint={tint} size={36} />
      <Text style={[styles.tileValue, { color: t.text, fontFamily: t.fonts.extrabold }]}>{value}</Text>
      <Text style={[styles.tileLabel, { color: t.muted, fontFamily: t.fonts.medium }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center', paddingBottom: 40 },
  actionStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  stripTitle: { fontSize: 15, fontWeight: '700' },
  stripSub: { fontSize: 12.5, marginTop: 2 },
  reviewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginTop: 4 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '45%', borderRadius: 16, borderWidth: 1, padding: 14, gap: 4 },
  tileValue: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4, marginTop: 2 },
  tileLabel: { fontSize: 12.5 },
  chartsWrap: { gap: 12 },
  chartsRow: { flexDirection: 'row', alignItems: 'stretch' },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  note: { fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 4 },
});
