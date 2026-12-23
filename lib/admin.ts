import { getWaitingPlaces } from './places';
import type { PrivateDetails } from './profile';
import { supabase } from './supabase';
import type { AccountStatus, Profile, Role } from './types';

export type Report = {
  users: number;
  vulcators: number;
  shops: number;
  pending_accounts: number;
  rejected_accounts: number;
  pending_pins: number;
  live_pins: number;
  open_now: number;
  jobs_today?: number;
  jobs_completed_today?: number;
  signups: { day: string; count: number }[];
};

export const ACCOUNTS_PAGE = 30;

export async function getReport() {
  const { data, error } = await supabase.rpc('admin_report');
  if (error) throw error;
  return data as Report;
}

/** Newest accounts first. `from` is how many are already shown. */
export async function getAccounts(opts: { role?: Role; status?: AccountStatus; search?: string; from?: number; notId?: string }) {
  let q = supabase.from('profiles').select('*').order('created_at', { ascending: false }).order('id');
  if (opts.role) q = q.eq('role', opts.role);
  if (opts.status) q = q.eq('status', opts.status);
  if (opts.notId) q = q.neq('id', opts.notId);
  // Usernames are letters, numbers and _ only; _ means "any character" in SQL, so escape it.
  const search = opts.search?.replace(/\W/g, '').replace(/_/g, '\\_');
  if (search) q = q.ilike('username', `%${search}%`);
  const from = opts.from ?? 0;
  const { data, error } = await q.range(from, from + ACCOUNTS_PAGE - 1).returns<Profile[]>();
  if (error) throw error;
  return data ?? [];
}

export async function setAccountStatus(id: string, status: AccountStatus) {
  const { error } = await supabase.from('profiles').update({ status }).eq('id', id).select('id').single();
  if (error) throw error;
}

export type ProviderStat = {
  owner_id: string;
  avg_rating: number | null;
  ratings_count: number;
  completed_jobs: number;
  acceptance_pct: number | null;
};

/** Per-provider quality stats for Admin Accounts list (returns {} if 0014 isn't applied yet). */
export async function getProviderStats(): Promise<Record<string, ProviderStat>> {
  const { data, error } = await supabase.rpc('admin_provider_stats');
  if (error || !data) return {};
  return Object.fromEntries(
    (data as ProviderStat[]).map((r) => [
      r.owner_id,
      {
        ...r,
        avg_rating: r.avg_rating !== null ? Number(r.avg_rating) : null,
        ratings_count: Number(r.ratings_count ?? 0),
        completed_jobs: Number(r.completed_jobs ?? 0),
      },
    ]),
  );
}

/** Accounts and pins that need a decision. Pins of accounts that aren't approved wait for the account first. */
export async function getWaiting() {
  const [profiles, pins] = await Promise.all([
    supabase.from('profiles').select('*').neq('status', 'approved').order('created_at').returns<Profile[]>(),
    getWaitingPlaces(),
  ]);
  if (profiles.error) throw profiles.error;
  const blocked = profiles.data ?? [];
  const pendingAccounts = blocked.filter((p) => p.status === 'pending');
  const waitingPins = pins.filter((pin) => !blocked.some((p) => p.id === pin.owner_id));
  const detailIds = Array.from(
    new Set([
      ...pendingAccounts.map((a) => a.id),
      ...waitingPins.map((p) => p.owner_id).filter((id): id is string => id !== null),
    ]),
  );
  const { data: details, error } = detailIds.length
    ? await supabase
        .from('private_details')
        .select('*')
        .in('user_id', detailIds)
        .returns<(PrivateDetails & { user_id: string })[]>()
    : { data: [] as (PrivateDetails & { user_id: string })[], error: null };
  if (error) throw error;
  return {
    accounts: pendingAccounts.map((acc) => ({
      ...acc,
      details: details?.find((d) => d.user_id === acc.id),
    })),
    pins: waitingPins.map((pin) => ({ ...pin, details: details?.find((d) => d.user_id === pin.owner_id) })),
  };
}
