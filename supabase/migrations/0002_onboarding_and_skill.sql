-- Onboarding profile + the 1-5 skill scale.
--
-- Two changes:
--   1. app_users gains what the onboarding form collects (self-assessed rank,
--      favourite weapon types, and a stamp so it is only shown once).
--   2. peer_ratings moves off the five named tiers onto a plain 1-5 score, the
--      same scale players use to assess themselves. Existing tier rows are
--      mapped across in rank order rather than dropped.

-- --------------------------------------------------------------- onboarding

alter table app_users
  add column if not exists self_rating  smallint
    check (self_rating between 1 and 5),
  add column if not exists fav_weapons  text[] not null default '{}'::text[],
  add column if not exists onboarded_at timestamptz;

-- Guard the array contents: the app only ever writes these six ids.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'app_users_fav_weapons_valid'
  ) then
    alter table app_users add constraint app_users_fav_weapons_valid
      check (fav_weapons <@ array['ar','dmr','sniper','smg','shotgun','lmg']::text[]);
  end if;
end $$;

-- Anyone who already has a PUBG nickname has effectively finished onboarding's
-- required step, so they are not sent back through the form on next login.
update app_users
   set onboarded_at = coalesce(onboarded_at, created_at)
 where pubg_name is not null and onboarded_at is null;

-- ------------------------------------------------------- peer ratings: 1-5

alter table peer_ratings add column if not exists score smallint;

update peer_ratings
   set score = case tier
                 when 'pro'     then 5
                 when 'tryhard' then 4
                 when 'solid'   then 3
                 when 'rookie'  then 2
                 when 'potato'  then 1
               end
 where score is null and tier is not null;

-- Rows that predate the score column and had no recognisable tier are
-- meaningless as votes; drop them rather than guessing a value.
delete from peer_ratings where score is null;

alter table peer_ratings
  alter column score set not null,
  drop constraint if exists peer_ratings_tier_check,
  drop column if exists tier;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'peer_ratings_score_range'
  ) then
    alter table peer_ratings add constraint peer_ratings_score_range
      check (score between 1 and 5);
  end if;
end $$;
