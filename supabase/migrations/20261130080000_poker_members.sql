-- Bereits im Supabase-Projekt red-panda-poker angewendet (Dokumentation / Neuaufbau).
create table public.poker_members (
  room        text        not null check (char_length(room) between 1 and 40),
  id          uuid        not null,
  name        text        not null check (char_length(name) between 1 and 30),
  spectator   boolean     not null default false,
  voted       boolean     not null default false,
  vote        text        check (vote is null or char_length(vote) <= 3),
  round       jsonb       not null check (pg_column_size(round) < 1024),
  updated_at  timestamptz not null default now(),
  primary key (room, id)
);
create index poker_members_room_updated on public.poker_members (room, updated_at);

create function public.poker_members_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger poker_members_touch before insert or update on public.poker_members
for each row execute function public.poker_members_touch();

create function public.poker_members_cleanup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.poker_members where updated_at < now() - interval '1 day';
  return null;
end;
$$;
create trigger poker_members_cleanup after insert on public.poker_members
for each statement execute function public.poker_members_cleanup();

alter table public.poker_members enable row level security;
create policy "anon read"   on public.poker_members for select to anon using (true);
create policy "anon insert" on public.poker_members for insert to anon with check (true);
create policy "anon update" on public.poker_members for update to anon using (true) with check (true);
create policy "anon delete" on public.poker_members for delete to anon using (true);
grant select, insert, update, delete on public.poker_members to anon;
revoke execute on function public.poker_members_cleanup() from public, anon, authenticated;
