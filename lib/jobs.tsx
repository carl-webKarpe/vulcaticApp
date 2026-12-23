import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useAuth } from './auth';
import { friendlyError } from './errors';
import { haptic } from './haptics';
import { ensureNotificationPermission, notify } from './notifications';
import { peso, SERVICES, type ServiceKey } from './places';
import { supabase } from './supabase';

export type JobStatus = 'requested' | 'accepted' | 'on_the_way' | 'arrived' | 'done' | 'paid' | 'declined' | 'cancelled';

export const VEHICLES = { motorcycle: 'Motorcycle', tricycle: 'Tricycle', car: 'Car', van: 'Van' };
export type Vehicle = keyof typeof VEHICLES;

export const JOB_STATUS: Record<JobStatus, string> = {
  requested: 'Waiting for an answer',
  accepted: 'Accepted',
  on_the_way: 'On the way',
  arrived: 'Arrived — Ready to fix',
  done: 'Done, waiting for payment',
  paid: 'Paid',
  declined: 'Declined',
  cancelled: 'Cancelled',
};

export const isOpenJob = (j: Pick<Job, 'status'>) => ['requested', 'accepted', 'on_the_way', 'arrived', 'done'].includes(j.status);

export type Job = {
  id: number;
  customer_id: string;
  owner_id: string;
  place_id: number | null;
  place_name: string;
  place_phone: string | null;
  service: ServiceKey;
  price: number;
  vehicle: Vehicle;
  phone: string;
  note: string | null;
  lat: number | null;
  lng: number | null;
  photo_path?: string | null;
  status: JobStatus;
  rating: number | null;
  review?: string | null;
  created_at: string;
  responded_at: string | null;
  done_at: string | null;
  paid_at: string | null;
  customer: { username: string; avatar_url: string | null } | null;
};

export type JobAlert = { id: number; status: JobStatus; place_name: string };

type JobsState = {
  jobs: Job[] | null;
  error: string | null;
  reload: () => Promise<void>;
  latestAlert: JobAlert | null;
  clearAlert: () => void;
};

const JobsContext = createContext<JobsState>({
  jobs: null,
  error: null,
  reload: async () => {},
  latestAlert: null,
  clearAlert: () => {},
});
export const useJobs = () => useContext(JobsContext);

/** The signed-in person's jobs (sent by a customer, or received by an owner), kept up to date while the app is open. */
export function JobsProvider({ children }: { children: ReactNode }) {
  const { session, isAdmin } = useAuth();
  const userId = isAdmin ? undefined : session?.user.id;
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [latestAlert, setLatestAlert] = useState<JobAlert | null>(null);
  const waiting = useRef<number | null>(null);
  const prevStatuses = useRef<Map<number, JobStatus> | null>(null);

  const clearAlert = useCallback(() => setLatestAlert(null), []);

  const reload = useCallback(async () => {
    if (!userId) return;
    // shortcut: newest 200 jobs only, add paging when an owner passes 200 in a month.
    const { data, error: e } = await supabase
      .from('jobs')
      .select('*, customer:profiles!jobs_customer_id_fkey(username, avatar_url)')
      .order('created_at', { ascending: false })
      .limit(200)
      .returns<Job[]>();
    if (e) return setError(friendlyError(e));
    const list = data ?? [];
    setError(null);
    setJobs(list);

    // Notify owners when a new request arrives.
    const count = list.filter((j) => j.owner_id === userId && j.status === 'requested').length;
    if (waiting.current !== null && count > waiting.current) {
      haptic.success();
      const newest = list.find((j) => j.owner_id === userId && j.status === 'requested');
      notify(
        'New roadside request!',
        newest ? `${SERVICES[newest.service]} · ${peso(Number(newest.price))}` : 'A customer is waiting for your answer.',
      );
    }
    waiting.current = count;

    // Notify customers when an active request changes status (accepted, on_the_way, arrived, done, declined, cancelled).
    if (prevStatuses.current !== null) {
      for (const j of list) {
        if (j.customer_id !== userId) continue;
        const prev = prevStatuses.current.get(j.id);
        if (prev && prev !== j.status) {
          setLatestAlert({ id: j.id, status: j.status, place_name: j.place_name });
          notify(j.place_name, JOB_STATUS[j.status]);
          if (j.status === 'declined' || j.status === 'cancelled') haptic.error();
          else haptic.success();
          break;
        }
      }
    }
    prevStatuses.current = new Map(list.map((j) => [j.id, j.status]));
  }, [userId]);

  useEffect(() => {
    setJobs(null);
    setError(null);
    setLatestAlert(null);
    waiting.current = null;
    prevStatuses.current = null;
    if (!userId) return;
    ensureNotificationPermission(userId);
    reload();
    const channel = supabase
      .channel(`jobs-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, () => reload())
      .subscribe();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') reload();
    });
    return () => {
      supabase.removeChannel(channel);
      sub.remove();
    };
  }, [userId, reload]);

  return (
    <JobsContext.Provider value={{ jobs, error, reload, latestAlert, clearAlert }}>{children}</JobsContext.Provider>
  );
}

export type JobInput = {
  place_id: number;
  service: ServiceKey;
  vehicle: Vehicle;
  phone: string;
  note: string | null;
  lat: number | null;
  lng: number | null;
  photo_path?: string | null;
};

export async function sendRequest(input: JobInput) {
  const { error } = await supabase.from('jobs').insert(input).select('id').single();
  if (error?.message.includes('jobs_one_open_per_customer'))
    throw new Error('You already have an open request. Cancel it first in Requests.');
  if (error) throw error;
}

/** The database decides which moves are allowed for whom. */
export async function updateJob(id: number, patch: { status: JobStatus } | { rating: number; review?: string | null }) {
  const { error } = await supabase.from('jobs').update(patch).eq('id', id).select('id').single();
  if (error) throw error;
}

/** Only answers after the request was accepted. */
export async function getJobGcash(id: number) {
  const { data, error } = await supabase.rpc('job_gcash', { job: id });
  if (error) throw error;
  return data as string | null;
}

/** Returns both GCash number and QR code path once accepted (falls back cleanly if 0012 isn't applied yet). */
export async function getJobPaymentInfo(id: number): Promise<{ gcash: string | null; gcash_qr_path: string | null }> {
  const { data, error } = await supabase.rpc('job_payment_info', { job: id });
  if (!error && Array.isArray(data) && data[0]) {
    return { gcash: data[0].gcash ?? null, gcash_qr_path: data[0].gcash_qr_path ?? null };
  }
  const gcash = await getJobGcash(id).catch(() => null);
  return { gcash, gcash_qr_path: null };
}
