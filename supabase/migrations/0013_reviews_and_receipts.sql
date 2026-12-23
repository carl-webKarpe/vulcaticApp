-- Vulcatic 2.6.0: optional written reviews on completed jobs and anonymized public reviews RPC.
begin;

alter table public.jobs
  add column if not exists review text check (char_length(review) <= 200);

create or replace function public.guard_job()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  pl public.places;
  want_status text := new.status;
  want_rating smallint := new.rating;
  want_review text := new.review;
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
    new.review = null;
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
      or (old.status = 'accepted' and want_status in ('on_the_way', 'arrived', 'done', 'cancelled'))
      or (old.status = 'on_the_way' and want_status in ('arrived', 'done', 'cancelled'))
      or (old.status = 'arrived' and want_status in ('done', 'cancelled'))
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
  if want_rating is distinct from old.rating or want_review is distinct from old.review then
    if auth.uid() = old.customer_id and old.rating is null and old.status in ('done', 'paid') then
      new.rating = want_rating;
      new.review = nullif(trim(coalesce(want_review, '')), '');
    else
      raise exception 'This job cannot be rated.';
    end if;
  end if;
  return new;
end;
$$;

-- Anonymized public reviews for a place (no customer IDs or names exposed).
create or replace function public.place_reviews(target_place bigint)
returns table (id bigint, rating smallint, review text, created_at timestamptz)
language sql
stable
security definer set search_path = ''
as $$
  select j.id, j.rating, j.review, j.created_at
  from public.jobs j join public.places p on p.id = j.place_id
  where j.place_id = target_place and p.approved and j.rating is not null and j.review is not null
  order by j.created_at desc
  limit 5;
$$;

revoke execute on function public.guard_job() from public, anon, authenticated;
revoke execute on function public.place_reviews(bigint) from public;
grant execute on function public.place_reviews(bigint) to anon, authenticated;

commit;
