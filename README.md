# PUBG LAN Tournament

A small web app for running a PUBG LAN night: players register a unique
username, say how good they think they are, rate each other, and the app
blends the two into one skill score and drafts balanced teams for a finale.

Built with **React Router v8** (framework mode, SSR), **TypeScript**, **Vite**,
**Tailwind v4 + shadcn/ui**, **Supabase** (Postgres) and deployed to
**Cloudflare Workers**.

---

## The tournament plan

The format suits 10-20 players and survives people arriving late or dropping
out. Every screen asks for exactly one thing.

| Phase | What happens | Why |
| --- | --- | --- |
| **1. Onboarding** | After registering: just the PUBG nickname. Shown once; editable later in the profile. | The nickname is what PUBG's API resolves stats by. |
| **2. Lobby** | Everyone registers a unique username and joins. The roster shows nickname, and the count updates live. | Nobody can claim someone else's name, and the organiser can see at a glance who is in. |
| **3. Peer rating** | The admin closes registration, then each player grades every other player 1-5. You never rate yourself. Votes are anonymous; progress shows as "8/12 hráčů". | The skill score the draft runs on — no self-assessment to game. |
| **4. Team draft** | The admin ends rating, picks duo / trio / squad, and the app builds balanced teams. | Teams are fair without anyone having to argue about it. |
| **5. Finals** | The drafted teams play 2-3 rounds. Placement points plus kills, counted per team. | A real finale with stakes, and the teams are balanced so it stays close. |

Optional **solo rounds** can be scored at any point from their own tab. They
produce their own standings but deliberately do *not* feed the skill score.

### How the skill score is built

```
skill score = average peer rating        (scale 1-5)
```

A player nobody has graded yet sits at a neutral 3 and is flagged as
provisional, rather than being dragged to the bottom of the draft.

### How teams are balanced

Players are sorted by skill score, then:

- **Duos** pair strongest with weakest, 2nd strongest with 2nd weakest, and so on,
  which equalises every pair's total by construction.
- **Trios and squads** use a snake draft, then pairwise swaps until no swap
  narrows the gap between the strongest and weakest team's average.
- **The top players are never stacked.** The strongest player on each team after
  the first draft round is protected: no swap may put two of them together.
- **An uneven roster** produces full teams plus one smaller team, which is
  flagged to the admin rather than quietly shrinking every team.

Each team shows its average skill score so the fairness is visible, and the
admin can reshuffle or manually swap any two players before confirming. Once
confirmed the teams lock until the admin unlocks them again.

### Scoring the matches

Placement points are tuned for a LAN-sized field rather than a 100-player public
lobby — the curve is shallow so kills stay meaningful:

- **Solo rounds:** `10 · 8 · 6 · 5 · 4 · 3 · 2 · 1` for positions 1-8, 0 after that, **+1 per kill**.
- **Finals:** `10 · 6 · 5 · 4 · 3 · 2 · 1 · 1` per team, **+1 per team kill**.
- Ties break on total kills, then best single finish.

Both curves live in `tournaments.settings` (`placementSolo`, `placementFinals`,
`killPoints`), so you can change them per tournament without touching code.

### Team size

Chosen by the admin on the draft screen (and as a default when creating the
tournament).

| Players | Suggestion |
| --- | --- |
| 10-14 | **Duos** — 5-7 teams |
| 15-20 | **Trios** — 5-7 teams |
| 20+ | **Squads of 4** |

With fewer than ~5 teams a BR finale ends very quickly. If you're at the low end
and want the finale to last, play the finals rounds on a small map (Karakin,
Sanhok, Paramo) rather than Erangel or Miramar.

---

## Running it locally

```bash
npm install
cp .dev.vars.example .dev.vars   # then fill in SESSION_SECRET at minimum
npm run dev
```

