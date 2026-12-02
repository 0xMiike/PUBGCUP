-- Finals becomes a fixed 5-round schedule (trio FPP, trio TPP, duo FPP, duo
-- TPP, then an all-play solo decider) instead of an admin adding as many
-- free-form rounds as they like. Team size is now baked into each round
-- (never voted); the lobby instead votes perspective for the one round that
-- doesn't have it fixed — the solo decider, which also votes map like every
-- other round.
--
-- Team composition changes mid-tournament (trio for rounds 1-2, duo for 3-4),
-- so a `finals_results` row can no longer rely on its `team_id` staying valid
-- — re-drafting overwrites `teams` entirely. `member_ids` snapshots who
-- actually played that result at save time, which is what the standings
-- table sums per player from now on; `team_id` becomes an opaque id only
-- (a real team id for rounds 1-4, a player's own id for the solo decider).

alter table rounds
  add column if not exists perspective text
    check (perspective in ('fpp', 'tpp'));

alter table round_votes drop constraint if exists round_votes_category_check;
alter table round_votes add constraint round_votes_category_check
  check (category in ('map', 'perspective'));

alter table finals_results
  add column if not exists member_ids jsonb not null default '[]'::jsonb;

alter table finals_results drop constraint if exists finals_results_team_id_fkey;
