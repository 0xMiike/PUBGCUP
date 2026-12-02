-- Bring the self-assessment question back, this time blended with low weight
-- against peer ratings (see app/lib/skill.ts): a couple of real peer votes
-- already outweigh a player's own pick, so sandbagging barely moves the score.
--
-- A fresh column rather than reviving `self_rating` (dropped in 0005) since
-- the old column's semantics (unblended, cosmetic) no longer match.

alter table app_users
  add column if not exists self_rank smallint
    check (self_rank between 1 and 5);
