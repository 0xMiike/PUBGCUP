import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),

  // Public explainer — readable before registering, like the lobby rules.
  route("how-it-works", "routes/how-it-works.tsx"),

  // Auth. Registering a unique username is the only way in; the pairing code
  // exists so a second device (usually a phone) can join without re-typing it.
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  route("auth/pair", "routes/auth.pair.tsx"),
  route("auth/claim", "routes/auth.claim.tsx"),

  // Shown once, right after registration.
  route("onboarding", "routes/onboarding.tsx"),
  route("profile", "routes/profile.tsx"),
  route("admin", "routes/admin.tsx"),

  // The header's language toggle posts here; the choice lives in a cookie.
  route("lang", "routes/lang.tsx"),

  route("t/:tournamentId", "routes/tournament.tsx", [
    index("routes/tournament.overview.tsx"),
    route("scoreboard", "routes/tournament.scoreboard.tsx"),
    route("rank", "routes/tournament.rank.tsx"),
    route("solo", "routes/tournament.solo.tsx"),
    route("teams", "routes/tournament.teams.tsx"),
    route("finals", "routes/tournament.finals.tsx"),
    route("rounds/:roundId/vote", "routes/tournament.round-vote.tsx"),
    route("rounds/:roundId/results", "routes/tournament.round-results.tsx"),
    route("rounds/:roundId/popup", "routes/tournament.round-popup.tsx"),
  ]),
] satisfies RouteConfig;
