-- Vulcatic 2.5.0: GCash QR code upload for Vulcators/shops and secure payment info RPC for accepted jobs.
begin;

alter table public.private_details
  add column if not exists gcash_qr_path text;

create or replace function public.job_payment_info(job bigint)
returns table (gcash text, gcash_qr_path text)
language sql
stable
security definer set search_path = ''
as $$
  select d.gcash, d.gcash_qr_path
  from public.jobs j join public.private_details d on d.user_id = j.owner_id
  where j.id = job and j.customer_id = (select auth.uid()) and j.status in ('accepted', 'on_the_way', 'arrived', 'done');
$$;

revoke execute on function public.job_payment_info(bigint) from public, anon;
grant execute on function public.job_payment_info(bigint) to authenticated;

commit;
