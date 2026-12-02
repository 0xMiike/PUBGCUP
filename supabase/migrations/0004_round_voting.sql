-- Per-round voting: the lobby decides a round's map and team size (duo/trio/
-- squad) instead of the admin always picking them upfront.
--
-- `rounds.team_size` mirrors `tournaments.squad_size` but applies to one round
-- only, and stays null until it's decided — by a vote, or an admin setting it
-- directly. `round_votes` is one row per player per round per category, so
-- changing your vote is just an upsert, same shape as `peer_ratings`.

alter table rounds
  add column if not exists team_size smallint
    check (team_size between 2 and 4);

create table if not exists round_votes (
  round_id   uuid not null references rounds(id) on delete cascade,
  user_id    uuid not null references app_users(id) on delete cascade,
  category   text not null check (category in ('map', 'teamSize')),
  choice     text not null,
  updated_at timestamptz not null default now(),
  primary key (round_id, user_id, category)
);
create index if not exists round_votes_round_idx on round_votes (round_id);

alter table round_votes enable row level security;
