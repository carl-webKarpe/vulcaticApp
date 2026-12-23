-- Vulcatic 2.1.0: quick per-job chat messages and damage photos between customer and provider.
begin;

create table if not exists public.job_messages (
  id          bigint generated always as identity primary key,
  job_id      bigint not null references public.jobs (id) on delete cascade,
  sender_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body        text check (char_length(body) <= 300),
  image_path  text,
  created_at  timestamptz not null default now(),
  constraint job_msg_not_empty check (body is not null or image_path is not null)
);

create index if not exists job_messages_job_idx on public.job_messages (job_id, created_at asc);

alter table public.job_messages enable row level security;

drop policy if exists "job participants read messages" on public.job_messages;
create policy "job participants read messages"
  on public.job_messages for select to authenticated
  using (
    exists (
      select 1 from public.jobs j
      where j.id = job_id and (j.customer_id = (select auth.uid()) or j.owner_id = (select auth.uid()))
    )
  );

drop policy if exists "job participants send messages" on public.job_messages;
create policy "job participants send messages"
  on public.job_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.jobs j
      where j.id = job_id
        and (j.customer_id = (select auth.uid()) or j.owner_id = (select auth.uid()))
        and j.status in ('requested', 'accepted', 'on_the_way', 'arrived', 'done')
    )
  );

alter publication supabase_realtime add table public.job_messages;

commit;
