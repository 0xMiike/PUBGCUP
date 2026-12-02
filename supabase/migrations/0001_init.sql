-- PUBG LAN Tournament — initial schema
--
-- Auth note: this app does NOT use Supabase Auth. Steam only speaks OpenID 2.0,
-- which Supabase Auth has no provider for, so identity is verified by our own
-- server (app/lib/steam.server.ts) and kept in a signed HTTP-only cookie.
-- Supabase is used purely as Postgres, reached with the service-role key from
-- React Router loaders/actions. RLS is therefore enabled with NO policies:
-- anon/authenticated keys can read nothing, and service_role bypasses RLS.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- identities

create table if not exists app_users (
  id                 uuid primary key default gen_random_uuid(),
  steam_id           text unique,                 -- SteamID64, null for dev/local accounts
  display_name       text not null,
  avatar_url         text,
  profile_url        text,
  steam_pubg_minutes integer,                     -- playtime_forever for appid 578080
  pubg_name          text,                        -- in-game nickname (PUBG API only resolves by name)
  pubg_account_id    text,                        -- "account.xxxx" once resolved
  is_admin           boolean not null default false,
  created_at         timestamptz not null default now()
);

-- Second-device login: short code shown as text + QR on an already-logged-in device.
create table if not exists device_pairings (
  code        text primary key,
  user_id     uuid not null references app_users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  consumed_at timestamptz
);
create index if not exists device_pairings_user_idx on device_pairings (user_id);

-- --------------------------------------------------------------- tournaments

create table if not exists tournaments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  -- solo-first format: register -> solo rounds -> peer ranking -> team draft -> squad finals
  phase       text not null default 'registration'
              check (phase in ('registration','solo','ranking','teams','finals','complete')),
  squad_size  integer not null default 3 check (squad_size between 2 and 4),
  max_players integer not null default 20 check (max_players between 2 and 100),
  settings    jsonb   not null default '{}'::jsonb,  -- scoring curve + rating weights
  created_by  uuid references app_users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists registrations (
  tournament_id uuid not null references tournaments(id) on delete cascade,
  user_id       uuid not null references app_users(id) on delete cascade,
  joined_at     timestamptz not null default now(),
  primary key (tournament_id, user_id)
);

-- ------------------------------------------------------------- peer ranking

create table if not exists peer_ratings (
  tournament_id uuid not null references tournaments(id) on delete cascade,
  rater_id      uuid not null references app_users(id) on delete cascade,
  ratee_id      uuid not null references app_users(id) on delete cascade,
  tier          text not null check (tier in ('pro','tryhard','solid','rookie','potato')),
  updated_at    timestamptz not null default now(),
  primary key (tournament_id, rater_id, ratee_id),
  constraint peer_ratings_no_self check (rater_id <> ratee_id)
);

-- -------------------------------------------------------------- match rounds

-- One table for both stages; `stage` says whether results are per-player or per-team.
create table if not exists rounds (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  stage         text not null check (stage in ('solo','finals')),
  round_no      integer not null check (round_no > 0),
  map           text,
  created_at    timestamptz not null default now(),
  unique (tournament_id, stage, round_no)
);

create table if not exists solo_results (
  round_id  uuid not null references rounds(id) on delete cascade,
  user_id   uuid not null references app_users(id) on delete cascade,
  placement integer not null check (placement > 0),
  kills     integer not null default 0 check (kills >= 0),
  primary key (round_id, user_id)
);

-- ---------------------------------------------------------- teams and finals

create table if not exists teams (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  name          text not null,
  seed          integer,
  created_at    timestamptz not null default now()
);
create index if not exists teams_tournament_idx on teams (tournament_id);

create table if not exists team_members (
  team_id uuid not null references teams(id) on delete cascade,
  user_id uuid not null references app_users(id) on delete cascade,
  primary key (team_id, user_id)
);

create table if not exists finals_results (
  round_id  uuid not null references rounds(id) on delete cascade,
  team_id   uuid not null references teams(id) on delete cascade,
  placement integer not null check (placement > 0),
  kills     integer not null default 0 check (kills >= 0),
  primary key (round_id, team_id)
);

-- ------------------------------------------------------------- stats cache

-- PUBG dev API keys allow ~10 requests/minute, so every lookup is cached here.
create table if not exists pubg_stats_cache (
  user_id    uuid primary key references app_users(id) on delete cascade,
  payload    jsonb not null,
  fetched_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------- RLS

alter table app_users        enable row level security;
alter table device_pairings  enable row level security;
alter table tournaments      enable row level security;
alter table registrations    enable row level security;
alter table peer_ratings     enable row level security;
alter table rounds           enable row level security;
alter table solo_results     enable row level security;
alter table teams            enable row level security;
alter table team_members     enable row level security;
alter table finals_results   enable row level security;
alter table pubg_stats_cache enable row level security;
