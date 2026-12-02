import type { Config } from "@react-router/dev/config";

export default {
  // Config options...
  // Server-side render by default, to enable SPA mode set this to `false`
  ssr: true,
  // Lazy route discovery fetches each route's manifest entry on first visit and
  // hard-reloads the page if the dev server's build version has moved on since —
  // that reload lands on the internal `.data`/manifest URL instead of the real
  // page, which is what sent the onboarding form's redirect to `/_.data`. The
  // route tree here is small and static, so there is nothing to gain from
  // discovering it lazily.
  routeDiscovery: { mode: "initial" },
} satisfies Config;
