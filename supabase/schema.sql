-- Jalan Tengah: room realtime, anggota, usulan daerah, dan vote.
-- Tempel semua isi file ini di Supabase → SQL Editor → Run. Aman dijalankan ulang.
-- Setiap HP masuk sebagai pengguna anonim (Authentication → Allow anonymous sign-ins).

create table if not exists public.rooms (
  id text primary key check (id ~ '^[a-z0-9]{6,12}$'),   -- kode room di link, mis. jalantengah/#r=k7m2qx
  host uuid not null default auth.uid() references auth.users on delete cascade,
  title text check (char_length(title) <= 60),
  meet_date date,
  meet_time time,
  cats text[] not null default '{kafe}',
  stage text not null default 'lobi' check (stage in ('lobi', 'daerah', 'tempat', 'fix')),
  area jsonb,          -- daerah yang disepakati {label, lat, lng}
  place jsonb,         -- tempat final {name, lat, lng, osm}
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days'
);

create table if not exists public.members (
  room_id text not null references public.rooms on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  area text check (char_length(area) <= 80),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  mode text not null default 'motor' check (mode in ('motor', 'mobil', 'umum')),
  updated_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.proposals (
  id bigint generated always as identity primary key,
  room_id text not null references public.rooms on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  label text not null check (char_length(label) <= 80),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  created_at timestamptz not null default now()
);

create table if not exists public.votes (
  room_id text not null references public.rooms on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('area', 'place')),
  target text not null check (char_length(target) <= 120),   -- id usulan/rekomendasi atau id OSM tempat
  created_at timestamptz not null default now(),
  primary key (room_id, user_id, kind)                       -- satu orang satu suara per tahap
);

create index if not exists members_room on public.members (room_id);
create index if not exists proposals_room on public.proposals (room_id);
create index if not exists votes_room on public.votes (room_id);

-- Apakah pengguna yang sedang login anggota room ini? (security definer supaya tidak rekursif di RLS)
create or replace function public.is_member(r text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.room_id = r and m.user_id = auth.uid());
$$;
revoke all on function public.is_member(text) from public;
grant execute on function public.is_member(text) to authenticated;

-- Apakah room ini ada dan belum kedaluwarsa? Dipakai saat gabung, tanpa membuka isi room ke non-anggota.
create or replace function public.room_open(r text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rooms x where x.id = r and x.expires_at > now());
$$;
revoke all on function public.room_open(text) from public;
grant execute on function public.room_open(text) to authenticated;

-- Izin dasar untuk pengguna yang login (termasuk anonim). Baris mana yang boleh disentuh tetap diatur RLS di bawah.
-- Project Supabase baru tidak lagi otomatis memberi izin ini untuk tabel yang dibuat lewat SQL.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.rooms, public.members, public.proposals, public.votes to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on public.rooms, public.members, public.proposals, public.votes from anon;

alter table public.rooms enable row level security;
alter table public.members enable row level security;
alter table public.proposals enable row level security;
alter table public.votes enable row level security;

-- rooms: hanya host dan anggota yang bisa membaca; hanya host yang bisa membuat & mengubah.
-- Untuk gabung, cukup tahu kodenya (lihat members_insert), daftar room lain tidak bisa diintip.
drop policy if exists rooms_read on public.rooms;
create policy rooms_read on public.rooms for select to authenticated
  using (expires_at > now() and (host = auth.uid() or public.is_member(id)));
drop policy if exists rooms_insert on public.rooms;
create policy rooms_insert on public.rooms for insert to authenticated with check (host = auth.uid());
drop policy if exists rooms_update on public.rooms;
create policy rooms_update on public.rooms for update to authenticated using (host = auth.uid()) with check (host = auth.uid());
drop policy if exists rooms_delete on public.rooms;
create policy rooms_delete on public.rooms for delete to authenticated using (host = auth.uid());

-- members: anggota saling melihat; tiap orang hanya mengisi dan mengubah barisnya sendiri.
drop policy if exists members_read on public.members;
-- baris sendiri selalu terlihat: dibutuhkan upsert (insert ... on conflict) saat pertama gabung
create policy members_read on public.members for select to authenticated using (user_id = auth.uid() or public.is_member(room_id));
drop policy if exists members_insert on public.members;
create policy members_insert on public.members for insert to authenticated
  with check (user_id = auth.uid() and public.room_open(room_id));
drop policy if exists members_update on public.members;
create policy members_update on public.members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists members_delete on public.members;
create policy members_delete on public.members for delete to authenticated
  using (user_id = auth.uid());

-- proposals & votes: hanya anggota room; tiap orang mengelola miliknya sendiri.
drop policy if exists proposals_read on public.proposals;
create policy proposals_read on public.proposals for select to authenticated using (public.is_member(room_id));
drop policy if exists proposals_insert on public.proposals;
create policy proposals_insert on public.proposals for insert to authenticated with check (user_id = auth.uid() and public.is_member(room_id));
drop policy if exists proposals_delete on public.proposals;
create policy proposals_delete on public.proposals for delete to authenticated using (user_id = auth.uid());

drop policy if exists votes_read on public.votes;
create policy votes_read on public.votes for select to authenticated using (public.is_member(room_id));
drop policy if exists votes_insert on public.votes;
create policy votes_insert on public.votes for insert to authenticated with check (user_id = auth.uid() and public.is_member(room_id));
drop policy if exists votes_update on public.votes;
create policy votes_update on public.votes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists votes_delete on public.votes;
create policy votes_delete on public.votes for delete to authenticated using (user_id = auth.uid());

-- Kirim perubahan secara realtime ke semua HP di room.
do $$
declare t text;
begin
  foreach t in array array['rooms', 'members', 'proposals', 'votes'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
