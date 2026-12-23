// Supabase Edge Function: sends background Expo Push Notifications when a job is created or updated.
// Deploy with: supabase functions deploy push-job-alert
// Then add a Database Webhook on public.jobs (INSERT & UPDATE) pointing to this function.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const STATUS_LABEL: Record<string, string> = {
  requested: 'New roadside request!',
  accepted: 'Your request was accepted!',
  on_the_way: 'Your Vulcator is on the way!',
  arrived: 'Your Vulcator has arrived and is ready to fix!',
  done: 'Repair complete — ready for payment',
  paid: 'Payment confirmed — thank you!',
  declined: 'Request was declined',
  cancelled: 'Request was cancelled',
};

Deno.serve(async (req) => {
  try {
    const payload = await req.json();
    const record = payload.record;
    const oldRecord = payload.old_record;
    if (!record) return new Response('No record', { status: 400 });

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const isInsert = payload.type === 'INSERT';
    const statusChanged = !isInsert && oldRecord?.status !== record.status;
    if (!isInsert && !statusChanged) return new Response('Ignored', { status: 200 });

    // On INSERT notify the provider (owner_id); on status UPDATE notify the customer (customer_id),
    // unless customer cancelled, in which case notify the owner.
    const targetUserId =
      isInsert || record.status === 'cancelled' ? record.owner_id : record.customer_id;

    const { data: profile } = await supabase
      .from('profiles')
      .select('expo_push_token')
      .eq('id', targetUserId)
      .maybeSingle();

    const token = profile?.expo_push_token;
    if (!token) return new Response('No push token', { status: 200 });

    const title = isInsert ? 'New roadside request!' : record.place_name || 'Vulcatic Update';
    const body = STATUS_LABEL[record.status] ?? `Status: ${record.status}`;

    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: token, sound: 'default', title, body, data: { jobId: record.id } }),
    });

    return new Response('Sent', { status: 200 });
  } catch (err) {
    return new Response(String(err), { status: 500 });
  }
});
