import { useEffect, useState } from 'react';

import { uploadImage } from './posts';
import { supabase } from './supabase';

export type JobMessage = {
  id: number;
  job_id: number;
  sender_id: string;
  body: string | null;
  image_path: string | null;
  created_at: string;
};

/** Live message thread for a single job (Supabase Realtime). */
export function useJobMessages(jobId: number) {
  const [messages, setMessages] = useState<JobMessage[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase
      .from('job_messages')
      .select('*')
      .eq('job_id', jobId)
      .order('created_at', { ascending: true })
      .returns<JobMessage[]>()
      .then(({ data, error: e }) => {
        if (!active) return;
        if (e) setError(e.message);
        else {
          setError(null);
          setMessages(data ?? []);
        }
      });

    const channel = supabase
      .channel(`job-msg-${jobId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'job_messages', filter: `job_id=eq.${jobId}` },
        (payload) => {
          const row = payload.new as JobMessage;
          setMessages((cur) => (cur.some((m) => m.id === row.id) ? cur : [...cur, row]));
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [jobId]);

  return { messages, error };
}

export async function sendJobMessage(opts: {
  jobId: number;
  userId: string;
  body?: string;
  imageUri?: string;
  mimeType?: string | null;
}) {
  const text = opts.body?.trim() || null;
  const image_path = opts.imageUri ? await uploadImage(opts.userId, opts.imageUri, opts.mimeType) : null;
  if (!text && !image_path) return;
  const { error } = await supabase
    .from('job_messages')
    .insert({ job_id: opts.jobId, sender_id: opts.userId, body: text, image_path });
  if (error) throw error;
}
