-- Vulcatic 2.4.0: breakdown photo on jobs, public GCash/reply-time stats, and aggregate admin job counts.
begin;

alter table public.jobs
  add column if not exists photo_path text;

-- Public per-place trust stats (no private numbers or user IDs exposed).
create or replace function public.place_stats()
returns table (place_id bigint, avg_reply_min integer, gcash_accepted boolean)
language sql
stable
security definer set search_path = ''
as $$
  select
    p.id as place_id,
    (
      select round(avg(extract(epoch from (j.responded_at - j.created_at)) / 60.0))::integer
      from public.jobs j
      where j.place_id = p.id and j.responded_at is not null and j.responded_at >= j.created_at
    ) as avg_reply_min,
    exists (
      select 1 from public.private_details d
      where d.user_id = p.owner_id and length(regexp_replace(coalesce(d.gcash, ''), '\D', '', 'g')) >= 7
    ) as gcash_accepted
  from public.places p
  where p.approved and not p.is_demo;
$$;

revoke execute on function public.place_stats() from public;
grant execute on function public.place_stats() to anon, authenticated;

-- Include aggregate daily job counts in admin_report() (no private job details).
create or replace function public.admin_report()
returns json
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return json_build_object(
    'users',                (select count(*) from public.profiles where role = 'user' and id <> auth.uid()),
    'vulcators',            (select count(*) from public.profiles where role = 'vulcator'),
    'shops',                (select count(*) from public.profiles where role = 'shop'),
    'pending_accounts',     (select count(*) from public.profiles where status = 'pending'),
    'rejected_accounts',    (select count(*) from public.profiles where status = 'rejected'),
    'pending_pins',         (select count(*) from public.places pl where not pl.approved
                               and not exists (select 1 from public.profiles p where p.id = pl.owner_id and p.status <> 'approved')),
    'live_pins',            (select count(*) from public.places where approved and not is_demo),
    'open_now',             (select count(*) from public.places where approved and not is_demo and is_open
                               and coalesce(status_updated_at, updated_at) > now() - interval '12 hours'),
    'jobs_today',           (select count(*) from public.jobs
                               where (created_at at time zone 'Asia/Manila')::date = (now() at time zone 'Asia/Manila')::date),
    'jobs_completed_today', (select count(*) from public.jobs
                               where status in ('done', 'paid')
                                 and (coalesce(done_at, paid_at, created_at) at time zone 'Asia/Manila')::date = (now() at time zone 'Asia/Manila')::date),
    'signups', (
      select json_agg(json_build_object('day', d::date, 'count',
        (select count(*) from public.profiles p where (p.created_at at time zone 'Asia/Manila')::date = d::date)) order by d)
      from generate_series((now() at time zone 'Asia/Manila')::date - 6, (now() at time zone 'Asia/Manila')::date, interval '1 day') d
    )
  );
end;
$$;

commit;
