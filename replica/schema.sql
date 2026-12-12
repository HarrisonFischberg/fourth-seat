-- Design contract only. No migration or production permissions.
create schema seat;
set search_path = seat, public;
create type experience as enum ('learning','casual','experienced','competitive');
create type play as enum ('social','battlecruiser','focused','cedh','teaching','precon','theme');
create type role_hint as enum ('learner','teacher','either');
create domain power_level as smallint check(value between 1 and 5);
-- id equals verified auth subject. Delete through the account service.
create table players (
 id uuid primary key, display_name text not null check(length(trim(display_name)) between 1 and 40),
 adult_at timestamptz not null, policy_version text not null, disabled_at timestamptz,
 level experience not null, style play not null, teaching role_hint not null,
 range_km integer not null check(range_km > 0)
);
-- Optional public centroid supplied by the directory operator. Never derive it
-- from presence, device locations or player search history.
create table areas (
 id uuid primary key default gen_random_uuid(), label text not null, region_code text not null,
 lat double precision check(lat between -90 and 90),
 lon double precision check(lon between -180 and 180),
 check ((lat is null) = (lon is null))
);
create table venues (
 id uuid primary key default gen_random_uuid(), area_id uuid not null references areas on delete restrict,
 name text not null, address text not null, lat double precision not null check(lat between -90 and 90),
 lon double precision not null check(lon between -180 and 180), zone text not null,
 provenance text not null, approved_at timestamptz
);
create table favorites (
 player_id uuid references players on delete cascade, venue_id uuid references venues on delete cascade,
 primary key(player_id,venue_id)
);
create table decks (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references players on delete cascade,
 nickname text not null, bracket power_level not null, version bigint not null default 1 check(version>0)
);
-- Ephemeral only. No location history. Exclude from durable backup and change streams.
create unlogged table presence (
 player_id uuid primary key references players on delete cascade, area_id uuid not null references areas on delete cascade,
 started_at timestamptz not null default now(), expires_at timestamptz not null,
 level experience not null, style play not null, teaching role_hint not null, bracket power_level not null,
 check (expires_at > started_at and expires_at <= started_at + interval '2 hours')
);
create table groups (
 id uuid primary key default gen_random_uuid(), owner_id uuid references players on delete set null,
 name text not null, venue_id uuid not null references venues on delete restrict,
 first_date date not null, local_time time not null, duration_minutes integer not null check(duration_minutes>0),
 stopped_at timestamptz
);
create table occurrences (
 id uuid primary key default gen_random_uuid(), group_id uuid not null references groups on delete cascade,
 local_date date not null, starts_at timestamptz not null, ends_at timestamptz not null,
 cancelled_at timestamptz, unique(group_id,local_date), check(ends_at>starts_at)
);
create table rsvps (
 occurrence_id uuid references occurrences on delete cascade, player_id uuid references players on delete cascade,
 primary key(occurrence_id,player_id)
);
create table pods (
 id uuid primary key default gen_random_uuid(), host_id uuid references players on delete set null,
 venue_id uuid not null references venues on delete restrict, occurrence_id uuid references occurrences on delete cascade,
 starts_at timestamptz not null, ends_at timestamptz not null, cancelled_at timestamptz,
 style play not null, level experience not null, bracket power_level not null,
 version bigint not null default 1, counted_at timestamptz, check(ends_at>starts_at)
);
create table seats (
 pod_id uuid references pods on delete cascade, position smallint check(position between 1 and 4),
 player_id uuid not null references players on delete cascade, bracket power_level not null,
 level experience not null, style play not null, teaching role_hint not null,
 confirmed_at timestamptz, hold_until timestamptz, played_at timestamptz,
 primary key(pod_id,position), unique(pod_id,player_id),
 check((confirmed_at is null) <> (hold_until is null)), check(played_at is null or confirmed_at is not null)
);
create table invitations (
 pod_id uuid references pods on delete cascade, recipient_id uuid references players on delete cascade,
 expires_at timestamptz not null, primary key(pod_id,recipient_id)
);
create index on invitations(recipient_id,expires_at);
create table messages (
 id uuid primary key default gen_random_uuid(), pod_id uuid not null references pods on delete cascade,
 sender_id uuid not null references players on delete cascade, body text not null check(length(trim(body)) between 1 and 1000),
 request_id uuid not null, unique(sender_id,request_id)
);
create table choices (
 owner_id uuid not null references players on delete cascade, action text not null check(action in ('block','hide')),
 target_player uuid references players on delete cascade, target_pod uuid references pods on delete cascade,
 check(num_nonnulls(target_player,target_pod)=1), check(owner_id<>target_player),
 check(action='hide' or target_player is not null),
 unique(owner_id,action,target_player), unique(owner_id,action,target_pod)
);
create table reports (
 id uuid primary key default gen_random_uuid(), reporter_id uuid references players on delete set null,
 target_player uuid references players on delete set null, target_pod uuid references pods on delete set null,
 reason text not null, excerpt text, closed_at timestamptz, check(num_nonnulls(target_player,target_pod)<=1)
);
create table requests (
 player_id uuid references players on delete cascade, request_id uuid, operation text not null,
 result_id uuid, expires_at timestamptz not null, primary key(player_id,request_id)
);
create table pilot_totals (
 region_code text, day date, played integer not null check(played>=0), primary key(region_code,day)
);
create index on venues(area_id);
create index on favorites(venue_id);
create index on decks(owner_id);
create index on presence(area_id,expires_at);
create index on presence(expires_at);
create index on groups(owner_id);
create index on groups(venue_id);
create index on occurrences(starts_at);
create index on rsvps(player_id);
create index on pods(host_id);
create index on pods(venue_id,starts_at);
create index on pods(occurrence_id);
create index on pods(ends_at);
create index on seats(player_id);
create index on seats(hold_until);
create index on choices(target_player);
create index on choices(target_pod);
create index on reports(reporter_id);
create index on reports(target_player);
create index on reports(target_pod);
create index on reports(closed_at);
create index on requests(expires_at);
-- Private namespace. Clients receive no table access. Only scoped, audited operations may be exposed later.
do $$
declare t text;
begin
 for t in select tablename from pg_tables where schemaname='seat' loop
  execute format('alter table seat.%I add column created_at timestamptz not null default now(), add column updated_at timestamptz not null default now()',t);
  execute format('alter table seat.%I enable row level security',t);
 end loop;
end $$;
create index on messages(pod_id,created_at,id);
revoke all on schema seat from public;
revoke all on all tables in schema seat from public;
reset search_path;