With no Supabase credentials the app boots on a **seeded in-memory store** so you
can click through everything immediately. None of the seeded players are admins
(there's no way to sign in as a pre-existing account without a password), so
the first username you register becomes the admin. A banner makes it clear the
data is fake.

```bash
npm run typecheck   # wrangler types + react-router typegen + tsc
npm test            # unit tests for the skill score, draft and scoring
npm run build
```

### Configuration

Local values go in `.dev.vars`; in production use `wrangler secret put`. Nothing
is read at module scope — Workers hands configuration to the request handler, so
`workers/app.ts` publishes it via `setRuntimeEnv()` and `app/lib/env.server.ts`
reads it lazily.

| Variable | Required | Purpose |
| --- | --- | --- |
| `SESSION_SECRET` | **yes in production** | Signs the login cookie. The app refuses to start a production session without it. |
| `SUPABASE_URL` | for real data | Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | for real data | Service-role key. Server-side only — it bypasses RLS. |
| `PUBG_API_KEY` | optional | Lifetime PUBG stats. Free: https://developer.pubg.com |
| `PUBG_SHARD` | no | `steam` (default), `kakao`, `xbox`, `psn`, `stadia`. |
| `APP_URL` | no | Only needed behind a custom domain or proxy. Otherwise the incoming request's origin is used, which is what the device-pairing claim URL needs. |

---

## Database setup

Run the migrations in `supabase/migrations/` in order — `0001_init.sql`,
`0002_onboarding_and_skill.sql`, then `0003_remove_steam.sql` — in the Supabase
SQL editor (or `supabase db push`). `0002` adds the onboarding columns and
moves peer ratings from the old five named tiers onto the 1-5 scale, carrying
existing rows across. `0003` drops the Steam-only columns and adds the
case-insensitive unique index on `display_name` that registration relies on.
Then set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` and restart — the app
switches off the demo store automatically and the banner disappears.

The **first account to sign in becomes the admin**; admins can promote others
from `/admin`.

---

## Deploying to Cloudflare

> This deploys as a **Worker with static assets**, which is what Cloudflare and
> React Router now recommend for SSR apps. Pages is effectively legacy for this
> use case — the result is the same: push, get a URL.

```bash
npx wrangler login

# Secrets — these are NOT in wrangler.jsonc and must never be committed.
npx wrangler secret put SESSION_SECRET
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put PUBG_API_KEY      # optional

npm run deploy
```

**Configure Supabase before relying on a deployment.** Without it the app falls
back to the in-memory store, and on Workers every isolate keeps its own copy —
so anything you save appears to come and go at random. The seeded data reads
consistently (it is generated from a fixed seed), but writes do not survive.

---

## Architecture notes

### Why not Supabase Auth

There is no password and no third-party identity provider — registering is
just claiming a unique, case-insensitive username (`display_name`), enforced by
a unique index in Postgres (`app_users_display_name_lower_idx`). `createUser`
and `updateUser` catch the resulting unique-violation and surface it as "that
name is taken" instead of a 500. Supabase Auth has nothing to add on top of
that, so **Supabase is purely a Postgres database**, reached with the
service-role key from loaders and actions. The session itself is a signed,
`httpOnly` cookie set once the username is claimed. RLS is enabled on every
table with **no policies**: anon/authenticated keys can read nothing, and
`service_role` bypasses RLS.

Because there's no password, a username is a one-time claim: losing the
session cookie means losing access to that name (short of asking an admin),
which is why signing in on a second device goes through the pairing code
instead of re-typing the name.

### The PUBG API's missing link

The only way into the PUBG API is `filter[playerNames]`, i.e. the in-game
nickname — there is no account-id lookup by anything else. So the app suggests
the registered username as a starting guess and lets the player correct it on
`/profile`. Dev keys allow ~10 requests/minute, so every response is cached in
`pubg_stats_cache` for 30 minutes.

### Second-device login

Registering is a one-time username claim, so a second device can't just
re-type the name — `/auth/pair` mints a single-use 6-character code (shown as
text and as a QR) from a device that's already signed in. Claiming is a single
atomic `UPDATE ... WHERE consumed_at IS NULL`, so two devices can never share
one code. Codes last 10 minutes.

The QR is rendered **in the browser** via a lazy `import("qrcode")` — the
package's Node entry point reaches for `fs`, which the Workers bundle cannot
take, so keeping it in a client chunk uses its browser build instead.

### Layout

```
app/
  lib/
    skill.ts              the 1-5 scale, skill score and team draft (unit-tested)
    skill.test.ts         node --test
    tournament.ts         pure match scoring: placement points, standings
    tournament.test.ts    node --test
    phases.ts             the phase track and what each phase allows
    onboarding.server.ts  validation shared by onboarding and the profile
    boards.server.ts      read models shared by the tournament routes
    store/                persistence: one interface, two implementations
      types.ts            the Store interface
      supabase.server.ts  real
      memory.server.ts    seeded demo data for local dev
    pubg.server.ts        PUBG API + caching
    session.server.ts     cookie session, requireUser / requireOnboardedUser / requireAdmin
    env.server.ts         lazy config (Workers-safe)
  components/ui/          shadcn/ui
  routes/
supabase/migrations/      schema
workers/app.ts            Cloudflare entry point
```

All persistence goes through one `Store` interface, which is why the app can run
with no backend at all. The skill-score and draft logic is pure and has no
imports from the server, database or network — that's what the tests cover.
