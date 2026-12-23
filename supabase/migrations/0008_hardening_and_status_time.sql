-- Vulcatic 2.0.1: block suspended accounts from posting/liking/requesting, and track open/available time separately.
-- Adds one column, one helper function, and restrictive insert policies. Deletes no rows.
begin;

-- ─── Block suspended accounts from creating posts, likes or job requests ────
create or replace function public.is_not_suspended()
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and status <> 'rejected'
  );
$$;

revoke execute on function public.is_not_suspended() from public, anon;
grant execute on function public.is_not_suspended() to authenticated;

drop policy if exists "suspended users cannot post" on public.posts;
create policy "suspended users cannot post"
  on public.posts as restrictive for insert to authenticated
  with check ((select public.is_not_suspended()));

drop policy if exists "suspended users cannot like" on public.likes;
create policy "suspended users cannot like"
  on public.likes as restrictive for insert to authenticated
  with check ((select public.is_not_suspended()));

drop policy if exists "suspended users cannot request jobs" on public.jobs;
create policy "suspended users cannot request jobs"
  on public.jobs as restrictive for insert to authenticated
  with check ((select public.is_not_suspended()));

-- ─── Track open/available timestamp separately from general edits ───────────
alter table public.places
  add column if not exists status_updated_at timestamptz;

update public.places
  set status_updated_at = updated_at
  where is_open is not null and status_updated_at is null;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  if new.is_open is distinct from old.is_open
     or (
       new.is_open = true
       and (new.name, new.address, new.phone, new.hours, new.description, new.prices, new.roadside, new.shop_visits, new.lat, new.lng, new.photo_path, new.approved)
           is not distinct from
           (old.name, old.address, old.phone, old.hours, old.description, old.prices, old.roadside, old.shop_visits, old.lat, old.lng, old.photo_path, old.approved)
     ) then
    new.status_updated_at = now();
  else
    new.status_updated_at = old.status_updated_at;
  end if;
  return new;
end;
$$;

-- Update admin_report() to use status_updated_at when present.
create or replace function public.admin_report()
returns json
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return json_build_object(
    'users',             (select count(*) from public.profiles where role = 'user' and id <> auth.uid()),
    'vulcators',         (select count(*) from public.profiles where role = 'vulcator'),
    'shops',             (select count(*) from public.profiles where role = 'shop'),
    'pending_accounts',  (select count(*) from public.profiles where status = 'pending'),
    'rejected_accounts', (select count(*) from public.profiles where status = 'rejected'),
    'pending_pins',      (select count(*) from public.places pl where not pl.approved
                            and not exists (select 1 from public.profiles p where p.id = pl.owner_id and p.status <> 'approved')),
    'live_pins',         (select count(*) from public.places where approved and not is_demo),
    'open_now',          (select count(*) from public.places where approved and not is_demo and is_open
                            and coalesce(status_updated_at, updated_at) > now() - interval '12 hours'),
    'signups', (
      select json_agg(json_build_object('day', d::date, 'count',
        (select count(*) from public.profiles p where (p.created_at at time zone 'Asia/Manila')::date = d::date)) order by d)
      from generate_series((now() at time zone 'Asia/Manila')::date - 6, (now() at time zone 'Asia/Manila')::date, interval '1 day') d
    )
  );
end;
$$;

-- Update guard_job() to check status_updated_at when verifying 12-hour open window.
create or replace function public.guard_job()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  pl public.places;
  want_status text := new.status;
  want_rating smallint := new.rating;
begin
  if auth.uid() is null then return new; end if;  -- SQL editor

  if tg_op = 'INSERT' then
    select * into pl from public.places where id = new.place_id;
    if pl.id is null or not pl.approved or pl.is_demo or pl.owner_id is null then
      raise exception 'This place cannot take requests.';
    end if;
    if pl.is_open is not true or coalesce(pl.status_updated_at, pl.updated_at) < now() - interval '12 hours' then
      raise exception 'Not available right now. Please choose another one.';
    end if;
    if pl.prices -> new.service is null then
      raise exception 'This service is not offered here.';
    end if;
    new.customer_id = auth.uid();
    new.owner_id = pl.owner_id;
    new.place_name = pl.name;
    new.place_phone = pl.phone;
    new.price = (pl.prices ->> new.service)::numeric;
    new.status = 'requested';
    new.rating = null;
    new.created_at = now();
    new.responded_at = null;
    new.done_at = null;
    new.paid_at = null;
    return new;
  end if;

  new = old;
  if want_status <> old.status then
    if auth.uid() = old.customer_id and want_status = 'cancelled' and old.status in ('requested', 'accepted') then
      new.status = want_status;
    elsif auth.uid() = old.owner_id and (
      (old.status = 'requested' and want_status in ('accepted', 'declined'))
      or (old.status = 'accepted' and want_status in ('on_the_way', 'done', 'cancelled'))
      or (old.status = 'on_the_way' and want_status in ('done', 'cancelled'))
      or (old.status = 'done' and want_status = 'paid')
    ) then
      new.status = want_status;
      if old.status = 'requested' then new.responded_at = now(); end if;
      if want_status = 'done' then new.done_at = now(); end if;
      if want_status = 'paid' then new.paid_at = now(); end if;
    else
      raise exception 'This job was already changed. Please refresh.';
    end if;
  end if;
  if want_rating is distinct from old.rating then
    if auth.uid() = old.customer_id and old.rating is null and old.status in ('done', 'paid') then
      new.rating = want_rating;
    else
      raise exception 'This job cannot be rated.';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.touch_updated_at() from public, anon, authenticated;
revoke execute on function public.guard_job() from public, anon, authenticated;

commit;
