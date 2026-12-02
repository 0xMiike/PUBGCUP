-- Remove the self-assessment and favourite-weapons questions from onboarding.
--
-- The skill score now comes entirely from peer ratings (see app/lib/skill.ts);
-- a self-assessment was never required for the draft to work, just blended in
-- when present. Dropping it outright rather than leaving the columns unused.

alter table app_users
  drop constraint if exists app_users_fav_weapons_valid,
  drop column if exists self_rating,
  drop column if exists fav_weapons;
