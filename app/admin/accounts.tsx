import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Notice } from '@/components/Notice';
import { SkeletonList } from '@/components/SkeletonCard';
import { TextField } from '@/components/TextField';
import { ACCOUNTS_PAGE, getAccounts, getProviderStats, setAccountStatus, type ProviderStat } from '@/lib/admin';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { useTheme } from '@/lib/theme';
import { timeAgo } from '@/lib/time';
import { ROLE_LABEL, STATUS_LABEL, type AccountStatus, type Profile, type Role } from '@/lib/types';

const ROLE_FILTERS: { key: Role | undefined; label: string }[] = [
  { key: undefined, label: 'All roles' },
  { key: 'user', label: 'Users' },
  { key: 'vulcator', label: 'Vulcators' },
  { key: 'shop', label: 'Shops' },
];

const STATUS_FILTERS: { key: AccountStatus | undefined; label: string }[] = [
  { key: undefined, label: 'All status' },
  { key: 'approved', label: 'Approved' },
  { key: 'pending', label: 'Waiting' },
  { key: 'rejected', label: 'Suspended' },
];

type SortMode = 'newest' | 'rating' | 'jobs';

/** Who created an account. Owners can be suspended or brought back; users need no approval. */
export default function Accounts() {
  const t = useTheme();
  const { profile: me } = useAuth();
  const [role, setRole] = useState<Role | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<AccountStatus | undefined>(undefined);
  const [sort, setSort] = useState<SortMode>('newest');
  const [search, setSearch] = useState('');
  const [accounts, setAccounts] = useState<Profile[] | null>(null);
  const [providerStats, setProviderStats] = useState<Record<string, ProviderStat>>({});
  const [hasMore, setHasMore] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const loadingMore = useRef(false);

  const load = useCallback(async () => {
    const mine = ++request.current;
    try {
      const [page, stats] = await Promise.all([
        getAccounts({ role, status: statusFilter, search, notId: me?.id }),
        getProviderStats(),
      ]);
      if (mine !== request.current) return;
      setAccounts(page);
      setProviderStats(stats);
      setHasMore(page.length === ACCOUNTS_PAGE);
      setError(null);
    } catch (e) {
      if (mine === request.current) setError(friendlyError(e));
    }
  }, [role, statusFilter, search, me?.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const loadMore = async () => {
    if (!hasMore || !accounts || loadingMore.current) return;
    loadingMore.current = true;
    const mine = request.current;
    try {
      const page = await getAccounts({ role, status: statusFilter, search, notId: me?.id, from: accounts.length });
      if (mine !== request.current) return;
      setAccounts([...accounts, ...page.filter((p) => !accounts.some((a) => a.id === p.id))]);
      setHasMore(page.length === ACCOUNTS_PAGE);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      loadingMore.current = false;
    }
  };

  const sortedAccounts = useMemo(() => {
    const list = accounts ?? [];
    if (sort === 'newest') return list;
    return [...list].sort((a, b) => {
      const sa = providerStats[a.id];
      const sb = providerStats[b.id];
      if (sort === 'rating') return (sb?.avg_rating ?? -1) - (sa?.avg_rating ?? -1);
      return (sb?.completed_jobs ?? 0) - (sa?.completed_jobs ?? 0);
    });
  }, [accounts, sort, providerStats]);

  const decide = async (p: Profile, status: 'approved' | 'rejected') => {
    if (
      status === 'rejected' &&
      !(await confirm('Suspend this account?', `@${p.username}'s pin will be hidden from the map.`, 'Suspend'))
    )
      return;
    setBusyId(p.id);
    try {
      await setAccountStatus(p.id, status);
      setAccounts((cur) => cur?.map((a) => (a.id === p.id ? { ...a, status } : a)) ?? null);
      setError(null);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusyId(null);
    }
  };

  const pill = (key: string, label: string, active: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[
        styles.chip,
        { backgroundColor: active ? t.text : t.card, borderColor: active ? t.text : t.border },
      ]}
    >
      <Text style={[styles.chipText, { color: active ? t.card : t.text, fontFamily: t.fonts.semibold }]}>{label}</Text>
    </Pressable>
  );

  return (
    <FlatList
      data={sortedAccounts}
      keyExtractor={(p) => p.id}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      onEndReached={loadMore}
      ListHeaderComponent={
        <View style={styles.header}>
          <TextField label="Search username" icon="search" placeholder="e.g. carl" value={search} onChangeText={setSearch} maxLength={20} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {ROLE_FILTERS.map((f) => pill(`r-${f.label}`, f.label, f.key === role, () => setRole(f.key)))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {STATUS_FILTERS.map((f) => pill(`s-${f.label}`, f.label, f.key === statusFilter, () => setStatusFilter(f.key)))}
          </ScrollView>
          <View style={styles.sortRow}>
            <Text style={{ color: t.muted, fontSize: 12.5, fontFamily: t.fonts.semibold }}>Sort:</Text>
            {(
              [
                { key: 'newest', label: 'Newest' },
                { key: 'rating', label: 'Top Rated' },
                { key: 'jobs', label: 'Most Jobs' },
              ] as const
            ).map((s) => (
              <Pressable
                key={s.key}
                onPress={() => setSort(s.key)}
                style={[
                  styles.sortChip,
                  { backgroundColor: sort === s.key ? t.accentSoft : t.surface },
                ]}
              >
                <Text
                  style={{
                    color: sort === s.key ? t.accent : t.muted,
                    fontSize: 12,
                    fontFamily: t.fonts.bold,
                  }}
                >
                  {s.label}
                </Text>
              </Pressable>
            ))}
          </View>
          {error && <Notice kind="error" text={error} />}
        </View>
      }
      ListEmptyComponent={
        accounts ? (
          <EmptyState title="No accounts here" message="Try another name or filter." />
        ) : error ? (
          <Button title="Try again" onPress={load} />
        ) : (
          <SkeletonList />
        )
      }
      renderItem={({ item: p }) => (
        <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }]}>
          <View style={styles.row}>
            <Avatar name={p.username} path={p.avatar_url} size={42} />
            <View style={styles.flex}>
              <Text style={[styles.name, { color: t.text, fontFamily: t.fonts.bold }]}>@{p.username}</Text>
              <Text style={[styles.line, { color: t.muted, fontFamily: t.fonts.regular }]}>
                {ROLE_LABEL[p.role]}
                {p.rider_type ? ` (${p.rider_type === 'tourist' ? 'Tourist' : 'Local'})` : ''} · joined {timeAgo(p.created_at)}
              </Text>
            </View>
            {p.role !== 'user' && (
              <View
                style={[
                  styles.badge,
                  p.status === 'approved' ? { backgroundColor: t.successSoft } : { backgroundColor: t.tints.amber.bg },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: p.status === 'approved' ? t.success : t.tints.amber.fg }]} />
                <Text style={[styles.badgeText, { color: p.status === 'approved' ? t.success : t.tints.amber.fg }]}>
                  {STATUS_LABEL[p.status]}
                </Text>
              </View>
            )}
          </View>
          {p.role !== 'user' && providerStats[p.id] && (
            <View style={[styles.statsRow, { backgroundColor: t.surface }]}>
              <Text style={{ color: t.text, fontSize: 12.5, fontFamily: t.fonts.bold }}>
                {providerStats[p.id].avg_rating !== null
                  ? `★ ${providerStats[p.id].avg_rating} (${providerStats[p.id].ratings_count})`
                  : 'No ratings'}
              </Text>
              <Text style={{ color: t.muted, fontSize: 12.5 }}>{providerStats[p.id].completed_jobs} completed</Text>
              {providerStats[p.id].acceptance_pct !== null && (
                <Text style={{ color: t.accent, fontSize: 12.5, fontFamily: t.fonts.bold }}>
                  {providerStats[p.id].acceptance_pct}% accept
                </Text>
              )}
            </View>
          )}
          {p.role !== 'user' && p.status === 'approved' && (
            <Button
              title="Suspend"
              icon="ban"
              variant="outline"
              onPress={() => decide(p, 'rejected')}
              loading={busyId === p.id}
              disabled={!!busyId}
            />
          )}
          {p.role !== 'user' && p.status === 'rejected' && (
            <Button
              title="Approve again"
              icon="checkmark"
              variant="outline"
              onPress={() => decide(p, 'approved')}
              loading={busyId === p.id}
              disabled={!!busyId}
            />
          )}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center', paddingBottom: 40 },
  header: { gap: 10 },
  chips: { gap: 6 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '600' },
  sortRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  sortChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 15.5, fontWeight: '700' },
  line: { fontSize: 13, marginTop: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  statsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
});
