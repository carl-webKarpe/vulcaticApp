-- Vulcatic 2.7.0: Local/Tourist rider type, sign-up verification details, Expo push tokens,
-- Vulcator busy/stock note, and aggregate admin provider stats.
begin;

-- 1. Rider type & Expo push token on profiles
alter table public.profiles
  add column if not exists rider_type text check (rider_type in ('local', 'tourist')),
  add column if not exists expo_push_token text;

-- 2. Service area on private_details (filled during Vulcator/Shop sign-up)
alter table public.private_details
  add column if not exists service_area text check (char_length(service_area) <= 80);

-- 3. Populate rider_type and private_details automatically on sign-up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  wanted text := new.raw_user_meta_data ->> 'role';
  is_owner boolean := coalesce(wanted in ('vulcator', 'shop'), false);
  wanted_rider text := new.raw_user_meta_data ->> 'rider_type';
  v_name text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  v_mobile text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'mobile', '')), '');
  v_gcash text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'gcash', '')), '');
  v_area text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'service_area', '')), '');
begin
  insert into public.profiles (id, username, role, status, rider_type)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'username', 'user_' || substr(new.id::text, 1, 8)),
    case when is_owner then wanted else 'user' end,
    case when is_owner then 'pending' else 'approved' end,
    case when not is_owner and wanted_rider in ('local', 'tourist') then wanted_rider else null end
  );

  if v_name is not null or v_mobile is not null or v_gcash is not null or v_area is not null then
    insert into public.private_details (user_id, full_name, mobile, gcash, service_area)
    values (new.id, left(v_name, 80), left(v_mobile, 30), left(v_gcash, 30), left(v_area, 80))
    on conflict (user_id) do update set
      full_name = coalesce(excluded.full_name, public.private_details.full_name),
      mobile = coalesce(excluded.mobile, public.private_details.mobile),
      gcash = coalesce(excluded.gcash, public.private_details.gcash),
      service_area = coalesce(excluded.service_area, public.private_details.service_area);
  end if;

  return new;
end;
$$;

-- 4. Busy state & stock/status note on places (does not require admin re-approval)
alter table public.places
  add column if not exists is_busy boolean not null default false,
  add column if not exists status_note text check (char_length(status_note) <= 100);

create or replace function public.guard_place()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then return new; end if;  -- SQL editor
  if public.is_admin() then
    if tg_op = 'INSERT' then new.approved = true; end if;
    return new;
  end if;
  if length(regexp_replace(coalesce(new.phone, ''), '\D', '', 'g')) < 7 then
    raise exception 'Please enter a phone number customers can call.';
  end if;
  new.photo_path = (select avatar_url from public.profiles where id = auth.uid());
  if tg_op = 'INSERT' then
    new.owner_id = auth.uid();
    new.created_by = auth.uid();
    new.approved = false;
    new.is_demo = false;
  else
    new.owner_id = old.owner_id;
    new.created_by = old.created_by;
    new.created_at = old.created_at;
    new.is_demo = old.is_demo;
    new.kind = old.kind;
    -- Hours, prices, open/busy status, status_note and a Vulcator's location change often, so they need no new check.
    new.approved = old.approved and new.approved
      and (new.name, new.phone, new.address, new.description, new.photo_path)
          is not distinct from (old.name, old.phone, old.address, old.description, old.photo_path)
      and (old.kind = 'vulcator' or (new.lat, new.lng) is not distinct from (old.lat, old.lng));
  end if;
  return new;
end;
$$;

-- 5. Aggregate provider quality stats for Admin Accounts list (admins only)
create or replace function public.admin_provider_stats()
returns table (
  owner_id uuid,
  avg_rating numeric,
  ratings_count bigint,
  completed_jobs bigint,
  acceptance_pct integer
)
language plpgsql
stable
security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return query
  select
    j.owner_id,
    round(avg(j.rating), 1) as avg_rating,
    count(j.rating) as ratings_count,
    count(*) filter (where j.status in ('done', 'paid')) as completed_jobs,
    case
      when count(*) filter (where j.responded_at is not null) = 0 then null
      else round(
        (count(*) filter (where j.responded_at is not null and j.status <> 'declined')::numeric
         / count(*) filter (where j.responded_at is not null)::numeric) * 100
      )::integer
    end as acceptance_pct
  from public.jobs j
  group by j.owner_id;
end;
$$;

revoke execute on function public.admin_provider_stats() from public, anon;
grant execute on function public.admin_provider_stats() to authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.guard_place() from public, anon, authenticated;

commit;
