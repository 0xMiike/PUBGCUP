-- Remove Steam sign-in entirely.
--
-- Registration is now a unique username claimed at sign-up, with no password
-- and no third-party identity provider. A second device signs in with the
-- short pairing code (device_pairings), never by re-typing the username, so
-- display_name must be unique and case-insensitive collisions must be
-- rejected at write time.

alter table app_users
  drop column if exists steam_id,
  drop column if exists profile_url,
  drop column if exists steam_pubg_minutes;

-- Case-insensitive: "Cpt_Chicken" and "cpt_chicken" are the same claim.
-- `createUser`/`updateUser` catch the resulting unique violation and surface
-- it as "username taken" rather than a 500.
create unique index if not exists app_users_display_name_lower_idx
  on app_users (lower(display_name));
