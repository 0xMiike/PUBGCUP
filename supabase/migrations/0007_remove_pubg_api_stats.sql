-- Drop the PUBG API stats feature. Match results are now entered by hand
-- after each round (already the case for solo/finals results) rather than
-- pulled from a player's lifetime PUBG API stats, so the cache table and the
-- account-id lookup it depended on are both dead weight.
--
-- `pubg_name` stays — it is still the in-game nickname shown around the app.

drop table if exists pubg_stats_cache;

alter table app_users
  drop column if exists pubg_account_id;
